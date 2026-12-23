import assert from 'node:assert/strict';
import { EQLogParser } from '../app/parser.js';
import { createContributionQueue } from '../app/contribution-queue.js';
import { CONTRIBUTION_QUEUE_KEY, CONTRIBUTION_AUTOMATIC_DRAFTS, contributionMembership, logContributionObservation } from '../app/contribution-evidence.js';
import {createItemBaseReview,applyItemBaseReview,validateItemBaseReview} from '../app/item-base-review.js';

const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
let clock=Date.UTC(2026,9,24,12),cursor=0,source='C:/Synthetic/eqlog_Test_server.txt';
const pack={meta:{wikiEntitiesComplete:true},wikiEntities:{items:['Known Ring'],npcs:['Known Sentinel'],titles:['Known Ring','Known Sentinel','Known Vale']},items:[],npcs:[],zones:[{name:'Known Vale'}]};
const makeQueue=()=>createContributionQueue({storage,getPack:()=>pack,now:()=>clock});
let q=makeQueue();const parser=new EQLogParser();
const feed=text=>{clock+=1000;const logLine=`[${new Date(clock).toISOString()}] ${text}`,event=parser.parse(logLine);return {event,context:{live:true,at:clock,logId:source,cursor:++cursor,zone:parser.zone,logLine}};};
const consume=text=>{const {event,context}=feed(text);return q.consumeLog(event,context);};
const find=name=>q.snapshot().find(candidate=>candidate.name===name);
{
    const name='Illegible Scroll',npc='A synthetic courier';
    const drop=parser.parse('You have looted an Illegible Scroll from the corpse of a synthetic courier!');
    assert.equal(drop.item,name,'Ordinary Drops tracking keeps the scroll');
    assert.equal(logContributionObservation(drop,{live:true,at:clock},{now:clock}),null);
    const legacy={kind:'item',id:'scroll',name,zone:'Synthetic Vale',relations:[],sources:[],evidence:[]};
    let saved=JSON.stringify({schemaVersion:1,candidates:[legacy]});
    const queue=createContributionQueue({getPack:()=>pack,now:()=>clock,storage:{getItem:()=>saved,setItem:(_,value)=>{saved=value;}}});
    assert.equal(queue.archived()[0].archive.reason,'shared-item-name');
    assert.equal(queue.add({kind:'item',name:'ILLEGIBLE_SCROLL'},true),null);
    queue.consume({id:'replay-scroll',kind:'game-log',input:{event:'loot',zone:'Synthetic Vale'},subject:{kind:'item',name},
        relations:[{type:'drop-source',name:npc,zone:'Synthetic Vale',evidence:'explicit-corpse'}]});
    assert.deepEqual(queue.snapshot(),[],'Replayed scrolls cannot generate item or related suggestions');
    assert(queue.add({kind:'item',name:'An Illegible Scroll Fragment'},true),'Other scrolls are unaffected');
}
{
    const payout='platinum 2 gold 5 silver 2 copper',zone='Synthetic Valley',npc='A Synthetic Keeper';
    const coin={id:'old-payout',kind:'game-log',event:'loot',text:`Log loot: ${payout} in ${zone}\nSource suggestion: ${npc} (explicit-corpse)`};
    const ring={id:'old-ring',kind:'game-log',event:'loot',text:`Log loot: Silver Ring in ${zone}`};
    const item={id:'item',kind:'item',name:payout,evidence:[coin],fields:{quantity:{value:4}}};
    const mixed={id:'zone',kind:'zone',name:zone,zone,evidence:[coin,ring],fields:{knownLoot:{value:[payout,'Silver Ring']}},
        relations:[{type:'zone-loot',name:payout,evidenceIds:[coin.id]},{type:'zone-loot',name:'Silver Ring',evidenceIds:[ring.id]}]};
    const monster={id:'npc',kind:'npc',name:npc,zone,evidence:[coin],fields:{knownLoot:{value:[payout]}},relations:[{type:'mob-zone',name:npc,evidenceIds:[coin.id]}]};
    const authored={...item,id:'protected',name:'gold 5 silver 2 copper',playerText:'Keep this note'};
    let saved=JSON.stringify({schemaVersion:1,candidates:[item,mixed,monster,authored]});
    const reopen=()=>createContributionQueue({getPack:()=>pack,now:()=>clock,storage:{getItem:()=>saved,setItem:(_,value)=>{saved=value;}}});
    const queue=reopen();
    assert.deepEqual(queue.snapshot().map(row=>row.id),['zone','protected']);
    assert.deepEqual(queue.archived().map(row=>row.archive.reason),['coin-payout','coin-payout','coin-payout']);
    assert.deepEqual(queue.snapshot()[0].fields.knownLoot.value,['Silver Ring']);
    assert.deepEqual(queue.snapshot()[0].relations,[mixed.relations[1]]);
    assert.deepEqual(queue.snapshot()[0].evidence,[ring]);
    assert.equal(queue.snapshot()[1].playerText,authored.playerText);
    assert.equal(queue.consume({id:coin.id,owner:'contribution',kind:'game-log',input:{event:'loot',zone},subject:{kind:'item',name:payout}},{replaying:true}),null);
    assert.deepEqual(reopen().snapshot(),queue.snapshot(),'Legacy payout cleanup survives replay and restart');
}
{
    const queue=createContributionQueue({storage:null,getPack:()=>pack,now:()=>clock});
    const loot={type:'loot',source:'A Vale Keeper',item:'Synthetic Gem',sourceEvidence:{kind:'explicit-corpse'}};
    const context={live:true,zone:'Synthetic Vale',at:clock,logId:'test-source',cursor:101,visitId:'a'.repeat(32)};
    queue.consumeLog(loot,context);
    queue.consumeLog(loot,{...context,cursor:102,visitId:'b'.repeat(32)});
    const gem=()=>queue.snapshot().find(row=>row.name===loot.item);
    assert.equal(gem().sources.length,2);
    assert(queue.classifyVisit({visitId:context.visitId,decision:'raid'}));
    assert.deepEqual(gem().sources.map(row=>row.instance),['raid','unknown']);
    assert.equal(gem().instance,'unknown','A choice cannot scope a second visit to the same zone');
    queue.classifyVisit({visitId:'b'.repeat(32),decision:'normal'});
    assert.deepEqual(gem().sources.map(row=>row.instance),['raid','normal']);
    queue.consumeLog({...loot,item:'Another Synthetic Gem'},{...context,cursor:103});
    assert.equal(queue.snapshot().find(row=>row.name==='Another Synthetic Gem').sources[0].instance,'raid');
}

