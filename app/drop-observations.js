import {createWikiResolver,normalizeWikiIdentity,dropItemIdentity} from './wiki-identity.js';
import {classifyNpcEvidence,isGeneratedPetName,isOwnedPetName} from './generated-pets.js';
import {viewerZoneName,sebilisZone} from './zone-identity.js';
import {isCoinLootName} from './loot-currency.js';

// Correlation only: no raw source path, player name, chat or screen data leaves
// this collector. Known/ignored/submitted wiki entities are intentionally kept.
const clean=(value,max=230)=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
function resolveReportedZone(resolver,zone){
    const exact=resolver.resolve('zone',zone);
    if(!zone||exact.membership==='ambiguous'||exact.records?.length)return exact;
    // Flat wiki titles can record redirect presence without a canonical target.
    const alternate=/^the /i.test(zone)?zone.replace(/^the /i,''):`The ${zone}`;
    const matched=resolver.resolve('zone',alternate);
    return matched.membership==='present'&&matched.records?.length?matched:exact;
}
export function dropObservationToken(value){
    let a=2166136261,b=3335557771,c=2246822519,d=3266489917;
    for(const char of String(value??'').slice(0,4096)){const x=char.charCodeAt(0);a=Math.imul(a^x,16777619);b=Math.imul(b^x,2246822519);c=Math.imul(c^x,3266489917);d=Math.imul(d^x,668265263);}
    return [a,b,c,d].map(value=>(value>>>0).toString(16).padStart(8,'0')).join('');
}
// Local only. A replay of the same selected log can recover its anchor.
// Before an anchor exists, isolate each app session instead of guessing.
export function dropObservationVisit(logId,sessionId,context){
    const anchor=context?.anchorAt>0?[context.anchorAt,context.visit]:[sessionId,context?.visit||0];
    return dropObservationToken(JSON.stringify([dropObservationToken(logId),context?.zone||'',...anchor]));
}
export function dropObservationCharacterName(context={}){
    if(context.includeCharacterName!==true||context.characterNameSupported!==true)return '';
    const name=context.configuredCharacter?.name,detected=context.detectedCharacter;
    if(typeof name!=='string'||!name.trim()||Array.from(name).length>120||/[\u0000-\u001f\u007f/\\]|[a-z]:|[\uD800-\uDFFF]/iu.test(name)||typeof detected!=='string')return '';
    const folded=value=>value.trim().normalize('NFKC').toLowerCase();
    return folded(name)===folded(detected)?name.trim():'';
}
export function collectDropObservation(event,context={}, {now=Date.now(),freshnessMs=10000}={}){
    if(context.live!==true||!['kill','loot'].includes(event?.type))return null;
    const at=Number.isFinite(context.at)?context.at:event.at;
    if(!Number.isFinite(at)||at<0||now-at>freshnessMs||at-now>2000)return null;
    const players=new Set((context.playerNames||[]).map(normalizeWikiIdentity));players.add('you');players.add('yourself');
    const resolver=context.resolver||createWikiResolver(context.pack||{});
    const reportedZone=clean(context.zone||event.zone),sebilis=sebilisZone(reportedZone);
    const zoneLabel=viewerZoneName(reportedZone);
    const zoneMatch=resolveReportedZone(resolver,zoneLabel);
    const zone=sebilis?sebilis.label:zoneMatch.records?.length&&zoneMatch.canonicalTitle?clean(zoneMatch.canonicalTitle):zoneLabel;
    const currency=event.type==='loot'&&(event.currency===true||isCoinLootName(event.item));
    const npcRaw=clean(event.type==='kill'?event.victim:event.source),observedItem=currency?'Coin':event.type==='loot'?clean(event.item):'';
    const {name:item,tier}=dropItemIdentity(observedItem);
    if(event.isPlayer===true||event.victimIsPlayer===true||event.targetType==='player'||event.isPet===true)return null;
    const known=resolver.resolve('npc',npcRaw),spellings=[npcRaw,known.canonicalTitle,...(known.candidates||[])].filter(Boolean);
    // Ambiguous names can remain editable drafts, but are not automatic
    // upload proof. Hold their NPC fact here before it can freeze a mixed batch.
    const sourceAllowed=!spellings.some(isOwnedPetName)&&(!spellings.some(isGeneratedPetName)||known.membership==='present'&&known.typed!==false);
    const npcEligible=npcRaw&&!players.has(normalizeWikiIdentity(npcRaw))&&sourceAllowed&&classifyNpcEvidence(npcRaw,known).eligible;
    if(event.type==='kill'&&!npcEligible)return null;
    let npc=npcEligible&&!/^unknown$/i.test(npcRaw)?npcRaw:'',sourceKind=event.type==='kill'?'kill-line':event.sourceEvidence?.kind;
    if(!['explicit-corpse','explicit-source','recent-kill','encounter-target'].includes(sourceKind)||!npc){if(event.type==='loot'){sourceKind='unknown';npc='';}}
    if(event.type==='loot'&&!item)return null;
    if(currency&&!npc)return null;
    const quantity=event.type==='kill'||currency?1:event.quantity??1;if(!Number.isInteger(quantity)||quantity<1||quantity>1000)return null;
    const sequence=Number.isSafeInteger(context.cursor)&&context.cursor>=0?context.cursor:Number.isSafeInteger(event.id)&&event.id>=0?event.id:null;
    // A source cursor identifies repeated delivery without merging two real
    // same-name kills in the same second. A live caller should always supply it.
    if(sequence===null)return null;
    const sourceToken=dropObservationToken(context.logId||'current-log'),sessionToken=dropObservationToken(context.sessionId||'current-session'),observedAt=new Date(at).toISOString();
    // Zone names and difficulty/visit numbers do not establish a raid source.
    // Keep the ID tied to the original event spelling, independent of the pooled item name.
    const result={id:'obs-'+dropObservationToken(JSON.stringify([sourceToken,sessionToken,at,sequence,event.type,npcRaw,observedItem,quantity])),kind:event.type,observedAt,zone,npc,item,quantity,instance:'unknown',sourceKind,sourceToken,sessionToken,sequence};
    if(context.logContext){
        result.visitId=dropObservationVisit(context.logId,context.sessionId,context.logContext);
        if(context.logContext.instance==='raid')result.instance='raid';
    }
    const server=clean(context.server,80);if(server)result.server=server;
    if(sebilis)result.zoneTitle=sebilis.title;
    else if(zoneMatch.membership==='present'&&zoneMatch.canonicalTitle)result.zoneTitle=clean(zoneMatch.canonicalTitle);
    for(const [kind,name,key]of [['npc',npc,'npcTitle'],['item',item,'itemTitle']]){
        if(currency&&kind==='item')continue;
        const resolved=resolver.resolve(kind,name);
        if(resolved.membership!=='present'||!resolved.canonicalTitle)continue;
        // Catalog redirects between these spellings have changed direction.
        // Keep the observed base authoritative until both identities are verified.
        if(kind==='item'&&/^mann?a robe$/i.test(name)&&normalizeWikiIdentity(resolved.canonicalTitle)!==normalizeWikiIdentity(name))continue;
        result[key]=clean(resolved.canonicalTitle);
    }
    if(tier!==null)result.tier=tier;
    const catalogVersion=clean(context.catalogVersion||context.pack?.meta?.manifestVersion||context.pack?.meta?.version,120);if(catalogVersion)result.catalogVersion=catalogVersion;
    const characterName=dropObservationCharacterName(context);if(characterName)result.characterName=characterName;
    return result;
}
