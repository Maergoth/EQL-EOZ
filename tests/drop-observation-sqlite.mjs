import assert from 'node:assert/strict';
import {visitZoneIndex,zoneHasRaidHeader} from '../app/zone-identity.js';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile,writeFile,readdir,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
import {createHash} from 'node:crypto';

const require=createRequire(import.meta.url),{DatabaseSync}=require('node:sqlite');
const {SQLiteDropObservationStorage}=require('../desktop/drop-observation-sqlite.cjs');
const {DropObservationStorage,HOUR}=require('../desktop/drop-observation-storage.cjs');
const {DropObservationHost}=require('../desktop/drop-observation-host.cjs');
const temporary=await mkdtemp(join(tmpdir(),'eoz-observation-sqlite-')),opened=new Set();
let now=Date.UTC(2026,10,21,12),serial=0;
const user={id:7,name:'Synthetic Observer'},other={id:8,name:'Other Synthetic Observer'};
const event=(number,changes={})=>({id:`synthetic-event-${String(number).padStart(8,'0')}`,kind:'loot',observedAt:new Date(now-20000000+number*1000).toISOString(),server:'Synthetic',zone:'Synthetic Vale',npc:'Synthetic Guardian',item:'Synthetic Token',quantity:1,instance:'unknown',sourceKind:'explicit-corpse',...changes});
const receipt=(batch,owner=user,changes={})=>({schemaVersion:1,batchId:batch.batchId,account:owner,accepted:batch.events.map(value=>value.id),duplicates:[],conflicts:[],rejected:[],receivedAt:new Date(now).toISOString(),...changes});
async function open(name){const directory=join(temporary,name),store=new SQLiteDropObservationStorage({directory,now:()=>now,id:()=>`synthetic-batch-${++serial}`});opened.add(store);const status=await store.initialize();assert.equal(status.error,null,`${name} initializes`);return store;}
async function close(store){await store.close();opened.delete(store);}
const inspect=(store,fn)=>{const database=new DatabaseSync(store.file,{readOnly:true});try{return fn(database);}finally{database.close();}};
try{
    const oldCoins=new DropObservationStorage({directory:join(temporary,'coins'),now:()=>now,id:()=>`legacy-coin-${++serial}`});
    const payout={item:'platinum 2 gold 5 silver 2 copper',itemTitle:'Platinum 2 gold 5 silver 2 copper',quantity:27};
    await oldCoins.initialize();await oldCoins.append([event(1,payout)],user);
    const frozenCoins=await oldCoins.prepareBatch(user,'old-version');
    await oldCoins.append([event(2,payout)],user);await oldCoins.close();
    let coins=await open('coins');
    assert.deepEqual(await coins.prepareBatch(user,'new-version'),frozenCoins,'Previously issued retries are immutable');
    await coins.acknowledge(frozenCoins,user,receipt(frozenCoins));
    const normalized=await coins.prepareBatch(user,'new-version');
    assert.equal(normalized.events[0].item,'Coin');assert.equal(normalized.events[0].quantity,1);
    assert.equal(normalized.events[0].itemTitle,undefined);
    await close(coins);coins=await open('coins');
    assert.deepEqual(await coins.prepareBatch(user,'new-version'),normalized);
    await coins.acknowledge(normalized,user,receipt(normalized));
    assert.equal((await coins.append([event(2,payout)],user)).duplicates,1);
    await close(coins);
    const first='a'.repeat(32),second='b'.repeat(32),marked='c'.repeat(32),third='d'.repeat(32);
    // Only proof on a zone page may open a visit prompt. Reuse the actual
    // worker and the host handler for both a saved backlog and new arrivals.
    {
        const catalog={zones:[{name:'Synthetic Vale',aliases:['vale','shared']},{name:'Plain',aliases:['shared']},
            {name:'Old Sebilis',aliases:['sebilis']},{name:'Ancient Town'},{name:'Boss Camp'}],
            wikiRelationshipCoverage:{
                'Synthetic Vale':{kind:'zone',hasRaidHeader:true,scopes:[]},
                Plain:{kind:'zone',hasRaidHeader:false,scopes:[{instance:'raid'}]},
                'Old Sebilis':{kind:'zone',schemaVersion:1,scopes:[{instance:'raid',field:'unique_items'}]},
                'Boss Camp':{kind:'npc',hasRaidHeader:true,scopes:[{instance:'raid'}]}
            },npcs:[{name:'Dragon',zone:'Ancient Town',raidInstance:true}]};
        const index=visitZoneIndex(catalog);
        for(const name of ['vale','Synthetic Vale','The Ruins of Sebilis - Group','sebilis'])assert(zoneHasRaidHeader(index,name),name);
        for(const name of ['Boss Camp','Plain','shared','Ancient Town','Synthetic','Missing',''])assert(!zoneHasRaidHeader(index,name),name);
        const archive=await open('zone-backlog');
        const held=Array.from({length:134},(_,i)=>event(1000+i,{visitId:(i+1).toString(16).padStart(32,'0'),zone:i===122?'vale':'Plain'}));
        for(let i=0;i<held.length;i+=75)await archive.append(held.slice(i,i+75),user);
        await archive.append([event(50,{visitId:first,zone:'Plain'})],other);
        await archive.append([event(51,{visitId:second,zone:'Ancient Town'})]);
        await close(archive);
        const storage=await open('zone-backlog'),origin='http://127.0.0.1:1234';
        const sender={mainFrame:{url:origin+'/'},send(){}},ipc={sender,senderFrame:sender.mainFrame};
        let available=false;
        const host=new DropObservationHost({electron:{ipcMain:{handle(){}}},origin,storage,now:()=>now,autoStart:false,client:{},
            getMainWindow:()=>({isDestroyed:()=>false,webContents:sender}),getCatalog:async()=>available?catalog:null});
        host.owner=user;
        const waiting=()=>host.handle(ipc,'waiting-visits');
        assert.deepEqual(await waiting(),[]);
        assert.equal(storage.status().held,136,'An unavailable catalog must not discard waiting questions');
        available=true;
        const choices=await waiting();
        assert.deepEqual(choices.map(c=>c.zone),['vale']);
        assert.equal(storage.status().held,2);
        assert.equal(await storage.visitDecision(first,other),null,'Leave other accounts untouched');
        assert.equal(await storage.visitDecision(second,user),'unknown','Unmarked reports stay unclassified');
        assert.equal(await storage.visitDecision(second,other),'unknown','No automatic claim of signed-out visits');
        await host.handle(ipc,'decide-visit',{id:choices[0].id,decision:'raid'});
        const fresh=await host.handle(ipc,'collect',{events:[
            event(201,{visitId:third,zone:'Plain'}),event(202,{visitId:marked,zone:'Boss Camp',instance:'raid'}),
            event(203,{visitId:'e'.repeat(32),zone:'sebilis'}),event(204,{visitId:'f'.repeat(32),zone:'Unknown location'})
        ]});
        assert.equal(fresh.stored,4);
        assert.deepEqual((await waiting()).map(c=>c.zone),['sebilis']);
        assert.equal(await storage.visitDecision(marked,user),'raid');
        assert.equal(await storage.visitDecision(third,user),'unknown');
        assert.equal(await storage.visitDecision(held[122].visitId,user),'raid');
        assert.equal((await storage.append([held[0]],user,index)).duplicates,1);
        const frozen=await storage.prepareBatch(user,'1.1.14');
        assert.equal(frozen.events[0].instance,'unknown');
        assert.deepEqual(await storage.prepareBatch(user,'1.1.14'),frozen);
        await close(storage);
    }
    let visits=await open('visits');
    const kill=event(1,{kind:'kill',item:'',sourceKind:'kill-line',visitId:first});
    await visits.append([kill,event(2,{visitId:first}),event(3,{visitId:second})],user);
    assert.equal(visits.status().held,3);
    assert.equal(await visits.prepareBatch(user,'1.0.27'),null);
    await close(visits);visits=await open('visits');
    const [one,two]=await visits.waitingVisits(user);
    assert.equal(one.zone,two.zone);assert.notEqual(one.id,two.id);
    assert.deepEqual(await visits.waitingVisits(other),[]);assert.deepEqual(await visits.waitingVisits(null),[]);
    await assert.rejects(visits.decideVisit(one.id,'normal',other));
    await assert.rejects(visits.decideVisit(one.id,'something',user));
    assert.equal((await visits.decideVisit(one.id,'raid',user)).released,2);
    await visits.append([event(4,{visitId:first}),event(5,{visitId:marked,instance:'raid'})],user);
    const autoRaid=await visits.prepareBatch(user,'1.0.27');
    assert.deepEqual(autoRaid.events.map(row=>row.id),[event(5).id],'Visits do not mix even when both are raids in the same zone');
    await visits.acknowledge(autoRaid,user,receipt(autoRaid));
    const split=await visits.prepareBatch(user,'1.0.27',{maxEvents:2});
    assert.equal(split.events.length,2);assert(split.events.every(row=>row.instance==='raid'&&!Object.hasOwn(row,'visitId')));
    await assert.rejects(visits.decideVisit(one.id,'normal',user));
    await close(visits);visits=await open('visits');
    assert.deepEqual(await visits.prepareBatch(user,'1.0.27'),split,'Retry is frozen across restart');
    const continued=await visits.append([event(12,{kind:'kill',item:'',sourceKind:'kill-line',visitId:first})],user);
    assert.deepEqual(continued.decisions,[{visitId:first,decision:'raid'}],'Reopening the same visit also scopes new draft facts');
    await visits.acknowledge(split,user,receipt(split));
    const tail=await visits.prepareBatch(user,'1.0.27');assert.equal(tail.events[0].kind,'kill');assert.equal(tail.events[0].instance,'raid');
    await visits.acknowledge(tail,user,receipt(tail));
    assert.equal((await visits.append([kill],user)).duplicates,1,'Original event hash survives classification and acknowledgment');
    assert.equal(await visits.prepareBatch(user,'1.0.27'),null,'The later trip is still held');
    await visits.decideVisit(two.id,'normal',user);
    await visits.append([event(6,{visitId:third})],user);
    const normal=await visits.prepareBatch(user,'1.0.27');assert.equal(normal.events[0].instance,'normal');await visits.acknowledge(normal,user,receipt(normal));
    await visits.decideVisit((await visits.waitingVisits(user))[0].id,'unknown',user);
    const unsure=await visits.prepareBatch(user,'1.0.27');assert.equal(unsure.events[0].instance,'unknown');
    await visits.acknowledge(unsure,user,receipt(unsure));assert.equal(visits.status().pending,0);
    const unsigned='e'.repeat(32);
    await visits.append([event(7,{visitId:unsigned})]);
    await visits.append([event(8,{visitId:unsigned})],user);
    const [signedIn]=await visits.waitingVisits(user);
    assert.equal((await visits.decideVisit(signedIn.id,'normal',user)).released,2,'Signing in during a visit still requires only one answer');
    assert.equal(await visits.visitDecision(unsigned,user),'normal');
    assert.equal(await visits.visitDecision(unsigned,other),null);
    assert.equal(await visits.prepareBatch(other,'1.0.27'),null);
    await close(visits);
    // Recreate a schema-1 SQLite file with a prepared retry and a second,
    // unprepared report. Neither has enough information to infer a visit.
    const before=await open('pre-visit-storage');
    await before.append([event(9),event(10)],user);
    const oldBatch=await before.prepareBatch(user,'1.0.26',{maxEvents:1});
    await close(before);
    const previous=new DatabaseSync(before.file);
    previous.exec("DROP INDEX observation_by_visit; ALTER TABLE observations DROP COLUMN visit_id; DROP TABLE observation_visits; UPDATE meta SET value=json_remove(value,'$.counts.held') WHERE key='settings'; PRAGMA user_version=1;");
    previous.close();
    const upgraded=await open('pre-visit-storage');
    await upgraded.append([event(11,{visitId:first})],user);
    assert.equal(upgraded.status().held,1);assert.equal(upgraded.status().pending,3);
    assert.deepEqual(await upgraded.prepareBatch(user,'1.0.27'),oldBatch);
    await upgraded.acknowledge(oldBatch,user,receipt(oldBatch));
    const ungrouped=await upgraded.prepareBatch(user,'1.0.27');
    assert.deepEqual(ungrouped.events.map(row=>row.id),[event(9).id]);
    await upgraded.acknowledge(ungrouped,user,receipt(ungrouped));
    assert.equal(await upgraded.prepareBatch(user,'1.0.27'),null);
    await close(upgraded);
    const store=await open('unlimited');assert.equal(store.status().enabled,true);assert.equal(store.status().includeCharacterName,false);
    assert.equal(store.status().nextAttemptAt,now,'Fresh SQLite stores have no initial one-hour wait');
    // Only one bounded producer/message is held at a time, including when the
    // durable queue grows past both former JSON limits.
    const count=11025,wide=letter=>`Synthetic ${letter} ${letter.repeat(215)}`;
    let beats=0;const heartbeat=setInterval(()=>{beats++;},1);
    for(let start=0;start<count;start+=100){const values=Array.from({length:Math.min(100,count-start)},(_,index)=>event(start+index,{zone:wide('z'),zoneTitle:wide('z'),npc:wide('n'),npcTitle:wide('n'),item:wide('i'),itemTitle:wide('i')}));assert.equal((await store.append(values,user)).stored,values.length);}
    clearInterval(heartbeat);assert(beats>10,'SQLite work yields to the main event loop');assert.equal(store.status().pending,count,'The queue has no 10,000-event lifetime ceiling');
    const physicalBytes=(await stat(store.file)).size+(await stat(store.file+'-wal').catch(()=>({size:0}))).size;assert(physicalBytes>16*1024*1024,'SQLite queue exceeds the old 16 MiB file ceiling without eviction');
    let previousTime=Infinity,drained=0,chunks=0;
    while(store.status().pending){const batch=await store.prepareBatch(user,'1.0.13',{maxEvents:100,maxBytes:262144,characterNameSupported:false});assert(batch);assert(batch.events.length<=100);assert(Buffer.byteLength(JSON.stringify(batch))<=262144);
        for(const value of batch.events){const at=Date.parse(value.observedAt);assert(at<=previousTime,'Unprepared backlog drains newest to oldest');previousTime=at;}
        assert.equal((await store.reserveBatchAttempt(batch.batchId,120,user)).allowed,true);await store.acknowledge(batch,user,receipt(batch));drained+=batch.events.length;chunks++;
    }
    assert.equal(drained,count);assert.equal(chunks,111);assert.equal(store.status().acknowledged,count);
    assert.equal(inspect(store,database=>database.prepare('SELECT COUNT(*) AS n FROM receipts').get().n),count,'The receipt ledger never evicts older dedup identities');
    assert.equal((await store.append([event(0,{zone:wide('z'),zoneTitle:wide('z'),npc:wide('n'),npcTitle:wide('n'),item:wide('i'),itemTitle:wide('i')})],user)).duplicates,1,'A report acknowledged more than 5,000 records ago stays deduplicated');
    await store.configure({enabled:false,includeCharacterName:true});assert.equal((await store.append([event(12000)],user)).disabled,true);assert.equal(store.status().pending,0);await close(store);
    const restarted=await open('unlimited');assert.equal(restarted.status().enabled,false);assert.equal(restarted.status().includeCharacterName,true);assert.equal(restarted.status().acknowledged,count);assert.equal((await restarted.reserveBatchAttempt('synthetic-budget-one',120,user)).allowed,true);
    for(let index=0;index<8;index++)assert.equal((await restarted.reserveBatchAttempt(`synthetic-budget-${index}`,120,user)).allowed,true);
    const full=await restarted.reserveBatchAttempt('synthetic-budget-overflow',120,user);assert.equal(full.allowed,false,'Rolling batch budget survives restart');assert(full.nextAllowedAt>now);assert.equal((await restarted.reserveBatchAttempt('synthetic-budget-one',120,user)).allowed,true,'Retrying one immutable batch consumes no new rolling slot');
    now+=HOUR;assert.equal((await restarted.reserveBatchAttempt('synthetic-budget-overflow',120,user)).allowed,true,'Rolling quota resets without evicting observations or receipts');
    await restarted.recordAttempt({success:false,error:'Synthetic network timeout'});const retryAt=restarted.status().nextAttemptAt;assert.equal(retryAt,now+60000);await restarted.requestSoon(0);assert.equal(restarted.status().nextAttemptAt,retryAt,'Startup honors persisted network backoff');await restarted.resumeAfterLogin();assert.equal(restarted.status().nextAttemptAt,now,'Explicit login can promptly resume pending uploads');
    await restarted.recordAttempt({success:false,error:'Synthetic rate limit',retryAfterMs:120000});assert.equal(restarted.status().nextAttemptAt,now+120000,'Retry-After is honored');await close(restarted);

    const rolling=await open('rolling'),started=now;assert.equal((await rolling.reserveBatchAttempt('rolling-first-batch',2,user)).allowed,true);now+=1000;assert.equal((await rolling.reserveBatchAttempt('rolling-second-batch',2,user)).allowed,true);now+=1000;const blocked=await rolling.reserveBatchAttempt('rolling-third-batch',2,user);assert.equal(blocked.allowed,false);assert.equal(blocked.nextAllowedAt,started+HOUR);
    await rolling.recordAttempt({success:true,delayMs:2500});await rolling.requestSoon(0,{owner:user});assert.equal(rolling.status().nextAttemptAt,started+HOUR,'New collection cannot shorten an exhausted account quota');await rolling.requestSoon(0,{owner:user,afterLogin:true});assert.equal(rolling.status().nextAttemptAt,started+HOUR,'Login cannot bypass a persisted account quota');
    await rolling.requestSoon(0,{owner:other,afterLogin:true});assert.equal(rolling.status().nextAttemptAt,now,'A different account is not held by the prior account quota');assert.equal((await rolling.reserveBatchAttempt('other-first-batch',2,other)).allowed,true);
    now=started+HOUR;assert.equal((await rolling.reserveBatchAttempt('rolling-third-batch',2,user)).allowed,true);const staggered=await rolling.reserveBatchAttempt('rolling-fourth-batch',2,user);assert.equal(staggered.allowed,false);assert.equal(staggered.nextAllowedAt,started+1000+HOUR,'Rolling pacing expires each timestamp instead of resetting one fixed window');
    await rolling.recordAttempt({success:false,error:'Synthetic rate limit',retryAfterMs:120000});await rolling.requestSoon(0,{owner:other,afterLogin:true});assert.equal(rolling.status().nextAttemptAt,now+120000,'Even another explicit login cannot bypass server Retry-After');await close(rolling);

    const merge=await open('bounded-merge');await merge.append([event(1)],user);await merge.append([event(3)],null);await merge.append([event(4)],other);const merged=await merge.prepareBatch(user,'1.0.13',{maxEvents:2});assert.deepEqual(merged.events.map(value=>value.id),[event(3).id,event(1).id],'Bounded owned/unbound streams merge by newest time without another account leaking in');await merge.acknowledge(merged,user,receipt(merged));assert.equal(await merge.pendingForAccount(user,{existsOnly:true}),0);assert.equal(await merge.pendingForAccount(other,{existsOnly:true}),1);await close(merge);
    const issues=await open('issues');await issues.append(Array.from({length:4},(_,index)=>event(index)),user);const issueBatch=await issues.prepareBatch(user,'1.0.13');await issues.acknowledge(issueBatch,user,receipt(issueBatch,user,{accepted:[issueBatch.events[0].id],duplicates:[issueBatch.events[1].id],conflicts:[issueBatch.events[2].id],rejected:[{id:issueBatch.events[3].id,code:'invalid-event'}]}));assert.equal(issues.status().pending,0);assert.equal(issues.status().conflicts,1);assert.equal(issues.status().rejected,1);assert.equal(issues.status().acknowledged,2);await close(issues);const issuesRestart=await open('issues');assert.equal(issuesRestart.status().conflicts,1);assert.equal(issuesRestart.status().rejected,1);await close(issuesRestart);

    const corruptPayload=await open('payload-proof');await corruptPayload.append([event(1),event(2)],user);let altered=new DatabaseSync(corruptPayload.file);const pristine=altered.prepare('SELECT * FROM observations WHERE id=?').get(event(2).id);const changedPayload=JSON.stringify({...JSON.parse(pristine.payload),item:'Changed Synthetic Item'});altered.prepare('UPDATE observations SET payload=? WHERE id=?').run(changedPayload,pristine.id);altered.close();
    await assert.rejects(corruptPayload.prepareBatch(user,'1.0.13'),/payload/);assert.equal(corruptPayload.status().pending,2);assert.equal(inspect(corruptPayload,database=>database.prepare('SELECT COUNT(*) AS n FROM batches').get().n),0,'Invalid pending payloads cannot be prepared for transmission');assert.equal(inspect(corruptPayload,database=>database.prepare('SELECT payload FROM observations WHERE id=?').get(pristine.id).payload),changedPayload,'Integrity failures preserve the original corrupted evidence instead of rewriting it');
    altered=new DatabaseSync(corruptPayload.file);altered.prepare('UPDATE observations SET payload=?,hash=? WHERE id=?').run(pristine.payload,'0'.repeat(64),pristine.id);altered.close();await assert.rejects(corruptPayload.prepareBatch(user,'1.0.13'),/payload/);
    const unsupported=JSON.stringify({...JSON.parse(pristine.payload),unsupportedField:'synthetic'});altered=new DatabaseSync(corruptPayload.file);altered.prepare('UPDATE observations SET payload=?,hash=? WHERE id=?').run(unsupported,createHash('sha256').update(unsupported).digest('hex'),pristine.id);altered.close();await assert.rejects(corruptPayload.prepareBatch(user,'1.0.13'),/Invalid observation event/,'Matching a tampered hash cannot bypass event schema validation');
    altered=new DatabaseSync(corruptPayload.file);altered.prepare('UPDATE observations SET payload=?,hash=? WHERE id=?').run(pristine.payload,pristine.hash,pristine.id);altered.close();const protectedBatch=await corruptPayload.prepareBatch(user,'1.0.13');altered=new DatabaseSync(corruptPayload.file);const pristineBatch=altered.prepare('SELECT * FROM batches WHERE id=?').get(protectedBatch.batchId);altered.prepare('UPDATE batches SET client_version=? WHERE id=?').run('changed-version',protectedBatch.batchId);altered.close();await assert.rejects(corruptPayload.prepareBatch(user,'ignored-new-version'),/binding/,'Frozen batch version metadata must agree before retry');
    altered=new DatabaseSync(corruptPayload.file);altered.prepare('UPDATE batches SET client_version=? WHERE id=?').run(pristineBatch.client_version,protectedBatch.batchId);altered.prepare('UPDATE observations SET payload=? WHERE id=?').run(changedPayload,pristine.id);altered.close();await assert.rejects(corruptPayload.prepareBatch(user,'ignored-new-version'),/payload/,'Frozen retries also prove their bound event payloads before returning');altered=new DatabaseSync(corruptPayload.file);altered.prepare('UPDATE observations SET payload=? WHERE id=?').run(pristine.payload,pristine.id);altered.close();assert.deepEqual(await corruptPayload.prepareBatch(user,'ignored-new-version'),protectedBatch);await corruptPayload.acknowledge(protectedBatch,user,receipt(protectedBatch));await close(corruptPayload);

    const privacy=await open('privacy');await privacy.configure({includeCharacterName:true});const named=event(1,{characterName:'Configured Character'}),unnamed=event(2);await privacy.append([named],user);const frozen=await privacy.prepareBatch(user,'1.0.13');assert.equal(frozen.events[0].characterName,'Configured Character');
    await privacy.configure({includeCharacterName:false});await privacy.append([unnamed],user);const plain=await privacy.prepareBatch(user,'new-version',{characterNameSupported:false});assert.deepEqual(plain.events,[unnamed],'Lost name support preserves frozen names and permits unnamed uploads');await privacy.acknowledge(plain,user,receipt(plain));assert.equal(await privacy.prepareBatch(other,'1.0.13'),null,'Other accounts cannot claim bound observations');assert.equal(await privacy.prepareBatch(user,'1.0.13',{characterNameSupported:false}),null);await close(privacy);
    const privacyRestart=await open('privacy');assert.equal(privacyRestart.status().includeCharacterName,false);assert.deepEqual(await privacyRestart.prepareBatch(user,'changed-version'),frozen,'A saved named batch remains byte-equivalent through restart, opt-out and lost support');
    for(const bad of [receipt(frozen,other),receipt(frozen,user,{accepted:[]}),receipt(frozen,user,{accepted:[...frozen.events.map(value=>value.id),'synthetic-foreign-event']}),receipt(frozen,user,{duplicates:[named.id]})]){await assert.rejects(privacyRestart.acknowledge(frozen,user,bad));assert.equal(privacyRestart.status().pending,1);}
    const changed=structuredClone(frozen);changed.events[0].characterName='Different Character';await assert.rejects(privacyRestart.acknowledge(changed,user,receipt(changed)));assert.equal(privacyRestart.status().pending,1);
    let external=new DatabaseSync(privacyRestart.file);const boundRow=external.prepare('SELECT * FROM observations WHERE id=?').get(named.id);external.prepare('DELETE FROM observations WHERE id=?').run(named.id);external.close();await assert.rejects(privacyRestart.acknowledge(frozen,user,receipt(frozen)),/binding/,'A missing persisted row cannot turn a complete-looking ACK into data deletion');external=new DatabaseSync(privacyRestart.file);external.prepare('INSERT INTO observations(id,hash,payload,observed_at,status,account_id,account_name,batch_id,has_character_name,code) VALUES(?,?,?,?,?,?,?,?,?,?)').run(...['id','hash','payload','observed_at','status','account_id','account_name','batch_id','has_character_name','code'].map(key=>boundRow[key]));external.close();
    // A failed write/ACK rolls the complete SQLite transaction back, including
    // the receipt ledger, bindings, settings and acknowledged counter.
    external=new DatabaseSync(privacyRestart.file);external.exec("CREATE TRIGGER synthetic_ack_failure BEFORE DELETE ON observations BEGIN SELECT RAISE(ABORT,'synthetic write failure'); END");external.close();
    await assert.rejects(privacyRestart.acknowledge(frozen,user,receipt(frozen)));assert.equal(privacyRestart.status().pending,1);assert.equal(privacyRestart.status().acknowledged,1);assert.equal(inspect(privacyRestart,database=>database.prepare('SELECT COUNT(*) AS n FROM receipts WHERE id=?').get(named.id).n),0);
    external=new DatabaseSync(privacyRestart.file);external.exec('DROP TRIGGER synthetic_ack_failure');external.exec("CREATE TRIGGER synthetic_append_failure BEFORE INSERT ON observations BEGIN SELECT RAISE(ABORT,'synthetic write failure'); END");external.close();await assert.rejects(privacyRestart.append([event(3)],user));assert.equal(privacyRestart.status().pending,1);
    external=new DatabaseSync(privacyRestart.file);external.exec('DROP TRIGGER synthetic_append_failure');external.close();await privacyRestart.acknowledge(frozen,user,receipt(frozen));assert.equal(privacyRestart.status().pending,0);await close(privacyRestart);

    const legacyDirectory=join(temporary,'legacy'),legacy=new DropObservationStorage({directory:legacyDirectory,now:()=>now,id:()=>`legacy-batch-${++serial}`});await legacy.initialize();await legacy.append(Array.from({length:5},(_,index)=>event(index)),user);const resolved=await legacy.prepareBatch(user,'old-version');await legacy.acknowledge(resolved,user,receipt(resolved,user,{accepted:[event(0).id,event(1).id],duplicates:[event(2).id],conflicts:[event(3).id],rejected:[{id:event(4).id,code:'invalid-event'}]}));await legacy.append([event(5),event(6)],user);const oldFrozen=await legacy.prepareBatch(user,'old-version');await legacy.close();
    const oldEnvelope=JSON.parse(await readFile(legacy.file,'utf8'));delete oldEnvelope.includeCharacterName;const original=JSON.stringify(oldEnvelope);await writeFile(legacy.file,original);
    const migrated=await open('legacy');assert.equal(migrated.status().includeCharacterName,false);assert.equal(migrated.status().pending,2);assert.equal(migrated.status().conflicts,1);assert.equal(migrated.status().rejected,1);assert.equal(migrated.status().acknowledged,3);assert.equal(await readFile(legacy.file,'utf8'),original,'The original JSON is preserved byte-for-byte');const backups=(await readdir(legacyDirectory)).filter(name=>name.startsWith('drop-observations-legacy-backup-'));assert.equal(backups.length,1);assert.equal(await readFile(join(legacyDirectory,backups[0]),'utf8'),original,'A fresh verified byte-for-byte backup precedes activation');
    await migrated.append([event(7)],user);assert.deepEqual(await migrated.prepareBatch(user,'new-version'),oldFrozen,'Existing frozen batches precede newer unfrozen records');await migrated.acknowledge(oldFrozen,user,receipt(oldFrozen));const newest=await migrated.prepareBatch(user,'new-version');assert.equal(newest.events[0].id,event(7).id);await migrated.acknowledge(newest,user,receipt(newest));assert.equal((await migrated.append([event(0)],user)).duplicates,1);await migrated.configure({enabled:false,includeCharacterName:true});await close(migrated);
    const migratedAgain=await open('legacy');assert.equal(migratedAgain.status().enabled,false);assert.equal(migratedAgain.status().includeCharacterName,true);assert.equal(migratedAgain.status().pending,0,'Activated SQLite never falls back to an older legacy snapshot');assert.equal((await readdir(legacyDirectory)).filter(name=>name.startsWith('drop-observations-legacy-backup-')).length,1);await close(migratedAgain);

    const delayedDirectory=join(temporary,'legacy-soft-backoff'),delayedLegacy=new DropObservationStorage({directory:delayedDirectory,now:()=>now});await delayedLegacy.initialize();await delayedLegacy.append([event(20)],user);await delayedLegacy.close();const delayedEnvelope=JSON.parse(await readFile(delayedLegacy.file,'utf8'));Object.assign(delayedEnvelope,{failures:5,lastError:'Observation storage is full. Keep pending data locally until capacity is resolved.',nextAttemptAt:now+24*HOUR,lastAttemptAt:now-1000,lastSuccessAt:now-2000});const delayedOriginal=JSON.stringify(delayedEnvelope);await writeFile(delayedLegacy.file,delayedOriginal);
    const delayedMigrated=await open('legacy-soft-backoff');assert.equal(delayedMigrated.status().failures,0);assert.equal(delayedMigrated.status().error,null);assert(delayedMigrated.status().nextAttemptAt<=now,'Upgrade clears an obsolete legacy soft backoff exactly once');assert.equal(delayedMigrated.status().lastAttemptAt,delayedEnvelope.lastAttemptAt);assert.equal(delayedMigrated.status().lastSuccessAt,delayedEnvelope.lastSuccessAt);assert.equal(await readFile(delayedLegacy.file,'utf8'),delayedOriginal);const delayedBackup=(await readdir(delayedDirectory)).find(name=>name.startsWith('drop-observations-legacy-backup-'));assert.equal(await readFile(join(delayedDirectory,delayedBackup),'utf8'),delayedOriginal);
    let uploaded=0;const healthy={status:async()=>({authenticated:true,user}),observationStatus:async()=>({schemaVersion:1,enabled:true,available:true,account:user,limits:{events:100,bytes:262144,hourlyBatches:120}}),submitObservations:async(batch)=>{uploaded+=batch.events.length;return receipt(batch);}};const healthyHost=new DropObservationHost({electron:{ipcMain:{handle(){},removeHandler(){}}},origin:'http://127.0.0.1:54321',getMainWindow:()=>null,client:healthy,storage:delayedMigrated,now:()=>now,autoStart:false});await healthyHost.ready;
    await healthyHost.tick();
    assert.equal(uploaded,0,'A recent persisted attempt survives the upgrade');
    now+=58_999;await healthyHost.tick();assert.equal(uploaded,0);
    now++;await healthyHost.tick();
    assert.equal(uploaded,1,'Upgraded records wait one minute from the persisted attempt instead of the old 24-hour capacity delay');assert.equal(healthyHost.status().pending,0);await delayedMigrated.recordAttempt({success:false,error:'Synthetic current Retry-After',retryAfterMs:120000});const currentDeadline=delayedMigrated.status().nextAttemptAt;await healthyHost.close();opened.delete(delayedMigrated);
    const deadlineRestart=new SQLiteDropObservationStorage({directory:delayedDirectory,now:()=>now});opened.add(deadlineRestart);assert.equal((await deadlineRestart.initialize()).nextAttemptAt,currentDeadline,'Later SQLite restarts never repeat the migration reset or shorten a hard deadline');await deadlineRestart.requestSoon(0,{owner:user,afterLogin:true});assert.equal(deadlineRestart.status().nextAttemptAt,currentDeadline);await close(deadlineRestart);

    // Interruption/failure before activation leaves an empty, retryable SQLite
    // authority and both original/backup untouched, never a partial import.
    const failedDirectory=join(temporary,'failed-migration');await mkdir(failedDirectory);await writeFile(join(failedDirectory,'eye-of-zomm-drop-observations.json'),original);const failedFile=join(failedDirectory,'drop-observations.sqlite');external=new DatabaseSync(failedFile);external.exec("CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);CREATE TABLE observations(id TEXT PRIMARY KEY,hash TEXT NOT NULL,payload TEXT NOT NULL,observed_at TEXT NOT NULL,status TEXT NOT NULL,account_id INTEGER,account_name TEXT,batch_id TEXT,has_character_name INTEGER NOT NULL DEFAULT 0,code TEXT);CREATE TRIGGER synthetic_migration_failure BEFORE INSERT ON observations BEGIN SELECT RAISE(ABORT,'synthetic migration failure'); END");external.close();
    let failed=new SQLiteDropObservationStorage({directory:failedDirectory,now:()=>now});opened.add(failed);assert((await failed.initialize()).error);await assert.rejects(failed.append([event(10)],user));await close(failed);external=new DatabaseSync(failedFile);assert.equal(external.prepare("SELECT value FROM meta WHERE key='activated'").get(),undefined);assert.equal(external.prepare('SELECT COUNT(*) AS n FROM observations').get().n,0);external.exec('DROP TRIGGER synthetic_migration_failure');external.close();assert.equal(await readFile(join(failedDirectory,'eye-of-zomm-drop-observations.json'),'utf8'),original);
    const recovered=await open('failed-migration');assert.equal(recovered.status().pending,2);assert.equal((await readdir(failedDirectory)).filter(name=>name.startsWith('drop-observations-legacy-backup-')).length,2,'A retry takes a new backup instead of overwriting earlier recovery evidence');await close(recovered);

    const corruptDirectory=join(temporary,'corrupt-legacy');await mkdir(corruptDirectory);const corruptLegacy=join(corruptDirectory,'eye-of-zomm-drop-observations.json');await writeFile(corruptLegacy,'{broken synthetic');failed=new SQLiteDropObservationStorage({directory:corruptDirectory,now:()=>now});opened.add(failed);assert((await failed.initialize()).error);await assert.rejects(failed.append([event(10)],user));await close(failed);assert.equal(await readFile(corruptLegacy,'utf8'),'{broken synthetic');
    const corruption=Buffer.from('synthetic corrupt SQLite header');await writeFile(join(legacyDirectory,'drop-observations.sqlite'),corruption);failed=new SQLiteDropObservationStorage({directory:legacyDirectory,now:()=>now});opened.add(failed);assert((await failed.initialize()).error);await assert.rejects(failed.append([event(10)],user));await close(failed);assert.deepEqual(await readFile(join(legacyDirectory,'drop-observations.sqlite')),corruption);assert.equal(await readFile(legacy.file,'utf8'),original,'Corrupt authoritative SQLite never reimports stale JSON');
    console.log('Observation SQLite: >10k/>16MiB durable backlog, bounded worker chunks/newest-first drain, permanent dedup ledger, immutable account/name batches, rolling budget/retries, verified legacy backup/migration, transactional failures and corrupt-authority preservation passed.');
}finally{
    await Promise.allSettled([...opened].map(store=>store.close()));assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));assert(basename(temporary).startsWith('eoz-observation-sqlite-'));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
