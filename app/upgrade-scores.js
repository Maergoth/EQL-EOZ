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

// Each selected class gets one vote, even when only one permits the item.
export function blendedWeights(classes,priorities=UPGRADE_PRIORITIES){
    const selected=[...new Set(classes)].filter(c=>Object.hasOwn(priorities,c));
    const weights={};
    for(const cls of selected)for(const [key,value] of Object.entries(priorities[cls])){
        if(key!=='ATTACK_SPEED'&&Number.isFinite(value))weights[key]=(weights[key]||0)+value/selected.length;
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
function values(gear,weights,universal){
    const {stats}=gear, result={};
    for(const [key,value] of Object.entries(stats)){
        if(key!=='HASTE'&&key!=='RATIO'&&Number.isFinite(weights[key])&&weights[key]&&value&&Number.isFinite(value))result[key]=value;
    }
    if(!universal&&stats.DMG>0&&stats.DELAY>0&&weights.RATIO)result.RATIO=stats.DMG/stats.DELAY;
    return result;
}

// Only the portion of worn haste above the best retained piece contributes.
// Score all displaced equipment together, including a sacrificed off hand.
function pieceScore(items,weights,retainedHaste,universal){
    const stats={};
    let bestHaste=retainedHaste;
    for(const item of items){
        bestHaste=Math.max(bestHaste,haste(item));
        for(const [key,value] of Object.entries(values(item,weights,universal)))stats[key]=(stats[key]||0)+value;
    }
    if(bestHaste>retainedHaste&&weights.HASTE)stats.HASTE=bestHaste-retainedHaste;
    let score=0;
    for(const [key,value] of Object.entries(stats))score+=weights[key]*value;
    return {stats,score};
}

function displaced(slot,option){
    return [slot.current,...(option.displaced||[])].filter(Boolean);
}
function scoreSwap(slot,option,weights,worn){
    const replaced=displaced(slot,option);
    const retained=worn.reduce((best,item)=>replaced.includes(item)?best:Math.max(best,haste(item)),0);
    const before=pieceScore(replaced,weights,retained,slot.universal);
    const after=pieceScore([option],weights,retained,slot.universal);
    const gain=after.score-before.score;
    return {before,after,gain,retained,replaced};
}

export function upgradeChanges(row){
    const {before,after,weights}=row;
    return [...new Set([...Object.keys(before.stats),...Object.keys(after.stats)])].map(key=>{
        const from=before.stats[key]||0,to=after.stats[key]||0;
        return {key,from,to,delta:to-from,points:(to-from)*weights[key]};
    }).filter(s=>s.delta!==0).sort((a,b)=>Math.abs(b.points)-Math.abs(a.points)||a.key.localeCompare(b.key));
}

const epsilon=1e-7;
// Equipment By Class also shows losses so that every comparable row can sort.
export function rankUpgrades(gear,{locks=[],includeDowngrades=false,priorities=UPGRADE_PRIORITIES}={}){
    const weights=blendedWeights(gear.classes,priorities);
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
            const swap=scoreSwap(slot,option,weights,worn);
            // Compare outcomes against the same equipment. A one-handed
            // alternative retains the offhand a two-handed swap displaces.
            baseline=Math.max(baseline,swap.before.score);
            const open=!swap.replaced.length;
            let percent=swap.before.score>epsilon?100*(Math.abs(swap.gain)<epsilon?0:swap.gain)/swap.before.score:null;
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
            baseline=pieceScore([slot.current],weights,retained,slot.universal).score;
        }
        const top=baseline+best;
        const qualifies=gain=>top>epsilon&&best-gain<=top*TOLERANCE/100+epsilon;
        if(slot.currentEligible&&qualifies(0))bestWorn.add(slot.id);
        for(const row of options){
            row.best=qualifies(row.gain);
            row.wornBest=bestWorn.has(slot.id);
            row.band=!row.best&&row.percent===null&&row.gain < -epsilon?'downgrade':upgradeBand(row.percent,row.best,row.open);
            rows.push(row);
        }
    }
    rows.sort((a,b)=>Number(a.open)-Number(b.open)||b.gain-a.gain||a.option.name.localeCompare(b.option.name));
    return {rows,skipped,weights,bestWorn};
}
