import { findPotentialMatches } from './contribution-model.js';
import { CONTRIBUTION_QUEUE_KEY, CONTRIBUTION_QUEUE_BYTES, CONTRIBUTION_AUTOMATIC_QUEUE_BYTES, CONTRIBUTION_QUEUE_DRAFTS, CONTRIBUTION_AUTOMATIC_DRAFTS, CONTRIBUTION_ARCHIVE_DRAFTS, contributionSourceToken, contributionLogLine, logContributionObservation, skipContributionItem } from './contribution-evidence.js';
import { createWikiResolver, normalizeWikiIdentity as contributionNameKey, itemBaseIdentity as itemIdentity, itemExaltationBaseIdentity, wikiIdentityKey, wikiEntityKind } from './wiki-identity.js';
import { contributionReasons } from './contribution-reasons.js';
import { classifyNpcEvidence } from './generated-pets.js';
import { collectTierZeroEvidence, tierZeroVerificationPreview, confirmTierZeroVerification } from './contribution-tier-zero.js';
import { automaticSourceReceiptKey, automaticSourceDraftComplete } from './automatic-source-results.js';
import { canonicalChatItemMatch, coveredTradeChatCaption, rankedChatItemMentions } from './chat-item-mentions.js';
import { isCoinLootName } from './loot-currency.js';
import { contributionEraForCandidate } from './contribution-era.js';

