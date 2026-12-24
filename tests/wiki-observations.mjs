import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{WikiClient}=require('../desktop/wiki-client.cjs');
const account={id:7,name:'Fixture Observer'},requests=[];
const batch={schemaVersion:1,batchId:'batch_fixture_01',clientVersion:'fixture',events:[{id:'event_fixture_01',kind:'loot',observedAt:'2026-10-24T10:00:00Z',item:'Synthetic relic'}]};
let alter=x=>x,network=false,supportsNames=false;
const client=new WikiClient({fetchImpl:async(url,init={})=>{
 const params=init.method==='POST'?new URLSearchParams(init.body):new URL(url).searchParams;requests.push(Object.fromEntries(params));
 let data;if(params.get('meta')==='userinfo')data={query:{userinfo:{...account,rights:['edit','createpage']}}};
 else if(params.get('meta')==='tokens')data={query:{tokens:{csrftoken:'PRIVATE-TOKEN'}}};
 else {assert.equal(params.get('action'),'eozobservations');assert.equal(params.get('token'),'PRIVATE-TOKEN');assert.equal(params.get('assert'),'user');assert.equal(params.get('assertuser'),account.name);assert.equal(init.method,'POST');
 if(network)throw Error('fixture response lost');
 data={eozobservations:alter(params.get('operation')==='status'?{schemaVersion:1,enabled:supportsNames,available:supportsNames,account,limits:{events:100,bytes:262144,eventBytes:4096,hourlyBatches:12,...(supportsNames?{optionalEventFields:['characterName']}:{})}}:{schemaVersion:1,batchId:batch.batchId,account,accepted:[batch.events[0].id],duplicates:[],conflicts:[],rejected:[],receivedAt:'2026-10-24T10:00:01Z'})};}
 return new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
}});
assert.equal((await client.observationStatus()).enabled,false);
assert.deepEqual((await client.submitObservations(batch,{expectedUser:account})).accepted,[batch.events[0].id]);
for(const change of [x=>({...x,batchId:'another_batch'}),x=>({...x,account:{id:8,name:'Other'}}),x=>({...x,accepted:[]}),x=>({...x,duplicates:x.accepted}),x=>({...x,accepted:['foreign_event']}),x=>({...x,accepted:[],rejected:[{id:batch.events[0].id}]})]){alter=change;await assert.rejects(client.submitObservations(batch,{expectedUser:account}),e=>e.code==='observation-ack');}
alter=x=>({...x,duplicates:x.accepted,accepted:[]});assert.deepEqual((await client.submitObservations(batch)).duplicates,[batch.events[0].id]);
alter=x=>({...x,rejected:[{id:batch.events[0].id,code:'capacity'}],accepted:[]});assert.equal((await client.submitObservations(batch)).rejected[0].code,'capacity');
alter=x=>x;network=true;await assert.rejects(client.submitObservations(batch),e=>e.code==='unknown-write');network=false;
const before=requests.length;await assert.rejects(client.submitObservations({...batch,events:[...batch.events,...batch.events]}),/unique/);assert.equal(requests.length,before);
await assert.rejects(client.submitObservations(batch,{expectedUser:{id:9,name:'Changed'}}),/account changed/);
assert(requests.filter(r=>r.action==='eozobservations').every(r=>r.assertuser===account.name));
const namedBatch={...batch,events:[{...batch.events[0],characterName:'Configured Character'}]};
await assert.rejects(client.submitObservations(namedBatch),error=>error.code==='observation-capability');
supportsNames=true;await client.observationStatus();await client.submitObservations(namedBatch);
const namedRequest=requests.filter(request=>request.action==='eozobservations'&&request.operation==='submit').at(-1);assert.equal(JSON.parse(namedRequest.batch).events[0].characterName,'Configured Character');
for(const characterName of [null,'','a'.repeat(121),'C:private','private/path','private\\path','Bad\nName'])await assert.rejects(client.submitObservations({...namedBatch,events:[{...namedBatch.events[0],characterName}]}),error=>error.code==='observations');
supportsNames=false;await client.observationStatus();await assert.rejects(client.submitObservations(namedBatch),error=>error.code==='observation-capability');await client.submitObservations(batch);
const answer={...batch,operation:'supplement',events:[{id:batch.events[0].id,instance:'raid',tier:0,zone:'Fixture Valley'}]};
await assert.rejects(client.submitObservations(answer),error=>error.code==='observation-capability');
supportsNames=true;alter=x=>x.limits?{...x,limits:{...x.limits,supplementFields:['zone','instance','tier']}}:x;
await client.observationStatus();
await client.submitObservations(answer,{expectedUser:account});
const wire=requests.at(-1);
assert.equal(wire.operation,'supplement');
assert.deepEqual(JSON.parse(wire.batch),{...batch,events:answer.events},'The operation is a form field and the batch envelope stays schema 1.');
for(const extra of [{quantity:3},{tier:-1},{instance:'unknown'},{npc:'Unadvertised'},{sourceKind:'explicit-corpse'}]){
    await assert.rejects(client.submitObservations({...answer,events:[{...answer.events[0],...extra}]}),error=>error.code==='observations');
}
const throttled=new WikiClient({fetchImpl:async()=>new Response('{}',{status:429,headers:{'Retry-After':'600'}})});
await assert.rejects(throttled.request({action:'eozobservations'}),error=>error.code==='http-429'&&error.retryAfterMs===600000,'HTTP throttling carries Retry-After to the background scheduler');
const apiThrottled=new WikiClient({fetchImpl:async()=>new Response(JSON.stringify({error:{code:'eoz-rate-limit',info:'Synthetic throttle'}}),{headers:{'Retry-After':'120'}})});
await assert.rejects(apiThrottled.request({action:'eozobservations'}),error=>error.code==='eoz-rate-limit'&&error.retryAfterMs===120000,'API throttling also preserves Retry-After');
console.log('Wiki observation transport: named-session CSRF/assertions, capability, exhaustive/account-bound ACK, safe unknown retry and duplicate-ID rejection passed.');