{
    const npc='Known Sentinel',item='Known Ring',zone='Known Vale',writes=[];
    const catalog={...pack,items:[{name:item,dropSources:[{name:npc,zone,instanceType:'normal'}]}],npcs:[{name:npc,zone,instanceType:'normal'}]};
    const queue=createContributionQueue({storage:{getItem:()=>null,setItem:(_,value)=>writes.push(JSON.parse(value))},getPack:()=>catalog,now:()=>clock});
    const context={live:true,zone,at:clock,logId:'synthetic-known-kill',cursor:1};
    const kill={type:'kill',victim:npc},loot={type:'loot',source:npc,item,sourceEvidence:{kind:'explicit-corpse'}};
    assert.equal(queue.consumeLog(kill,context).candidate,null);
    queue.consume({...logContributionObservation(kill,context,{now:clock}),sequence:42});
    assert.equal(queue.consumeLog(loot,{...context,cursor:2}).candidate,null,'An ordinary cached drop does not need another suggestion just because the log omits raid status');
    assert.deepEqual(queue.snapshot(),[]);
    assert.equal(writes.length,0,'A routine kill, its journal copy and covered loot never flash a pending draft save');
    const raid=queue.consumeLog(loot,{...context,cursor:3,instance:'raid'}).candidate;
    assert.deepEqual(raid.reasons,['missing-source'],'Normal coverage cannot hide an explicit raid source');
    assert.equal(writes.at(-1).cursor,42);
    assert.equal(writes.at(-1).seenLogIds.length,3,'The next admitted draft carries the accumulated cursors and IDs');
    const raidCatalog={...catalog,npcs:[...catalog.npcs,{name:npc,zone,instanceType:'raid'}]};
    const split=createContributionQueue({storage:null,getPack:()=>raidCatalog,now:()=>clock});
    assert.equal(split.consumeLog(loot,context).candidate?.instance,'unknown','A known raid variant leaves placement to the player');
}

