import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve,basename} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{SQLiteDropObservationStorage}=require('../desktop/drop-observation-sqlite.cjs'),{DropObservationHost,CHANNEL}=require('../desktop/drop-observation-host.cjs'),{createObservationStartup}=require('../desktop/drop-observation-startup.cjs');
const directory=await mkdtemp(join(tmpdir(),'eoz-observation-drain-')),owner={id:70,name:'Synthetic Observer'};
let now=Date.UTC(2026,10,21,12),serial=0,authenticated=true,mode='accept',feature=true,failureCode=null;
const event=index=>({id:`drain_event_${String(index).padStart(8,'0')}`,kind:'loot',observedAt:new Date(now-100000+index).toISOString(),server:'Synthetic',zone:'Synthetic Vale',npc:'Synthetic Guardian',item:'Synthetic Token',quantity:1,instance:'unknown',sourceKind:'explicit-corpse'});
const receipt=batch=>({schemaVersion:1,batchId:batch.batchId,account:owner,accepted:batch.events.map(row=>row.id),duplicates:[],conflicts:[],rejected:[],receivedAt:new Date(now).toISOString()});
let host;
try{
    const seed=new SQLiteDropObservationStorage({directory,now:()=>now,id:()=>`seed_batch_${++serial}`});await seed.initialize();
    for(let start=0;start<10051;start+=100)await seed.append(Array.from({length:Math.min(100,10051-start)},(_,index)=>event(start+index)),owner);
    assert.equal(seed.status().pending,10051,'Durable outbox accepts more than the former lifetime count cap');
    const frozen=await seed.prepareBatch(owner,'old-client');await seed.recordAttempt({success:true,delayMs:3600000});await seed.close();
    const startup=createObservationStartup(),handlers=new Map(),main={isDestroyed:()=>false,webContents:{mainFrame:{url:'http://127.0.0.1:1234/'}}},submitted=[],seen=new Set();
    const client={status:async()=>({authenticated,user:authenticated?owner:null}),observationStatus:async()=>({schemaVersion:1,enabled:true,available:true,account:owner,limits:{events:100,bytes:262144,hourlyBatches:120,optionalEventFields:['characterName']}}),submitObservations:async batch=>{
        assert(batch.events.length<=100);assert(Buffer.byteLength(JSON.stringify(batch))<=262144);submitted.push(structuredClone(batch));
        if(mode==='offline')throw Error('Synthetic network timeout');
        if(failureCode)throw Object.assign(Error('Synthetic wiki refusal'),{code:failureCode});
        for(const row of batch.events){
            if(batch.operation==='supplement'){assert(seen.has(row.id));continue;}
            assert(!seen.has(row.id),'Confirmed rows are never submitted twice');seen.add(row.id);
        }
        return receipt(batch);
    }};
    host=new DropObservationHost({electron:{ipcMain:{handle:(channel,handler)=>handlers.set(channel,handler),removeHandler:channel=>handlers.delete(channel)}},origin:'http://127.0.0.1:1234',getMainWindow:()=>main,stateDir:directory,client,version:'1.0.13',now:()=>now,autoStart:false,isFeatureEnabled:()=>feature,startupAccountReady:startup.ready});
    await host.ready;const invoke=handlers.get(CHANNEL),sender={sender:main.webContents,senderFrame:main.webContents.mainFrame};
    let saved=false;const latest=event(90000),saving=invoke(sender,'collect',{events:[latest]}).then(()=>{saved=true;});await Promise.resolve();assert.equal(saved,false,'Initial new collection waits for account restoration without blocking the renderer');
    let firstPaint=true;await startup.start(async()=>{assert(firstPaint);await host.accountChanged({authenticated:true,user:owner});});await saving;
    const minute=60_000,started=now;
    let cycles=0;
    while(host.status().pending){
        const due=started+(cycles+1)*minute;
        assert.equal(host.status().nextAttemptAt,due,'Each eligible batch has a fixed one-minute deadline');
        now=due-1;
        await host.tick();
        assert.equal(submitted.length,cycles,'No early send from a second timer');
        now=due;
        await Promise.all([host.tick(),host.tick()]);
        assert.equal(submitted.length,++cycles,'Coincident timers send one batch, even with a large backlog');
        assert(cycles<=101,'All 10,052 records drain in the expected number of batches');
    }
    assert.equal(seen.size,10052);assert.equal(submitted.length,101);assert.deepEqual(submitted[0],frozen,'An existing frozen batch is retried first with its exact old version and IDs');assert.equal(submitted[1].events[0].id,latest.id,'Unprepared pending records follow newest-first ordering');
    const newOrder=submitted.slice(1).flatMap(batch=>batch.events.map(row=>row.observedAt));assert.deepEqual(newOrder,[...newOrder].sort().reverse());

    const lastUpload=now;
    for(let i=1;i<=5;i++){
        now=lastUpload+i*10_000;
        await invoke(sender,'collect',{events:[event(93000+i)]});
        await host.tick();
        assert.equal(host.status().pending,i,'New observations are stored immediately');
        assert.equal(host.status().nextAttemptAt,lastUpload+minute,'Steady activity neither advances nor postpones the send');
    }
    await invoke(sender,'configure',{enabled:false});
    await invoke(sender,'configure',{enabled:true});
    await host.accountChanged({authenticated:false});
    await host.accountChanged({authenticated:true,user:owner});
    now=lastUpload+minute-1;
    await host.tick();
    assert.equal(submitted.length,101,'Re-enabling and signing in cannot bypass the minute');
    now++;
    await host.tick();
    assert.equal(submitted.length,102);
    assert.equal(submitted.at(-1).events.length,5,'All five observations share the next batch');

    const offline=event(90001);await invoke(sender,'collect',{events:[offline]});now=host.status().nextAttemptAt;mode='offline';await host.tick();assert.equal(host.status().pending,1);const unknown=submitted.at(-1),attempts=submitted.length;await host.tick();assert.equal(submitted.length,attempts,'Network failure backs off instead of looping');mode='accept';now=host.status().nextAttemptAt;await host.tick();assert.deepEqual(submitted.at(-1),unknown,'Uncertain writes retry the same immutable batch');assert.equal(host.status().pending,0);

    await invoke(sender,'collect',{events:[event(90002)]});await invoke(sender,'configure',{enabled:false});const stopped=submitted.length;now+=3600000;await host.tick();assert.equal(submitted.length,stopped);assert.equal(host.status().pending,1,'Opt-out preserves existing pending records at zero uploads');
    await invoke(sender,'configure',{enabled:true});feature=false;await host.tick();assert.equal(submitted.length,stopped,'Whole-feature disable also prevents sending');feature=true;await host.tick();assert.equal(host.status().pending,0);

    authenticated=false;await host.accountChanged({authenticated:false});await invoke(sender,'collect',{events:[event(90003)]});now=host.status().nextAttemptAt;const beforeLogin=submitted.length;await host.tick();assert.equal(submitted.length,beforeLogin);assert.equal(host.status().pending,1,'Signed-out collection remains private and pending');authenticated=true;
    await host.accountChanged({authenticated:true,user:owner});
    await host.tick();
    assert.equal(submitted.length,beforeLogin,'Login respects the timing of the previous attempt');
    now+=minute;
    await host.tick();
    assert.equal(host.status().pending,0,'Signing in resumes uploads on the next minute');
    for(const [code,expected] of [['eoz-email',/Confirm the email address/],['eoz-blocked',/account is not allowed/],['permission',/account is not allowed/],['login',/Log in to wiki in Eye of Zomm/],['assertuserfailed',/Log in to wiki in Eye of Zomm/],['eoz-rate-limit',/allowance.*continue automatically/],['eoz-capacity',/wiki operator must resolve capacity/],['eoz-disabled',/storage is unavailable/]]){
        await invoke(sender,'collect',{events:[event(91000+serial++)]});now=host.status().nextAttemptAt;failureCode=code;await host.tick();assert.equal(host.status().pending,1);assert.match(host.status().error,expected,`${code} explains the actual next action without losing pending data`);
        if(['login','assertuserfailed'].includes(code))assert.equal(host.status().authenticated,false,'Expired assertions restore the explicit login action');
        if(['eoz-blocked','permission'].includes(code))assert.equal(host.status().authenticated,true,'A restricted account is not presented as a login failure');
        failureCode=null;now=host.status().nextAttemptAt;if(!host.status().authenticated)await host.accountChanged({authenticated:true,user:owner});await host.tick();assert.equal(host.status().pending,0);
    }
    const visitId='f'.repeat(32),beforeChoice=submitted.length;
    await invoke(sender,'collect',{events:[{...event(98000),visitId},{...event(98001),visitId}]});
    now=host.status().nextAttemptAt;await host.tick();assert.equal(submitted.length,beforeChoice,'No timed fallback for a held visit');
    const waiting=await invoke(sender,'waiting-visits');assert.equal(waiting.length,1);
    const answer={id:waiting[0].id,decision:'raid'};
    await assert.rejects(invoke({...sender,senderFrame:{}},'decide-visit',answer));
    feature=false;await assert.rejects(invoke(sender,'decide-visit',answer));feature=true;
    assert.equal((await invoke(sender,'decide-visit',answer)).released,2);
    assert(host.status().nextAttemptAt>=now+minute,'An answer cannot waive the minute floor');
    now=host.status().nextAttemptAt;await host.tick();assert.equal(submitted.length,beforeChoice+1);
    assert(submitted.at(-1).events.every(row=>row.instance==='raid'&&!('visitId' in row)));
    const legacyStatus=client.observationStatus,delivered=[];
    main.webContents.send=(_channel,state)=>{if(state.reportedIds)delivered.push(...state.reportedIds);};
    client.observationStatus=async()=>{
        const status=await legacyStatus();
        status.limits.supplementFields=['instance','zone','npc','server','tier'];
        return status;
    };
    const currentVisit='a'.repeat(32);
    await invoke(sender,'collect',{events:[{...event(98100),visitId:currentVisit},{...event(98101),visitId:currentVisit,zone:''}]});
    now=host.status().nextAttemptAt;await host.tick();
    assert.equal(host.status().pending,0,'Negotiating support releases unanswered visits.');
    assert.deepEqual(delivered,[event(98100).id],'Only confirmed and fully sourced reports can resolve a source task.');
    assert(submitted.at(-1).events.every(row=>row.instance==='unknown'));
    const count=host.status().acknowledged;
    const [gap]=await invoke(sender,'missing-details',null);
    assert.deepEqual(gap.missing,['zone','tier']);
    await invoke(sender,'add-details',{id:gap.id,fields:{zone:'Fixture Vale',tier:0}});
    const [open]=await invoke(sender,'waiting-visits');
    await invoke(sender,'decide-visit',{id:open.id,decision:'normal'});
    now=host.status().nextAttemptAt;await host.tick();
    assert.equal(submitted.at(-1).operation,'supplement');
    assert.deepEqual(submitted.at(-1).events,[{id:delivered[0],instance:'normal'},{id:gap.id,zone:'Fixture Vale',tier:0,instance:'normal'}]);
    assert.equal(host.status().acknowledged,count);
    assert.deepEqual(await invoke(sender,'missing-details',null),[]);
    assert.deepEqual(await invoke(sender,'waiting-visits'),[]);
    const anotherOwner={id:71,name:'Other Synthetic Observer'};await host.storage.append([event(92000)],anotherOwner);now+=3600000;await host.storage.requestSoon(0,{owner});const wrongAccountCalls=submitted.length;await host.tick();assert.equal(submitted.length,wrongAccountCalls);assert.equal(host.status().pending,1);assert.match(host.status().error,/original account/,'Pending records bound to a different account explain the required sign-in without rebinding');assert.equal(await host.storage.pendingForAccount(anotherOwner),1);
    await host.close();host=null;
    console.log(`Observation drain: 10,052 durable records in 101 bounded batches over ${cycles} simulated minutes; frozen retry/newest-first ordering, startup account gate, offline retry, opt-out, feature stop and paced login passed.`);
}finally{
    await host?.close();assert.equal(dirname(resolve(directory)),resolve(tmpdir()));assert(basename(directory).startsWith('eoz-observation-drain-'));await rm(directory,{recursive:true,force:true});
}
