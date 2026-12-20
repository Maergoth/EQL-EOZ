// Whole-wiki drop counts come from the installed, native-owned data pack.
// Renderer fields and an incomplete catalog cannot establish a Unique count.
import {createWikiResolver,normalizeWikiIdentity,wikiPageTitleKey} from './wiki-identity.js';
import {isOwnedPetName} from './generated-pets.js';

const isGroundSpawnLabel=value=>['ground spawn','ground spawns'].includes(normalizeWikiIdentity(value));

// The v2 index also covers titles with no item card. A folded display
// match must not substitute a different page's count for an exact key.
export function lootItemTitle(pack,title,resolved){
    const requested=wikiPageTitleKey(title);
    if(pack?.meta?.lootSourceCountsVersion===2&&Object.hasOwn(pack.lootSourceCounts||{},requested))return requested;
    return resolved.canonicalTitle||title;
}

export function classifyCachedLoot(pack,itemTitle,proposedNpcs=[],{resolver=createWikiResolver(pack||{})}={}){
    const item=resolver.resolve('item',itemTitle),npcs=new Map();
    const modern=pack?.meta?.lootSourceCountsVersion===2,hasCounts=[1,2].includes(pack?.meta?.lootSourceCountsVersion);
    const map=hasCounts&&pack?.lootSourceCounts&&typeof pack.lootSourceCounts==='object'?pack.lootSourceCounts:null;
    const canonicalItemTitle=lootItemTitle(pack,itemTitle,item);
    const key=wikiPageTitleKey(canonicalItemTitle);
    const mapKey=map&&(Object.hasOwn(map,canonicalItemTitle)?canonicalItemTitle:Object.keys(map).find(title=>wikiPageTitleKey(title)===key));
    const metadata=mapKey?map[mapKey]:null;
    const records=pack?.meta?.sample===true?[]:metadata?[metadata]:item.records||[];
    let ambiguous=item.membership==='ambiguous';
    let complete=modern&&resolver.complete&&!ambiguous&&records.length>0,declaredCount=null;
    const spellings=proposedNpcs.length?new Set():null;
    const remember=title=>{
        npcs.set(wikiPageTitleKey(title),title);
        spellings?.add(normalizeWikiIdentity(title));
    };
    const add=(raw,{canonical=false,proposed=false}={})=>{
        const name=String(typeof raw==='string'?raw:raw?.title||'').trim();if(!name||name.length>230||/[\[\]{}<>|#\r\n]/.test(name)||isOwnedPetName(name)||isGroundSpawnLabel(name)){complete=false;return;}
        // A public revision can confirm the exact title of an exported NPC
        // even when two distinct pages share a search spelling. Proposed
        // sources still go through the normal ambiguity and alias checks.
        const page=modern&&canonical&&pack.meta.wikiRelationshipCoverageVersion===1&&pack.wikiRelationshipCoverage?.[name];
        const exactPage=page?.schemaVersion===1&&page.kind==='npc'&&page.wikiTitle===name&&Number.isSafeInteger(page.revisionId)&&page.revisionId>0;
        if(exactPage&&!proposed){
            remember(name);
            return;
        }
        const found=resolver.resolve('npc',name);
        if(found.membership==='ambiguous'||(exactPage&&proposed&&wikiPageTitleKey(found.canonicalTitle)!==wikiPageTitleKey(name))){
            ambiguous=true;
            complete=false;
            return;
        }
        // Older packs could count this acquisition label as a monster. Removing
        // it corrects the lower bound but cannot establish a complete count.
        if(isGroundSpawnLabel(found.canonicalTitle)){complete=false;return;}
        // Explicit exporter names are already canonical. Older source rows can
        // prove a lower bound only when a rich NPC record establishes identity.
        if(!canonical&&!proposed&&(!found.canonicalTitle||!found.records.length)){complete=false;return;}
        const title=found.canonicalTitle||name;
        // A search spelling can resolve to a different page when only that
        // page has a rich card. Require an exact revision-backed proposal
        // before counting a second page with the same display spelling.
        if(proposed&&!exactPage&&!npcs.has(wikiPageTitleKey(title))&&
            (spellings?.has(normalizeWikiIdentity(name))||spellings?.has(normalizeWikiIdentity(title)))){
            ambiguous=true;
            complete=false;
            return;
        }
        remember(title);
    };
    for(const record of records){
        if(hasCounts&&Array.isArray(record.lootSourceNpcs)&&record.lootSourceNpcs.length<=100000&&Number.isSafeInteger(record.lootSourceCount)&&record.lootSourceCount>=0&&record.lootSourceCount<=100000){
            if(record.lootSourceCountComplete!==true||record.lootSourceCount!==record.lootSourceNpcs.length)complete=false;
            if(declaredCount!==null&&declaredCount!==record.lootSourceCount)complete=false;declaredCount=record.lootSourceCount;
            for(const name of record.lootSourceNpcs)add(name,{canonical:modern});
        }else{
            complete=false;
            for(const source of Array.isArray(record.dropSources)?record.dropSources:[])add(source.name||source.npc||source.title);
        }
    }
    if(declaredCount!==null&&declaredCount!==npcs.size)complete=false;
    const recordedCount=npcs.size;
    for(const npc of proposedNpcs)add(npc,{canonical:true,proposed:true});
    const count=npcs.size,kind=count>=6?'common':complete?'unique':null;
    const unresolved=ambiguous
        ?{ambiguous:true,reason:'Similar names make this drop ambiguous. Review the exact item and monster titles on the wiki before classifying it.'}
        :{reason:'The cached wiki source count cannot prove fewer than six monsters. Review the wiki source coverage or sync newer data before publishing new Unique loot.'};
    return {schemaVersion:1,itemTitle:canonicalItemTitle,global:true,complete,count,recordedCount,kind,source:'cached-wiki-dataset',datasetVersion:String(pack?.meta?.version||''),generatedAt:String(pack?.meta?.generatedAt||''),npcs:[...npcs.values()].sort((a,b)=>a.localeCompare(b)),...(kind?{}:unresolved)};
}

export function cachedLootKindLabel(pack,itemTitle,proposedNpcs=[],options={}){
    const proof=classifyCachedLoot(pack,itemTitle,proposedNpcs,options);
    if(proof.ambiguous)return {proof,label:'Similar names · review the exact item and monster titles'};
    return {proof,label:proof.kind?(proof.kind==='common'?'Common Loot':'Unique Loot')+' · '+(proof.complete?'':'at least ')+proof.count+' distinct monsters across the wiki':'Classification needs complete cached wiki data'};
}