assert.equal(contributionMembership(pack,'npc','Known Sentinel'),'present');
assert.equal(contributionMembership(pack,'npc','a Known Sentinel'),'missing','A grammatical article is not silently removed from a real NPC title');
assert.equal(contributionMembership(pack,'item','Known Ring +4'),'present');
assert.equal(contributionMembership({items:[],npcs:[],zones:[]},'zone','Hidden Vale'),'unknown');
consume('You have entered Hidden Vale.');assert.equal(find('Hidden Vale').membership,'missing');
consume('a copper watcher regards you indifferently (Lvl: 37)');
assert.equal(find('a copper watcher'),undefined,'Considering still informs Intel but creates no contribution');
assert(parser.snapshot().observed.some(npc=>npc.name==='a copper watcher'&&npc.level===37));
let npc,zone=find('Hidden Vale');assert.equal(zone.fields.knownNPCs,undefined);

parser.location={x:999,y:888,z:777};
const killed=consume('You have slain a copper watcher!');npc=find('a copper watcher');assert.deepEqual(killed.prompt,{candidateId:npc.id,name:'a copper watcher',zone:'Hidden Vale',spawnEvidenceId:npc.spawnRequest.evidenceId,armed:true,expiresAt:clock+300000});
assert.equal(npc.evidence[0].event,'kill');assert.equal(npc.evidence[0].logLine,`[${new Date(clock).toISOString()}] You have slain a copper watcher!`);
zone=find('Hidden Vale');assert.deepEqual(zone.fields.knownNPCs,{value:['a copper watcher'],confirmed:false});
assert(npc.relations.some(relation=>relation.type==='mob-zone'&&relation.evidence==='kill'&&!relation.confirmed));
assert.equal(find('a copper watcher').fields.location,undefined,'A cached player/kill position is never a spawn');
assert(consume('Your Location is 1, 2, 3').locationCaptured,'The next fresh /loc attaches to the automatically armed unknown kill');
assert.equal(q.armSpawnLocation(npc.id).ok,true);
const located=consume('Your Location is -10.5, 20.25, 3');assert.equal(located.locationCaptured.display,'-10.5, 20.25, 3');
npc=find('a copper watcher');assert.deepEqual(npc.fields.location,{value:'-10.5, 20.25, 3',confirmed:false});assert.equal(npc.spawnRequest.status,'captured');
assert.equal(npc.evidence.at(-1).event,'location');assert.match(npc.evidence.at(-1).logLine,/Your Location is -10\.5, 20\.25, 3$/);
const location=npc.relations.findLast(relation=>relation.type==='spawn-location');assert.deepEqual(location.location,{x:20.25,y:-10.5,z:3});assert.equal(location.evidence,'player-requested-next-loc');assert.equal(location.confirmed,false);
assert.equal(consume('Your Location is 100, 200, 300').locationCaptured,null,'One request consumes exactly one fresh location');
assert.equal(consume('You have slain a copper watcher!').prompt,null,'An existing request is not prompted on every kill');

