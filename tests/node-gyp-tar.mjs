import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import vm from 'node:vm';
import {gzipSync} from 'node:zlib';
import {patchInstallSource,patchNodeGypTar} from '../scripts/patch-node-gyp-tar.mjs';

const require=createRequire(import.meta.url),gypMetadata=require.resolve('node-gyp/package.json'),gypRequire=createRequire(gypMetadata);
const tar=gypRequire('tar'),metadata=gypRequire('tar/package.json');
assert.equal(metadata.version,'8.1.5');assert.equal(patchNodeGypTar(),false,'The npm install hook is idempotent');
const source=await readFile(path.join(path.dirname(gypMetadata),'lib/install.js'),'utf8');
assert.equal(patchInstallSource(source,{nodeGypVersion:'12.4.0',tarVersion:'8.1.5'}),source);
assert.throws(()=>patchInstallSource(source+'\n// unreviewed change',{nodeGypVersion:'12.4.0',tarVersion:'8.1.5'}),/reviewed upstream bytes/);
assert.throws(()=>patchInstallSource(source,{nodeGypVersion:'12.5.0',tarVersion:'8.1.5'}),/pinned version/);
assert.throws(()=>patchInstallSource(source,{nodeGypVersion:'12.4.0',tarVersion:'8.2.0'}),/pinned version/);

