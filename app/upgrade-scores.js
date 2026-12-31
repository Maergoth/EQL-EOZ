import {UPGRADE_PRIORITIES} from './upgrade-priorities.js';

// Validate the complete eqlstatweights payload as one revision. Mixing
// classes or individual stats from different revisions changes rankings.
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameFields=(value,template)=>record(value)&&Object.keys(value).length===Object.keys(template).length
    &&Object.keys(template).every(key=>Object.hasOwn(value,key));
export function validateStatWeights(raw){
    if(!sameFields(raw,{schemaVersion:1,revisionId:1,weights:null})||raw.schemaVersion!==1||
        !Number.isSafeInteger(raw.revisionId)||raw.revisionId<=0||!sameFields(raw.weights,UPGRADE_PRIORITIES))return null;
    const weights={};
    for(const [code,template] of Object.entries(UPGRADE_PRIORITIES)){
        const stats=raw.weights[code];
        if(!sameFields(stats,template)||stats.ATTACK_SPEED!==stats.HASTE)return null;
        const row={};
        for(const key of Object.keys(template)){
            const value=stats[key];
            if(!Number.isFinite(value)||value<0||value>10000)return null;
            row[key]=value;
        }
        if(!Object.values(row).some(value=>value>0))return null;
        weights[code]=Object.freeze(row);
    }
    return Object.freeze({revisionId:raw.revisionId,weights:Object.freeze(weights)});
}

// Rank each stat independently so class order never changes a recommendation.
// Equal weights reach 75%, 90%, then 100%. A token weight contributes only
// its own share. Only flat mana uses the top-two pool estimate.
export function blendedWeights(classes,priorities=UPGRADE_PRIORITIES){
    const rows=[...new Set(classes)].filter(c=>Object.hasOwn(priorities,c)).map(c=>priorities[c]);
    const weights={};
    for(const key of new Set(rows.flatMap(row=>Object.keys(row)))){
        if(key==='ATTACK_SPEED')continue;
        const [first=0,second=0,third=0]=rows.map(row=>row[key]).filter(Number.isFinite).sort((a,b)=>b-a);
        weights[key]=key==='MP'?(first+second)/2:(75*first+15*second+10*third)/100;
    }
    return weights;
}

// Apply the same tolerance to the best slot outcome and to the worn baseline.
// The two comparisons have different denominators.
const TOLERANCE=5;
export const UPGRADE_BANDS=[
    ['best','Best in slot','Within 5% of the highest score for this slot'],
    ['extraordinary','Extraordinary','35% or more'],
    ['significant','Significant','15% to under 35%'],
    ['upgrade','Upgrade','Over 5% to under 15%'],
    ['sidegrade','Sidegrade','Within 5% of your current gear'],
    ['open','Empty slot','No worn item to compare']
];

export function upgradeBand(percent,best=false,open=false){
    if(best)return 'best';
    if(open)return 'open';
    if(percent>=35)return 'extraordinary';
    if(percent>=15)return 'significant';
    if(percent===null||percent>TOLERANCE)return 'upgrade';
    if(percent < -TOLERANCE)return 'downgrade';
    return 'sidegrade';
}

const haste=gear=>Math.max(0,gear?.stats.HASTE??gear?.stats.ATTACK_SPEED??0);
const isHand=id=>id==='primary'||id==='secondary';
function values(gear,weights,hands,ranged){
    const {stats}=gear, result={};
    for(const [key,value] of Object.entries(stats)){
        // A piercing weapon's backstab value belongs to the weapon attack.
        if(!hands&&key==='BACKSTAB_DMG'&&stats.DMG>0)continue;
        if(key!=='HASTE'&&key!=='RATIO'&&Number.isFinite(weights[key])&&weights[key]&&value&&Number.isFinite(value))result[key]=value;
    }
    if(ranged&&stats.DMG>0&&stats.DELAY>0&&weights.RATIO)result.RATIO=stats.DMG/stats.DELAY;
    return result;
}

