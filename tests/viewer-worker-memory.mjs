import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {viewerOwnedTransferBuffer,exportViewerActorsSerial,flushViewerWritesSerial,createViewerGeneratedAssetWriter,assertViewerGeneratedAssetBudget,VIEWER_GENERATED_ASSET_BYTES,VIEWER_GENERATED_TOTAL_BYTES} from '../app/viewer-worker-memory.js';
import {patchViewerWorkerMemory} from '../scripts/patch-viewer-worker-memory.mjs';

const worker=readFileSync(new URL('../app/zoneviewer/zone-parser.worker.js',import.meta.url),'utf8');
assert.equal(patchViewerWorkerMemory(worker),worker,'Regenerating a patched worker is byte-for-byte stable');
const start='function $l(e){return (/*EOZ_OWNED_TRANSFER_V1*/',at=worker.indexOf(start),to=worker.indexOf(')(e)}',at);
assert(at>=0&&to>at);assert.equal(worker.indexOf(start,at+start.length),-1);
const transfer=vm.runInNewContext('('+worker.slice(at+start.length,to)+')',{ArrayBuffer,TypeError});
const normalizerStart=worker.indexOf('async function DA(e)'),normalizerEnd=worker.indexOf('function sp(',normalizerStart);
assert(normalizerStart>=0&&normalizerEnd>normalizerStart);
const normalize=vm.runInNewContext('('+worker.slice(normalizerStart,normalizerEnd).replace(/^async function DA/,'async function')+')',{ArrayBuffer,Uint8Array,TextEncoder});
const producer=new Uint8Array([1,2,3,4]),stored=await normalize(producer);
assert.notEqual(stored,producer.buffer,'Existing virtual-filesystem writes retain an independent owned copy');
producer.fill(99);assert.deepEqual([...new Uint8Array(stored)],[1,2,3,4]);
assert.equal(transfer(stored),stored,'Terminal output reuses the owned virtual-file buffer');
const large=new ArrayBuffer(16*1024*1024),largeBytes=new Uint8Array(large);largeBytes[0]=17;largeBytes[largeBytes.length-1]=93;
assert.equal(transfer(large),large,'A16MiB generated asset needs zero additional transfer-copy bytes');
const fullView=new Uint8Array(large);assert.equal(transfer(fullView),large);
const partial=new Uint8Array(stored,1,2),partialResult=transfer(partial);
assert.notEqual(partialResult,stored);assert.deepEqual([...new Uint8Array(partialResult)],[2,3],'Partial views never expose neighboring bytes');
assert.equal(transfer(null),null);assert.throws(()=>transfer({}),/owned byte buffer/);
assert.equal(transfer.toString(),viewerOwnedTransferBuffer.toString().replace(/\r\n/g,'\n'));

const payload={zoneBuffer:large,objects:{'synthetic.glb':stored},textures:{'synthetic.bmp':partialResult},alias:stored};
const sent=structuredClone(payload,{transfer:[...new Set([large,stored,partialResult,stored])]});
assert.equal(large.byteLength,0);assert.equal(stored.byteLength,0);assert.equal(partialResult.byteLength,0);
assert.equal(sent.zoneBuffer.byteLength,16*1024*1024);assert.equal(new Uint8Array(sent.zoneBuffer)[0],17);
assert.equal(new Uint8Array(sent.zoneBuffer).at(-1),93);assert.deepEqual([...new Uint8Array(sent.objects['synthetic.glb'])],[1,2,3,4]);
assert.equal(sent.alias,sent.objects['synthetic.glb'],'Shared output references remain shared after a deduplicated transfer');
assert(worker.includes('unmatchedObjectNames:w.unmatched.slice(0,100)}},[...new Set(E)])'));

