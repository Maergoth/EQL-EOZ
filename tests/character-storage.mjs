import assert from 'node:assert/strict';
import {createCharacterStorage} from '../app/character-storage.js';
import {createCharacterModel,CHARACTER_STORAGE_KEY as KEY} from '../app/character-model.js';
import {createCharacterWalkthrough,CHARACTER_WALKTHROUGH_KEY as FLOW} from '../app/character-walkthrough.js';
import {CONTRIBUTION_QUEUE_BYTES} from '../app/contribution-evidence.js';
const ROSTER='eql-eye-of-zomm-character-profiles-v1';
const CONTRIBUTIONS='eql-eye-of-zomm-contributions-v1';
{
    const reads=[],localReads=[],localWrites=[];
    const bridge=await createCharacterStorage({repositoryMode:true,api:{read:async request=>{reads.push(request);return {values:{[KEY]:'legacy must not enter renderer',[ROSTER]:'nested legacy must not enter renderer',[CONTRIBUTIONS]:JSON.stringify({schemaVersion:1,candidates:[]})}};},write:async()=>({ok:true}),flush:async()=>({ok:true})},legacyStorage:{getItem:key=>{localReads.push(key);return null;},setItem:(key,value)=>localWrites.push([key,value]),removeItem:key=>localWrites.push([key,null])}});
    assert.deepEqual(reads,[{keys:[CONTRIBUTIONS]}]);assert.equal(bridge.getItem(KEY),null);assert.equal(bridge.getItem(ROSTER),null);
    assert(!localReads.some(key=>key===KEY||key===ROSTER));assert(!localWrites.some(([key])=>key===KEY||key===ROSTER));
    assert.throws(()=>bridge.setItem(KEY,'{}'),/Unsupported/);assert((await bridge.flush()).ok);
}
const memory=()=>{const values=new Map();return{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};};
const draft=label=>JSON.stringify({schemaVersion:1,label});
const turn=()=>new Promise(resolve=>setTimeout(resolve,0));
function controlled(){
    const requests=[],flushes=[],disk=new Map();let active=0,maximum=0;
    return {requests,flushes,disk,get maximum(){return maximum;},api:{
        read:async()=>({values:{}}),
        write:payload=>{active++;maximum=Math.max(maximum,active);return new Promise((resolve,reject)=>requests.push({payload,resolve(result={ok:true}){active--;if(result.ok)disk.set(payload.key,payload.value);resolve(result);},reject(error=Error('Synthetic disk failure')){active--;reject(error);}}));},
        flush:()=>new Promise(resolve=>flushes.push(resolve))
    }};
}
{
    const host=controlled(),local=memory(),states=[];
    const bridge=await createCharacterStorage({repositoryMode:true,api:host.api,legacyStorage:local});
    bridge.subscribe(()=>states.push(bridge.status(CONTRIBUTIONS)));
    for(let index=1;index<=100;index++)bridge.setItem(CONTRIBUTIONS,draft(`snapshot${index}`));
    assert.equal(host.requests.length,1,'A100-snapshot burst sends only one native payload before its acknowledgment');
    assert.equal(host.requests[0].payload.value,draft('snapshot1'));
    assert.equal(bridge.getItem(CONTRIBUTIONS),draft('snapshot100'));assert.equal(local.getItem(CONTRIBUTIONS),draft('snapshot100'),'The browser mirror immediately holds the newest accepted state');
    let settled=false;const flushing=bridge.flush().then(result=>{settled=true;return result;});
    host.requests[0].resolve();await turn();
    assert.equal(host.requests.length,2);assert.equal(host.requests[1].payload.value,draft('snapshot100'),'Intermediate snapshots are replaced by the newest value');
    assert.equal(host.maximum,1);assert.equal(settled,false);assert.equal(host.flushes.length,0);assert.equal(bridge.status(CONTRIBUTIONS).pending,true);
    assert(states.every(state=>state.pending),'An older acknowledgment cannot briefly claim that the latest snapshot is saved');
    host.requests[1].resolve();await turn();assert.equal(host.flushes.length,1);assert.equal(settled,false);
    bridge.removeItem(CONTRIBUTIONS);
    assert.equal(bridge.getItem(CONTRIBUTIONS),null);assert.equal(local.getItem(CONTRIBUTIONS),null);assert.equal(host.requests[2].payload.value,null,'Removal participates in the same latest-value ordering');
    host.flushes[0]({ok:true});await turn();assert.equal(settled,false,'An edit during native flush still needs its own durable acknowledgment');
    host.requests[2].resolve();await turn();assert.equal(host.flushes.length,2);assert.equal(settled,false);
    host.flushes[1]({ok:true});assert.equal((await flushing).ok,true);assert.equal(host.disk.get(CONTRIBUTIONS),null);
    assert.deepEqual(bridge.status(CONTRIBUTIONS),{pending:false,failed:false,blocked:false});assert.equal(host.maximum,1);
}
{
    const host=controlled(),local=memory(),warnings=[];
    const bridge=await createCharacterStorage({repositoryMode:true,api:host.api,legacyStorage:local,onWarning:message=>warnings.push(message)});
    bridge.setItem(CONTRIBUTIONS,draft('older'));bridge.setItem(CONTRIBUTIONS,draft('newer'));
    const flushing=bridge.flush();host.requests[0].reject();await turn();
    assert.equal(host.requests.length,2);assert.equal(host.requests[1].payload.value,draft('newer'),'A failed obsolete payload cannot discard the newer staged snapshot');
    assert.deepEqual(bridge.status(CONTRIBUTIONS),{pending:true,failed:true,blocked:false});
    host.requests[1].resolve();await turn();host.flushes[0]({ok:true});assert.equal((await flushing).ok,true,'A successful latest acknowledgment supersedes the earlier failure');
    assert.equal(host.disk.get(CONTRIBUTIONS),draft('newer'));assert.equal(warnings.length,1);
    bridge.setItem(CONTRIBUTIONS,draft('retry oldest'));bridge.setItem(CONTRIBUTIONS,draft('retry latest'));
    const failedFlush=bridge.flush();host.requests[2].reject();await turn();host.requests[3].resolve({ok:false});assert.equal((await failedFlush).ok,false);
    assert.equal(bridge.getItem(CONTRIBUTIONS),draft('retry latest'));assert.equal(local.getItem(CONTRIBUTIONS),draft('retry latest'));
    assert.deepEqual(bridge.status(CONTRIBUTIONS),{pending:false,failed:true,blocked:false});await turn();assert.equal(host.requests.length,4,'A failed latest value does not spin on automatic retries');
    const retry=bridge.flush();assert.equal(host.requests[4].payload.value,draft('retry latest'),'Explicit flush retries the retained latest value');
    bridge.removeItem(CONTRIBUTIONS);bridge.setItem(CONTRIBUTIONS,draft('after removal'));
    host.requests[4].reject();await turn();assert.equal(host.requests[5].payload.value,draft('after removal'),'The latest edit also wins after a failed retry and intervening removal');
    host.requests[5].resolve();await turn();host.flushes[1]({ok:true});assert.equal((await retry).ok,true);
    assert.equal(host.disk.get(CONTRIBUTIONS),draft('after removal'));assert.equal(bridge.status(CONTRIBUTIONS).failed,false);assert.equal(host.maximum,1);
}
{
    const host=controlled(),bridge=await createCharacterStorage({api:host.api,legacyStorage:memory()});
    bridge.setItem(CONTRIBUTIONS,draft('contribution1'));bridge.setItem(CONTRIBUTIONS,draft('contribution2'));
    bridge.setItem(KEY,draft('character1'));bridge.setItem(KEY,draft('character2'));
    assert.deepEqual(host.requests.map(request=>request.payload.key),[CONTRIBUTIONS,KEY,KEY],'Only contribution payloads are coalesced; ordinary keys keep their existing independent writes');
    const flushing=bridge.flush();host.requests[1].resolve();host.requests[2].resolve();host.requests[0].resolve();await turn();
    assert.equal(host.requests[3].payload.value,draft('contribution2'));host.requests[3].resolve();await turn();host.flushes[0]({ok:true});assert.equal((await flushing).ok,true);
    assert.equal(host.disk.get(KEY),draft('character2'));assert.equal(host.disk.get(CONTRIBUTIONS),draft('contribution2'));
}
{
    const host=controlled(),bridge=await createCharacterStorage({repositoryMode:true,api:host.api,legacyStorage:memory()});let retried=false,settled=false;
    bridge.subscribe(()=>{const status=bridge.status(CONTRIBUTIONS);if(!retried&&status.failed&&!status.pending){retried=true;bridge.setItem(CONTRIBUTIONS,draft('listener retry'));}});
    bridge.setItem(CONTRIBUTIONS,draft('listener original'));
    const flushing=bridge.flush().then(result=>{settled=true;return result;});host.requests[0].reject();await turn();
    assert.equal(host.requests[1].payload.value,draft('listener retry'));assert.equal(settled,false,'Flush follows a latest edit accepted during a failed task completion notification');
    host.requests[1].resolve();await turn();host.flushes[0]({ok:true});assert.equal((await flushing).ok,true);assert.equal(host.disk.get(CONTRIBUTIONS),draft('listener retry'));
}
{
    const requests=[],states=[],deferred=await createCharacterStorage({api:{read:async()=>({values:{}}),write:()=>new Promise((resolve,reject)=>requests.push({resolve,reject})),flush:async()=>({ok:true})},legacyStorage:memory()});
    const idle={pending:false,failed:false,blocked:false};assert.deepEqual(deferred.status(CONTRIBUTIONS),idle);
    const unsubscribe=deferred.subscribe(()=>states.push(deferred.status(CONTRIBUTIONS))),unsubscribeBroken=deferred.subscribe(()=>{throw Error('Synthetic listener error');});
    deferred.setItem(CONTRIBUTIONS,draft('first delayed save'));deferred.setItem(CONTRIBUTIONS,draft('second delayed save'));assert.deepEqual(deferred.status(CONTRIBUTIONS),{...idle,pending:true});assert.deepEqual(deferred.status(KEY),idle,'Pending status is scoped to its key');
    requests.shift().resolve({ok:true});await new Promise(resolve=>setTimeout(resolve,0));assert.equal(deferred.status(CONTRIBUTIONS).pending,true,'Another pending write keeps the key in saving state');
    requests.shift().resolve({ok:true});assert((await deferred.flush()).ok);assert.deepEqual(deferred.status(CONTRIBUTIONS),idle);assert(states.some(state=>state.pending));assert.equal(states.at(-1).pending,false);
    deferred.setItem(CONTRIBUTIONS,draft('failed delayed save'));requests.shift().reject(Error('Synthetic disk failure'));assert.equal((await deferred.flush()).ok,false);assert.deepEqual(deferred.status(CONTRIBUTIONS),{...idle,failed:true});
    deferred.setItem(CONTRIBUTIONS,draft('retry delayed save'));assert.deepEqual(deferred.status(CONTRIBUTIONS),{...idle,pending:true,failed:true},'A retry remains unsaved until confirmed');requests.shift().resolve({ok:true});assert((await deferred.flush()).ok);assert.deepEqual(deferred.status(CONTRIBUTIONS),idle);
    unsubscribe();unsubscribeBroken();const count=states.length;deferred.setItem(CONTRIBUTIONS,draft('after unsubscribe'));requests.shift().resolve({ok:true});await deferred.flush();assert.equal(states.length,count,'Unsubscribed listeners receive no persistence updates');
}
const legacy=memory(),disk={},writes=[],warnings=[];legacy.setItem(KEY,draft('legacy inventory'));legacy.setItem(FLOW,draft('legacy flow'));legacy.setItem(ROSTER,draft('legacy roster'));legacy.setItem(CONTRIBUTIONS,JSON.stringify({schemaVersion:1,candidates:[{id:'synthetic-draft',kind:'npc',name:'a saved watcher'}]}));
const api={read:async()=>({values:{...disk},error:null}),write:async({key,value})=>{writes.push({key,value});disk[key]=value;return{ok:true};},flush:async()=>({ok:true})};
const first=await createCharacterStorage({api,legacyStorage:legacy,onWarning:message=>warnings.push(message)});
assert.equal(first.getItem(KEY),draft('legacy inventory'));assert((await first.flush()).ok);assert.equal(disk[FLOW],draft('legacy flow'));
assert.equal(first.getItem(ROSTER),draft('legacy roster'));assert.equal(disk[ROSTER],draft('legacy roster'),'The fixed roster key migrates alongside the original entries');
assert.equal(disk[CONTRIBUTIONS],legacy.getItem(CONTRIBUTIONS),'Contribution drafts migrate to the same private file without a profile dependency');
first.setItem(KEY,draft('saved gear'));assert((await first.flush()).ok);assert.equal(disk[KEY],draft('saved gear'));
first.setItem(ROSTER,draft('saved roster'));assert((await first.flush()).ok);
const fallbackOrigin=memory();fallbackOrigin.setItem(KEY,draft('old data on another port'));fallbackOrigin.setItem(ROSTER,draft('stale roster on another port'));
const restored=await createCharacterStorage({api,legacyStorage:fallbackOrigin});assert.equal(restored.getItem(KEY),draft('saved gear'));assert.equal(fallbackOrigin.getItem(KEY),draft('saved gear'));
assert.equal(restored.getItem(ROSTER),draft('saved roster'));assert.equal(fallbackOrigin.getItem(ROSTER),draft('saved roster'),'A present private roster wins over another origin');
fallbackOrigin.setItem(CONTRIBUTIONS,JSON.stringify({schemaVersion:1,candidates:[]}));const contributionRestored=await createCharacterStorage({api,legacyStorage:fallbackOrigin});assert.equal(contributionRestored.getItem(CONTRIBUTIONS),legacy.getItem(CONTRIBUTIONS),'A fallback port cannot replace durable contribution drafts with its empty queue');
restored.removeItem(KEY);assert((await restored.flush()).ok);assert.equal(disk[KEY],null);
fallbackOrigin.setItem(KEY,draft('stale resurrection'));const tombstone=await createCharacterStorage({api,legacyStorage:fallbackOrigin});assert.equal(tombstone.getItem(KEY),null);assert.equal(fallbackOrigin.getItem(KEY),null);
restored.removeItem(ROSTER);assert((await restored.flush()).ok);fallbackOrigin.setItem(ROSTER,draft('stale removed roster'));const rosterTombstone=await createCharacterStorage({api,legacyStorage:fallbackOrigin});assert.equal(rosterTombstone.getItem(ROSTER),null);assert.equal(fallbackOrigin.getItem(ROSTER),null,'A roster tombstone prevents stale browser migration');
assert.throws(()=>first.setItem('other-app-key','x'),/Unsupported/);assert.throws(()=>first.setItem(KEY,'x'.repeat(8*1024*1024+1)),/limit/);assert.throws(()=>first.setItem(KEY,'界'.repeat(Math.floor(8*1024*1024/3)+1)),/limit/);
assert.throws(()=>first.setItem(FLOW,'x'.repeat(1500001)),/limit/,'The original walkthrough cap does not grow with the roster');
const exactModel=JSON.stringify({schemaVersion:1,padding:''}),modelAtLimit=JSON.stringify({schemaVersion:1,padding:'a'.repeat(8*1024*1024-exactModel.length)});first.setItem(KEY,modelAtLimit);assert((await first.flush()).ok);assert.equal(disk[KEY],modelAtLimit,'The bridge accepts an8MiB model without changing its schema');
assert.equal(CONTRIBUTION_QUEUE_BYTES,10000000);assert.throws(()=>first.setItem(CONTRIBUTIONS,'x'.repeat(CONTRIBUTION_QUEUE_BYTES+1)),/limit/);assert.throws(()=>first.setItem(CONTRIBUTIONS,'界'.repeat(Math.floor(CONTRIBUTION_QUEUE_BYTES/3)+1)),/limit/);
const exactContributions=JSON.stringify({schemaVersion:1,candidates:[],padding:''}),contributionPaddingBytes=CONTRIBUTION_QUEUE_BYTES-Buffer.byteLength(exactContributions),contributionsAtLimit=JSON.stringify({schemaVersion:1,candidates:[],padding:'界'.repeat(Math.floor(contributionPaddingBytes/3))+'a'.repeat(contributionPaddingBytes%3)});assert.equal(Buffer.byteLength(contributionsAtLimit),CONTRIBUTION_QUEUE_BYTES);first.setItem(CONTRIBUTIONS,contributionsAtLimit);assert((await first.flush()).ok);assert.equal(disk[CONTRIBUTIONS],contributionsAtLimit,'A full UTF-8 bounded contribution entry is independent of Character and roster limits');assert.throws(()=>first.setItem(CONTRIBUTIONS,contributionsAtLimit+' '),/limit/);
const exactRoster=JSON.stringify({schemaVersion:1,padding:''}),rosterAtLimit=JSON.stringify({schemaVersion:1,padding:'a'.repeat((32*1024*1024)-exactRoster.length)});
assert.equal(Buffer.byteLength(rosterAtLimit,'utf8'),(32*1024*1024));first.setItem(ROSTER,rosterAtLimit);assert((await first.flush()).ok);assert.equal(disk[ROSTER],rosterAtLimit,'A32MiB roster is supported independently of original key limits');
assert.throws(()=>first.setItem(ROSTER,rosterAtLimit+' '),/limit/);assert.throws(()=>first.setItem(ROSTER,'界'.repeat((Math.floor(32*1024*1024/3)+1))),/limit/,'Roster bounds count UTF-8 bytes, not only JS characters');
const oversizedLocal=memory(),oversizedWarnings=[];oversizedLocal.setItem(ROSTER,rosterAtLimit+' ');const oversized=await createCharacterStorage({api:null,legacyStorage:oversizedLocal,onWarning:value=>oversizedWarnings.push(value)});assert.equal(oversized.getItem(ROSTER),null);assert.throws(()=>oversized.removeItem(ROSTER),/preserved/);assert.equal(oversizedLocal.getItem(ROSTER),rosterAtLimit+' ');assert(oversizedWarnings.some(value=>value.includes('limit')));
assert.equal(first.getItem('other-app-key'),null);
const priorWrites=writes.length,corrupt=memory();corrupt.setItem(KEY,draft('recoverable local gear'));
const blocked=await createCharacterStorage({api:{...api,read:async()=>({values:{},error:'Private file needs recovery.'})},legacyStorage:corrupt,onWarning:message=>warnings.push(message)});
blocked.setItem(KEY,draft('local edit'));assert.equal(writes.length,priorWrites,'Read corruption never seeds or overwrites the host file');assert.equal(corrupt.getItem(KEY),draft('local edit'));assert.equal((await blocked.flush()).ok,false);
const failureWarnings=[],failed=await createCharacterStorage({api:{...api,write:async()=>{throw Error('Disk unavailable');}},legacyStorage:memory(),onWarning:message=>failureWarnings.push(message)});
failed.setItem(KEY,draft('unsaved edit'));assert.equal((await failed.flush()).ok,false);assert.equal(failed.getItem(KEY),draft('unsaved edit'));assert.equal(failureWarnings.length,1);
await new Promise(resolve=>setTimeout(resolve,0));assert.equal((await failed.flush()).ok,false,'A settled failed write remains visible');
const contributionFailureWarnings=[],failedContributions=await createCharacterStorage({repositoryMode:true,api:{...api,write:async()=>{throw Error('Disk unavailable');}},legacyStorage:memory(),onWarning:message=>contributionFailureWarnings.push(message)});
failedContributions.setItem(CONTRIBUTIONS,draft('unsaved contribution'));assert.equal((await failedContributions.flush()).ok,false);assert.equal(failedContributions.getItem(CONTRIBUTIONS),draft('unsaved contribution'));assert.equal(contributionFailureWarnings.length,1);assert.match(contributionFailureWarnings[0],/^Contribution drafts could not be saved to disk/,'A contribution save failure identifies the affected data');
const contributionFlushWarnings=[],unflushedContributions=await createCharacterStorage({repositoryMode:true,api:{...api,flush:async()=>{throw Error('Flush unavailable');}},legacyStorage:memory(),onWarning:message=>contributionFlushWarnings.push(message)});assert.equal((await unflushedContributions.flush()).ok,false);assert.match(contributionFlushWarnings[0],/^Contribution drafts are still waiting to save/);
assert(warnings.some(message=>message.includes('could not be loaded')));
for(const key of [KEY,FLOW,ROSTER,CONTRIBUTIONS])for(const original of ['{broken synthetic JSON',JSON.stringify({schemaVersion:2,label:'future version'}),'[]','null',JSON.stringify({label:'missing schema'})])for(const authority of ['host','legacy']){
    const local=memory(),entryWarnings=[],entryWrites=[],hostValues=authority==='host'?{[key]:original}:{};
    local.setItem(key,authority==='legacy'?original:draft('browser value must not replace authoritative corrupt data'));
    const localBefore=local.getItem(key),hostBefore=JSON.stringify(hostValues);
    const entry=await createCharacterStorage({api:{read:async()=>({values:hostValues,error:null}),write:async value=>{entryWrites.push(value);hostValues[value.key]=value.value;return{ok:true};},flush:async()=>({ok:true})},legacyStorage:local,onWarning:message=>entryWarnings.push(message)});
    assert.equal(entry.getItem(key),null,'An unreadable entry does not reach a model fallback that can overwrite it');
    assert.deepEqual(entry.status(key),{pending:false,failed:false,blocked:true},'Status identifies preserved entries that cannot be saved');
    if(key===KEY)assert.equal(createCharacterModel({storage:entry}).setMetadata({name:'Synthetic startup seed'}).saved,false,'Real model startup fallback cannot overwrite the preserved entry');
    else if(key===FLOW)createCharacterWalkthrough({storage:entry,id:()=> 'synthetic-blocked-flow'}).begin();
    assert.throws(()=>entry.setItem(key,draft('attempted replacement')),/preserved/);assert.throws(()=>entry.removeItem(key),/preserved/);
    assert.equal(local.getItem(key),localBefore,'Blocked writes/removals preserve original browser-only data too');assert.equal(JSON.stringify(hostValues),hostBefore,'Blocked host entries remain byte-for-byte unchanged');assert.equal(entryWrites.length,0);assert.equal((await entry.flush()).ok,false);assert(entryWarnings.some(message=>message.includes('malformed')||message.includes('unsupported')));
}
const browserOnly=memory(),browserOriginal='{malformed browser-only draft';browserOnly.setItem(KEY,browserOriginal);const browserBlocked=await createCharacterStorage({api:null,legacyStorage:browserOnly});assert.throws(()=>browserBlocked.setItem(KEY,draft('new')),/preserved/);assert.throws(()=>browserBlocked.removeItem(KEY),/preserved/);assert.equal(browserOnly.getItem(KEY),browserOriginal);
console.log('Character/contribution renderer storage: four fixed keys, independent 10MB UTF-8 queue/32MiB roster/draft bounds, port-independent authority, migration, tombstones, corruption preservation and subscribed per-key async save status passed.');