// Skill Dual Wield on EQLWiki. Use capped skills, no optional AA toggles,
// unrounded damage bonus, and the actual legal hand, never a free swap.
const skills={
    // DW growth/cap at 50/final cap, double attack start/cap, triple attack
    BRD:[5,210,210],BST:[5,210,210],MNK:[7,252,252,15,250,true],
    WAR:[5,210,240,15,245,true],ROG:[6,210,245,16,240,true],RNG:[5,210,240,20,235,true],
    BER:[0,0,0,15,250,true],SHD:[0,0,0,20,235],PAL:[0,0,0,20,235]
};
export function combatModel(classes,level){
    const lvl=Math.min(80,Math.max(1,Math.floor(Number(level)||50)));
    let dual=0,da=0,triple=0,melee=false;
    for(const cls of classes){
        if(!Object.hasOwn(skills,cls))continue;
        melee=true;
        const [growth,cap,max,start,limit,ta]=skills[cls];
        dual=Math.max(dual,lvl<=50?Math.min(growth*lvl+5,cap):Math.min(cap+(lvl-50)*5,max));
        if(lvl>=start)da=Math.max(da,(lvl+Math.min(lvl*5,limit))/500);
        if(ta&&lvl>=46)triple=100/900;
    }
    return {lvl,melee,ranger:classes.includes('RNG'),primary:1+da+da*triple,secondary:(1+da)*dual/400};
}

export function handRating(model,gear,hand){
    const {DMG:d,DELAY:t}=gear.stats;
    if(!(d>0&&t>0))return 0;
    if(hand==='secondary')return 2*d/t*model.secondary;
    const {lvl}=model;
    const bonus=lvl<28?0:(gear.twoHanded?1.1:0.8)*Math.max(lvl,d)*Math.min(t,50)/40*lvl/100;
    return (2*d+bonus)/t*model.primary;
}

function pieceScore(items,weights,retainedHaste,slot,model){
    // A multi-slot weapon only earns damage points where it can be used to attack.
    const hands=isHand(slot.id),ranged=slot.id==='range'&&model.ranger;
    const stats={},points={};
    let score=0;
    function add(key,value,amount){
        stats[key]=(stats[key]||0)+value;
        points[key]=(points[key]||0)+amount;
        score+=amount;
    }
    const bestHaste=items.reduce((best,item)=>Math.max(best,haste(item)),retainedHaste);
    const fastest=bestHaste>retainedHaste&&items.find(item=>haste(item)===bestHaste);
    for(const item of items){
        const start=score, weapon=hands&&item.stats.DMG>0&&item.stats.DELAY>0;
        const fields=values(item,weights,hands,ranged);
        if(item===fastest&&weights.HASTE)fields.HASTE=bestHaste-retainedHaste;
        for(const [key,value] of Object.entries(fields)){
            add(key,value,weights[key]*value*(weapon&&model.melee?0.25:1));
        }
        if(weapon&&weights.RATIO){
            const rating=handRating(model,item,item.slotId||slot.id);
            add('HAND_RATING',rating,rating*weights.RATIO*(model.melee?1:0.25));
        }
        // One allowance per item, including worn items. No stacking by spell count.
        if(item.hasEffect&&score>start){
            const allowance=(score-start)*0.05;
            add('EFFECT',allowance,allowance);
        }
    }
    return {stats,points,score};
}

function scoreSwap(slot,option,weights,worn,model){
    const replaced=[slot.current,...(option.displaced||[])].filter(Boolean);
    const hands=isHand(slot.id);
    // Compare complete hand setups. A retained offhand contributes equally to
    // both sides of a 1H swap, and disappears when switching to a 2H weapon.
    const beforeItems=hands?[...new Set([...worn.filter(g=>isHand(g.slotId)),...replaced])]:replaced;
    const afterItems=hands?[...beforeItems.filter(g=>!replaced.includes(g)),option]:[option];
    const retained=worn.reduce((best,item)=>beforeItems.includes(item)?best:Math.max(best,haste(item)),0);
    const before=pieceScore(beforeItems,weights,retained,slot,model);
    const after=pieceScore(afterItems,weights,retained,slot,model);
    const gain=after.score-before.score;
    return {before,after,gain,retained,replaced};
}