const second=consume('You have slain a silver watcher!');assert(second.prompt);assert.equal(q.armSpawnLocation(second.prompt.candidateId).ok,true);
q=makeQueue();assert.equal(find('a silver watcher').spawnRequest.status,'requested');assert.equal(consume('Your Location is 4, 5, 6').locationCaptured,null,'Restart preserves the request, never an armed /loc listener');
assert.equal(q.armSpawnLocation(second.prompt.candidateId).ok,true);source='C:/Synthetic/eqlog_Other_server.txt';
assert.equal(consume('Your Location is 4, 5, 6').locationCaptured,null,'Changing log source cancels the targeted capture');
assert.equal(q.armSpawnLocation(second.prompt.candidateId).ok,true);consume('You have entered Other Vale.');consume('You have entered Hidden Vale.');
assert.equal(consume('Your Location is 4, 5, 6').locationCaptured,null,'Leaving and returning to the zone does not restore an old listener');
assert.equal(q.armSpawnLocation(second.prompt.candidateId).ok,true);clock+=300001;assert.equal(consume('Your Location is 4, 5, 6').locationCaptured,null,'Location requests time out');
const persistentSpawn=q.armSpawnLocation(second.prompt.candidateId,{persistent:true});assert.equal(persistentSpawn.persistent,true);assert.equal(persistentSpawn.expiresAt,null);
const boundary=q.spawnStatus();clock+=3600000;assert.equal(q.spawnStatus().candidateId,second.prompt.candidateId,'An explicit Contribute request keeps waiting beyond the automatic five-minute timeout');
const beforePersistent=feed('Your Location is 7, 8, 9');beforePersistent.context.cursor=boundary.cursor;assert.equal(q.consumeLog(beforePersistent.event,beforePersistent.context).locationCaptured,null,'Persistent capture still rejects a location at the pre-click cursor');
assert.equal(consume('Your Location is 7, 8, 9').locationCaptured.candidateId,second.prompt.candidateId,'The next fresh location completes the persistent request');
assert.equal(q.armSpawnLocation(second.prompt.candidateId,{persistent:true}).ok,true);q.cancelSpawnLocation();clock+=3600000;assert.equal(consume('Your Location is 7, 8, 9').locationCaptured,null,'Manual dismissal cancels a persistent request');
assert.equal(q.armSpawnLocation(second.prompt.candidateId,{persistent:true}).ok,true);const previousSource=source;source='C:/Synthetic/eqlog_PersistentOther_server.txt';assert.equal(consume('Your Location is 7, 8, 9').locationCaptured,null,'Persistent capture retains the log-source guard');source=previousSource;
assert.equal(q.armSpawnLocation(second.prompt.candidateId,{persistent:true}).ok,true);consume('You have entered Other Vale.');consume('You have entered Hidden Vale.');assert.equal(consume('Your Location is 7, 8, 9').locationCaptured,null,'Persistent capture retains the zone-transition guard');
assert.equal(q.armSpawnLocation(second.prompt.candidateId).ok,true);
q.update(second.prompt.candidateId,{playerText:'A factual description entered while waiting for the requested /loc.'});
const stale=feed('Your Location is 4, 5, 6');stale.context.at-=20000;assert.equal(q.consumeLog(stale.event,stale.context).locationCaptured,null);
const historical=feed('Your Location is 4, 5, 6');historical.context.live=false;assert.equal(q.consumeLog(historical.event,historical.context).locationCaptured,null);
assert(consume('Your Location is 4, 5, 6').locationCaptured,'A rejected stale/history sample does not consume the actual next location');

consume('You have looted a New Copper Gem from the corpse of a bronze keeper.');
const item=find('New Copper Gem'),keeper=find('a bronze keeper');assert(keeper);assert.deepEqual(keeper.fields.knownLoot,{value:['New Copper Gem'],confirmed:false});
assert.equal(item.sources[0].sourceEvidence,'explicit-corpse');assert(item.relations.some(relation=>relation.type==='zone-loot'));
zone=find('Hidden Vale');assert(zone.fields.knownLoot.value.includes('New Copper Gem'));assert(zone.fields.knownNPCs.value.includes('a bronze keeper'));
consume('You have slain a speculative watcher!');consume('You have looted a Speculative Gem.');
assert.equal(find('Speculative Gem').sources[0].sourceEvidence,'recent-kill');assert.equal(find('a speculative watcher').fields.knownLoot,undefined,'Proximity is not a verified drop table');
consume('You have received a Gift Gem from a traveling vendor.');assert.equal(find('Gift Gem').sources[0].sourceEvidence,'explicit-source');assert.equal(find('a traveling vendor'),undefined,'A named provider is not automatically a corpse/NPC drop');

