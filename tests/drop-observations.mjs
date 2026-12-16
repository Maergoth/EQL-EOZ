import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve,basename} from 'node:path';
import {createRequire} from 'node:module';
import {collectDropObservation,dropObservationCharacterName,dropObservationToken} from '../app/drop-observations.js';
import {dropObservationNameDisclosure} from '../app/drop-observation-settings.js';
import {EQLogParser} from '../app/parser.js';
const require=createRequire(import.meta.url),{DropObservationStorage,normalizeObservation,HOUR}=require('../desktop/drop-observation-storage.cjs'),{DropObservationHost,CHANNEL}=require('../desktop/drop-observation-host.cjs');
const pack={meta:{wikiEntitiesComplete:true,manifestVersion:'synthetic-v1'},wikiEntities:{items:['Known Ring'],npcs:['Known Guardian','Gtik'],titles:['Known Vale']},items:[{name:'Known Ring',wikiTitle:'Known Ring'}],npcs:[{name:'Known Guardian',wikiTitle:'Known Guardian'},{name:'Gtik',wikiTitle:'Gtik'}],zones:[{name:'Known Vale',wikiTitle:'Known Vale'}]};
let now=Date.UTC(2026,9,24,12),sequence=0;
const context=()=>({live:true,at:now,cursor:++sequence,logId:'C:/Private/Game/Logs/eqlog_Private_player.txt',sessionId:'local-private-session',server:'Synthetic',zone:'Known Vale',playerNames:['Private Player'],pack});
const kill=collectDropObservation({type:'kill',victim:'Known Guardian'},context(),{now});assert(kill);assert.equal(kill.npcTitle,'Known Guardian');assert.equal(kill.sourceKind,'kill-line');assert.equal(kill.item,'');
const loot=collectDropObservation({type:'loot',item:'Known Ring +3',quantity:2,source:'Known Guardian',sourceEvidence:{kind:'explicit-corpse'}},context(),{now});assert.equal(loot.itemTitle,'Known Ring');assert.equal(loot.tier,3);assert.equal(loot.quantity,2);assert.equal(loot.sourceKind,'explicit-corpse');
assert.equal(loot.item,'Known Ring');
assert.equal(loot.id,'obs-'+dropObservationToken(JSON.stringify([loot.sourceToken,loot.sessionToken,now,loot.sequence,'loot','Known Guardian','Known Ring +3',2])),'The original observed spelling still determines the event ID');
for(const [name,base,tier] of [
    ['Known Ring+0','Known Ring',0],
    ['Known Ring +10 (Exaltation)','Known Ring',10],
    ['Unknown Band +4','Unknown Band',4],
    ['Unknown Band +22','Unknown Band',undefined],
    ['Band (Exaltation)','Band (Exaltation)',undefined],
    ['Band +3 Copy','Band +3 Copy',undefined],
    ['+2','+2',undefined]
]){
    const event={type:'loot',item:name,source:'Known Guardian',sourceEvidence:{kind:'explicit-corpse'}},ctx=context();
    const report=collectDropObservation(event,ctx,{now});
    assert.equal(report.item,base);
    assert.equal(report.tier,tier);
    assert.equal(report.itemTitle,base==='Known Ring'?'Known Ring':undefined);
    assert.equal(normalizeObservation(report,{now}).item,base,'The native observation validator accepts the base identity');
    assert.deepEqual(collectDropObservation(event,ctx,{now}),report,'Repeated delivery is deterministic');
    assert.notEqual(collectDropObservation(event,context(),{now}).id,report.id,'Distinct occurrences survive pooling');
}
assert.equal(normalizeObservation({...loot,item:'Known Ring +3'},{now}).item,'Known Ring +3','Legacy pending payloads retain the observed rank');
const difficultyLoot=collectDropObservation(
    {type:'loot',item:'Known Ring',source:'Known Guardian',sourceEvidence:{kind:'explicit-corpse'}},
    {...context(),zone:'Known Vale 4 (Refined)',instance:'raid'},
    {now}
);
assert.equal(difficultyLoot.zone,'Known Vale');
assert.equal(difficultyLoot.zoneTitle,'Known Vale');
assert.equal(difficultyLoot.instance,'unknown','Automatic reports do not label difficulty or a caller-supplied instance as raid.');
const anchored={...context(),logContext:{visit:1,anchorAt:now,instance:'raid'}};
const reported=collectDropObservation({type:'kill',victim:'Known Guardian'},anchored,{now});
assert.equal(reported.instance,'raid');assert.match(reported.visitId,/^[0-9a-f]{32}$/);
const nextVisit=collectDropObservation({type:'kill',victim:'Known Guardian'},{...anchored,logContext:{visit:2,anchorAt:now,instance:'unknown'}},{now});
assert.notEqual(nextVisit.visitId,reported.visitId);assert.equal(nextVisit.instance,'unknown');
const reportedZone=(zone,zonePack)=>collectDropObservation(
    {type:'loot',item:'Known Ring',source:'The Known Guardian',sourceEvidence:{kind:'explicit-corpse'}},
    {...context(),zone,pack:zonePack},
    {now}
);
const sebilisPack={...pack,zones:[
    {name:'Old Sebilis',aliases:['sebilis']},{name:'New Sebilis Expedition',aliases:['newsebexp']}
]};
for(const zone of ['Old Sebilis','Sebilis','Ruins of Sebilis','The Ruins of Sebilis','The Ruins of Sebilis - Solo','The Ruins of Sebilis - Group']){
    const report=reportedZone(zone,sebilisPack);
    assert.equal(report.zone,zone,'The observed zone label remains in the schema-1 report');
    assert.equal(report.zoneTitle,'Old Sebilis');
    assert.equal(report.instance,'unknown');
    assert.equal(normalizeObservation(report,{now}).zone,zone);
}
assert.equal(reportedZone('New Sebilis Expedition',sebilisPack).zoneTitle,'New Sebilis Expedition');
for(const zone of ['The Ruins of Sebilis - Raid','Ruins of Sebilis Annex','New Sebilis Expedition - Solo','Known Vale - Group']){
    assert.equal(reportedZone(zone,sebilisPack).zone,zone,'Other zone names and suffixes remain distinct');
}
for(const [logged,other] of [['Mana Robe','Manna Robe'],['Manna Robe','Mana Robe']]){
    const event={type:'loot',item:logged+' +2',source:'Known Guardian',sourceEvidence:{kind:'explicit-corpse'}};
    const alias={...pack,items:[{name:logged,wikiTitle:other}]};
    const report=collectDropObservation(event,{...context(),pack:alias},{now});
    assert.equal(report.item,logged);
    assert.equal(report.itemTitle,undefined,'A competing spelling cannot override the observed robe');
    assert.equal(report.tier,2);
    const exact={...pack,items:[{name:logged,wikiTitle:logged}]};
    assert.equal(collectDropObservation(event,{...context(),pack:exact},{now}).itemTitle,logged);
}
const genuineAlias={...pack,items:[{name:'Other Ring',wikiTitle:'Original Ring'}]};
assert.equal(collectDropObservation({type:'loot',item:'Other Ring',source:'Known Guardian',sourceEvidence:{kind:'explicit-corpse'}},
    {...context(),pack:genuineAlias},{now}).itemTitle,'Original Ring','Other verified aliases still resolve');