export function upgradeChanges({before,after}){
    return [...new Set([...Object.keys(before.stats),...Object.keys(after.stats)])].map(key=>{
        const from=before.stats[key]||0,to=after.stats[key]||0;
        return {key,from,to,delta:to-from,points:(after.points[key]||0)-(before.points[key]||0)};
    }).filter(s=>s.delta!==0||Math.abs(s.points)>epsilon).sort((a,b)=>Math.abs(b.points)-Math.abs(a.points)||a.key.localeCompare(b.key));
}

const epsilon=1e-7;
// Equipment By Class also shows losses so that every comparable row can sort.
export function rankUpgrades(gear,{locks=[],includeDowngrades=false,priorities=UPGRADE_PRIORITIES}={}){
    const weights=blendedWeights(gear.classes,priorities);
    const model=combatModel(gear.classes,gear.level);
    const worn=gear.slots.map(slot=>slot.current).filter(Boolean);
    const rows=[],skipped=[],bestWorn=new Set();
    for(const slot of gear.slots){
        if(locks.includes(slot.id)||!slot.current&&!slot.empty){
            skipped.push({slot,reason:locks.includes(slot.id)?'Locked':slot.unresolved?'Base unavailable':'Not imported'});
            continue;
        }
        const options=[];
        let best=0,baseline=0;
        for(const option of slot.options){
            if(option.displacedSlots?.some(id=>locks.includes(id)))continue;
            const swap=scoreSwap(slot,option,weights,worn,model);
            // Compare outcomes against the same equipment. A one-handed
            // alternative retains the offhand a two-handed swap displaces.
            baseline=Math.max(baseline,swap.before.score);
            const open=!swap.replaced.length;
            let percent=!open&&swap.before.score>epsilon?100*(Math.abs(swap.gain)<epsilon?0:swap.gain)/swap.before.score:null;
            if(percent!==null&&Math.abs(Math.abs(percent)-TOLERANCE)<epsilon)percent=Math.sign(percent)*TOLERANCE;
            if(!includeDowngrades&&(swap.after.score<=0&&swap.gain<=epsilon||
                (swap.gain < -epsilon&&(percent===null||percent < -TOLERANCE))))continue;
            const row={...swap,slot,option,open,weights,percent};
            best=Math.max(best,swap.gain);
            options.push(row);
        }
        // For example 190 and 200 both qualify, regardless of how small
        // the change from the worn piece is. Never promote a filtered result.
        if(!slot.options.length&&slot.currentEligible){
            const retained=worn.reduce((n,item)=>item===slot.current?n:Math.max(n,haste(item)),0);
            baseline=pieceScore([slot.current],weights,retained,slot,model).score;
        }
        const top=baseline+best;
        const qualifies=gain=>top>epsilon&&best-gain<=top*TOLERANCE/100+epsilon;
        if(slot.currentEligible&&qualifies(0))bestWorn.add(slot.id);
        for(const row of options){
            row.best=qualifies(row.gain);
            row.wornBest=bestWorn.has(slot.id);
            row.band=upgradeBand(row.percent,row.best,row.open);
            // Two statless weapons can tie at zero when their damage is inactive.
            if(!row.best&&!row.open&&row.percent===null&&row.gain<=epsilon){
                row.band=row.gain < -epsilon?'downgrade':'sidegrade';
            }
            rows.push(row);
        }
    }
    rows.sort((a,b)=>Number(a.open)-Number(b.open)||b.gain-a.gain||a.option.name.localeCompare(b.option.name));
    return {rows,skipped,weights,bestWorn};
}
