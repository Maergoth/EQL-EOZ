import {normalizeWikiIdentity,wikiPageTitleKey} from './wiki-identity.js';
import {isOwnedPetName} from './generated-pets.js';
import {resolveZoneRecord} from './zone-identity.js';

const list=value=>Array.isArray(value)?value:[];
const clean=value=>typeof value==='string'?value.trim():'';
const isRaid=entry=>entry.raidInstance===true||entry.instanceType==='raid'||entry.instance==='raid'||entry.raid===true;
const placeholder=/^(?:\?+|unknown|none|n\/?a|zone name|npc name|mob name|item removed from game|various(?: zones)?|unconfirmed:?|which (?:other )?mobs\?|n o t +c l a s s i c|loot list incomplete|sold to vendor\b.*|located in the following locations:?)$/i;

// Some older item pages only describe acquisition in Notes. Keep the actual
// sentence and its item link. Ingredient use, lore and quest context alone
// do not establish a reward, recipe, or where to look for the item.
function sourceNote(notes){
    const text=clean(notes).slice(0,1600).replace(/\{\{\s*Item Lore(?: Missing)?\s*(?:\|[^{}]*)?\}\}/gi,'').replace(/'{2,3}/g,'');
    for(const part of text.split(/(?<=[.!?])\s+/)){
        const name=part.trim();
        if(name.length>170||/[{}<>[\]?]|https?:|\b(?:not|maybe|unknown|unconfirmed|possibly|rumor)\b/i.test(name))continue;
        const statement=name.replace(/^(?:This(?: item)? is |A )/i,'');
        if(/^(?:(?:a |pre-upgrade PoS |very rare )?quest reward|reward (?:from|for) .*quest)\b/i.test(statement))return {kind:'quest',name};
        if(/^(?:crafted (?:by|with|using)|made (?:with|using))\s/i.test(statement))return {kind:'craft',name};
        if(/^(?:sold by|purchased (?:from|at)|bought (?:from|at))\s/i.test(statement))return {kind:'vendor',name};
        if(/^(?:summoned by|given by|received from|obtained (?:from|by|during)|dropped by|drops from)\s/i.test(statement))return {kind:'other',name};
    }
}

// The catalog may contain tens of thousands of reports. Build a reverse
// lookup only on demand, and only for items without documented sources.
function reportIndex(pack){
    const wanted=new Set(),reports=new Map();
    for(const item of list(pack.items)){
        if(!item||list(item.dropSources).length||list(item.acquisitionSources).some(s=>s?.kind!=='related'))continue;
        wanted.add(item.wikiTitle||item.name);
    }
    for(const [name,groups] of Object.entries(pack.observedDrops||{})){
        for(const group of list(groups)){
            if(!clean(group?.zone)||placeholder.test(group.zone))continue;
            for(const row of list(group.items)){
                if(!row?.item||(wanted.size&&!wanted.has(row.item))||!Number.isSafeInteger(row.reports)||row.reports<1)continue;
                if(!reports.has(row.item))reports.set(row.item,[]);
                reports.get(row.item).push({kind:'reported',name,zone:group.zone,instance:group.instance,reports:row.reports});
            }
        }
    }
    return reports;
}

// Instantiate once per catalog snapshot. Each result is ready for display
// as plain text. The caller owns rendering and wiki URL construction.
export function createUpgradeSources(pack={}){
    const items=new WeakMap(),zones=new Map(),npcs=new Map();
    let reports;
    const zoneFor=value=>{
        const label=clean(value);
        if(!zones.has(label)){
            const record=resolveZoneRecord(list(pack.zones),label,{allowPartial:false});
            zones.set(label,{zone:record?.name||label,zoneTitle:record?.wikiTitle||record?.name||label});
        }
        return zones.get(label);
    };
    for(const npc of list(pack.npcs)){
        if(!npc?.name)continue;
        for(const alias of new Set([npc.name,npc.wikiTitle,...list(npc.aliases)])){
            if(!alias)continue;
            const key=normalizeWikiIdentity(alias);
            if(!npcs.has(key))npcs.set(key,[]);
            npcs.get(key).push(npc);
        }
    }
    function npcTitle(source,name,zone,raid){
        const title=clean(source.wikiTitle)||clean(list(source.lootSources).find(p=>p?.field==='known_loot')?.wikiTitle);
        if(title)return title;
        const possible=npcs.get(normalizeWikiIdentity(name))||[];
        const exact=possible.filter(n=>zone&&zoneFor(n.zone).zone===zone&&isRaid(n)===raid);
        const matches=new Set((exact.length?exact:possible).map(n=>n.wikiTitle||n.name));
        return matches.size===1?[...matches][0]:'';
    }
    return function sourcesFor(item){
        if(!item?.name)return [];
        if(items.has(item))return items.get(item);
        const title=item.wikiTitle||item.name,unique=new Map();
        function add(source,kind){
            if(!source||!kind)return;
            const name=clean(source.name)||clean(source.wikiTitle);
            if(!name||placeholder.test(name))return;
            const {zone,zoneTitle}=zoneFor(placeholder.test(clean(source.zone))?'':source.zone);
            const raid=isRaid(source),monster=kind==='drop'||kind==='reported';
            if(monster&&isOwnedPetName(name))return;
            const target=monster?npcTitle(source,name,zone,raid):clean(source.wikiTitle);
            if(monster&&!target){
                if(/\?|^note -|^(?:no longer drops|not confirmed|this item|sought after|serves as|quite rare|all .*suspected)\b/i.test(name))return;
                if(/^(?:a )?ground spawn\b/i.test(name))kind='other';
            }
            // Legacy drop lists can also contain broad labels or prose.
            // Do not invent an NPC page when the catalog has no such record.
            const wikiTitle=target||title;
            const instance=raid?'raid':kind==='reported'&&source.instance!=='normal'?'unknown':'normal';
            const id=JSON.stringify([kind,zoneTitle,instance,target&&target!==title?wikiPageTitleKey(target):normalizeWikiIdentity(name)]);
            const row={kind,name,zone,zoneTitle,raid,instance,wikiTitle};
            if(kind==='reported')row.reports=(unique.get(id)?.reports||0)+source.reports;
            if(!unique.has(id)||kind==='reported')unique.set(id,row);
        }
        for(const source of list(item.dropSources))add(source,'drop');
        const documented=list(item.acquisitionSources);
        for(const source of documented){
            if(['quest','craft','vendor','drop','other'].includes(source?.kind))add(source,source.kind);
        }
        if(!unique.size){
            const note=sourceNote(item.notes);
            if(note)add(note,note.kind);
            reports??=reportIndex(pack);
            for(const source of reports.get(title)||[])add(source,'reported');
        }
        // A quest might consume this item. Keep references after any actual
        // acquisition sources and avoid listing the same quest twice.
        for(const source of documented){
            if(source?.kind==='related'&&!documented.some(s=>s?.kind==='quest'&&s.wikiTitle===source.wikiTitle))add(source,'related');
        }
        if(!unique.size&&item.contributionCard?.questContext===true)add({name:'Related quests'},'related');
        const rows=[...unique.values()];
        items.set(item,rows);
        return rows;
    };
}
