// Offline, aggregate-only replay. Never calls the wiki or writes player data.
import {createReadStream} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {EQLogParser,extractItemLinks} from '../app/parser.js';
import {logContributionObservation} from '../app/contribution-evidence.js';
import {collectDropObservation} from '../app/drop-observations.js';
import {createWikiResolver,normalizeWikiIdentity} from '../app/wiki-identity.js';
import {frameLogLines} from '../app/log-line-buffer.js';
import {classifyNpcEvidence} from '../app/generated-pets.js';

async function* auditLines(input,report){
    let state={partial:'',discarding:false};
    for await(const chunk of input){
        state=frameLogLines(chunk,state);
        report.oversizedLines+=state.dropped;report.lines+=state.dropped;
        for(const line of state.lines)yield line;
    }
    // Native and renderer owners wait for LF before emitting a record.
    report.pendingTailCharacters=state.partial.length;report.pendingTailDiscarded=state.discarding;
}

// Independent format inventory: a null event in a family is visible without
// retaining the line, names, paths or surrounding conversation in the report.
export function logFamily(text,character='') {
    text=String(text).trim().replace(/^--(.*?)--$/,'$1');
    if (/^(?:You|[\p{L}][\p{L}\p{N}'’ _-]{0,179}) (?:tells? .+?|says?(?: out of character)?|shouts?|auctions?),\s*'/iu.test(text)) return 'chat';
    if (/^You have entered an? area where\b/i.test(text)) return 'area-rule';
    if (/^You have entered /i.test(text)) return 'zone';
    if (/^\[\d+\s+[A-Z]{3}(?:\/[A-Z]{3})*\]/i.test(text)) return 'who';
    if (/^(?:Your location is\b|LOC\s*[:=]|Location\s*[:=]|You are at\b)/i.test(text)) return 'location';
    if (/\(Lvl:\s*\d+\)\s*$/i.test(text)) return 'consider';
    if (/^You have slain /i.test(text)) return 'own-kill';
    if (/^.+? has been slain by .+?!/i.test(text)) return 'nearby-kill';
    if (/^You (?:have )?(?:loot|looted|receive|received|acquire|acquired)\s+/i.test(text)) return 'own-loot';
    if (character && text.toLowerCase().startsWith(character.toLowerCase()+' ') && /^\S+ (?:has )?(?:looted|loots)\s+/i.test(text)) return 'named-own-loot';
    if (/^.+? (?:is|are) (?:burned|pierced|tormented) by YOUR /i.test(text)) return 'own-damage-shield';
    if (/^.+? (?:is|are) (?:burned|pierced|tormented) by .+?['’]s /i.test(text)) return 'named-damage-shield';
    if (/^You \w+ (?:on )?.+? for [\d,]+ points? of damage/i.test(text)) return 'own-melee';
    if (/^You hit .+? for [\d,]+ points? of [\w-]+ damage by /i.test(text)) return 'own-spell';
    if (/^.+? has taken [\d,]+ damage from your /i.test(text)) return 'own-dot';
    if (/^.+? ha(?:s|ve) taken [\d,]+ damage from .+? by /i.test(text)) return 'named-dot';
    if (/^(?:You have taken [\d,]+ damage from |.+? has taken [\d,]+ damage by )/i.test(text)) return 'anonymous-dot';
    if (/^.+? hits? .+? for [\d,]+ points? of [\w-]+ damage by /i.test(text)) return 'nearby-spell';
    if (/^You were hit by non-melee for /i.test(text)) return 'anonymous-incoming';
    if (/^.+? \w+ .+? for [\d,]+ points? of damage/i.test(text)) return 'nearby-melee';
    if (/^.+? healed .+? for [\d,]+/i.test(text)) return 'healing';
    if (/^You gain a rune for /i.test(text)) return 'rune-capacity';
    if (/^You have gained an ability point!/i.test(text)) return 'aa-earned';
    if (/^(?:You begin casting |.+? begins casting )/i.test(text)) return 'cast-start';
    if (/^You try to /i.test(text)) return 'own-melee-attempt';
    if (/^(?:You have gained a level!\s*)?(?:Welcome to|You (?:have )?reached)\s+level\s+\d+/i.test(text)) return 'level';
    return extractItemLinks(text).length ? 'encoded-item-link' : 'other';
}

const increment=(record,key)=>{record[key]=(record[key]||0)+1;};
export async function auditGameLog(logPath,{pack={},Parser=EQLogParser,knownNonNpcNames=[]}={}) {
    if(!Array.isArray(knownNonNpcNames)||knownNonNpcNames.length>200||knownNonNpcNames.some(name=>typeof name!=='string'||name.length>230||/[\u0000-\u001f]/.test(name)))throw Error('Invalid private identity annotations.');
    const nonNpcs=new Set(knownNonNpcNames.map(normalizeWikiIdentity).filter(Boolean));
    const parser=new Parser({getPack:()=>pack});parser.setCharacterFromFilename(logPath);
    const resolver=createWikiResolver(pack),families={},events={},lootSources={},observations={},relations={},dropRecords={},killExclusions={};
    const report={schemaVersion:1,mode:'offline-aggregate-only',timestampBasis:'Date.parse; zone-less game timestamps use the audit runtime timezone',admissionBasis:'evidence helpers at recorded time; not queue candidates, live freshness, absence proof or publication',catalogProvided:Object.keys(pack).length>0,userConfirmedNonNpcCount:nonNpcs.size,lines:0,blankLines:0,invalidTimestamps:0,backwardTimestamps:0,replacementCharacterLines:0,oversizedLines:0,pendingTailCharacters:0,pendingTailDiscarded:false,parserErrors:0,firstAt:null,lastAt:null,families,events,lootSources,contributionObservations:observations,contributionRelations:relations,dropRecords,killExclusions,considerLevelKills:0,chatNonItemEvents:0};
    let previousAt=null;
    const input=createReadStream(logPath,{encoding:'utf8'});
    try {
        for await (const raw of auditLines(input,report)) {
            report.lines++;
            if(!raw.trim()){report.blankLines++;continue;}
            const match=raw.match(/^\[([^\]]+)\][ \t]*(.*)$/s),at=match?Date.parse(match[1]):NaN;
            if(!Number.isFinite(at))report.invalidTimestamps++;
            else {if(previousAt!==null&&at<previousAt)report.backwardTimestamps++;previousAt=at;report.firstAt??=new Date(at).toISOString();report.lastAt=new Date(at).toISOString();}
            if(raw.includes('\ufffd'))report.replacementCharacterLines++;
            const family=logFamily(match?.[2]||raw,parser.character),row=families[family]??={lines:0,parsed:0,ignored:0,events:{}};row.lines++;
            let event;try{event=parser.parse(raw);}catch{report.parserErrors++;continue;}
            if(!event){row.ignored++;continue;}
            row.parsed++;increment(row.events,event.type);increment(events,event.type);
            if(family==='chat'&&event.type!=='item-links')report.chatNonItemEvents++;
            if(event.type==='loot')increment(lootSources,event.sourceEvidence?.kind||'unknown');
            if(event.type==='kill'&&event.considerLevel)report.considerLevelKills++;
            if(event.type==='kill'){
                const classification=classifyNpcEvidence(event.victim,resolver.resolve('npc',event.victim));
                if(event.victimIsPlayer)increment(killExclusions,'known-player');
                else if(nonNpcs.has(normalizeWikiIdentity(event.victim)))increment(killExclusions,'user-confirmed-non-npc');
                else if(!classification.eligible)increment(killExclusions,classification.reason);
            }
            // Simulate admission at each line's recorded time. This is not live
            // freshness, catalog absence proof, a queue plan or write authority.
            if(Number.isFinite(at)){
                const context={live:true,at,zone:parser.zone,logId:'offline-audit',cursor:report.lines,playerNames:[parser.character,...parser.knownPlayerNames,...nonNpcs],pack,resolver,instance:'unknown'};
                const inputs=event.type==='item-links'?event.items.map(item=>({...event,type:'item-link',item})): [event];
                for(const item of inputs){const record=logContributionObservation(item,context,{now:at});
                    if(record){increment(observations,record.input.event);for(const relation of record.relations||[])increment(relations,relation.type);}}
                if(collectDropObservation(event,context,{now:at}))increment(dropRecords,event.type);
            }
        }
    } finally {input.destroy();}
    report.totals={damage:parser.totalDamage,healing:parser.totalHealing,runeCapacity:parser.totalRuneCapacity,taken:parser.totalTaken,lootQuantity:parser.totalLoot,ownKills:parser.totalOwnKills,aaGained:parser.totalAaGained};
    return report;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const args=process.argv.slice(2),logPath=args.shift(),packPath=args[0]&&!args[0].startsWith('--')?args.shift():null;
    const validExtras=args.length===0||args.length===2&&args[0]==='--non-npcs'&&args[1];
    if(!logPath||!validExtras){console.error('Usage: node scripts/audit-game-log.mjs <private-log-path> [local-catalog-json] [--non-npcs <private-name-array-json>]');process.exitCode=1;}
    else try{const pack=packPath?JSON.parse(await readFile(packPath,'utf8')):{},knownNonNpcNames=args.length?JSON.parse(await readFile(args[1],'utf8')):[];console.log(JSON.stringify(await auditGameLog(logPath,{pack,knownNonNpcNames}),null,2));}
    catch{console.error('Offline audit failed; check local input access and catalog JSON. No log contents were printed.');process.exitCode=1;}
}