const redirectPack={...pack,wikiEntities:{...pack.wikiEntities,titles:['Known Vale','The Known Vale']}};
const redirectLoot=reportedZone('The Known Vale 4 (Refined)',redirectPack);
assert.equal(redirectLoot.zone,'Known Vale','A flat redirect title and numbered difficulty use the canonical zone record.');
assert.equal(redirectLoot.zoneTitle,'Known Vale');
assert.equal(redirectLoot.npc,'The Known Guardian','Zone matching does not alter the NPC name.');
assert.equal(reportedZone('The Known Vale 27(New difficulty label)',redirectPack).zoneTitle,'Known Vale');
const prefixedPack={...pack,zones:[{name:'The Quiet Vale',wikiTitle:'The Quiet Vale'}]};
assert.equal(reportedZone('Quiet Vale',prefixedPack).zoneTitle,'The Quiet Vale');
const exactPack={...pack,zones:[...pack.zones,{name:'The Known Vale',wikiTitle:'The Known Vale'}]};
assert.equal(reportedZone('The Known Vale',exactPack).zoneTitle,'The Known Vale','Distinct exact zone titles take precedence.');
const aliasPack={...pack,zones:[...pack.zones,{name:'Other Vale',wikiTitle:'Other Vale',aliases:['The Known Vale']}]};
assert.equal(reportedZone('The Known Vale',aliasPack).zoneTitle,'Other Vale','An explicit catalog alias takes precedence.');
const ambiguousPack={...pack,zones:[{name:'First Vale',aliases:['Shared Vale']},{name:'Second Vale',aliases:['Shared Vale']}]};
for(const [zone,zonePack] of [['The Missing Vale',pack],['The Shared Vale',ambiguousPack],['Shared Vale',ambiguousPack]]){
    const unmatched=reportedZone(zone,zonePack);
    assert.equal(unmatched.zone,zone);
    assert.equal(unmatched.zoneTitle,undefined,'Missing and ambiguous matches retain the reported zone.');
}
const publicContext={...context(),includeCharacterName:true,characterNameSupported:true,configuredCharacter:{name:'Configured Character',server:'Synthetic'},detectedCharacter:'configured character'};
assert.equal(dropObservationCharacterName(publicContext),'Configured Character');
assert.equal(collectDropObservation({type:'kill',victim:'Known Guardian'},publicContext,{now}).characterName,'Configured Character');
for(const patch of [{includeCharacterName:false},{includeCharacterName:undefined},{characterNameSupported:false},{characterNameSupported:undefined},{configuredCharacter:null},{detectedCharacter:'Other Character'},{detectedCharacter:''},{configuredCharacter:{name:'C:private'}},{configuredCharacter:{name:'private/path'}},{configuredCharacter:{name:'https://private'}},{configuredCharacter:{name:'Bad\nName'}},{configuredCharacter:{name:'a'.repeat(121)}}]){
    const event=collectDropObservation({type:'kill',victim:'Known Guardian'},{...publicContext,...patch},{now});assert(!Object.hasOwn(event,'characterName'),'No public name without consent, current capability and matching registered identity');
}
assert(!Object.hasOwn(kill,'characterName'),'Existing collection never invents a character name');
assert(dropObservationNameDisclosure({characterNameSupported:true},publicContext.configuredCharacter,publicContext.detectedCharacter).includes('Public character name: Configured Character.'));
assert(dropObservationNameDisclosure({characterNameSupported:false},null,'Private Player').includes('No registered character selected'));
assert(dropObservationNameDisclosure({characterNameSupported:true},publicContext.configuredCharacter,'Other').includes('name is omitted'));
assert(!JSON.stringify([kill,loot]).includes('Private'));assert(!JSON.stringify([kill,loot]).includes('C:/'));assert(!JSON.stringify([kill,loot]).includes('sessionId'));
for(const changes of [{live:false},{at:now-11000},{at:now+3000},{cursor:undefined}])assert.equal(collectDropObservation({type:'kill',victim:'Known Guardian'},{...context(),...changes},{now}),null);
for(const name of ['Private Player','YOU','Jtik'])assert.equal(collectDropObservation({type:'kill',victim:name},context(),{now}),null);
assert(collectDropObservation({type:'kill',victim:'Gtik'},context(),{now}),'A positive wiki NPC beats generated-name suppression');
for(const name of ["Private Player's pet",'A Private Player’s PET!',"Private Player's pet's corpse",'A loathling lich pet',"a synthetic lich's pet",'A loathling lich pet’s corpse']){
    const knownPetContext={...context(),pack:{...pack,npcs:[...pack.npcs,{name}],wikiEntities:{...pack.wikiEntities,npcs:[...pack.wikiEntities.npcs,name]}}};
    assert.equal(collectDropObservation({type:'kill',victim:name},knownPetContext,{now}),null,'Explicit pet kills stay excluded even with cached membership');
    const petLoot=collectDropObservation({type:'loot',item:'Known Ring',source:name,sourceEvidence:{kind:'explicit-corpse'}},knownPetContext,{now});
    assert.equal(petLoot.npc,'');assert.equal(petLoot.sourceKind,'unknown');assert(!JSON.stringify(petLoot).includes('Private'),'Pet owners are never uploaded as NPC source names');
}
assert(collectDropObservation({type:'kill',victim:"Captain's guard"},context(),{now}));
for(const patch of [{isPlayer:true},{victimIsPlayer:true},{targetType:'player'},{isPet:true}])assert.equal(collectDropObservation({type:'kill',victim:'Known Guardian',...patch},context(),{now}),null);
const unknown=collectDropObservation({type:'loot',item:'Known Ring',source:'Private Player',sourceEvidence:{kind:'recent-kill'}},context(),{now});assert.equal(unknown.npc,'');assert.equal(unknown.sourceKind,'unknown');
const otherPlayerCorpse=collectDropObservation({type:'loot',item:'Known Ring',source:'Other Known Player',sourceEvidence:{kind:'explicit-corpse'}},{...context(),playerNames:['Private Player','Other Known Player']},{now});assert.equal(otherPlayerCorpse.npc,'');assert.equal(otherPlayerCorpse.sourceKind,'unknown','Another known player never becomes a public NPC drop source');assert(!JSON.stringify(otherPlayerCorpse).includes('Other Known Player'));
const original=context(),sameEvent={type:'kill',victim:'Known Guardian'};assert.equal(collectDropObservation(sameEvent,original,{now}).id,collectDropObservation(sameEvent,original,{now}).id);assert.notEqual(collectDropObservation(sameEvent,context(),{now}).id,kill.id);
const parser=new EQLogParser();parser.parse(`[${new Date(now).toISOString()}] You have entered Known Vale.`);const realKill=parser.parse(`[${new Date(now).toISOString()}] You have slain Known Guardian!`);assert(collectDropObservation(realKill,context(),{now}));
assert.throws(()=>normalizeObservation({...kill,path:'C:/secret'},{now}));assert.throws(()=>normalizeObservation({...kill,npc:'C:/secret'},{now}));assert.throws(()=>normalizeObservation({...kill,quantity:2},{now}));assert.throws(()=>normalizeObservation({...loot,quantity:1001},{now}));assert.throws(()=>normalizeObservation({...kill,observedAt:'2026-02-31T00:00:00Z'},{now}));
assert.equal(normalizeObservation({...kill,observedAt:'1970-01-01T00:00:00Z'},{now}).observedAt,'1970-01-01T00:00:00.000Z','Old offline observations survive');
assert(!Object.hasOwn(normalizeObservation(kill,{now}),'characterName'),'Absent name stays absent in old schema-1 event hashes');
assert.equal(normalizeObservation({...kill,characterName:'  Configured Character  '},{now}).characterName,'Configured Character');
assert.equal(normalizeObservation({...kill,characterName:'\u{10000}'.repeat(120)},{now}).characterName.length,240,'The public-name limit counts Unicode codepoints consistently with PHP');
for(const characterName of [null,undefined,'',' '.repeat(3),'a'.repeat(121),'C:private','C:/private','private/path','private\\path','https://private','Bad\nName','\ud800'])assert.throws(()=>normalizeObservation({...kill,characterName},{now}));