const duplicate=feed('You have looted a Persistent Gem from the corpse of a bronze keeper.');q.consumeLog(duplicate.event,duplicate.context);const once=JSON.stringify(q.snapshot());
q=makeQueue();q.consumeLog(duplicate.event,duplicate.context);assert.equal(JSON.stringify(q.snapshot()),once,'Live log duplicate admission stays suppressed after queue restart');
const saved=values.get(CONTRIBUTION_QUEUE_KEY);assert(!saved.includes('C:/Synthetic')&&!saved.includes('eqlog_'),'Saved provenance contains a correlation token, not a private path');
assert(find('a bronze keeper').relations.some(relation=>relation.evidenceIds.length));
const persistent=find('Persistent Gem');q.update(persistent.id,{fields:{statLines:{value:['AC: 9'],confirmed:true}}});
q.consume({id:'synthetic-ocr',kind:'screen-read',owner:'contribution',subject:{kind:'item',name:'Persistent Gem'},input:{},fields:[{key:'name',value:'Persistent Gem'},{key:'statLines',value:['AC: 999']},{key:'iconId',value:42}],evidence:{text:'Synthetic observed examine'}});
assert.equal(q.snapshot().filter(candidate=>candidate.kind==='item'&&candidate.name==='Persistent Gem').length,1,'An OCR read with no zone enriches the log item draft');assert.equal(find('Persistent Gem').fields.iconId.value,42);assert.deepEqual(find('Persistent Gem').fields.statLines,{value:['AC: 9'],confirmed:true});
consume('You have entered Other Vale.');consume('You have looted a Persistent Gem from the corpse of a ruby keeper.');
assert.equal(q.snapshot().filter(candidate=>candidate.name==='Persistent Gem').length,1,'One exact item identity can accumulate observations from multiple zones');
assert.deepEqual(new Set(find('Persistent Gem').relations.filter(value=>value.type==='zone-loot').map(value=>value.zone)),new Set(['Hidden Vale','Other Vale']));
assert(find('a ruby keeper').fields.knownLoot.value.includes('Persistent Gem'));q=makeQueue();assert.equal(q.snapshot().filter(candidate=>candidate.name==='Persistent Gem').length,1);
consume('You have entered Hidden Vale.');
q.remove(find('a bronze keeper').id);consume('You have slain a bronze keeper!');assert.equal(find('a bronze keeper'),undefined,'Ignored drafts are not recreated by the new live log path');
consume('You have entered Known Vale.');assert.equal(consume('You have slain Known Sentinel!').prompt,null,'Existing wiki monsters do not get missing-monster requests');
assert.equal(find('Known Sentinel'),undefined);
assert.equal(logContributionObservation({type:'location',location:{x:1,y:2,z:null}},{live:true,at:clock},{now:clock}),null,'Unknown elevation is never zero');
const partial=createContributionQueue({getPack:()=>({items:[],npcs:[],zones:[]}),now:()=>clock,storage:{getItem:()=>null,setItem(){}}});const uncertain=partial.consumeLog({type:'kill',victim:'a catalog-unknown watcher'},{zone:'Unknown Vale',at:clock,cursor:1,live:true});assert.equal(uncertain.prompt,null);assert.equal(uncertain.candidate.membership,'unknown','Incomplete absence stays unknown and never emits a missing-page alert');