const KEY=CONTRIBUTION_QUEUE_KEY;
const clean=(value,max=240)=>String(value??'').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,' ').trim().slice(0,max);
const candidateKey=(kind,name,zone='')=>`${kind}|${contributionNameKey(kind==='item'?itemIdentity(name).name:name)}|${kind==='item'?'':contributionNameKey(zone)}`;
export function createContributionQueue({storage=globalThis.localStorage,getPack=()=>({}),isIgnored=()=>false,isDraftInUse=()=>false,onWarning=()=>{},now=Date.now,autoReconcile=true}={}){
    let candidates=[],archive=[],automaticSourceReceipts=[],automaticSourceDecisions=[],sequence=0,cursor=0,replayCursor=0,catalogCache=null,lastReconciled=null,lastLog=null,armed=null,readBlocked=false,migrated=false;const ignored=new Set(),seenLogIds=new Set(),registry=new Map();
    let automaticPause=null,saveWarning='',unsavedChanges=false,manualCapacityWarning=false,workRevision=0,processedRevision=-1,processedCatalog=null;
    let evictedDiscoveries=0;
    const visitChoices=new Map();
    const encode=value=>new TextEncoder().encode(value).length;
    const serialized=(overrides={})=>JSON.stringify({schemaVersion:1,sequence,cursor,replayCursor,candidates,archive,automaticSourceReceipts,automaticSourceDecisions,registry:[...registry.values()].slice(-2000),ignored:[...ignored].slice(-2000),seenLogIds:[...seenLogIds].slice(-2000),...overrides});
    function prepareSave(overrides){
        const text=serialized(overrides);
        return {text,bytes:encode(text)};
    }
    function warnSave(reason,message){if(saveWarning!==reason){saveWarning=reason;onWarning(message);}}
    function storageStatus({includeBytes=true}={}){
        const recheckBytes=automaticPause&&automaticPause.reason!=='drafts'&&workRevision!==automaticPause.revision;
        const bytes=includeBytes||recheckBytes?encode(serialized()):null;
        const backend=storage?.status?.(KEY);
        if(candidates.length<CONTRIBUTION_QUEUE_DRAFTS)manualCapacityWarning=false;
        if(automaticPause&&(automaticPause.reason==='drafts'?candidates.length<CONTRIBUTION_AUTOMATIC_DRAFTS:workRevision!==automaticPause.revision&&bytes<automaticPause.bytes&&candidates.length<=automaticPause.active))automaticPause=null;
        const backendPause=saveWarning.startsWith('automatic-')?saveWarning.slice('automatic-'.length):null;
        const reason=backendPause||automaticPause?.reason||null;
        return {bytes,limitBytes:CONTRIBUTION_QUEUE_BYTES,automaticLimitBytes:CONTRIBUTION_AUTOMATIC_QUEUE_BYTES,active:candidates.length,automaticDraftLimit:CONTRIBUTION_AUTOMATIC_DRAFTS,paused:Boolean(reason),reason,evictedDiscoveries,completedHistory:archive.filter(candidate=>candidate.status==='submitted').length,saving:backend?.pending===true,unsaved:unsavedChanges||readBlocked||backend?.failed===true||backend?.blocked===true};
    }
    function pauseAutomatic(reason){
        const status=storageStatus();
        if(automaticPause?.reason!==reason){
            const message=reason==='sources'?'This item already has 100 drop source suggestions. To add another source, open the item in Contribute and choose Add source.':'Eye of Zomm is holding new discoveries because saved drafts are taking up the available space. Open Contribute and choose Process queue. If you still need room, clear completed local copies or dismiss a draft you do not need.';
            onWarning(message);
        }
        automaticPause={reason,bytes:status.bytes,active:candidates.length,revision:workRevision};return null;
    }
    function processForCapacity(){
        const current=resolver();
        if(processedRevision!==workRevision||processedCatalog!==current){
            const result=reconcile({apply:true,includeCompleted:true,trimHistory:true,retireSources:true});processedRevision=workRevision;processedCatalog=current;
            return result.changed;
        }
        return false;
    }
    const pack=()=>{try{return getPack()||{};}catch{return {};}};
    const entityIgnored=(kind,name)=>['npc','item'].includes(wikiEntityKind(kind))&&isIgnored({kind:wikiEntityKind(kind),name})===true;
    const datasetVersion=()=>String(pack().meta?.version||pack().meta?.manifestVersion||'');
    const sourceDecisionKeys=()=>[...new Set([...automaticSourceReceipts,...automaticSourceDecisions.filter(entry=>String(entry.datasetVersion||'')===datasetVersion()).map(entry=>entry.key)])];
    function resolver(){const current=pack(),version=current.meta?.manifestVersion||current.meta?.version||'',entities=current.wikiEntities,complete=`${current.meta?.wikiEntitiesComplete===true}:${current.meta?.sample===true}`;if(catalogCache?.pack!==current||catalogCache.entities!==entities||catalogCache.version!==version||catalogCache.complete!==complete||catalogCache.items!==current.items||catalogCache.npcs!==current.npcs||catalogCache.zones!==current.zones)catalogCache={pack:current,entities,version,complete,items:current.items,npcs:current.npcs,zones:current.zones,resolver:createWikiResolver(current)};return catalogCache.resolver;}
    const canonicalKey=(kind,name,zone='')=>{const resolved=resolver().resolve(kind,name);return candidateKey(kind,resolved.canonicalTitle||name,zone);};
    const spawnEligible=candidate=>candidate?.kind==='npc'&&[candidate.name,candidate.title||candidate.name].every(name=>classifyNpcEvidence(name,resolver().resolve('npc',name)).eligible);
    function unfamiliarArchive(candidate){
        // The old loader did not inspect optional fields on archived drafts.
        // Preserve unexpected shapes without restoring or retiring the record.
        if(candidate.title!=null&&typeof candidate.title!=='string')return true;
        if(candidate.fields!=null&&(typeof candidate.fields!=='object'||Array.isArray(candidate.fields)))return true;
        return ['sources','relations','evidence'].some(field=>{
            const entries=candidate[field];
            return entries!=null&&(!Array.isArray(entries)||entries.some(entry=>!entry||typeof entry!=='object'||Array.isArray(entry)));
        });
    }
    const protectedDraft=candidate=>Boolean(
        candidate.planId||candidate.baseRecovery||candidate.baseVerification||candidate.attachment||candidate.manual===true||
        candidate.userEvidence||Array.isArray(candidate.evidence)&&candidate.evidence.some(entry=>['ocr','manual','screen-read'].includes(entry?.kind))||
        candidate.spawnRequest?.status==='captured'||candidate.matchesReviewed===true||candidate.reviewed===true||
        candidate.submittedAt||!['needs-review',''].includes(candidate.status||'')||candidate.playerText||
        candidate.title&&contributionNameKey(candidate.title)!==contributionNameKey(candidate.name)||
        Object.values(candidate.fields||{}).some(field=>field?.confirmed===true||field?.edited===true)||
        [...(candidate.sources||[]),...(candidate.relations||[])].some(relation=>relation?.confirmed===true||relation?.edited===true||relation?.type==='spawn-location')
    );
    function canReplaceDiscovery(candidate){
        return !protectedDraft(candidate)&&!candidate.spawnRequest&&!candidate.tierZeroEvidence?.length&&
            armed?.candidateId!==candidate.id&&!isDraftInUse(candidate.id)&&
            candidate.evidence?.length>0&&candidate.evidence.every(entry=>entry?.kind==='game-log');
    }
    // A covered observation is neither a publication nor a permanent Ignore.
    // Match only the checked relationship, including its instance. The monster
    // and zone cards can describe the very same population observation.
    function observationKeys(candidate,checked=false){
        if(candidate.reasons?.length!==1)return [];
        const [reason]=candidate.reasons;
        if(reason==='missing-page'||reason==='catalog-unknown')return [JSON.stringify(['page',candidate.kind,contributionNameKey(candidate.name)])];
        const source=reason==='missing-source'&&candidate.kind==='item';
        if(!source&&reason!=='missing-population')return [];
        const type=source?'drop-source':candidate.kind==='zone'?'zone-population':'mob-zone';
        const keys=[];
        for(const fact of candidate.relations||[]){
            if(fact.type!==type||!fact.name||!fact.zone||source&&fact.evidence!=='explicit-corpse')continue;
            const prefix=[reason,source?contributionNameKey(candidate.name):'',contributionNameKey(fact.name),contributionNameKey(fact.zone)];
            const scoped=['normal','raid'].includes(fact.instance),scope=scoped?fact.instance:candidate.instance;
            const visit=fact.visitId||fact.evidenceIds?.[0];
            if(['normal','raid'].includes(scope))keys.push(JSON.stringify([...prefix,scope]));
            else if(!visit)return [];
            // A review choice covers this visit's other card, never a fresh
            // unclassified visit or an explicit choice of the opposite scope.
            if(!scoped&&visit&&(checked||scope==='unknown'))keys.push(JSON.stringify([...prefix,'visit',visit]));
        }
        return keys;
    }
    function coveredBy(candidate,keys){
        if(!keys.size)return false;
        const needed=observationKeys(candidate);
        return needed.length>0&&needed.every(key=>keys.has(key));
    }
    let coverageCache=null;
    function alreadyCovered(candidate){
        const version=datasetVersion();
        if(coverageCache?.archive!==archive||coverageCache.version!==version){
            const keys=new Set();
            for(const entry of archive){
                if(entry.archive?.reason!=='wiki-covered'||entry.archive.datasetVersion!==version||unfamiliarArchive(entry))continue;
                for(const key of observationKeys(entry,true))keys.add(key);
            }
            coverageCache={archive,version,keys};
        }
        return coveredBy(candidate,coverageCache.keys);
    }
    function retireCovered(checked){
        const current=candidates.find(candidate=>candidate.id===checked.id);
        // The live verifier only sees the last 20 relations. A late answer
        // must not retire new facts, an untouched prefix or a player's edits.
        if(readBlocked||!current||current.relations.length>20||protectedDraft(current)||isDraftInUse(current.id)||
            JSON.stringify(current)!==JSON.stringify(checked))return false;
        const keys=new Set(observationKeys(current,true));
        const done=new Set(candidates.filter(candidate=>candidate===current||
            !protectedDraft(candidate)&&!isDraftInUse(candidate.id)&&coveredBy(candidate,keys)));
        if(archive.length+done.size>CONTRIBUTION_ARCHIVE_DRAFTS)return false;
        const previous=archive,at=new Date(now()).toISOString();
        archive=archive.concat([...done].map(candidate=>({...candidate,
            archive:{version:1,reason:candidate===current?'wiki-covered':'known-complete',at,datasetVersion:datasetVersion()}})));
        trimAutomaticHistory();
        const active=candidates.filter(candidate=>!done.has(candidate));
        if(!save(true,prepareSave({candidates:active}))){archive=previous;return false;}
        candidates=active;workRevision++;
        if(armed&&[...done].some(candidate=>candidate.id===armed.candidateId))armed=null;
        return true;
    }
    function fitDiscoveryProposal(proposal,bytes,byteLimit,draftLimit,keepId){
        const removed=new Set();
        // Candidates are ordered by admission. Only untouched log discoveries
        // can make room, and the replacement and removals are saved together.
        for(const candidate of proposal.candidates){
            if(proposal.candidates.length-removed.size<=draftLimit&&bytes<=byteLimit)break;
            if(candidate.id===keepId||!canReplaceDiscovery(candidate))continue;
            removed.add(candidate);
            bytes-=encode(JSON.stringify(candidate))+1;
        }
        if(proposal.candidates.length-removed.size>draftLimit||bytes>byteLimit)return null;
        return removed;
    }
    function coveredChatCaption(candidate){
        // Recheck only untouched, chat-only legacy suggestions. A known name
        // inside a real encoded unknown item, loot, OCR or reviewed work does
        // not establish that the longer name was a parser error.
        if(candidate.kind!=='item'||protectedDraft(candidate)||(candidate.sources||[]).length||(candidate.relations||[]).length||Object.keys(candidate.fields||{}).some(key=>!['name','tier'].includes(key)))return null;
        const evidence=(candidate.evidence||[]).filter(entry=>entry.kind!=='draft-migration');
        if(!evidence.length||evidence.some(entry=>entry.kind!=='game-log'||entry.event&&entry.event!=='item-link'))return null;
        const current=pack(),match=canonicalChatItemMatch(candidate.name,current);
        if(match.exact||match.state==='matched'&&contributionNameKey(match.name)===contributionNameKey(candidate.name))return null;
        let single=match.state==='matched',trade=true;
        for(const entry of evidence){
            const text=entry.logLine||entry.text||'';
            // Old journals replaced native delimiters with spaces. A retained
            // hex body is enough to preserve that uncertain evidence intact.
            if(/[\x12]|\\a(?:ITEM|PC)\b|[a-f0-9]{56}/i.test(text)||!contributionNameKey(text).includes(contributionNameKey(candidate.name)))return null;
            const body=text.replace(/^\[[^\]]+\]\s*/,''),names=single?rankedChatItemMentions(body,current):[];
            single=single&&names.length===1&&contributionNameKey(itemIdentity(names[0]).name)===contributionNameKey(match.name);
            trade=trade&&Boolean(coveredTradeChatCaption(candidate.name,text,current));
        }
        return single?{title:match.name,reason:'chat-caption-covered'}:trade?{title:null,reason:'chat-trade-caption-covered'}:null;
    }
    // Old clients interpreted a mixed coin payout as an item stack and
    // sometimes copied its name into NPC/zone suggestions. Keep a recoverable
    // archive, and never rewrite authored or confirmed work.
    function coinFacts(candidate){
        if(protectedDraft(candidate))return null;
        const evidence=candidate.evidence||[],known=candidate.fields.knownLoot?.value;
        const logLoot=entry=>entry?.kind==='game-log'&&(entry.event==='loot'||/^Log loot:/i.test(entry.text||''));
        if(candidate.kind==='item')return isCoinLootName(candidate.name)&&evidence.length&&evidence.every(logLoot)?{archive:true}:null;
        if(!Array.isArray(known)||!known.some(isCoinLootName))return null;
        const names=known.filter(name=>!isCoinLootName(name));
        const coinEntries=evidence.filter(entry=>logLoot(entry)&&isCoinLootName(clean(entry.text,6000).match(/^Log loot: (.+?)(?: in .*)?(?:\n|$)/i)?.[1]));
        const ids=new Set(coinEntries.map(entry=>entry.id).filter(Boolean));
        const fields={...candidate.fields};
        if(names.length)fields.knownLoot={...fields.knownLoot,value:names};
        else delete fields.knownLoot;
        const relations=candidate.relations.filter(fact=>{
            if(fact.type==='zone-loot'&&isCoinLootName(fact.name)||fact.type==='drop-source'&&isCoinLootName(fact.item))return false;
            return !fact.evidenceIds?.length||!fact.evidenceIds.every(id=>ids.has(id));
        });
        if(!names.length&&evidence.length&&coinEntries.length===evidence.length&&!relations.length&&Object.keys(fields).every(key=>key==='knownNPCs'))return {archive:true};
        return {fields,relations,evidence:evidence.filter(entry=>!coinEntries.includes(entry))};
    }
    const passivePopulation=relation=>['mob-zone','zone-population'].includes(relation?.type)&&relation.evidence==='consider';
    function passiveFacts(candidate){
        const relations=candidate.relations||[],evidence=candidate.evidence||[];
        if(protectedDraft(candidate)||!relations.some(passivePopulation)||evidence.some(entry=>entry.kind!=='game-log'))return null;
        if(candidate.kind==='npc'&&!(candidate.sources||[]).length&&relations.every(passivePopulation)&&evidence.every(entry=>entry.event==='consider'||!entry.event&&/^Log consider:/i.test(entry.text||''))&&Object.keys(candidate.fields||{}).every(key=>['name','level'].includes(key)))return {archive:true};
        if(candidate.kind!=='zone')return null;
        const retained=relations.filter(relation=>!passivePopulation(relation));
        const removedNames=new Set(relations.filter(passivePopulation).map(relation=>contributionNameKey(relation.name)).filter(name=>!retained.some(relation=>['mob-zone','zone-population'].includes(relation.type)&&contributionNameKey(relation.name)===name)));
        const fields=structuredClone(candidate.fields||{}),population=fields.knownNPCs;
        if(Array.isArray(population?.value)){
            population.value=population.value.filter(name=>!removedNames.has(contributionNameKey(name)));
            if(!population.value.length)delete fields.knownNPCs;
        }
        return {archive:false,relations:retained,fields};
    }
    const fieldValue=value=>Array.isArray(value)?value.slice(0,200).map(item=>typeof item==='string'?clean(item,512):typeof item==='number'&&Number.isFinite(item)?item:typeof item==='boolean'?item:null).filter(item=>item!==null):typeof value==='string'?clean(value,16000):typeof value==='number'&&Number.isFinite(value)||typeof value==='boolean'||value===null?value:null;
    const validField=key=>/^[A-Za-z][A-Za-z0-9_]{0,50}$/.test(key)&&!['constructor','prototype','__proto__'].includes(key);
    function attachmentValue(value){if(value===null)return null;const thumbnail=typeof value?.thumbnail==='string'&&/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]*={0,2}$/.test(value.thumbnail)&&value.thumbnail.length<=200000?value.thumbnail:null;if(!value||typeof value.attachmentId!=='string'||!value.attachmentId.trim()||value.attachmentId.length>240||!Number.isSafeInteger(value.width)||!Number.isSafeInteger(value.height)||value.width<1||value.height<1||value.width*value.height>16777216||!Number.isSafeInteger(value.bytes)||value.bytes<1||value.bytes>16*1024*1024)throw Error('Review a bounded screenshot attachment.');return {attachmentId:clean(value.attachmentId),thumbnail,width:value.width,height:value.height,bytes:value.bytes,caption:clean(value.caption,1000),license:clean(value.license,200)};}
    try{const raw=storage?.getItem(KEY);if(raw){
        if(typeof raw!=='string'||new TextEncoder().encode(raw).length>CONTRIBUTION_QUEUE_BYTES)throw Error('Queue too large');
        const saved=JSON.parse(raw);if(saved.schemaVersion!==1||!Array.isArray(saved.candidates)||saved.candidates.length>CONTRIBUTION_QUEUE_DRAFTS||saved.candidates.some(c=>!c||!['item','npc','zone'].includes(c.kind)||typeof c.id!=='string'||typeof c.name!=='string'))throw Error('Unsupported queue');
        candidates=saved.candidates.map(candidate=>{
            const key=canonicalKey(candidate.kind,candidate.name,candidate.zone),aliases=[...(candidate.aliasKeys||[]),...(candidate.key&&candidate.key!==key?[candidate.key]:[])];
            const loaded={...candidate,key,aliasKeys:[...new Set(aliases)].slice(-8),fields:candidate.fields&&typeof candidate.fields==='object'?candidate.fields:{},sources:Array.isArray(candidate.sources)?candidate.sources:[],relations:Array.isArray(candidate.relations)?candidate.relations.slice(-100):[],evidence:Array.isArray(candidate.evidence)?candidate.evidence:[]};
            const identity=itemIdentity(candidate.name),reviewed=Boolean(candidate.planId||candidate.baseRecovery||candidate.matchesReviewed===true||candidate.reviewed===true||candidate.submittedAt||Object.values(loaded.fields).some(field=>field?.confirmed===true||field?.edited===true)||[...loaded.sources,...loaded.relations].some(relation=>relation?.confirmed===true));
            if(candidate.kind==='item'&&identity.tier!==null&&candidate.title===candidate.name&&(!candidate.status||candidate.status==='needs-review')&&!reviewed){
                loaded.name=identity.name;loaded.title=identity.name;
                if(!Object.hasOwn(loaded.fields,'tier'))loaded.fields={...loaded.fields,tier:{value:identity.tier,confirmed:false}};
                const id=`draft-name-migration-${contributionSourceToken(candidate.name)}`;
                if(!loaded.evidence.some(entry=>entry.id===id))loaded.evidence=[...loaded.evidence,{id,at:new Date(now()).toISOString(),kind:'draft-migration',text:`Original unreviewed draft name: ${candidate.name}\nControlled base title: ${identity.name}\nObserved tier decoration: +${identity.tier}`,confidence:0}].slice(-6);
                migrated=true;
            }
            return loaded;
        });sequence=Number(saved.sequence)||0;cursor=Number(saved.cursor)||0;
        if(Number.isSafeInteger(saved.replayCursor)&&saved.replayCursor>=0)replayCursor=saved.replayCursor;
        if(saved.archive!==undefined&&(!Array.isArray(saved.archive)||saved.archive.length>CONTRIBUTION_ARCHIVE_DRAFTS))throw Error('Unsupported archive');
        if((saved.archive||[]).some(candidate=>!candidate||!['item','npc','zone'].includes(candidate.kind)||typeof candidate.id!=='string'||typeof candidate.name!=='string'))throw Error('Unsupported archived candidate');
        archive=saved.archive||[];
        const validRelationKey=key=>{
            if(typeof key!=='string'||key.length>1000)return false;
            try{const values=JSON.parse(key);return Array.isArray(values)&&values.length===4&&values.slice(0,3).every(value=>typeof value==='string'&&value.length>0&&value.length<=240)&&['normal','raid'].includes(values[3]);}catch{return false;}
        };
        automaticSourceReceipts=(Array.isArray(saved.automaticSourceReceipts)?saved.automaticSourceReceipts:[]).slice(-500).filter(validRelationKey);
        automaticSourceDecisions=(Array.isArray(saved.automaticSourceDecisions)?saved.automaticSourceDecisions:[]).slice(-500).filter(entry=>validRelationKey(entry?.key)&&['covered','routine'].includes(entry.decision));
        for(const key of (Array.isArray(saved.ignored)?saved.ignored:[]).slice(-2000))if(typeof key==='string'&&key.length<800)ignored.add(key);
        for(const id of (Array.isArray(saved.seenLogIds)?saved.seenLogIds:[]).slice(-2000))if(typeof id==='string'&&id.length<=240)seenLogIds.add(id);
        for(const entry of (Array.isArray(saved.registry)?saved.registry:[]).slice(-2000))if(entry&&typeof entry.key==='string'&&entry.key.length<800&&['queued','submitted','partial','ignored','notified'].includes(entry.state))registry.set(entry.key,entry);
    }}catch{readBlocked=true;onWarning('The saved contribution queue could not be read and was preserved. Recover it before saving new drafts.');}
    function save(automatic=false,prepared){
        if(readBlocked)return false;
        try{
            const {text,bytes}=prepared??prepareSave();
            if(bytes>CONTRIBUTION_QUEUE_BYTES){if(!automatic)unsavedChanges=true;warnSave('size','Recent contribution changes exceed the 10 MB local save limit and have not been saved. Keep Eye of Zomm open. Process the queue or remove an unwanted screenshot in Contribute, then retry.');return false;}
            // Passing null explicitly selects the existing in-memory mode.
            // The desktop adapter must confirm that it accepted the save.
            if(storage!==null){
                if(typeof storage?.setItem!=='function')throw Error('Storage unavailable');
                storage.setItem(KEY,text);
            }
            saveWarning='';unsavedChanges=false;return true;
        }catch(error){
            const quota=error?.name==='QuotaExceededError';
            if(!automatic)unsavedChanges=true;
            const reason=quota?'quota':'storage';
            const message=automatic?(quota?'Automatic discoveries are paused because browser storage is full. Previously saved drafts are kept. Free storage, then process the queue in Contribute to retry.':'Automatic discoveries are paused because local storage is unavailable. Previously saved drafts are kept. Retry Process queue in Contribute after storage is available.'):(quota?'Recent contribution changes could not be saved because browser storage is full. Keep Eye of Zomm open and free storage before retrying.':'Recent contribution changes could not be written to local storage. Keep Eye of Zomm open and retry after storage is available.');
            warnSave((automatic?'automatic-':'')+reason,message);return false;
        }
    }
    function rememberState(kind,name,state,purpose='missing-page',zone='',target=registry){const resolved=resolver().resolve(kind,name),key=`${wikiIdentityKey(kind,resolved.canonicalTitle||name)}|${purpose}|${purpose==='spawn-location'?contributionNameKey(zone):''}`,prior=target.get(key);if(prior?.state==='submitted'&&['queued','partial'].includes(state))return;target.delete(key);target.set(key,{key,state,at:new Date(now()).toISOString()});while(target.size>2000)target.delete(target.keys().next().value);}
    function suppression(rawKind,name,{zone='',purpose='missing-page'}={}){const kind=wikiEntityKind(rawKind),key=canonicalKey(kind,name,zone),resolved=resolver().resolve(kind,name),entityKey=wikiIdentityKey(kind,resolved.canonicalTitle||name),entry=registry.get(`${entityKey}|${purpose}|${purpose==='spawn-location'?contributionNameKey(zone):''}`),candidate=candidates.find(value=>value.kind===kind&&(value.key===key||value.aliasKeys?.includes(key)||wikiIdentityKey(kind,resolver().resolve(kind,value.name).canonicalTitle||value.name)===entityKey&&(kind==='item'||!zone||contributionNameKey(value.zone)===contributionNameKey(zone))));
        if(entityIgnored(kind,name))return {suppressed:true,reason:'ignored',permanent:true,candidateId:candidate?.id||null};
        const ignoredMatch=[...ignored].some(value=>value===key||value.startsWith(`${kind}|`)&&canonicalKey(kind,value.split('|')[1],kind==='item'?'':value.split('|')[2])===key);
        const sameEntity=value=>value.kind===kind&&wikiIdentityKey(kind,resolver().resolve(kind,value.name).canonicalTitle||value.name)===entityKey;
        const general=registry.get(`${entityKey}|missing-page|`),submitted=candidate?.status==='submitted'||general?.state==='submitted'||entry?.state==='submitted'||candidates.some(value=>value.status==='submitted'&&sameEntity(value)),ignoredState=general?.state==='ignored'||entry?.state==='ignored',queued=purpose==='spawn-location'?Boolean(candidate?.spawnRequest)||candidates.some(value=>value.spawnRequest&&sameEntity(value)):Boolean(candidate)||general?.state==='queued'||general?.state==='partial';
        return {suppressed:ignoredMatch||ignoredState||submitted||queued||Boolean(entry),reason:ignoredMatch||ignoredState?'ignored':submitted?'submitted':queued?'queued':entry?.state||null,candidateId:candidate?.id||null};}
    for(const candidate of candidates){const key=`${wikiIdentityKey(candidate.kind,resolver().resolve(candidate.kind,candidate.name).canonicalTitle||candidate.name)}|missing-page|`;if(!registry.has(key)){rememberState(candidate.kind,candidate.name,candidate.status==='submitted'?'submitted':candidate.status==='partial'?'partial':'queued');migrated=true;}}
    if(migrated&&!readBlocked)save();
    function rememberRelation(candidate,relation,observation){
        if(!relation||!['mob-zone','zone-population','zone-loot','drop-source','spawn-location'].includes(relation.type))return;
        const name=clean(relation.name),zone=clean(relation.zone);if(!name||!zone)return;
        const evidence=clean(relation.evidence,40),location=relation.type==='spawn-location'?relation.location:undefined;
        const item=relation.type==='drop-source'?itemIdentity(relation.item||observation?.subject?.kind==='item'&&observation.subject.name||'').name:'';
        const instance=['normal','raid'].includes(relation.instance)?relation.instance:'unknown';
        const visitId=instance==='unknown'?observation?.input?.visitId:undefined;
        const normalized={type:relation.type,name,zone,instance,evidence,confirmed:false,...(visitId?{visitId}:{}),...(item?{item}:{}),...(location?{location}: {})};
        const key=JSON.stringify([normalized.type,contributionNameKey(name),contributionNameKey(zone),instance,evidence,item,location,visitId]);
        candidate.relations??=[];let existing=candidate.relations.find(value=>JSON.stringify([value.type,contributionNameKey(value.name),contributionNameKey(value.zone),value.instance||'unknown',value.evidence,value.item||'',value.location,value.visitId])===key);
        const id=clean(relation.eventId||observation?.id),at=clean(relation.at||observation?.capturedAt,50);
        if(!existing){if(candidate.relations.length>=100){const index=candidate.relations.findIndex(value=>value.confirmed!==true&&value.edited!==true);if(index<0)return;candidate.relations.splice(index,1);}existing={...normalized,firstAt:at,lastAt:at,evidenceIds:[]};candidate.relations.push(existing);}
        if(at){if(!existing.firstAt||at<existing.firstAt)existing.firstAt=at;if(!existing.lastAt||at>existing.lastAt)existing.lastAt=at;}
        existing.evidenceIds=Array.isArray(existing.evidenceIds)?existing.evidenceIds:[];
        if(existing.type==='drop-source'&&existing.evidence==='explicit-corpse'&&/^obs-[a-f0-9]{32}$/.test(observation?.input?.reportId)){
            existing.reportIds=[...new Set([...(existing.reportIds||[]),observation.input.reportId])].slice(-8);
        }
        if(id&&!existing.evidenceIds.includes(id))existing.evidenceIds=[...existing.evidenceIds,id].slice(-8);
    }
    function add(input,force=false,allowProcessing=true){
        let {kind,name,zone='',instance='unknown',fields={},evidence=null,relations=[],replaying=false}=input;
        const automatic=!force&&!['ocr','manual','screen-read'].includes(evidence?.kind)&&!relations.some(relation=>relation?.type==='spawn-location');
        name=clean(name);if(!['item','npc','zone'].includes(kind)||!name)return null;
        const observedName=name,identity=kind==='item'?itemIdentity(name):{name,tier:null};name=identity.name;
        if(entityIgnored(kind,name)||kind==='item'&&skipContributionItem(name))return null;
        if(identity.tier!==null){fields={...fields,...(!Object.hasOwn(fields,'tier')?{tier:identity.tier}:{})};if(!evidence)evidence={id:`item-name-${contributionSourceToken(observedName)}`,kind:'observed-name',capturedAt:new Date(now()).toISOString(),evidence:{text:`Observed item name: ${observedName}\nExact base identity: ${name}\nObserved tier decoration: +${identity.tier}`}};}
        const resolved=resolver().resolve(kind,name),key=canonicalKey(kind,name,zone),legacyKey=`${kind}|${contributionNameKey(observedName)}|${contributionNameKey(zone)}`;
        const present=resolved.membership;
        const matchingIgnores=[...ignored].filter(value=>value===key||value.startsWith(`${kind}|`)&&canonicalKey(kind,value.split('|')[1],kind==='item'?'':value.split('|')[2])===key);
        if(matchingIgnores.length&&!force)return null;if(force)for(const value of matchingIgnores)ignored.delete(value);
        let candidate=candidates.find(c=>c.key===key||c.aliasKeys?.includes(key));
        if(!force&&!candidate&&['submitted','ignored'].includes(suppression(kind,name,{zone}).reason))return null;
        const classified=contributionReasons({...candidate,kind,name,zone,instance,...(force?{manual:true}:{}),fields:{...candidate?.fields,...Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,{value}]))},relations:[...(candidate?.relations||[]),...relations]},resolver(),{pack:pack()});
        if(classified.excluded==='owned-pet'||classified.excluded&&!force)return null;
        if(present==='present'&&!classified.reasons.length&&!force&&!candidate)return null;
        const previous=candidate;
        if(!candidate){
            const originAt=[input.createdAt,evidence?.capturedAt,input.capturedAt].map(value=>typeof value==='number'?new Date(value).getTime():Date.parse(value||'')).find(Number.isFinite);
            const createdAt=Number.isFinite(originAt)?new Date(originAt).toISOString():replaying?null:new Date(now()).toISOString();
            const era=contributionEraForCandidate({...input,era:input.era||evidence?.era},{createdAt,now:now(),legacy:replaying});
            candidate={id:`contribution-${sequence+1}`,key,aliasKeys:[],kind,name:resolved.canonicalTitle||name,title:resolved.canonicalTitle||name,zone:clean(zone),instance:['normal','raid'].includes(instance)?instance:'unknown',era,...(createdAt?{createdAt}:{}),playerText:'',fields:{},sources:[],relations:[],evidence:[],status:'needs-review',membership:present};
        }else candidate=structuredClone(candidate);
        if(force)candidate.manual=true;
        if(['ocr','manual','screen-read'].includes(evidence?.kind))candidate.userEvidence=true;
        if(kind==='item'){if(!candidate.zone&&zone)candidate.zone=clean(zone);if(legacyKey!==key)candidate.aliasKeys=[...new Set([...(candidate.aliasKeys||[]),legacyKey])].slice(-8);}
        candidate.membership=present;candidate.canonicalTitle=resolved.canonicalTitle;candidate.revisionId=resolved.record?.revisionId||null;candidate.reasons=classified.reasons.length?classified.reasons:force?['manual-review']:[];if(candidate.intent===undefined||!protectedDraft(candidate))candidate.intent=present==='present'?'update':present==='missing'?'create':'review';
        for(const [key,raw] of Object.entries(fields||{}).slice(0,80)){if(!validField(key))continue;let value=fieldValue(raw);
            if(candidate.fields[key]?.edited===true)continue;
            if(['knownLoot','knownNPCs'].includes(key)&&Array.isArray(value)){const previous=Array.isArray(candidate.fields[key]?.value)?candidate.fields[key].value:[],combined=[...new Map([...previous,...value].map(item=>[contributionNameKey(item),item])).values()].slice(0,100);if(JSON.stringify(combined)!==JSON.stringify(previous))candidate.fields[key]={...candidate.fields[key],value:combined,confirmed:false};}
            else if(!candidate.fields[key]?.confirmed&&!(key==='level'&&candidate.fields[key]?.edited===true))candidate.fields[key]={...candidate.fields[key],value,confirmed:false};}
        if(evidence?.levelEvidence&&Object.hasOwn(fields,'level')&&candidate.fields.level?.confirmed!==true&&candidate.fields.level?.edited!==true)candidate.fields.level={...candidate.fields.level,source:'same-zone-consider',provenance:structuredClone(evidence.levelEvidence)};
        if(evidence&&!candidate.evidence.some(e=>e.id===evidence.id)){const text=evidence.evidence?.text||(evidence.kind==='game-log'?`Observed ${clean(evidence.subject?.kind)}: ${clean(evidence.subject?.name)}${(Array.isArray(evidence.relations)?evidence.relations:[]).filter(relation=>relation.type==='drop-source').map(relation=>`\nReported source: ${clean(relation.name)} in ${clean(relation.zone)} (${clean(relation.evidence)})`).join('')}`:'');candidate.evidence.push({id:clean(evidence.id),at:clean(evidence.capturedAt),kind:clean(evidence.kind),text:clean(text,6000),...(evidence.kind==='game-log'?{event:clean(evidence.input?.event,40),logLine:contributionLogLine(evidence.evidence?.logLine),...(evidence.input?.itemLinkFormat==='plain-tiered-chat'?{itemLinkFormat:'plain-tiered-chat'}:{})}:{}),confidence:Math.min(100,Number(evidence.confidence??evidence.fields?.[0]?.confidence)||0)});const logProof=candidate.evidence.findLast(entry=>entry.kind==='game-log');candidate.evidence=candidate.evidence.slice(-6);if(logProof&&!candidate.evidence.some(entry=>entry.kind==='game-log'))candidate.evidence=[logProof,...candidate.evidence.slice(-5)];}
        const visitId=instance==='unknown'?evidence?.input?.visitId:undefined;
        for(const relation of (Array.isArray(relations)?relations:[]).filter(r=>r?.type==='drop-source'))if(!candidate.sources.some(s=>contributionNameKey(s.npc)===contributionNameKey(relation.name)&&contributionNameKey(s.zone)===contributionNameKey(relation.zone)&&s.sourceEvidence===relation.evidence&&(s.instance||'unknown')===(relation.instance||'unknown')&&s.visitId===visitId)){
            if(automatic&&candidate.sources.length>=100)return pauseAutomatic('sources');
            candidate.sources.push({npc:clean(relation.name),zone:clean(relation.zone),instance:relation.instance||'unknown',confirmed:false,sourceEvidence:clean(relation.evidence),...(visitId?{visitId}:{})});
        }
        for(const relation of (Array.isArray(relations)?relations:[]).slice(0,100))rememberRelation(candidate,relation,evidence);
        if(evidence?.input?.visitId&&candidate.instance!==instance&&!protectedDraft(candidate))candidate.instance='unknown';
        if(kind==='item'&&evidence)collectTierZeroEvidence(candidate,evidence,{now:now()});
        if(candidate.tierZeroEvidence?.length&&!candidate.baseVerification)candidate.reasons=[...new Set([...candidate.reasons,'tier0-verification'])];
        // A published or currently covered source is no longer review work.
        // Keep the durable receipt instead of recreating a hidden full draft.
        if(automatic&&!protectedDraft(candidate)&&(automaticSourceDraftComplete(candidate,sourceDecisionKeys(),{resolver:resolver()})||alreadyCovered(candidate)))return null;
        if(replaying&&previous&&JSON.stringify(candidate)===JSON.stringify(previous))return null;
        const nextCandidates=previous?candidates.map(value=>value===previous?candidate:value):[...candidates,candidate];
        const nextRegistry=new Map(registry);rememberState(kind,candidate.name,candidate.status==='submitted'?'submitted':candidate.status==='partial'?'partial':'queued','missing-page','',nextRegistry);
        const proposal={candidates:nextCandidates,sequence:previous?sequence:sequence+1,registry:[...nextRegistry.values()]};
        let prepared=prepareSave(proposal);
        const {bytes}=prepared;
        const byteLimit=automatic?CONTRIBUTION_AUTOMATIC_QUEUE_BYTES:CONTRIBUTION_QUEUE_BYTES;
        const draftLimit=automatic?CONTRIBUTION_AUTOMATIC_DRAFTS:CONTRIBUTION_QUEUE_DRAFTS;
        const overCount=!previous&&nextCandidates.length>draftLimit;
        const overBytes=bytes>byteLimit&&(!automatic||bytes>encode(serialized()));
        let removed=new Set();
        if(overCount||overBytes){
            if(allowProcessing&&processForCapacity())return add(input,force,false);
            removed=fitDiscoveryProposal(proposal,bytes,overBytes?byteLimit:Infinity,overCount?draftLimit:nextCandidates.length,candidate.id);
            if(!removed){
                if(automatic)return pauseAutomatic(overCount?'drafts':'bytes');
                if(overCount){
                    if(!manualCapacityWarning){manualCapacityWarning=true;onWarning('There is no room for another draft. Open Contribute and clear completed local copies or dismiss a draft you do not need.');}
                    return null;
                }
            }else if(removed.size){
                proposal.candidates=nextCandidates.filter(value=>!removed.has(value));
                const remaining=new Set(proposal.candidates.map(value=>wikiIdentityKey(value.kind,value.canonicalTitle||value.name)));
                for(const value of removed){
                    const entity=wikiIdentityKey(value.kind,value.canonicalTitle||value.name),key=`${entity}|missing-page|`;
                    if(!remaining.has(entity)&&nextRegistry.get(key)?.state==='queued')nextRegistry.delete(key);
                }
                proposal.registry=[...nextRegistry.values()];
                prepared=prepareSave(proposal);
            }
        }
        const persisted=save(automatic,prepared);if(!persisted&&(automatic||removed?.size))return null;
        if(previous)Object.assign(previous,candidate);else{candidates.push(candidate);sequence++;}
        if(removed?.size){
            candidates=candidates.filter(value=>!removed.has(value));evictedDiscoveries+=removed.size;automaticPause=null;
            if(processedRevision===workRevision)processedRevision++;
        }
        registry.clear();for(const [key,value]of nextRegistry)registry.set(key,value);
        workRevision++;
        return structuredClone(candidate);
    }
    function consume(observation,{replaying=false}={}){
        // A known kill or drop can arrive directly and again via the journal.
        // Carry its cursor and deduplication IDs into the next draft save, as
        // for movement. Ordered replay checkpoints each page independently.
        const decision=visitChoices.get(observation?.input?.visitId);
        if(decision&&observation.input.instance==='unknown')observation={...observation,input:{...observation.input,instance:decision},
            relations:(observation.relations||[]).map(fact=>fact.instance==='unknown'?{...fact,instance:decision}:fact)};
        const saveObservation=()=>{if(!replaying&&observation?.kind!=='game-log')save();};
        cursor=Math.max(cursor,Number(observation?.sequence)||0);
        const kind=observation?.subject?.kind==='monster'?'npc':observation?.subject?.kind;
        if(observation?.owner==='character'||!['item','npc','zone'].includes(kind)){saveObservation();return null;}
        if(entityIgnored(kind,observation.subject.name)||kind==='item'&&skipContributionItem(observation.subject.name)){saveObservation();return null;}
        if(kind==='item'&&observation.kind==='game-log'&&observation.input?.event==='loot'&&isCoinLootName(observation.subject.name))return null;
        if(['ocr','manual','screen-read'].includes(observation.kind)){
            // Images can enrich an existing item, never manufacture discovery
            // identities, monster/zone tasks or loot-source relationships.
            const key=canonicalKey('item',observation.subject.name);
            if(kind!=='item'||!candidates.some(candidate=>candidate.kind==='item'&&(candidate.key===key||candidate.aliasKeys?.includes(key)))){saveObservation();return null;}
            observation={...observation,input:{...observation.input,zone:''},relations:[],fields:(observation.fields||[]).filter(field=>!['knownNPCs','knownLoot'].includes(field.key))};
        }
        // Persisted journal replay follows the same rule as fresh parsing.
        // Considers still drive Intel, but never create verification work.
        if(observation.kind==='game-log'&&(observation.input?.event==='consider'||kind==='npc'&&observation.input?.event!=='kill')){saveObservation();return null;}
        if(kind==='npc'&&!classifyNpcEvidence(observation.subject.name,resolver().resolve(kind,observation.subject.name)).eligible){saveObservation();return null;}
        const fields=Object.fromEntries((observation.fields||[]).filter(f=>f.key!=='name').map(f=>[f.key,f.value]));
        if(Array.isArray(fields.knownNPCs))fields.knownNPCs=fields.knownNPCs.filter(name=>!entityIgnored('npc',name)&&classifyNpcEvidence(name,resolver().resolve('npc',name)).eligible);
        if(Array.isArray(fields.knownLoot))fields.knownLoot=fields.knownLoot.filter(name=>!entityIgnored('item',name));
        const itemName=kind==='item'?itemIdentity(observation.subject.name).name:null;
        const zone=observation.input?.zone||'',instance=observation.input?.instance||'unknown',relations=[...(observation.relations||[])].filter(relation=>relation.type==='zone-loot'?!entityIgnored('item',relation.name):!['drop-source','mob-zone','zone-population'].includes(relation.type)||!entityIgnored('npc',relation.name)&&classifyNpcEvidence(relation.name,resolver().resolve('npc',relation.name)).eligible).map(relation=>relation.type==='zone-loot'?{...relation,name:itemIdentity(relation.name).name}:relation);
        // Older game-log journal records predate explicit relationship entries.
        // Replay the same observed associations, without promoting them to facts.
        if(observation.kind==='game-log'&&zone){
            if(kind==='npc'){for(const type of ['mob-zone','zone-population'])if(!relations.some(value=>value.type===type))relations.push({type,name:observation.subject.name,zone,evidence:observation.input?.event||'observed'});}
            if(kind==='item'&&!relations.some(value=>value.type==='zone-loot'))relations.push({type:'zone-loot',name:itemName,zone,evidence:'loot'});
        }
        const result=add({kind,name:observation.subject.name,zone,instance,fields,evidence:observation,relations,replaying});
        let relatedCandidate=null;
        if(kind==='item')for(const relation of relations.filter(relation=>relation.type==='drop-source'&&relation.evidence==='explicit-corpse'&&relation.name&&relation.zone)){
            const npcRelations=[{type:'mob-zone',name:relation.name,zone:relation.zone,instance,evidence:'explicit-corpse'},{type:'zone-population',name:relation.name,zone:relation.zone,instance,evidence:'explicit-corpse'}];
            const proposal=add({kind:'npc',name:relation.name,zone:relation.zone,instance,fields:{knownLoot:[itemName]},evidence:observation,relations:npcRelations,replaying});
            if(proposal)relatedCandidate=proposal;
        }
        if(zone){
            const population=relations.filter(value=>value.type==='zone-population').map(value=>value.name),loot=relations.filter(value=>value.type==='zone-loot').map(value=>value.name);
            const zoneFields={...(population.length?{knownNPCs:population}:{}),...(loot.length?{knownLoot:loot}:{})};
            if(kind!=='zone'&&(population.length||loot.length)){const proposal=add({kind:'zone',name:zone,zone,instance,fields:zoneFields,evidence:observation,relations,replaying});if(proposal)relatedCandidate??=proposal;}
        }
        // An admitted draft save already includes the observation cursor and
        // replay IDs. Avoid sending the same queue to storage a second time.
        if(!result&&!relatedCandidate)saveObservation();
        return result||relatedCandidate;
    }
    function consumeLog(event,context={}){
        if(event?.type==='kill'&&entityIgnored('npc',event.victim)||['loot','item-link'].includes(event?.type)&&entityIgnored('item',itemExaltationBaseIdentity(event.item)))return {candidate:null,prompt:null,locationCaptured:null};
        if(event?.type==='item-links'){
            const linked=[];
            for(const item of (Array.isArray(event.items)?event.items:[]).slice(0,8))if(typeof item==='string'&&item.length<=230){
                const result=consumeLog({...event,type:'item-link',item},context);
                if(result.candidate&&!linked.some(candidate=>candidate.id===result.candidate.id))linked.push(result.candidate);
            }
            return {candidate:linked[0]||null,candidates:linked,prompt:null,locationCaptured:null};
        }
        if(event?.type==='item-link'&&(typeof event.item!=='string'||resolver().resolve('item',itemExaltationBaseIdentity(event.item)).membership!=='missing'))return {candidate:null,prompt:null,locationCaptured:null};
        const observation=logContributionObservation(event,context,{now:now()});
        if(!observation)return {candidate:null,prompt:null,locationCaptured:null};
        if(event.type==='loot'&&context.reportId)observation.input.reportId=context.reportId;
        const at=Date.parse(observation.capturedAt),source=observation.input.logId,zone=event.type==='item-link'?clean(context.zone):observation.input.zone;
        if(armed&&(!spawnEligible(candidates.find(candidate=>candidate.id===armed.candidateId))||armed.source!==source||contributionNameKey(armed.zone)!==contributionNameKey(zone)||!armed.persistent&&now()>armed.expiresAt))armed=null;
        if(lastLog?.source===source&&at<lastLog.at)return {candidate:null,prompt:null,locationCaptured:null};
        lastLog={source,zone,at,cursor:observation.input.cursor};
        if(seenLogIds.has(observation.id))return {candidate:null,prompt:null,locationCaptured:null};
        seenLogIds.add(observation.id);while(seenLogIds.size>2000)seenLogIds.delete(seenLogIds.values().next().value);
        if(event.type==='location'){
            const pending=armed;
            const afterBoundary=pending&&at>=Math.floor(pending.armedAt/1000)*1000&&(Number.isSafeInteger(pending.cursor)&&Number.isSafeInteger(observation.input.cursor)?observation.input.cursor>pending.cursor:at>=pending.armedAt);
            const candidate=pending&&candidates.find(value=>value.id===pending.candidateId&&value.kind==='npc'&&contributionNameKey(value.zone)===contributionNameKey(zone));
            // Movement can generate many location lines per second. No draft
            // changed, so carry replay state into the next ordinary save.
            if(!candidate||!afterBoundary)return {candidate:null,prompt:null,locationCaptured:null};
            armed=null;const location=observation.location,display=[location.y,location.x,location.z].join(', ');
            const evidence={...observation,subject:{kind:'monster',name:candidate.name},evidence:{text:`Player requested the next /loc for ${candidate.name} in ${zone}: ${display}. Spawn location still requires review.`,logLine:observation.evidence.logLine}};
            const updated=add({kind:'npc',name:candidate.name,zone,fields:{location:display},evidence,relations:[{type:'spawn-location',name:candidate.name,zone,evidence:'player-requested-next-loc',location,eventId:observation.id,at:observation.capturedAt}]});
            candidate.spawnRequest={...candidate.spawnRequest,status:'captured',capturedAt:observation.capturedAt,evidenceId:observation.id};save();
            return {candidate:updated?structuredClone(candidate):null,prompt:null,locationCaptured:{candidateId:candidate.id,name:candidate.name,zone,location,display}};
        }
        const candidate=consume(observation);let prompt=null;
        if(event.type==='kill'&&candidate?.kind==='npc'&&classifyNpcEvidence(observation.subject.name,resolver().resolve('npc',observation.subject.name)).eligible){
            const target=candidates.find(value=>value.kind==='npc'&&value.key===canonicalKey('npc',observation.subject.name,zone));
            if(target&&candidate.id===target.id&&zone&&!target.spawnRequest&&target.fields.location?.confirmed!==true&&target.membership==='missing'&&!suppression('npc',target.name,{zone,purpose:'spawn-location'}).suppressed){
                target.spawnRequest={status:'requested',requestedAt:observation.capturedAt,evidenceId:observation.id};const result=armSpawnLocation(target.id);if(result.ok){prompt={candidateId:target.id,name:target.name,zone,spawnEvidenceId:observation.id,armed:true,expiresAt:result.expiresAt,...(target.fields.notable?.confirmed===true&&typeof target.fields.notable.value==='boolean'?{notable:target.fields.notable.value}:{})};rememberState('npc',target.name,'notified','spawn-location',zone);}save();
            }
        }
        return {candidate:prompt?structuredClone(candidates.find(value=>value.id===prompt.candidateId)):candidate,prompt,locationCaptured:null};
    }
    function armSpawnLocation(candidateId,{persistent=false}={}){const candidate=candidates.find(value=>value.id===candidateId&&value.kind==='npc');if(candidate&&!spawnEligible(candidate))return {ok:false,error:'Pets do not have wiki spawn locations.'};if(!candidate||!lastLog?.zone||contributionNameKey(candidate.zone)!==contributionNameKey(lastLog.zone))return {ok:false,error:'Return to the monster’s zone before recording its spawn location.'};const armedAt=now();armed={candidateId,source:lastLog.source,zone:lastLog.zone,cursor:lastLog.cursor,armedAt,expiresAt:persistent===true?null:armedAt+300000,...(persistent===true?{persistent:true}:{})};return {ok:true,candidateId,name:candidate.name,zone:candidate.zone,expiresAt:armed.expiresAt,...(persistent===true?{persistent:true}:{})};}
    function trimAutomaticHistory(){
        const disposable=new Set(['known-complete','duplicate','generated-pet','owned-pet','passive-monster-observation','coin-payout','shared-item-name','wiki-covered','chat-caption-covered','chat-trade-caption-covered','automatic-source-receipt','automatic-source-decision']);
        const history=archive.map((candidate,index)=>({candidate,index,at:typeof candidate.archive?.at==='string'?Date.parse(candidate.archive.at):NaN})).filter(({candidate})=>disposable.has(candidate.archive?.reason)&&!unfamiliarArchive(candidate)&&!protectedDraft(candidate));
        history.sort((a,b)=>(Number.isFinite(b.at)?b.at:0)-(Number.isFinite(a.at)?a.at:0)||b.index-a.index);
        let retained=0,bytes=0;const cutoff=now()-30*86400000,removed=new Set();
        for(const {candidate,at}of history){
            const size=encode(JSON.stringify(candidate));
            if(retained>=200||bytes+size>2000000||Number.isFinite(at)&&at<cutoff){removed.add(candidate);continue;}
            retained++;bytes+=size;
        }
        archive=archive.filter(candidate=>!removed.has(candidate));return removed.size;
    }
    function reconcile({apply=false,includeCompleted=false,trimHistory=false,retireSources=false}={}){
        if(apply&&readBlocked)return {version:1,applied:false,changed:false,rows:[],active:candidates.length,archived:archive.length,blocked:true,persisted:false,error:'The preserved queue must be recovered before reconciliation.'};
        const rows=[],seen=new Map(),before=apply?{candidates:structuredClone(candidates),archive:structuredClone(archive),armed:structuredClone(armed)}:null;let changed=false;
        // Quiet decisions are scoped to their dataset. Restore an unresolved
        // suggestion when that scope changes; publication receipts remain valid.
        if(apply)for(const archived of [...archive]){
            if(archived.archive?.reason!=='automatic-source-decision'||archived.archive.datasetVersion===datasetVersion()||unfamiliarArchive(archived)||protectedDraft(archived))continue;
            const {archive:history,...original}=archived;
            original.fields??={};original.sources??=[];original.relations??=[];original.evidence??=[];
            const classification=contributionReasons(original,resolver(),{pack:pack()});
            const restored={...original,membership:classification.resolved.membership,reasons:classification.reasons};
            if(classification.excluded||!classification.reasons.length||automaticSourceDraftComplete(restored,sourceDecisionKeys(),{resolver:resolver()})||candidates.some(candidate=>canonicalKey(candidate.kind,candidate.name,candidate.zone)===canonicalKey(restored.kind,restored.name,restored.zone)))continue;
            if(candidates.length>=CONTRIBUTION_AUTOMATIC_DRAFTS)continue;
            candidates.push(restored);archive=archive.filter(candidate=>candidate!==archived);changed=true;
        }
        // Retire disposable history first so a full archive can still accept
        // newly completed work in this same processing pass.
        let retiredHistory=apply&&trimHistory?trimAutomaticHistory():0;if(retiredHistory)changed=true;
        for(const candidate of [...candidates]){
            const coins=coinFacts(candidate),cleanup=coins||passiveFacts(candidate),cleanupReason=coins?'coin-payout':'passive-monster-observation';
            const reviewCandidate=cleanup&&!cleanup.archive?{...candidate,...cleanup}:candidate;
            const chatTitle=coveredChatCaption(candidate),classification=chatTitle?{excluded:chatTitle.reason,reasons:[],resolved:resolver().resolve('item',chatTitle.title||candidate.name)}:contributionReasons(reviewCandidate,resolver(),{pack:pack()}),resolved=classification.resolved,key=canonicalKey(candidate.kind,candidate.name,candidate.zone),protectedWork=protectedDraft(candidate),prior=seen.get(key),realGap=classification.reasons.some(reason=>['missing-source','missing-population','tier0-verification','identity-review'].includes(reason)),conflict=prior&&Object.entries(candidate.fields||{}).some(([field,value])=>prior.fields?.[field]&&!['knownLoot','knownNPCs'].includes(field)&&JSON.stringify(prior.fields[field].value)!==JSON.stringify(value.value)),duplicate=prior&&!protectedWork&&!protectedDraft(prior)&&!realGap&&!conflict;
            if(!prior&&!chatTitle)seen.set(key,candidate);
            const completed=includeCompleted&&candidate.status==='submitted';
            const sourceComplete=retireSources&&!protectedWork&&automaticSourceDraftComplete(candidate,sourceDecisionKeys(),{resolver:resolver()});
            const sourceReason=sourceComplete?(automaticSourceDraftComplete(candidate,automaticSourceReceipts,{resolver:resolver()})?'automatic-source-receipt':'automatic-source-decision'):null;
            const skipped=candidate.kind==='item'&&skipContributionItem(candidate.name);
            const obsolete=completed?'submitted':skipped?'shared-item-name':sourceReason|| (cleanup?.archive?cleanupReason:classification.excluded||(resolved.membership==='present'&&!classification.reasons.length?'known-complete':duplicate?'duplicate':null));
            const reason=completed?'submitted':protectedWork?'protected-work':prior&&conflict?'duplicate-conflict':obsolete||(cleanup?cleanupReason:classification.reasons[0]||'unresolved'),action=obsolete&&(!protectedWork||completed)&&archive.length<CONTRIBUTION_ARCHIVE_DRAFTS?'archive':cleanup&&!cleanup.archive&&archive.length<CONTRIBUTION_ARCHIVE_DRAFTS?(coins?'prune-coin-observations':'prune-passive-observations'):'keep';
            rows.push({id:candidate.id,name:candidate.name,kind:candidate.kind,classification:reason,reasons:classification.reasons,action,canonicalTitle:resolved.canonicalTitle,membership:resolved.membership,...(prior?{duplicateOf:prior.id}:{})});
            if(!apply)continue;
            if(action==='archive'){
                if(obsolete==='duplicate'){
                    for(const [field,value]of Object.entries(candidate.fields||{})){if(!prior.fields[field])prior.fields[field]=structuredClone(value);else if(['knownLoot','knownNPCs'].includes(field))prior.fields[field].value=[...new Set([...(prior.fields[field].value||[]),...(value.value||[])])].slice(0,100);}
                    prior.aliasKeys=[...new Set([...(prior.aliasKeys||[]),candidate.key,...(candidate.aliasKeys||[])])].slice(-8);
                    for(const field of ['sources','relations','evidence'])prior[field]=[...new Map([...(prior[field]||[]),...(candidate[field]||[])].map(value=>[field==='evidence'?value.id:JSON.stringify(value),value])).values()].slice(field==='evidence'?-6:-100);
                }
                archive.push({...structuredClone(candidate),archive:{version:1,reason:obsolete,at:new Date(now()).toISOString(),...(sourceReason==='automatic-source-decision'?{datasetVersion:datasetVersion()}:{})}});candidates=candidates.filter(value=>value.id!==candidate.id);if(armed?.candidateId===candidate.id)armed=null;changed=true;
            }else{
                if(action==='prune-passive-observations'||action==='prune-coin-observations'){
                    archive.push({...structuredClone(candidate),archive:{version:1,reason:cleanupReason,at:new Date(now()).toISOString()}});
                    candidate.fields=cleanup.fields;candidate.relations=cleanup.relations;
                    if(coins)candidate.evidence=coins.evidence;
                    changed=true;
                }
                const knownTarget=resolved.membership==='present'&&[resolved.canonicalTitle,candidate.name].some(title=>contributionNameKey(title)===contributionNameKey(candidate.title||candidate.name));
                const patch={membership:resolved.membership,canonicalTitle:resolved.canonicalTitle,revisionId:resolved.record?.revisionId||null,reasons:classification.reasons,...(knownTarget?{intent:'update'}:protectedWork||candidate.matchesReviewed===true?{}:{intent:resolved.membership==='present'?'update':resolved.membership==='missing'?'create':'review'})};
                if(Object.entries(patch).some(([key,value])=>JSON.stringify(candidate[key])!==JSON.stringify(value))){Object.assign(candidate,patch);changed=true;}
            }
        }
        // Only disposable automatic history expires. Keep authored, reviewed,
        // captured-location and submission records in full, even under pressure.
        if(apply&&trimHistory){
            retiredHistory+=trimAutomaticHistory();
            if(retiredHistory)changed=true;
        }
        const retrySave=Boolean(saveWarning)||storage?.status?.(KEY)?.failed===true;
        const persisted=!apply||!changed&&!retrySave||save(!unsavedChanges);if(apply&&!persisted){candidates=before.candidates;archive=before.archive;armed=before.armed;}else if(apply&&changed)workRevision++;
        return {version:1,applied:apply&&persisted,changed:changed&&persisted,rows,active:candidates.length,archived:archive.length,retiredHistory:persisted?retiredHistory:0,blocked:readBlocked,persisted,...(!persisted?{error:'Reconciliation could not be saved; the active queue was retained.'}:{})};
    }
    function ensureReconciled(){const current=resolver();if(autoReconcile&&lastReconciled!==current){lastReconciled=current;return reconcile({apply:true,retireSources:true,trimHistory:true});}return null;}
    ensureReconciled();
    return{
        snapshot:()=>{ensureReconciled();return structuredClone(candidates);},cursor:()=>cursor,archived:()=>structuredClone(archive),reconcile,suppression,refreshCatalog:ensureReconciled,storageStatus,
        replayCursor:()=>replayCursor,
        checkpointReplay(next){
            if(!Number.isSafeInteger(next)||next<0||readBlocked||automaticPause||saveWarning.startsWith('automatic-'))return false;
            if(next===replayCursor)return true;
            if(!save(false,prepareSave({replayCursor:next})))return false;
            replayCursor=next;return true;
        },
        process:()=>reconcile({apply:true,includeCompleted:true,trimHistory:true,retireSources:true}),
        retireCovered,wasCovered:id=>archive.some(candidate=>candidate.id===id&&candidate.archive?.reason==='wiki-covered'),
        clearCompletedHistory(){
            if(readBlocked)return {persisted:false,removed:0};
            const before=archive;archive=archive.filter(candidate=>candidate.status!=='submitted');const removed=before.length-archive.length;
            if(!save()){archive=before;return {persisted:false,removed:0};}
            if(removed)workRevision++;return {persisted:true,removed};
        },
        sourceReceiptKeys:()=>[...automaticSourceReceipts],
        sourceDecisionKeys,
        recordAutomaticSourceDecision(result){
            if(readBlocked||result?.schemaVersion!==1||result.status!=='quiet'||!['covered','routine'].includes(result.decision))return false;
            const key=automaticSourceReceiptKey(result,{resolver:resolver()});if(!key)return false;
            const before=automaticSourceDecisions;
            const proofs=(Array.isArray(result.proofs)?result.proofs:[]).slice(0,8).map(proof=>({wikiTitle:clean(proof.wikiTitle),revisionId:Number.isSafeInteger(proof.revisionId)&&proof.revisionId>0?proof.revisionId:null,field:clean(proof.field,80),...(proof.setTitle?{setTitle:clean(proof.setTitle)}:{})}));
            automaticSourceDecisions=[...before.filter(entry=>entry.key!==key),{key,decision:result.decision,reason:clean(result.reason,120),datasetVersion:clean(result.datasetVersion,120),proofs,at:new Date(now()).toISOString()}].slice(-500);
            if(!save()){automaticSourceDecisions=before;return false;}workRevision++;reconcile({apply:true,retireSources:true,trimHistory:true});return true;
        },
        recordAutomaticSourceReceipt(result){
            if(result?.status!=='submitted')return false;
            const key=automaticSourceReceiptKey(result,{resolver:resolver()});if(!key)return false;
            const before=automaticSourceReceipts;automaticSourceReceipts=[...before.filter(value=>value!==key),key].slice(-500);if(!save()){automaticSourceReceipts=before;return false;}workRevision++;reconcile({apply:true,retireSources:true,trimHistory:true});return true;
        },
        spawnStatus(){if(armed&&(!spawnEligible(candidates.find(candidate=>candidate.id===armed.candidateId))||!armed.persistent&&now()>armed.expiresAt))armed=null;return armed?{...armed}:null;},
        tierZeroReview(id,options={}){return tierZeroVerificationPreview(candidates.find(value=>value.id===id),{...options,now:now()});},
        confirmTierZero(id,options={}){const candidate=candidates.find(value=>value.id===id);if(!candidate)throw Error('This contribution no longer exists.');const patch=confirmTierZeroVerification(candidate,{...options,now:now()});Object.assign(candidate,patch);candidate.planId=null;candidate.status='needs-review';candidate.reasons=contributionReasons(candidate,resolver(),{pack:pack()}).reasons;save();return structuredClone(candidate);},
        add,consume,consumeLog,
        reportedDrops(ids){
            if(readBlocked||!Array.isArray(ids)||!ids.length)return false;
            const delivered=new Set(ids);
            let changed=false;
            for(const candidate of candidates){
                if(candidate.kind!=='item'||protectedDraft(candidate)||isDraftInUse(candidate.id))continue;
                for(const relation of candidate.relations){
                    if(relation.type!=='drop-source'||relation.evidence!=='explicit-corpse'||!relation.reportIds?.some(id=>delivered.has(id)))continue;
                    relation.reported=true;
                    delete relation.reportIds;
                    changed=true;
                }
            }
            if(!changed)return false;
            // This only resolves the drop fact. Missing pages, stats and population
            // gaps still follow their own checks and article publication flow.
            workRevision++;
            const result=reconcile({apply:true,trimHistory:true});
            if(!result.changed)save();
            return true;
        },
        classifyVisit({visitId,decision}){
            if(!/^[a-f0-9]{32}$/.test(visitId)||!['normal','raid'].includes(decision)||visitChoices.get(visitId)===decision)return false;
            visitChoices.set(visitId,decision);
            if(visitChoices.size>64)visitChoices.delete(visitChoices.keys().next().value);
            let changed=false;
            for(const candidate of candidates){
                if(protectedDraft(candidate)||isDraftInUse(candidate.id))continue;
                const facts=[...candidate.sources,...candidate.relations];
                const waiting=facts.filter(fact=>fact.visitId===visitId&&fact.instance==='unknown');
                if(!waiting.length)continue;
                for(const fact of waiting){fact.instance=decision;delete fact.visitId;}
                if(candidate.instance==='unknown'&&facts.every(fact=>fact.instance===decision))candidate.instance=decision;
                candidate.reasons=contributionReasons(candidate,resolver(),{pack:pack()}).reasons;
                changed=true;
            }
            if(changed){workRevision++;save();}
            return changed;
        },
        sourceItemHints(candidate){
            if(candidate?.kind!=='npc'||!candidate.zone||!['normal','raid'].includes(candidate.instance))return [];
            const names=new Set([candidate.name,candidate.title].filter(Boolean).map(name=>contributionNameKey(resolver().resolve('npc',name).canonicalTitle||name))),zone=contributionNameKey(candidate.zone),titles=new Map();
            for(const item of [...candidates,...archive]){
                if(item.kind!=='item'||skipContributionItem(item.name)||isCoinLootName(item.name))continue;
                const matches=(Array.isArray(item.sources)?item.sources:[]).slice(0,30).some(source=>source?.npc&&source.zone&&names.has(contributionNameKey(resolver().resolve('npc',source.npc).canonicalTitle||source.npc))&&contributionNameKey(source.zone)===zone&&source.instance===candidate.instance&&(source.confirmed===true||source.edited!==true&&source.sourceEvidence==='explicit-corpse'));
                if(matches){const title=clean(item.title||item.name,230);if(title)titles.set(contributionNameKey(title),title);}
                if(titles.size>=100)break;
            }
            // Hints bridge indexing delays; the host must verify the published
            // item source before adding any loot to a reviewed monster plan.
            return [...titles.values()];
        },
        armSpawnLocation,
        setNpcNotable(request={}){
            const candidate=candidates.find(value=>value.id===request.candidateId&&value.kind==='npc');
            const current=candidate?.fields.notable?.confirmed===true&&typeof candidate.fields.notable.value==='boolean'?candidate.fields.notable.value:null;
            const fail=error=>({ok:false,error,...(current!==null?{notable:current}:{})});
            if(readBlocked)return fail('The preserved contribution queue must be recovered before saving this choice.');
            if(typeof request.notable!=='boolean'||!candidate||!spawnEligible(candidate)||request.id!=='spawn-'+candidate.id||!request.spawnEvidenceId||request.spawnEvidenceId!==candidate.spawnRequest?.evidenceId||contributionNameKey(request.name)!==contributionNameKey(candidate.name)||contributionNameKey(request.zone)!==contributionNameKey(candidate.zone))return fail('This notable choice no longer matches its monster draft.');
            if(candidate.planId||['submitted','partial'].includes(candidate.status))return fail('Open this draft in Contribute to revise its saved review.');
            if((typeof request.previousNotable==='boolean'?request.previousNotable:null)!==current)return fail('The notable choice changed in Contribute. Review the current draft.');
            const before={fields:candidate.fields,status:candidate.status,matchesReviewed:candidate.matchesReviewed};
            candidate.fields={...candidate.fields,notable:{value:request.notable,confirmed:true,edited:true,source:'player'}};candidate.status='needs-review';candidate.matchesReviewed=false;
            if(!save()){Object.assign(candidate,before);return fail('The notable choice could not be saved. Review it in Contribute.');}
            return{ok:true,notable:request.notable,candidate:structuredClone(candidate)};
        },
        releaseCatalog(){catalogCache=null;},
        cancelSpawnLocation(){armed=null;},
        update(id,patch){const candidate=candidates.find(c=>c.id===id);if(!candidate)return null;const attachment=Object.hasOwn(patch,'attachment')?attachmentValue(patch.attachment):undefined;const priorKey=candidate.key,priorTitle=contributionNameKey(candidate.title);for(const key of ['name','title','zone','instance','era','playerText','fields','sources','relations','status','matchesReviewed','planId','baseRecovery'])if(Object.hasOwn(patch,key))candidate[key]=structuredClone(patch[key]);if(Object.hasOwn(patch,'intent')&&['create','update','review'].includes(patch.intent))candidate.intent=patch.intent;
            if(Object.hasOwn(patch,'attachment'))candidate.attachment=attachment;
            candidate.key=canonicalKey(candidate.kind,candidate.name,candidate.zone);if(priorKey!==candidate.key)candidate.aliasKeys=[...new Set([...(candidate.aliasKeys||[]),priorKey])].slice(-8);if(armed?.candidateId===id&&(priorKey!==candidate.key||priorTitle!==contributionNameKey(candidate.title)))armed=null;rememberState(candidate.kind,candidate.name,candidate.status==='submitted'?'submitted':candidate.status==='partial'?'partial':'queued');workRevision++;save();return structuredClone(candidate);},
        remove(id){const candidate=candidates.find(c=>c.id===id);if(candidate){for(const key of [candidate.key,...(candidate.aliasKeys||[])])ignored.add(key);rememberState(candidate.kind,candidate.name,'ignored');rememberState(candidate.kind,candidate.name,'ignored','spawn-location',candidate.zone);}while(ignored.size>2000)ignored.delete(ignored.values().next().value);candidates=candidates.filter(c=>c.id!==id);if(armed?.candidateId===id)armed=null;workRevision++;save();},
        suppress(kind,name,{zone='',purpose='missing-page',state='ignored'}={}){rememberState(wikiEntityKind(kind),name,state,purpose,zone);save();},
        matches(candidate){const current=pack(),entries=candidate.kind==='item'?current.items:candidate.kind==='npc'?current.npcs:current.zones;return findPotentialMatches(candidate.title||candidate.name,entries||[]);}
    };
}