const methodStart=worker.indexOf('async exportObjects('),methodEnd=worker.indexOf('async exportZone(',methodStart);
assert(methodStart>=0&&methodEnd>methodStart);
const Ln={STATIC:1,SKELETAL:2},method=vm.runInNewContext('({'+worker.slice(methodStart,methodEnd)+'}).exportObjects',{Ln});
const actors=Array.from({length:24},(_,index)=>({actorType:index%2?Ln.SKELETAL:Ln.STATIC,name:'synthetic-'+index,fragments:[{reference:{index}}]}));
actors.splice(5,0,{actorType:99,name:'ignored-kind'});
const original=[],calls=[];let active=0,peak=0;
const host={async exportStaticActor(wld,reference,name,directory){
    active++;peak=Math.max(peak,active);await new Promise(done=>setTimeout(done,1));calls.push({wld,reference,name,directory,kind:'static'});active--;
},async exportSkeletalActor(wld,reference,name,directory){
    active++;peak=Math.max(peak,active);await new Promise(done=>setTimeout(done,1));calls.push({wld,reference,name,directory,kind:'skeletal'});active--;
}};
const wld={objects:actors};await method.call(host,wld,'synthetic-objects');
assert.equal(peak,1,'Actual patched S3D exporter retains one actor construction graph at a time');
for(const actor of actors)if([Ln.STATIC,Ln.SKELETAL].includes(actor.actorType))original.push({wld,reference:actor.fragments[0].reference,name:actor.name,directory:'synthetic-objects',kind:actor.actorType===Ln.STATIC?'static':'skeletal'});
assert.deepEqual(calls,original,'All actor families, exact references, destination and result order remain intact');
const serialStart='await (/*EOZ_ACTOR_EXPORT_SERIAL_V1*/',serialAt=worker.indexOf(serialStart),serialEnd=worker.indexOf(')(t.objects,n,this.writePromises)',serialAt);
assert.equal(worker.slice(serialAt+serialStart.length,serialEnd),exportViewerActorsSerial.toString().replace(/\r\n/g,'\n'));
let graphs=0,peakGraphs=0,serialized=0;host.writePromises=[];
host.exportStaticActor=host.exportSkeletalActor=async()=>{
    graphs++;peakGraphs=Math.max(peakGraphs,graphs);
    host.writePromises.push(async()=>{await Promise.resolve();serialized++;graphs--;});
};
await method.call(host,wld);
assert.equal(serialized,24);assert.equal(peakGraphs,1,'Deferred skeletal writer graphs flush before the next actor is constructed');
assert.equal(graphs,0);assert.equal(host.writePromises.length,0);
const writesStart='await (/*EOZ_PENDING_WRITES_SERIAL_V1*/',writesAt=worker.indexOf(writesStart),writesEnd=worker.indexOf(')(this.writePromises)',writesAt);
assert(writesAt>=0&&writesEnd>writesAt);assert.equal(worker.slice(writesAt+writesStart.length,writesEnd),flushViewerWritesSerial.toString().replace(/\r\n/g,'\n'));
const flush=vm.runInNewContext('('+worker.slice(writesAt+writesStart.length,writesEnd)+')');
let activeWrites=0,peakWrites=0;const order=[],pending=Array.from({length:8},(_,index)=>async()=>{activeWrites++;peakWrites=Math.max(peakWrites,activeWrites);await Promise.resolve();order.push(index);activeWrites--;});
await flush(pending);assert.equal(peakWrites,1);assert.equal(pending.length,0);assert.deepEqual(order,[0,1,2,3,4,5,6,7],'Remaining deferred model writes serialize and release their closures too');
let writes=0;await assert.rejects(()=>exportViewerActorsSerial([1,2,3],async value=>{writes++;if(value===2)throw Error('Synthetic export failure');}),/Synthetic export failure/);
assert.equal(writes,2,'A failed actor export retains failure propagation');