const broken=new Map([[CONTRIBUTION_QUEUE_KEY,'{broken private synthetic queue']]),warnings=[];
const corrupt=createContributionQueue({storage:{getItem:key=>broken.get(key),setItem:(key,value)=>broken.set(key,value)},onWarning:message=>warnings.push(message)});
corrupt.add({kind:'npc',name:'a recovery watcher'},true);assert.equal(broken.get(CONTRIBUTION_QUEUE_KEY),'{broken private synthetic queue');assert(warnings.some(value=>value.includes('preserved')));
const oldIgnore=JSON.stringify({schemaVersion:1,candidates:[],ignored:['item|retired gem|former vale']}),legacyStorage={getItem:()=>oldIgnore,setItem(){}};const ignoredLegacy=createContributionQueue({storage:legacyStorage});assert.equal(ignoredLegacy.add({kind:'item',name:'Retired Gem',zone:'Another Vale'}),null);assert.equal(ignoredLegacy.add({kind:'item',name:'Retired Gem'}),null,'Legacy zone-specific Ignore also suppresses an unzoned screenshot');assert(ignoredLegacy.add({kind:'item',name:'Retired Gem'},true));
const gap=q.add({kind:'item',name:'Synthetic Gap Relic (Exaltation)',fields:{tier:4}}),tierRead={id:'synthetic-tier-examine',kind:'ocr',owner:'contribution',subject:{kind:'item',name:'Synthetic Gap Relic (Exaltation)+4'},input:{},fields:[{key:'tier',value:4},{key:'hp',value:42},{key:'fraction',value:0}],evidence:{text:'Observed name: Synthetic Gap Relic (Exaltation)+4\nHP 42'}};
q.consume(tierRead);let enriched=q.snapshot().find(candidate=>candidate.id===gap.id);assert.equal(q.snapshot().filter(candidate=>candidate.name.startsWith('Synthetic Gap Relic')).length,1);assert.equal(enriched.name,'Synthetic Gap Relic (Exaltation)');assert.equal(enriched.fields.hp.value,42);assert.equal(enriched.fields.tier.value,4);assert(enriched.evidence.some(value=>value.text.includes('Synthetic Gap Relic (Exaltation)+4')));
const review=createItemBaseReview(enriched,{tier:4,fraction:0,choices:{HP:30},modifiersExcluded:true,reviewed:true}),recovery=applyItemBaseReview(enriched,review);q.update(gap.id,{...recovery,fields:{...recovery.fields,statLines:{...recovery.fields.statLines,confirmed:true},iconId:{value:18,confirmed:true},classes:{value:['WAR'],confirmed:false,edited:true}}});
q.consume({...tierRead,id:'synthetic-tier-replay'});enriched=q.snapshot().find(candidate=>candidate.id===gap.id);assert.equal(validateItemBaseReview(enriched).ok,true,'Equivalent name spacing/tier evidence preserves reviewed base recovery');
q.consume({...tierRead,id:'synthetic-tier-changed',subject:{kind:'item',name:'Synthetic Gap Relic (Exaltation) +4'},fields:[{key:'tier',value:4},{key:'fraction',value:0},{key:'hp',value:43},{key:'iconId',value:999},{key:'classes',value:['WIZ']}]});enriched=q.snapshot().find(candidate=>candidate.id===gap.id);assert.equal(validateItemBaseReview(enriched).ok,false,'Changed observed stats still invalidate the recovery fingerprint');assert.equal(enriched.fields.iconId.value,18);assert.deepEqual(enriched.fields.classes.value,['WAR']);
q.consume({...tierRead,id:'synthetic-tier-next',subject:{kind:'item',name:'Synthetic Gap Relic (Exaltation) +5'},fields:[{key:'tier',value:5}]});assert.equal(q.snapshot().find(candidate=>candidate.id===gap.id).fields.tier.value,5,'Observed tier remains an independent field rather than name duplication');
assert.equal(q.add({kind:'item',name:'Synthetic Literal +11'}).name,'Synthetic Literal');
for(const name of ['Synthetic Literal +12','Synthetic Literal +40'])assert.equal(q.add({kind:'item',name}).name,name,'Only the explicitly supported +0..11 suffix is identity decoration');
const named=q.add({kind:'item',name:'Synthetic Named Relic +10'});assert.equal(named.name,'Synthetic Named Relic');assert.equal(named.fields.tier.value,10);assert(named.evidence.some(value=>value.text.includes('Synthetic Named Relic +10')));
consume('You have entered Tiered Vale.');consume('You have looted a Synthetic Tier Drop (Exaltation) +4 from the corpse of a tier watcher.');assert.deepEqual(find('a tier watcher').fields.knownLoot.value,['Synthetic Tier Drop (Exaltation)']);assert.deepEqual(find('Tiered Vale').fields.knownLoot.value,['Synthetic Tier Drop (Exaltation)']);assert(find('Synthetic Tier Drop (Exaltation)').relations.some(value=>value.type==='drop-source'&&value.item==='Synthetic Tier Drop (Exaltation)'));assert(find('Synthetic Tier Drop (Exaltation)').evidence.some(value=>value.text.includes('(Exaltation) +4')),'Related link names use the exact base, original acquisition remains written evidence');
const oldTierIgnore=createContributionQueue({storage:{getItem:()=>JSON.stringify({schemaVersion:1,candidates:[],ignored:['item|retired tier gem +4|former vale']}),setItem(){}}});assert.equal(oldTierIgnore.add({kind:'item',name:'Retired Tier Gem'}),null);assert.equal(oldTierIgnore.add({kind:'item',name:'Retired Tier Gem+5',zone:'Elsewhere'}),null,'Legacy decorated Ignore applies to the exact same base identity');
{
    const legacy={id:'legacy-tier-draft',kind:'item',name:'Synthetic Legacy Relic (Exaltation) +3',title:'Synthetic Legacy Relic (Exaltation) +3',key:'item|synthetic legacy relic (exaltation) +3|legacy vale',aliasKeys:['item|old alias|legacy vale'],zone:'Legacy Vale',status:'needs-review',fields:{hp:{value:31,confirmed:false}},sources:[{npc:'a legacy keeper',zone:'Legacy Vale',sourceEvidence:'recent-kill',confirmed:false}],evidence:[{id:'legacy-observed',text:'Synthetic original evidence'}]};
    const variants=[{}, {id:'explicit-tier',fields:{...legacy.fields,tier:{value:5,confirmed:false}}},
        ...[{title:'A custom item title'},{planId:'saved-plan'},{status:'submitted'},{status:'partial'},{matchesReviewed:true},{baseRecovery:{reviewed:true}},{fields:{hp:{value:31,confirmed:true}}},{fields:{hp:{value:32,confirmed:false,edited:true}}},{sources:[{...legacy.sources[0],confirmed:true}]},{relations:[{type:'mob-zone',name:'a keeper',zone:'Legacy Vale',confirmed:true}]}].map((patch,index)=>({id:`protected-${index}`,...patch}))];
    for(const [index,patch]of variants.entries()){
        const prior={...structuredClone(legacy),...structuredClone(patch)},disk=new Map([[CONTRIBUTION_QUEUE_KEY,JSON.stringify({schemaVersion:1,sequence:7,cursor:19,candidates:[prior],ignored:[]})]]),store={getItem:key=>disk.get(key),setItem:(key,value)=>disk.set(key,value)},mount=()=>createContributionQueue({storage:store,now:()=>clock});
        const migrated=mount().snapshot()[0];assert.equal(migrated.id,prior.id);assert.deepEqual(migrated.sources,prior.sources);assert(migrated.aliasKeys.includes(legacy.aliasKeys[0])&&migrated.aliasKeys.includes(prior.key));assert.equal(migrated.fields.hp.value,prior.fields.hp.value);
        if(index<2){assert.equal(migrated.name,'Synthetic Legacy Relic (Exaltation)');assert.equal(migrated.title,migrated.name);assert.equal(migrated.fields.tier.value,index===1?5:3,'An explicit existing tier is never replaced from its title');assert(migrated.evidence.some(value=>value.text.includes(prior.name)));const persisted=JSON.parse(disk.get(CONTRIBUTION_QUEUE_KEY)).candidates[0];assert.equal(persisted.title,migrated.title);assert.deepEqual(mount().snapshot()[0],migrated,'The migration is durable and idempotent');}
        else{assert.equal(migrated.name,prior.name);assert.equal(migrated.title,prior.title);assert.deepEqual(migrated.fields,prior.fields);assert.deepEqual(migrated.evidence,prior.evidence,'Protected historical drafts are not renamed or re-evidenced');}
    }
}
const fullValues=new Map(),fullWarnings=[],full=createContributionQueue({storage:{getItem:key=>fullValues.get(key),setItem:(key,value)=>fullValues.set(key,value)},onWarning:value=>fullWarnings.push(value)});
const capacityEvidence=index=>({id:`synthetic-capacity-log-${index}`,kind:'game-log',capturedAt:'2026-11-26T17:00:00Z',input:{event:'item-link'},evidence:{text:`Synthetic capacity item link ${index}`}});
for(let n=0;n<CONTRIBUTION_AUTOMATIC_DRAFTS;n++)assert(full.add({kind:'item',name:`Synthetic capacity item ${n}`,evidence:capacityEvidence(n)}));
assert(full.add({kind:'item',name:'Synthetic overflow item',evidence:capacityEvidence(CONTRIBUTION_AUTOMATIC_DRAFTS)}));
assert.equal(full.snapshot().length,CONTRIBUTION_AUTOMATIC_DRAFTS);assert.equal(full.snapshot()[0].name,'Synthetic capacity item 1');
assert.equal(full.storageStatus().evictedDiscoveries,1);assert.deepEqual(fullWarnings,[],'Automatic discoveries roll off the oldest untouched log suggestion without a capacity error');
assert.equal(JSON.parse(fullValues.get(CONTRIBUTION_QUEUE_KEY)).candidates.at(-1).name,'Synthetic overflow item');
console.log('Contribution evidence: live log drafts/relationships, conservative sources, persistent dedup, explicit fresh targeted /loc, restart/source/zone/expiry guards and corruption preservation passed.');
