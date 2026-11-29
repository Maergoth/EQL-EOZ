import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {deflateSync} from 'node:zlib';
import {inspectViewerArchives,installViewerArchiveBudget,viewerInflatePfsBlock,VIEWER_ARCHIVE_LIMITS} from '../app/viewer-archive-budget.js';

const MiB=1024*1024,FILENAME_CRC=1633159881;
const tests=[];
const test=(name,run)=>tests.push({name,run});
const file=(bytes,name='synthetic.s3d')=>Object.assign(new Blob([bytes]),{name});
function archive(entries=[{data:Buffer.from('Synthetic content')}]){
    const header=Buffer.alloc(12),parts=[header],records=[];
    let offset=12;
    for(const [index,entry]of [...entries,{data:Buffer.alloc(4),crc:FILENAME_CRC}].entries()){
        const compressed=deflateSync(entry.data),block=Buffer.alloc(8);
        block.writeUInt32LE(compressed.length);block.writeUInt32LE(entry.blockBytes??entry.data.length,4);
        records.push({crc:entry.crc??index+1,offset,size:entry.declaredBytes??entry.data.length});
        parts.push(block,compressed);offset+=block.length+compressed.length;
    }
    const table=Buffer.alloc(4+records.length*12);table.writeUInt32LE(records.length);
    for(const [index,row]of records.entries()){table.writeUInt32LE(row.crc,4+index*12);table.writeUInt32LE(row.offset,8+index*12);table.writeUInt32LE(row.size,12+index*12);}
    header.writeUInt32LE(offset);header.write('PFS ',4);
    return Buffer.concat([...parts,table]);
}
async function rejected(value,pattern=/safe memory limit/,options){await assert.rejects(inspectViewerArchives(value,options),pattern);}

test('ordinary archives and loose dependencies are inspected without expanding their payloads',async()=>{
    const bytes=archive(),pack=file(bytes),loose=file(Buffer.from('Synthetic dependency'),'synthetic.zon');
    const result=await inspectViewerArchives([pack,loose]);
    assert.equal(result.archives,1);assert.equal(result.files,2);assert.equal(result.entries,2);assert.equal(result.blocks,2);
    assert.equal(result.sourceBytes,bytes.length+loose.size);
    assert.equal(result.expandedBytes,Buffer.byteLength('Synthetic content')+4+loose.size);
    // The size preflight uses only tables and block headers: the expansion is
    // intentionally not valid zlib, and therefore cannot accidentally decode.
    const corrupt=Buffer.from(bytes);corrupt.fill(0,20,20+corrupt.readUInt32LE(12));
    assert.equal((await inspectViewerArchives([file(corrupt)])).expandedBytes,Buffer.byteLength('Synthetic content')+4);
});

test('source totals refuse large loads before reading any archive bytes',async()=>{
    let reads=0;
    const oversized={name:'synthetic.s3d',size:VIEWER_ARCHIVE_LIMITS.sourceFileBytes+1,slice(){reads++;throw Error('Unexpected read');}};
    await rejected([oversized]);
    const medium={...oversized,size:100*MiB};await rejected([medium,medium]);
    assert.equal(reads,0);
    await rejected(Array.from({length:VIEWER_ARCHIVE_LIMITS.files+1},()=>file(Buffer.alloc(0),'synthetic.txt')));
});

test('expanded entry and combined load limits reject small compressed inputs before decoding',async()=>{
    await rejected([file(archive([{data:Buffer.from('x'),declaredBytes:VIEWER_ARCHIVE_LIMITS.entryBytes+1}]))]);
    const limits={...VIEWER_ARCHIVE_LIMITS,entryBytes:100,expandedBytes:100};
    await rejected([file(archive([{data:Buffer.alloc(60)},{data:Buffer.alloc(60)}]))],/safe memory limit/,{limits});
    const first=file(archive([{data:Buffer.alloc(60)}])),second=file(archive([{data:Buffer.alloc(60)}]),'second.eqg');
    await rejected([first,second],/safe memory limit/,{limits});
    const exact={...limits,expandedBytes:64};
    assert.equal((await inspectViewerArchives([first],{limits:exact})).expandedBytes,64,'The exact byte limit remains usable');
});

test('malformed tables and block sizes cannot authorize out-of-file reads or unbounded loops',async()=>{
    const invalid=[];
    invalid.push(Buffer.from('Not a PFS archive'));
    const tableOutside=archive();tableOutside.writeUInt32LE(tableOutside.length);invalid.push(tableOutside);
    const badBlock=archive();badBlock.writeUInt32LE(0,16);invalid.push(badBlock);
    const badCompressed=archive();badCompressed.writeUInt32LE(0,12);invalid.push(badCompressed);
    const tooMuchOutput=archive();tooMuchOutput.writeUInt32LE(1000,16);invalid.push(tooMuchOutput);
    const outside=archive();outside.writeUInt32LE(outside.length,12);invalid.push(outside);
    const overlap=archive(),directory=overlap.readUInt32LE();overlap.writeUInt32LE(directory, directory+8);invalid.push(overlap);
    const noFilename=archive(),table=noFilename.readUInt32LE();noFilename.writeUInt32LE(123,table+16);invalid.push(noFilename);
    for(const bytes of invalid)await rejected([file(bytes)],/invalid compressed data/);
    await rejected([file(archive())],/safe memory limit/,{limits:{...VIEWER_ARCHIVE_LIMITS,blocks:1}});
});