const temporary=await mkdtemp(path.join(os.tmpdir(),'eoz-gyp-tar-'));
try{
    const input=path.join(temporary,'input'),prefix='node-v22.23.5',archive=path.join(temporary,'headers.tar');
    await mkdir(path.join(input,prefix,'include','node'),{recursive:true});
    await writeFile(path.join(input,prefix,'include','node','node.h'),'// Synthetic header\n');
    await writeFile(path.join(input,prefix,'common.gypi'),'{"synthetic":true}\n');
    await writeFile(path.join(input,prefix,'README.txt'),'Synthetic ignored file\n');
    await tar.create({file:archive,portable:true,cwd:input},[prefix]);
    // Real tar 8 stops at the first archive end. Its view must not cancel the
    // rest of this slowly delivered response before gyp hashes every byte.
    const bytes=Buffer.concat([await readFile(archive),Buffer.alloc(128*1024)]);
    const release={version:'22.23.5',versionDir:'22.23.5',semver:{prerelease:[]},name:'node',
        tarballUrl:'https://synthetic.invalid/node-v22.23.5-headers.tar.gz',shasumsUrl:'https://synthetic.invalid/SHASUMS256.txt'};
    async function install(name,{badChecksum=false,networkFailure=false,extractFailure=false,localFile=false,gzip=false}={}){
        const responseBytes=gzip?gzipSync(bytes):bytes,sha=()=>createHash('sha256').update(responseBytes).digest('hex');
        const base=path.join(temporary,name),scratch=path.join(base,'scratch'),devDir=path.join(base,'cache');
        await mkdir(scratch,{recursive:true});let yielded=0,body,rollbacks=0;const requested=[];
        const module={exports:{}};
        const load=vm.runInNewContext(`(function(require,module,exports,process){${source}\n})`,{Buffer,console},{filename:gypRequire.resolve('./lib/install.js')});
        load(name=>name==='./process-release'?()=>release:name==='./log'?new Proxy({},{get:()=>()=>{}}):name==='os'?{...os,tmpdir:()=>scratch}:name==='tar'?{
            ...tar,extract:options=>tar.extract(extractFailure?{...options,filter:()=>{throw Error('Synthetic extraction failure');}}:options)
        }:name==='./download'?{download:async(_gyp,url)=>{
            requested.push(url);
            if(url===release.shasumsUrl)return {status:200,text:async()=>`${badChecksum?'0'.repeat(64):sha()}  ./node-v22.23.5-headers.tar.gz\n`};
            assert.equal(url,release.tarballUrl,'No network request leaves the synthetic downloader');
            body=Readable.from((async function*(){
                for(let offset=0;offset<responseBytes.length;offset+=1024){
                    await new Promise(resolve=>setImmediate(resolve));
                    if(networkFailure&&offset>=2048)throw Error('Synthetic network failure');
                    const chunk=responseBytes.subarray(offset,offset+1024);yielded+=chunk.length;yield chunk;
                }
            })());return {status:200,body};
        }}:gypRequire(name),module,module.exports,{...process,platform:'linux'});
        const gyp={opts:localFile?{tarball:archive}:{},devDir,package:{installVersion:11},
            commands:{remove:async([version])=>{rollbacks++;await rm(path.join(devDir,version),{recursive:true,force:true});}}};
        let error,timer;try{await Promise.race([module.exports(gyp,[]),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Synthetic node-gyp install timed out')),10000);})]);}catch(caught){error=caught;}finally{clearTimeout(timer);}
        assert.deepEqual(await readdir(scratch),[],'The actual node-gyp temp directory is cleaned on success and failure');
        if(badChecksum||networkFailure||extractFailure){
            assert(error,'The actual install rejects the failed extraction or checksum');assert.equal(rollbacks,1);
            await assert.rejects(readFile(path.join(devDir,release.versionDir,'installVersion')),{code:'ENOENT'});
            assert(body.destroyed,'Pipeline tears down the actual response stream');
            if(badChecksum){assert.match(error.message,/not match remote/);assert.equal(yielded,responseBytes.length);}
            if(networkFailure)assert.match(error.message,/Synthetic network failure/);
            if(extractFailure)assert.match(error.message,/Synthetic extraction failure/);
        }else{
            assert.equal(error,undefined);assert.equal(rollbacks,0);
            assert.equal(await readFile(path.join(devDir,release.versionDir,'include','node','node.h'),'utf8'),'// Synthetic header\n');
            assert.equal(await readFile(path.join(devDir,release.versionDir,'common.gypi'),'utf8'),'{"synthetic":true}\n');
            await assert.rejects(readFile(path.join(devDir,release.versionDir,'README.txt')),{code:'ENOENT'});
            assert.equal(await readFile(path.join(devDir,release.versionDir,'installVersion'),'utf8'),'11\n');
            if(localFile)assert.deepEqual(requested,[]);else{assert.equal(yielded,responseBytes.length,'Full response checksum includes trailing bytes');assert.equal(requested.length,2);}
        }
    }
    await install('streamed');await install('gzip-streamed',{gzip:true});await install('local-file',{localFile:true});
    await install('wrong-checksum',{badChecksum:true});await install('network-error',{networkFailure:true});await install('extract-error',{extractFailure:true});

    // Exercise the actual pinned builder's file-based tar.create call, stubbing
    // only its external compressor after it has created the intermediate file.
    const builderRequire=createRequire(require.resolve('app-builder-lib/package.json'));
    assert.equal(builderRequire('tar/package.json').version,'8.1.5');
    const builderPath=builderRequire.resolve('./out/targets/archive.js'),archiveRequire=createRequire(builderPath),builderSource=await readFile(builderPath,'utf8');
    const builderModule={exports:{}},builderTar=path.join(temporary,'builder.tar'),outFile=path.join(temporary,'synthetic.tar.gz');let compressorCalls=0;
    vm.runInNewContext(`(function(require,module,exports){${builderSource}\n})`,{process}, {filename:builderPath})(name=>name==='builder-util'?{
        unlinkIfExists:async file=>rm(file,{force:true}),debug7z:{enabled:false},exec:async()=>{compressorCalls++;}
    }:name==='../toolsets/7zip'?{getPath7za:async()=> 'synthetic-compressor'}:archiveRequire(name),builderModule,builderModule.exports);
    await builderModule.exports.tar({compression:'normal',format:'tar.gz',outFile,dirToArchive:input,isMacApp:false,tempDirManager:{getTempFile:async()=>builderTar}});
    assert.equal(compressorCalls,1);
    const extracted=path.join(temporary,'builder-extracted');await mkdir(extracted);
    await builderRequire('tar').extract({file:builderTar,cwd:extracted,strip:1});
    assert.equal(await readFile(path.join(extracted,prefix,'include','node','node.h'),'utf8'),'// Synthetic header\n');
    console.log('Pinned node-gyp/tar compatibility: exact-version/source guards, idempotent install, streamed full-response SHA/filtering, local extraction, rollback/cleanup and builder file archive passed.');
}finally{
    assert.equal(path.dirname(path.resolve(temporary)),path.resolve(os.tmpdir()));assert(path.basename(temporary).startsWith('eoz-gyp-tar-'));
    await rm(temporary,{recursive:true,force:true});
}