assert.equal(VIEWER_GENERATED_ASSET_BYTES,128*1024*1024);assert.equal(VIEWER_GENERATED_TOTAL_BYTES,384*1024*1024);
assert.doesNotThrow(()=>assertViewerGeneratedAssetBudget(VIEWER_GENERATED_ASSET_BYTES,VIEWER_GENERATED_TOTAL_BYTES));
for(const [asset,total]of [[VIEWER_GENERATED_ASSET_BYTES+1,VIEWER_GENERATED_TOTAL_BYTES],[1,VIEWER_GENERATED_TOTAL_BYTES+1],[NaN,1]]){
    assert.throws(()=>assertViewerGeneratedAssetBudget(asset,total),error=>error.code==='EOZ_VIEWER_GENERATED_LIMIT'&&/2D Map overlay/.test(error.message));
}
const writerStart='var eozGeneratedWriter=(/*EOZ_GENERATED_WRITER_V1*/',writerAt=worker.indexOf(writerStart),writerEnd=worker.indexOf(')(sn,DA,(',writerAt);
assert(writerAt>=0&&writerEnd>writerAt);
const makeWriter=vm.runInNewContext('('+worker.slice(writerAt+writerStart.length,writerEnd)+')',{Map,Set,Array,Number,TextEncoder});
assert.equal(makeWriter.toString(),createViewerGeneratedAssetWriter.toString().replace(/\r\n/g,'\n'));
const store=new Map(),limits=(asset,total)=>assertViewerGeneratedAssetBudget(asset,total,{maxAssetBytes:12,maxTotalBytes:20});let copies=0;
const write=makeWriter(store,async value=>{copies++;return value.slice(0);},limits);
await write('textures/a.bmp',new ArrayBuffer(8));await write('objects/b.glb',new ArrayBuffer(12));
assert.equal(copies,2,'Exact per-asset and aggregate bounds retain every byte');
await write('textures/a.bmp',new ArrayBuffer(1));assert.equal(copies,3,'Replacing a key accounts for its new size instead of accumulating old writes');
await assert.rejects(()=>write('zones/c.glb',new ArrayBuffer(8)),/memory budget/);
assert.equal(copies,3,'Aggregate overflow rejects before normalization allocates another copy');assert.equal(store.has('zones/c.glb'),false);
await assert.rejects(()=>write('textures/large.bmp',new ArrayBuffer(13)),/memory budget/);assert.equal(copies,3);
await assert.rejects(()=>write('objects/invalid.glb',{}),/memory budget/);assert.equal(copies,3);

let release;const blocked=new Promise(done=>release=done),concurrentStore=new Map();let concurrentCopies=0;
const concurrent=makeWriter(concurrentStore,async value=>{concurrentCopies++;await blocked;return value;},limits);
const first=concurrent('objects/a.glb',new ArrayBuffer(12));
await assert.rejects(()=>concurrent('textures/b.bmp',new ArrayBuffer(9)),/memory budget/);
assert.equal(concurrentCopies,1,'Pending writes reserve space before a concurrent asset reaches normalization');
release();await first;await concurrent('textures/b.bmp',new ArrayBuffer(8));
assert.equal(concurrentStore.size,2,'Reservations release after success and exact remaining capacity stays usable');
const failedStore=new Map();let fail=true;
const retry=makeWriter(failedStore,async value=>{if(fail){fail=false;throw Error('Synthetic write failure');}return value;},limits);
await assert.rejects(()=>retry('zones/fail.glb',new ArrayBuffer(12)),/Synthetic write failure/);
await retry('zones/retry.glb',new ArrayBuffer(12));assert.equal(failedStore.size,1,'Failed normalization rolls back its reservation');
for(const marker of [
    'await Ee("textures",i.replace(".bmp",".dds").toLowerCase(),this.files[i].buffer,o)',
    'await Ee("textures",a.replace(".bmp",".dds").toLowerCase(),this.files[a].buffer,c)',
    'this.data[w]=M.buffer,await Ee(s,w,new Uint8Array(this.data[w]))',
    'this.data[y]=T.buffer,await Ee(s,y,new Uint8Array(this.data[y]))'
])assert(worker.includes(marker),'Deferred/raw producer writes propagate generated budget failure: '+marker);
assert.throws(()=>patchViewerWorkerMemory('unexpected upstream worker'),/seam changed/);
console.log('Actual worker memory patch:16MiB zero-copy transfer, owned-source isolation, partial-view privacy, byte parity, streamed mixed actor graphs, exact generated budgets, concurrent reservations and rollback passed.');