test('a stalled metadata read times out without allowing the parser to begin',async()=>{
    const stalled={name:'synthetic.s3d',size:28,slice:()=>({arrayBuffer:()=>new Promise(()=>{})})};
    await rejected([stalled],/timed out/,{limits:{...VIEWER_ARCHIVE_LIMITS,timeoutMs:5}});
});

test('the actual parse boundary keeps inputs intact and blocks failed or stale preflights',async()=>{
    const calls=[],assets=[file(archive())],record={id:'synthetic',format:'S3D'};
    const app={source:{directoryHandle:{}},setStatus(){},parse(...args){calls.push(args);return 'parsed';}};
    installViewerArchiveBudget(app);
    assert.equal(await app.parse(record,assets,'extra'),'parsed');
    assert.equal(calls.length,1);assert.equal(calls[0][0],record);assert.equal(calls[0][1],assets);assert.equal(calls[0][2],'extra');
    assert.equal(app.eyeOfZommArchiveBudget.archives,1);
    await assert.rejects(app.parse(record,[file(archive([{data:Buffer.from('x'),declaredBytes:VIEWER_ARCHIVE_LIMITS.entryBytes+1}]))]),/safe memory limit/);
    assert.equal(calls.length,1,'An oversized load cannot spawn a parser worker');
    let finish;const pending=new Promise(resolve=>{finish=resolve;}),stale={source:{directoryHandle:{}},parse(){throw Error('Stale parser must not begin');}};
    installViewerArchiveBudget(stale,{inspect:()=>pending});const result=stale.parse(record,assets);stale.source.directoryHandle={};finish({});
    await assert.rejects(result,/folder changed/);
});

test('the pinned PFS decoder enforces actual inflated output, including forged small declarations',async()=>{
    const worker=await readFile(new URL('../app/zoneviewer/zone-parser.worker.js',import.meta.url),'utf8');
    const seam='self.onmessage=async e=>';assert.equal(worker.split(seam).length,2);
    const context=vm.createContext({TextEncoder,TextDecoder,Blob,console:{log(){},warn(){},error(){}},self:{}});
    vm.runInContext(worker.replace(seam,'globalThis.eozPako=ra;globalThis.eozPfs=Fn;globalThis.eozFilenameInflate=tE;'+seam),context,{filename:'zone-parser.worker.js'});
    const pako=context.eozPako;
    assert.equal(typeof pako.Inflate,'function','The test uses the actual bundled decoder');
    const value=Buffer.from('Synthetic expanded block'),compressed=deflateSync(value);
    assert.deepEqual(Buffer.from(viewerInflatePfsBlock(compressed,value.length,pako)),value);
    assert.throws(()=>viewerInflatePfsBlock(compressed,value.length-1,pako),/beyond its declared size/);
    assert.throws(()=>viewerInflatePfsBlock(compressed,value.length+1,pako),/unexpected size/);
    assert.throws(()=>viewerInflatePfsBlock(compressed,MiB+1,pako),/safe memory limit/);
    assert.throws(()=>viewerInflatePfsBlock(compressed.subarray(0,3),value.length,pako),/unexpected size/);
    const block=Buffer.alloc(8+compressed.length);block.writeUInt32LE(compressed.length);block.writeUInt32LE(value.length,4);compressed.copy(block,8);
    const pfs=new context.eozPfs();
    assert.deepEqual(Buffer.from(pfs.inflateByFileOffset(block,0,value.length)),value,'Actual patched archive-entry seam preserves valid bytes');
    assert.deepEqual(Buffer.from(await context.eozFilenameInflate(file(block),0,value.length)),value,'Actual patched filename seam preserves valid bytes');
    block.writeUInt32LE(value.length-1,4);
    assert.throws(()=>pfs.inflateByFileOffset(block,0,value.length-1),/beyond its declared size/);
    await assert.rejects(context.eozFilenameInflate(file(block),0,value.length-1),/beyond its declared size/);
    let allocated=0;
    class BombInflate{push(){for(let index=0;index<1000;index++){allocated++;this.onData(new Uint8Array(16384));}}}
    assert.throws(()=>viewerInflatePfsBlock(new Uint8Array(),1,{Inflate:BombInflate}),/beyond its declared size/);
    assert.equal(allocated,1,'Oversized output stops on its first decoder chunk');
    for(const marker of ['EOZ_PFS_INFLATE_BUDGET_V1','EOZ_FILENAMES_INFLATE_BUDGET_V1'])assert(worker.includes(marker),'Both parsing and filename discovery inflate seams are bounded');
});

let failures=0;
for(const {name,run}of tests){try{await run();console.log(`PASS viewer archive budget: ${name}`);}catch(error){failures++;console.error(`FAIL viewer archive budget: ${name}\n${error.stack}`);}}
if(failures)process.exitCode=1;
