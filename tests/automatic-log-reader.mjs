import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {AutomaticLogReader}=createRequire(import.meta.url)('../desktop/automatic-log-reader.cjs');
let now=Date.UTC(2026,9,25,12),offset=0;const records=[],resets=[];
const stamp=()=>`[${new Date(now).toISOString()}] `;
const reader=new AutomaticLogReader({now:()=>now,onObservation:value=>records.push(value),onReset:()=>resets.push(true),getPack:()=>({zones:[{name:'Synthetic Vale'}]})});
async function feed(text,{reset=false,start=offset,logPath='C:/Private/eqlog_Example_server.txt'}={}){
    const next=start+Buffer.byteLength(text);await reader.ingest({logExists:true,logPath,text,startOffset:start,newOffset:next,reset});offset=next;
}
await feed(stamp()+'You have entered Synthetic Vale.\n'+stamp()+'You have looted a Synthetic Blade from the corpse of a synthetic rat!\n',{reset:true});
assert.equal(records.length,0,'Initial tail only seeds context and never edits historical loot');
const start=offset,text=stamp()+'You have looted a Synthetic Blade from the corpse of a synthetic rat!\n';await feed(text);
assert.equal(records.length,1);assert.equal(records[0].input.zone,'Synthetic Vale');assert.equal(records[0].parser.name,'native-eq-log');assert.equal(records[0].relations.find(value=>value.type==='drop-source').evidence,'explicit-corpse');assert(records[0].evidence.logLine.includes('You have looted'));assert(!JSON.stringify(records).includes('C:/Private'),'Only hashed source identity reaches the engine');
assert.equal(records[0].input.instance,'unknown');assert.equal(records[0].relations.find(value=>value.type==='drop-source').instance,'unknown');
await reader.ingest({logExists:true,logPath:'C:/Private/eqlog_Example_server.txt',text,startOffset:start,newOffset:offset,reset:false});assert.equal(records.length,1,'Repeated HTTP windows cannot replay source edits');
await feed(stamp()+'You have looted a Second Blade from the corpse of a second rat!');assert.equal(records.length,1);await feed('\n');assert.equal(records.length,2,'Split log lines are combined before parsing');
await feed(stamp()+"Someone tells General:1, 'Synthetic Blade +5'\n");assert.equal(records.length,2,'Ordinary item chat never authorizes a drop source');
const stale=now;now+=20000;await feed(`[${new Date(stale).toISOString()}] You have looted a Stale Blade from the corpse of a stale rat!\n`);assert.equal(records.length,2,'Stale replay is rejected even through a forward byte window');
await feed(stamp()+'You have looted a Gap Blade from the corpse of a gap rat!\n',{start:offset+100});assert.equal(records.length,2,'A discontinuity reseeds without fabricating an inherited zone');
await feed(stamp()+'You have entered Synthetic Vale 4 (Refined).\n'+stamp()+'You have looted a Fresh Blade from the corpse of a fresh rat!\n');
assert.equal(records.at(-1).subject.name,'Fresh Blade');assert.equal(records.at(-1).input.zone,'Synthetic Vale');assert.equal(records.at(-1).input.instance,'unknown','Numbered difficulty is neither a distinct source zone nor a raid signal');
const ordinary=records.at(-1).visitId;
const countBeforeCoin=records.length;
await feed(stamp()+"You receive 4 platinum 2 gold 5 silver 2 copper from a synthetic rat's corpse.\n");
assert.equal(records.length,countBeforeCoin,'Currency cannot authorize a native loot table edit');
await feed(stamp()+"You have looted an Illegible Scroll from the corpse of a synthetic rat!\n");
assert.equal(records.length,countBeforeCoin,'The shared scroll title cannot authorize a native loot table edit');
await feed(stamp()+'You have entered Synthetic Vale (Raid).\n'+stamp()+'You have looted a Raid Blade from the corpse of a synthetic rat!\n');
assert.equal(records.at(-1).input.zone,'Synthetic Vale');assert.equal(records.at(-1).input.instance,'raid');
assert.equal(records.at(-1).relations.find(row=>row.type==='drop-source').instance,'raid');
assert.notEqual(records.at(-1).visitId,ordinary);assert.equal(records.at(-1).visitId,records.at(-2).visitId);
await feed(stamp()+'You have entered Synthetic Vale.\n',{reset:true,start:0,logPath:'C:/Other/eqlog_Other_server.txt'});assert.equal(resets.length,3,'Source changes reset inference context');
await reader.ingest({logExists:false});assert.equal(resets.length,4,'A missing/disabled source cancels pending source updates immediately');assert.equal(reader.parser,null);
for(const boundary of ['oversized-line','initial-tail-fragment']){
    const observed=[],bounded=new AutomaticLogReader({now:()=>now,onObservation:value=>observed.push(value)});let cursor=0;
    const window=async(text,{reset=false,start=cursor,logContext}={})=>{const end=start+Buffer.byteLength(text);await bounded.ingest({logExists:true,logPath:'C:/Private/eqlog_Example_server.txt',text,startOffset:start,newOffset:end,reset,logContext});cursor=end;};
    if(boundary==='oversized-line'){
        await window(stamp()+'You have entered Synthetic Vale.\n',{reset:true});
        await window('x'.repeat(65537));
    }else{
        const logContext={schemaVersion:1,zone:'Synthetic Vale',shortName:'',instance:'unknown',instanceId:'',visit:1,anchorAt:now-1000,latestAnchorAt:now-1000,readings:[]};
        await window('An initial mid-line fragment without a newline',{reset:true,start:100,logContext});
    }
    await window(stamp()+'You have looted a False Blade from the corpse of a false rat!\n'+stamp()+'You have looted a Real Blade from the corpse of a real rat!\n');
    assert.deepEqual(observed.map(value=>value.subject.name),['Real Blade'],`${boundary}: a later suffix is discarded through its newline before native publication authority resumes`);
    await window('x'.repeat(65537));
    await window(stamp()+'You have entered Synthetic Vale.\n',{reset:true,start:0});
    await window(stamp()+'You have looted a Reset Blade from the corpse of a reset rat!\n');
    assert.equal(observed.at(-1).subject.name,'Reset Blade',`${boundary}: a source reset clears the retired discard state`);bounded.dispose();
}
let releasePack;const racingRecords=[],racing=new AutomaticLogReader({now:()=>now,getPack:()=>new Promise(done=>{releasePack=done;}),onObservation:record=>racingRecords.push(record)});
const pending=racing.ingest({logExists:true,logPath:'C:/Private/eqlog_Example_server.txt',startOffset:0,newOffset:100,reset:true,text:stamp()+'You have entered Synthetic Vale.\n'});while(!releasePack)await new Promise(done=>setTimeout(done,0));racing.reset();releasePack({});await pending;assert.equal(racing.parser,null);assert.equal(racingRecords.length,0,'A source reset while catalog lookup waits cannot restore the retired parser');racing.dispose();
reader.dispose();const count=records.length;await feed(stamp()+'You have looted a Closed Blade from the corpse of a closed rat!\n');assert.equal(records.length,count);
console.log('Native log witness: actual-byte continuity, initial/stale replay exclusion, private source hashing, partial lines, source resets and disposal passed.');
