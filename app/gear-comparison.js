import { CHARACTER_SLOTS, characterBaseItemName, characterItemStats } from './character-model.js';
import { scaledItemStats } from './item-scaling.js';
import { itemMatchesClasses } from './item-browse.js';

export const itemKey = name => characterBaseItemName(String(name || '')).trim().toLowerCase();
const finite = Number.isFinite;
const ratio = stats => stats.DMG > 0 && stats.DELAY > 0 ? stats.DMG / stats.DELAY : null;
const twoHand = item => (item?.displayLines || []).some(line => /^Skill:\s*(?:2H|Two.Hand|2.Hand)/i.test(line));
const special = item => (item?.displayLines || []).some(line => /^(?:Focus |Worn |Click |Proc )?Effect:|^Skill Mod/i.test(line))
    || (item?.details || []).some(row => /effect|skill mod/i.test(row.label));
const cost = new Set(['WT', 'DELAY']);
const weaponNumbers = new Set(['DELAY', 'DMG']);
const keyStats = ['Ratio','HP','AC','MP','HASTE','ATK','STA','STR','DEX','WIS','INT'];
const relevance = key => keyStats.includes(key) ? keyStats.indexOf(key) : key==='WT' ? 100 : 25;
const effectRisk = (item, amplified, stats) => special(item) || (amplified && Object.hasOwn(stats,'HASTE'));

// The character model owns recorded values and socket adjustments. The item
// browser slider only applies to the candidate. Never mutate the saved loadout.
export function equippedBaseline(snapshot, lookup) {
    const worn = new Map(), equipped = snapshot?.equipment || {};
    // If the export rejected a worn row the missing slot is ambiguous.
    const inventory=snapshot?.inventoryExport;
    const imported=Object.entries(equipped).filter(([slot])=>slot!=='charm').length;
    const knownEmpty=inventory?.importedAt && inventory.emptyEquipmentCount===23-imported;
    const candidates = new Map((snapshot?.candidates || []).map(card => [card.id,card]));
    for (const slot of CHARACTER_SLOTS) {
        const id = equipped[slot.id], card = candidates.get(id);
        if (!card) {
            if (!id && knownEmpty && !snapshot.pendingEquipment?.[slot.id] &&
                slot.id !== 'charm' && !slot.universal) {
                worn.set(slot.id,{empty:true,complete:true,stats:{}});
            }
            continue;
        }
        const catalog = lookup(characterBaseItemName(card.name));
        const result = characterItemStats(card);
        if(card.amplified && result.basis!=='observed-examine' && Object.hasOwn(result.stats,'HASTE'))result.stats.HASTE=null;
        const tier = result.basis==='observed-examine' && finite(card.observedTier) ? card.observedTier : card.tier;
        const uncertain = result.uncertainAll || !finite(tier) || !result.complete || effectRisk(catalog,card.amplified,result.stats)
            || special(card) || card.slotReadWarning || card.previewWarning;
        worn.set(slot.id,{...result,uncertain,card,tier,name:card.name,twoHand:twoHand(catalog)});
    }
    return worn;
}

function compareSlot(slot, items, preview, risk, complete, locked) {
    const keys = new Set([...Object.keys(preview), ...items.flatMap(w => Object.keys(w.stats))]);
    const main = items[0], primaryRatio=ratio(main.stats), newRatio=ratio(preview);
    const weapon = primaryRatio !== null && newRatio !== null;
    const dual = items.length>1 && items.some((w,i)=>i>0 && !w.empty && ratio(w.stats)!==null);
    const uncertain = risk || !complete || items.some(w=>w.uncertain) || dual ||
        (primaryRatio !== newRatio && !weapon && !main.empty);
    const rows = [];
    function push(key, before, after) {
        const change = finite(before) && finite(after) ? after-before : null;
        const direction = change===null ? 0 : Math.sign(change)*(cost.has(key)?-1:1);
        rows.push({key,before,after,change,direction});
    }
    if (weapon) push('Ratio',dual ? null : primaryRatio,newRatio);
    for (const key of keys) {
        const vals = items.map(w => Object.hasOwn(w.stats,key) ? w.stats[key] : w.complete ? 0 : null);
        let before = vals.every(finite) ? vals.reduce((sum,v)=>sum+v,0) : null;
        if (items.length>1 && (key==='HASTE'||weaponNumbers.has(key))) {
            before = key==='HASTE' && before!==null ? Math.max(...vals) : dual ? null : vals[0];
        }
        push(key,before,Object.hasOwn(preview,key) ? preview[key] : complete ? 0 : null);
    }
    rows.sort((a,b)=>Number(!a.direction)-Number(!b.direction) || relevance(a.key)-relevance(b.key));
    const relevant=rows.filter(r => r.key!=='WT' && !(weapon && weaponNumbers.has(r.key)));
    const gain = relevant.find(r=>r.direction>0), loss = relevant.find(r=>r.direction<0);
    const review = Boolean(uncertain || relevant.some(r=>r.change===null));
    const rank = locked ? -1 : gain && !loss && !review ? 3 : gain && loss ? 2 : gain ? 1 : 0;
    return {slot,items,rows,gain,loss,review,rank,locked,ratio:weapon && !dual ? newRatio : 0};
}

export function compareGear(item, baseline, {tier=0,amplified=false,classes=[],locks=[],slot=''}={}) {
    if (!baseline?.size || !classes.length || !itemMatchesClasses(item,classes) ||
        !item.classes?.length || !item.slots?.length) return [];
    const preview = scaledItemStats(item,tier,{amplified});
    const complete = item.contributionCard?.complete===true || item.statsComplete===true;
    const risk = effectRisk(item,tier===11 && amplified,preview);
    // The shared formula has yet to settle Amplification on Haste. Never
    // recommend a swap on the strength of that estimate alone.
    if(tier===11&&amplified&&Object.hasOwn(preview,'HASTE'))preview.HASTE=null;
    const result=[];
    for (const pos of CHARACTER_SLOTS) {
        if (pos.universal || pos.id==='ammo' || (slot && slot!==pos.kind) || !item.slots.includes(pos.kind)) continue;
        const pair = (pos.id==='primary' && twoHand(item)) || (pos.id==='secondary' && baseline.get('primary')?.twoHand);
        const ids = [pos.id,...pair ? [pos.id==='primary'?'secondary':'primary'] : []];
        const items = ids.map(id=>baseline.get(id));
        if (items.some(w=>!w)) continue;
        result.push(compareSlot(pos,items,preview,risk,complete,ids.some(id=>locks.includes(id))));
    }
    return result.sort((a,b)=>Number(a.locked)-Number(b.locked) || b.rank-a.rank ||
        (b.gain?.key===a.gain?.key ? (b.gain?.change||0)-(a.gain?.change||0) : 0));
}

export function signed(value,key) {
    if (!finite(value)) return '?';
    return (value>0?'+':value<0?'−':'')+Math.abs(value).toLocaleString('en-US',{maximumFractionDigits:key==='Ratio'?4:2});
}
export function highlights(best) {
    if (!best) return [];
    if (best.locked) return [{text:'Locked',kind:'neutral'}];
    const changes = [best.gain,best.loss].filter(Boolean).map(r=>({
        text:signed(r.change,r.key)+' '+r.key,kind:r.direction>0?'gain':'loss'
    }));
    if (best.review) changes.push({text:'Review',kind:'neutral'});
    return changes;
}
