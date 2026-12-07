import assert from 'node:assert/strict';
import {mkdtemp,open,writeFile,appendFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
const {completeUtf8PrefixLength,readLogBytes}=createRequire(import.meta.url)('../desktop/log-read-window.cjs');

for(const text of ['é','雪','😀']){
    const bytes=Buffer.from(text);
    for(let cut=1;cut<bytes.length;cut++)assert.equal(completeUtf8PrefixLength(Buffer.concat([Buffer.from('A'),bytes.subarray(0,cut)])),1,'An incomplete valid UTF-8 prefix retains its original byte position');
    assert.equal(completeUtf8PrefixLength(bytes),bytes.length);
}
for(const bytes of [[0xff],[0x80],[0xc0],[0xe0,0x80],[0xed,0xa0],[0xf0,0x80],[0xf4,0x90],[0x80,0x80,0x80,0x80]])assert.equal(completeUtf8PrefixLength(Buffer.from(bytes)),bytes.length,'Invalid UTF-8 bytes advance using replacement semantics instead of blocking the cursor');

const temporary=await mkdtemp(join(tmpdir(),'eoz-log-read-')),file=join(temporary,'eqlog_Synthetic_server.txt');
try{
    const text='[2026-12-07T12:00:00Z] You have looted a Café 雪 😀 Blade from the corpse of a synthetic rat!\r\nNext record\r\n',bytes=Buffer.from(text);
    await writeFile(file,bytes);
    const handle=await open(file,'r');
    try{
        for(const maxBytes of [4,5,6,7,13,31]){
            let offset=0,decoded='';
            while(offset<bytes.length){
                const window=await readLogBytes(handle,{startOffset:offset,length:bytes.length,maxBytes});
                assert(window.bytesRead>0&&window.bytesRead<=maxBytes);
                assert.equal(window.text,bytes.subarray(offset,offset+window.bytesRead).toString('utf8'));
                assert(!window.text.includes('\ufffd'),'A bounded read never splits an accented, CJK or emoji item name');
                decoded+=window.text;offset+=window.bytesRead;
            }
            assert.equal(decoded,text);assert.equal(offset,bytes.length,'Offsets measure actual consumed bytes, including CRLF');
        }
        assert.deepEqual(await readLogBytes(handle,{startOffset:bytes.length,length:bytes.length,maxBytes:4}),{bytesRead:0,text:''});
    }finally{await handle.close();}

    await writeFile(file,Buffer.from([0x41,0xf0,0x9f]));
    const growing=await open(file,'r');
    try{
        assert.deepEqual(await readLogBytes(growing,{startOffset:0,length:3,maxBytes:4}),{bytesRead:1,text:'A'});
        assert.deepEqual(await readLogBytes(growing,{startOffset:1,length:3,maxBytes:4}),{bytesRead:0,text:''},'A repeated poll at an unfinished character leaves its cursor unchanged');
        await appendFile(file,Buffer.from([0x98,0x80,0x0d,0x0a]));
        assert.deepEqual(await readLogBytes(growing,{startOffset:1,length:7,maxBytes:4}),{bytesRead:4,text:'😀'});
        assert.deepEqual(await readLogBytes(growing,{startOffset:5,length:7,maxBytes:4}),{bytesRead:2,text:'\r\n'});
    }finally{await growing.close();}

    await writeFile(file,Buffer.from([0xff,0xe0,0x80,0x0a]));
    const malformed=await open(file,'r');
    try{const window=await readLogBytes(malformed,{startOffset:0,length:4,maxBytes:4});assert.equal(window.bytesRead,4);assert.equal(window.text,Buffer.from([0xff,0xe0,0x80,0x0a]).toString('utf8'));}finally{await malformed.close();}
}finally{await rm(temporary,{recursive:true,force:true});}
console.log('Bounded log reads: split UTF-8 identities, exact byte offsets, CRLF, incomplete append/retry and malformed-byte progress passed.');
