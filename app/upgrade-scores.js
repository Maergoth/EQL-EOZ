import {UPGRADE_PRIORITIES} from './upgrade-priorities.js';

// Point values are on the same scale across classes (1 HP = 1 point).
// Each selected class gets one vote, even when only one permits the item.
export function blendedWeights(classes){
    const selected=[...new Set(classes)].filter(c=>Object.hasOwn(UPGRADE_PRIORITIES,c));
    const weights={};
    for(const cls of selected)for(const [key,value] of Object.entries(UPGRADE_PRIORITIES[cls])){
        if(key!=='ATTACK_SPEED'&&Number.isFinite(value))weights[key]=(weights[key]||0)+value/selected.length;
    }
    return weights;
}

export const UPGRADE_BANDS=[
    ['best','Best in slot','Highest estimated point gain in this slot, regardless of percentage'],
    ['extraordinary','Extraordinary','35% or more'],
    ['significant','Significant','15% to under 35%'],
    ['upgrade','Upgrade','3% to under 15%'],
    ['sidegrade','Sidegrade','Equal to under 3% better'],
    ['open','Empty slot','No worn item to compare']
];

export function upgradeBand(percent,best=false,open=false){
    if(best)return 'best';
    if(open)return 'open';
    if(percent>=35)return 'extraordinary';
    if(percent>=15)return 'significant';
    if(percent===null||percent>=3)return 'upgrade';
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
export function rankUpgrades(gear,{locks=[]}={}){
    const weights=blendedWeights(gear.classes);
    const worn=gear.slots.map(slot=>slot.current).filter(Boolean);
    const rows=[],skipped=[];
    for(const slot of gear.slots){
        if(locks.includes(slot.id)||!slot.current&&!slot.empty){
            skipped.push({slot,reason:locks.includes(slot.id)?'Locked':slot.unresolved?'Base unavailable':'Not imported'});
            continue;
        }
        const options=[];
        let best=-Infinity;
        for(const option of slot.options){
            if(option.displacedSlots?.some(id=>locks.includes(id)))continue;
            const swap=scoreSwap(slot,option,weights,worn);
            if(swap.gain < -epsilon || swap.after.score<=0 && swap.gain<=epsilon)continue;
            const open=!swap.replaced.length;
            const percent=swap.before.score>epsilon?100*Math.max(0,swap.gain)/swap.before.score:null;
            const row={...swap,slot,option,open,weights,percent};
            best=Math.max(best,swap.gain);
            options.push(row);
        }
        // Evaluate ties and best-in-slot before any presentation filters.
        for(const row of options){
            row.best=row.gain>=best-epsilon;
            row.band=upgradeBand(row.percent,row.best,row.open);
            rows.push(row);
        }
    }
    rows.sort((a,b)=>Number(a.open)-Number(b.open)||b.gain-a.gain||a.option.name.localeCompare(b.option.name));
    return {rows,skipped,weights};
}