const directory=await mkdtemp(join(tmpdir(),'eoz-drop-outbox-unit-')),user={id:7,name:'Synthetic Editor'},other={id:8,name:'Other Editor'};
const receipt=(batch,owner,parts={})=>({schemaVersion:1,batchId:batch.batchId,account:owner,accepted:batch.events.map(event=>event.id),duplicates:[],conflicts:[],rejected:[],receivedAt:new Date(now).toISOString(),...parts});
let serial=0;const id=()=>`synthetic-batch-${++serial}`;
try{
    const store=new DropObservationStorage({directory:join(directory,'storage'),now:()=>now,id});await store.initialize();assert.equal(store.status().enabled,true);assert.equal(store.status().includeCharacterName,false);
    const events=Array.from({length:4},(_,i)=>({...kill,id:`synthetic-event-${i}`}));await store.append(events,user);assert.equal((await store.append(events,user)).duplicates,4);assert.equal((await store.append([{...events[0],npc:'Changed'}],user)).conflicts,1);assert.equal(store.status().pending,4);
    const batch=await store.prepareBatch(user,'0.9.8');await store.close();const legacy=JSON.parse(await readFile(store.file,'utf8'));delete legacy.includeCharacterName;await writeFile(store.file,JSON.stringify(legacy));const restart=new DropObservationStorage({directory:join(directory,'storage'),now:()=>now,id});await restart.initialize();assert.equal(restart.status().includeCharacterName,false,'Legacy stores default to no public names without changing event/batch hashes');assert.deepEqual(await restart.prepareBatch(user,'changed-version'),batch,'Retry uses original stable batch/content/version after restart');assert.equal(await restart.prepareBatch(other,'0.9.8'),null,'Another account cannot claim bound observations');
    const before=await readFile(restart.file,'utf8');
    for(const bad of [receipt(batch,other),receipt(batch,user,{accepted:[]}),receipt(batch,user,{accepted:[...batch.events.map(event=>event.id),'foreign-event-id']}),receipt(batch,user,{duplicates:[batch.events[0].id]}),receipt(batch,user,{batchId:'different-batch-id'})]){await assert.rejects(restart.acknowledge(batch,user,bad));assert.equal(await readFile(restart.file,'utf8'),before,'Invalid ACK never erases or alters pending data');}
    const altered=structuredClone(batch);altered.events[0].npc='Different payload';await assert.rejects(restart.acknowledge(altered,user,receipt(batch,user)));assert.equal(await readFile(restart.file,'utf8'),before,'Payload hash is checked independently of valid receipt IDs');
    await restart.acknowledge(batch,user,receipt(batch,user,{accepted:[events[0].id],duplicates:[events[1].id],conflicts:[events[2].id],rejected:[{id:events[3].id,code:'invalid-event'}]}));assert.equal(restart.status().pending,0);assert.equal(restart.status().acknowledged,2);assert.equal(restart.status().conflicts,1);assert.equal(restart.status().rejected,1);assert.equal((await restart.append([events[0]],user)).duplicates,1,'Acknowledged IDs remain deduplicated locally');await restart.configure(false);assert.equal((await restart.append([loot],user)).disabled,true);await restart.close();
    const restored=new DropObservationStorage({directory:join(directory,'storage'),now:()=>now,id});await restored.initialize();assert.equal(restored.status().enabled,false);assert.equal(restored.status().conflicts,1);assert.equal(restored.status().rejected,1);await restored.close();
    const corruptDir=join(directory,'corrupt'),corrupt=new DropObservationStorage({directory:corruptDir,now:()=>now,id});await corrupt.initialize();await writeFile(corrupt.file,'{broken synthetic');await corrupt.close();const blocked=new DropObservationStorage({directory:corruptDir,now:()=>now,id});assert((await blocked.initialize()).error);await assert.rejects(blocked.append([kill]));assert.equal(await readFile(blocked.file,'utf8'),'{broken synthetic');await blocked.close();
    const io=require('node:fs/promises');let failRename=false;const atomic=new DropObservationStorage({directory:join(directory,'atomic'),now:()=>now,id,io:{...io,rename:async(...args)=>{if(failRename)throw Error('Synthetic disk failure');return io.rename(...args);}}});await atomic.initialize();await atomic.append([kill],user);const oldDisk=await readFile(atomic.file,'utf8');failRename=true;await assert.rejects(atomic.append([loot],user));assert.equal(atomic.status().pending,1);assert.equal(await readFile(atomic.file,'utf8'),oldDisk);assert.equal((await readdir(join(directory,'atomic'))).filter(name=>name.endsWith('.tmp')).length,0);failRename=false;const finalAppend=atomic.append([loot],user);await Promise.all([finalAppend,atomic.close()]);const atomicRestart=new DropObservationStorage({directory:join(directory,'atomic'),now:()=>now,id});await atomicRestart.initialize();assert.equal(atomicRestart.status().pending,2,'Immediate close drains accepted atomic writes');await atomicRestart.close();
    const bytesStore=new DropObservationStorage({directory:join(directory,'bytes'),now:()=>now,id}),wide='界'.repeat(230);await bytesStore.initialize();await bytesStore.append(Array.from({length:100},(_,index)=>({...kill,id:`synthetic-wide-${index}`,zone:wide,zoneTitle:wide,npc:wide,npcTitle:wide,server:'界'.repeat(80),catalogVersion:'界'.repeat(120)})),user);const boundedBatch=await bytesStore.prepareBatch(user,'0.9.8');assert(boundedBatch.events.length<100);assert(Buffer.byteLength(JSON.stringify(boundedBatch))<262144,'Multibyte names split into smaller API envelopes without dropping pending records');await bytesStore.acknowledge(boundedBatch,user,receipt(boundedBatch,user));assert.equal(bytesStore.status().pending,100-boundedBatch.events.length);await bytesStore.close();

    const sent=[];let calls=0,release=null,heldBatch=null,mode='accept',currentUser=user,supportsNames=false;const handlers=new Map(),main={isDestroyed:()=>false,webContents:{mainFrame:{url:'http://127.0.0.1:1234/'}}};
    const client={status:async()=>({authenticated:true,user:currentUser}),observationStatus:async()=>({schemaVersion:1,enabled:true,available:true,account:currentUser,limits:{hourlyBatches:12,optionalEventFields:supportsNames?['characterName']:[]}}),submitObservations:async(batch,{expectedUser})=>{calls++;sent.push({batchId:batch.batchId,expectedUser});assert.deepEqual(expectedUser,currentUser);if(mode==='hold'){heldBatch=batch;return new Promise(resolve=>release=()=>resolve(receipt(batch,expectedUser)));}if(mode==='fail')throw Error('unknown-write');return receipt(batch,expectedUser,{accepted:[],duplicates:batch.events.map(event=>event.id)});}};
    const host=new DropObservationHost({electron:{ipcMain:{handle:(channel,fn)=>handlers.set(channel,fn),removeHandler:channel=>handlers.delete(channel)}},origin:'http://127.0.0.1:1234',getMainWindow:()=>main,stateDir:join(directory,'host'),storage:new DropObservationStorage({directory:join(directory,'host'),now:()=>now,id}),client,version:'0.9.8',now:()=>now,autoStart:false});await host.ready;await host.accountChanged({authenticated:true,user});const invoke=handlers.get(CHANNEL),event={sender:main.webContents,senderFrame:main.webContents.mainFrame};
    for(const patch of [{sender:{}},{senderFrame:{url:main.webContents.mainFrame.url}},{senderFrame:{url:'http://127.0.0.1:1234/overlay.html'}}])await assert.rejects(invoke({...event,...patch},'status'),/main app/);
    await assert.rejects(invoke(event,'configure',{enabled:true,path:'other'}));await assert.rejects(invoke(event,'collect',{events:[kill],username:'spoof'}));await invoke(event,'collect',{events:[kill]});
    now+=59_999;await host.tick();assert.equal(calls,0,'The first observation waits for the minute boundary');
    now++;await host.tick();assert.equal(calls,1,'The first batch uploads after a minute');now+=HOUR;await host.tick();assert.equal(calls,1);assert.equal(host.status().pending,0);await host.tick();assert.equal(calls,1,'Repeated polling does not resubmit within the hour');
    const next={...loot,id:'synthetic-held-loot'};await invoke(event,'collect',{events:[next]});now+=HOUR;mode='hold';const inflight=host.tick();while(!release)await new Promise(resolve=>setImmediate(resolve));
    now+=20_000;
    await host.accountChanged({authenticated:false,user:null});release();await inflight;
    assert.equal(host.status().pending,1,'Logout during upload retains an unacknowledged batch');
    assert.equal(host.status().nextAttemptAt,now+60_000,'A slow interrupted upload also waits a full minute');
    currentUser=other;await host.accountChanged({authenticated:true,user:other});now+=HOUR;mode='accept';await host.tick();assert.equal(calls,2,'Another account never uploads the old account batch');assert.equal(host.status().pending,1);
    currentUser=user;await host.accountChanged({authenticated:true,user});now+=HOUR;await host.tick();assert.equal(calls,3);assert.equal(host.status().pending,0);assert.equal(host.storage.state.receipts.find(value=>value.id===next.id)?.id,next.id);assert.equal(sent.at(-1).batchId,heldBatch.batchId,'The old account retries the identical saved batch');assert.deepEqual(sent.at(-1).expectedUser,user);
    await invoke(event,'collect',{events:[{...kill,id:'synthetic-network-kill'}]});now+=HOUR;mode='fail';await host.tick();assert.equal(host.status().pending,1);const failedCalls=calls;await host.tick();assert.equal(calls,failedCalls);now+=HOUR;mode='accept';await host.tick();assert.equal(host.status().pending,0,'Unknown-write retries reconcile exact IDs rather than erasing them');
    await invoke(event,'configure',{enabled:false});assert.equal((await invoke(event,'collect',{events:[loot]})).disabled,true);assert(!JSON.stringify(await invoke(event,'status')).includes('Known Guardian'),'Status never exposes archived observations');
    await invoke(event,'configure',{enabled:true,includeCharacterName:true});supportsNames=true;await host.refreshCapability();assert.equal(host.status().characterNameSupported,true);assert.equal(host.status().includeCharacterName,true);
    await invoke(event,'collect',{events:[{...kill,id:'synthetic-public-name',characterName:'Configured Character'}]});now+=HOUR;mode='fail';await host.tick();const namedBatch=structuredClone(host.storage.state.batches[0]);assert.equal(namedBatch.events[0].characterName,'Configured Character');
    await invoke(event,'configure',{includeCharacterName:false});supportsNames=false;await host.refreshCapability();assert.equal(host.status().characterNameSupported,false);assert.equal(host.status().includeCharacterName,false);
    await invoke(event,'collect',{events:[{...kill,id:'synthetic-unnamed-after-opt-out'}]});now+=HOUR;mode='accept';await host.tick();assert.equal(host.status().pending,1,'Old server still receives unnamed observations while the named batch waits');assert.deepEqual(host.storage.state.batches[0],namedBatch,'Opt-out and lost capability never strip or rewrite an immutable named batch');assert(host.status().error.includes('retained unchanged'));
    await host.close();const nameRestart=new DropObservationStorage({directory:join(directory,'host'),now:()=>now,id});await nameRestart.initialize();assert.equal(nameRestart.status().includeCharacterName,false);assert.deepEqual(await nameRestart.prepareBatch(user,'new-version',{characterNameSupported:true}),{schemaVersion:1,batchId:namedBatch.batchId,clientVersion:namedBatch.clientVersion,events:namedBatch.events},'Restart retains the exact named batch and preference');await nameRestart.close();assert.equal(handlers.has(CHANNEL),false);assert.equal((await readdir(join(directory,'host'))).filter(name=>name.endsWith('.tmp')).length,0);
    const startupDirectory=join(directory,'startup'),startupStore=new DropObservationStorage({directory:startupDirectory,now:()=>now,id});await startupStore.initialize();await startupStore.append([{...kill,id:'synthetic-overdue-kill'}],user);await startupStore.close();now+=2*HOUR;const callsBeforeStart=calls;
    const startup=new DropObservationHost({electron:{ipcMain:{handle:(channel,fn)=>handlers.set(channel,fn),removeHandler:channel=>handlers.delete(channel)}},origin:'http://127.0.0.1:1234',getMainWindow:()=>main,stateDir:startupDirectory,storage:new DropObservationStorage({directory:startupDirectory,now:()=>now,id}),client,version:'0.9.8',now:()=>now,setIntervalImpl:()=>({unref(){}}),clearIntervalImpl:()=>{}});await startup.ready;
    now+=60_000;await startup.tick();assert.equal(calls,callsBeforeStart+1,'Saved observations flush once in the first minute after startup');assert.equal(startup.status().pending,0);await startup.close();
    console.log('Drop observations: fresh parser privacy/pet filtering; atomic independent restart outbox; exact account/hash/ACK retention; rejected/conflict preservation; hourly due/backoff; logout/account-switch isolation and exact-main IPC passed.');
}finally{assert.equal(dirname(resolve(directory)),resolve(tmpdir()));assert(basename(directory).startsWith('eoz-drop-outbox-unit-'));await rm(directory,{recursive:true,force:true});}
