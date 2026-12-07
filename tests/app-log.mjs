import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,readdir,lstat,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,basename,resolve} from 'node:path';
import {createRequire} from 'node:module';
const {createAppLog,APP_LOG_EVENTS,APP_LOG_STAGES}=createRequire(import.meta.url)('../desktop/app-log.cjs');
const temporary=await mkdtemp(join(tmpdir(),'eoz-app-log-'));
try{
    const root=join(temporary,'source'),directory=join(temporary,'logs');await mkdir(join(root,'app'),{recursive:true});await mkdir(join(root,'desktop'),{recursive:true});
    await writeFile(join(root,'app','app.js'),'// Synthetic source\n');await writeFile(join(root,'desktop','main.cjs'),'// Synthetic source\n');
    let now=Date.UTC(2026,10,28,18);const logger=createAppLog({directory,sourceRoot:root,version:'1.0.15',now:()=>now});
    await assert.rejects(lstat(directory),{code:'ENOENT'},'Logger construction never writes to disk');
    const listeners=process.listenerCount('uncaughtException'),originalConsole=console.error;
    assert.equal(logger.record('arbitrary-event',{message:'PRIVATE'}),false);await assert.rejects(lstat(directory),{code:'ENOENT'});
    const error=new Error('SECRET token and Synthetic Player C:\\private\\client\\eqlog.txt');error.code='ENOENT';error.stack=`Error: SECRET\n at private (C:\\private\\client.js:7:8)\n at local (${join(root,'app','app.js')}:11:12)\n at native (${join(root,'desktop','main.cjs')}:13:14)\n at missing (${join(root,'app','missing.js')}:1:2)`;
    assert(logger.record('app.startup.failed',{stage:'profile',error,source:'desktop/main.cjs',line:23,column:24,durationMs:12.4,reason:'unreadable',exitCode:-2,processType:'Utility',message:'SECRET',token:'SECRET',path:'C:\\private'}));
    const lines=async file=>(await readFile(file,'utf8')).trim().split('\n').map(line=>JSON.parse(line));let entries=await lines(logger.filePath),entry=entries[0];
    assert.deepEqual(entry,{at:new Date(now).toISOString(),version:'1.0.15',event:'app.startup.failed',stage:'profile',reason:'unreadable',processType:'Utility',error:{name:'Error',code:'ENOENT',frames:[{source:'app/app.js',line:11,column:12},{source:'desktop/main.cjs',line:13,column:14}]},source:'desktop/main.cjs',line:23,column:24,durationMs:12,exitCode:-2});
    assert(!JSON.stringify(entry).includes('SECRET')&&!JSON.stringify(entry).includes('private')&&!JSON.stringify(entry).includes('Synthetic Player'),'Messages, identities and host paths never enter the log');
    for(let index=0;index<500;index++)assert.equal(logger.record('app.startup.failed',{stage:'profile',error,source:'desktop/main.cjs',line:23,column:24,durationMs:12.4,reason:'unreadable',exitCode:-2,processType:'Utility'}),false);
    assert.equal((await lines(logger.filePath)).length,1,'Repeated failures cannot produce a log storm');now+=30001;
    assert(logger.record('app.startup.failed',{stage:'profile',error,source:'desktop/main.cjs',line:23,column:24,reason:'unreadable',exitCode:-2,processType:'Utility'}));entries=await lines(logger.filePath);assert.equal(entries[1].suppressed,500);
    assert(logger.record('renderer.error',{error:{name:'PRIVATE TYPE',code:'PRIVATE CODE',message:'SECRET',stack:'Error: SECRET\n at nowhere (https://private/token.js:1:2)'},source:'app/../private.js',stage:'SECRET',reason:'SECRET',line:42}));
    entry=(await lines(logger.filePath)).at(-1);assert.deepEqual(entry.error,{name:'Error'});assert(!('source'in entry)&&!('line'in entry)&&!('reason'in entry)&&!('stage'in entry));
    assert(logger.record('renderer.gone',{reason:'crashed',exitCode:3221225477}));assert.equal((await lines(logger.filePath)).at(-1).exitCode,3221225477,'Unsigned Windows process crash codes stay numeric and useful');
    assert(logger.record('renderer.memory',{stage:'renderer',workingSetKiB:393216,peakWorkingSetKiB:524288,privateKiB:Infinity,pid:2345,name:'SECRET'}));
    entry=(await lines(logger.filePath)).at(-1);
    assert.deepEqual(entry,{at:new Date(now).toISOString(),version:'1.0.15',event:'renderer.memory',stage:'renderer',workingSetKiB:393216,peakWorkingSetKiB:524288});
    assert.equal(logger.record('renderer.memory',{workingSetKiB:0,privateKiB:'SECRET'}),false,'Missing or invalid measurements do not enter the log');
    assert(logger.record('contribution.replay-finished',{stage:'contribution-replay',status:'complete',records:1702,pages:4,durationMs:152.6,record:'SECRET',url:'https://private.invalid',message:'SECRET'}));
    entry=(await lines(logger.filePath)).at(-1);
    assert.deepEqual(entry,{at:new Date(now).toISOString(),version:'1.0.15',event:'contribution.replay-finished',stage:'contribution-replay',status:'complete',records:1702,pages:4,durationMs:153});
    assert(logger.record('contribution.replay-failed',{stage:'contribution-replay',status:'SECRET',records:999,pages:3,error:{name:'TypeError',message:'SECRET'}}));
    entry=(await lines(logger.filePath)).at(-1);assert(!('records'in entry)&&!('pages'in entry)&&!('status'in entry));
    assert(logger.record('contribution.replay-finished',{records:-1,pages:10000001}));entry=(await lines(logger.filePath)).at(-1);assert(!('records'in entry)&&!('pages'in entry));
    for(const status of ['deferred','partial']){
        assert(logger.record('contribution.replay-finished',{stage:'contribution-replay',status,records:0,pages:0}));
        assert.equal((await lines(logger.filePath)).at(-1).status,status,'Checkpoint and page-budget outcomes remain distinguishable');
    }
    const throwing=new Proxy({}, {get(){throw Error('PRIVATE getter');}});assert.doesNotThrow(()=>logger.record('renderer.rejection',throwing));assert.doesNotThrow(()=>createAppLog(throwing).record('app.start'));
    assert.equal(process.listenerCount('uncaughtException'),listeners);assert.equal(console.error,originalConsole,'The logger never intercepts process or console globals');
    const burst=createAppLog({directory:join(temporary,'burst'),sourceRoot:root,version:'1.0.15',now:()=>now});let accepted=0;
    for(let index=0;index<100;index++)if(burst.record(index%2?'renderer.error':'log.read-failed',{source:'app/app.js',line:index,error:{name:'TypeError'}}))accepted++;
    assert.equal(accepted,24,'Varied noisy channels share one short burst budget');assert.equal((await lines(burst.filePath)).length,24);
    assert(burst.record('app.fatal',{stage:'main-process',error:{name:'RangeError'}}),'Fatal evidence bypasses a full noise budget');assert.equal((await lines(burst.filePath)).at(-1).suppressed,76);
    assert(burst.record('app.promise-rejection',{stage:'main-process',error:{name:'TypeError'}}),'A fatal native promise rejection also bypasses the noise budget');
    assert(burst.record('log.choose',{reason:'selected'}),'Explicit picker actions bypass a full noise budget');
    for(const [event,stage] of [['app-update.stage','update-verify'],['dataset.refresh-stage','pack-parse'],['contribution.replay-finished','contribution-replay']]){
        assert(burst.record(event,{stage,status:'complete',durationMs:41}),'Fixed diagnostic milestones survive an unrelated error burst');
        const diagnostic=(await lines(burst.filePath)).at(-1);assert.equal(diagnostic.stage,stage);assert.equal(diagnostic.status,'complete');
        assert.equal(burst.record(event,{stage,status:'complete',durationMs:42}),false,'Diagnostic milestones retain repeated-event throttling');
    }
    now+=10001;assert(burst.record('renderer.error',{source:'app/app.js',line:999}),'The noise budget recovers after its bounded interval');
    const rotated=createAppLog({directory:join(temporary,'rotation'),sourceRoot:root,version:'1.0.15',maxFileBytes:1024,now:()=>now+=10001});
    for(let index=0;index<100;index++)assert(rotated.record('renderer.error',{source:'app/app.js',line:index,error:{name:'TypeError'}}));
    const rotationFiles=await readdir(dirname(rotated.filePath));assert.deepEqual(rotationFiles.sort(),['eye-of-zomm.log','eye-of-zomm.previous.log']);
    for(const file of rotationFiles){assert((await lstat(join(dirname(rotated.filePath),file))).size<=1024);await lines(join(dirname(rotated.filePath),file));}
    const restart=createAppLog({directory:dirname(rotated.filePath),sourceRoot:root,version:'1.0.16',maxFileBytes:1024,now:()=>++now});assert(restart.record('app.start'));assert.equal((await lines(restart.filePath)).at(-1).version,'1.0.16','A later process can append beside the bounded prior session');
    const blocked=join(temporary,'blocked');await writeFile(blocked,'Synthetic unrelated file');assert.equal(createAppLog({directory:blocked}).record('app.start'),false);assert.equal(await readFile(blocked,'utf8'),'Synthetic unrelated file');
    assert.equal(createAppLog({directory:null}).record('app.start'),false);assert.equal(createAppLog({directory:'relative'}).record('app.start'),false);
    const hostile=join(temporary,'hostile');await mkdir(hostile);const outside=join(temporary,'outside.txt');await writeFile(outside,'Synthetic outside file');
    try{await symlink(outside,join(hostile,'eye-of-zomm.log'),'file');assert.equal(createAppLog({directory:hostile}).record('app.start'),false);assert.equal(await readFile(outside,'utf8'),'Synthetic outside file');}catch(error){if(!['EPERM','EACCES'].includes(error.code))throw error;}
    const invalid=createAppLog({directory:join(temporary,'invalid'),sourceRoot:root,version:'SECRET',now:()=>{throw Error('PRIVATE clock');},maxFileBytes:Infinity});assert(invalid.record('window.load',{source:'app/app.js?SECRET',error:{code:'SECRET'}}));entry=(await lines(invalid.filePath))[0];assert.equal(entry.version,'unknown');assert(!JSON.stringify(entry).includes('SECRET'));
    assert(APP_LOG_EVENTS.includes('log.lookup-slow')&&APP_LOG_EVENTS.includes('renderer.startup-stalled')&&APP_LOG_STAGES.includes('log-read'));
    console.log('Application log: lazy bounded two-file persistence, rotation/restart, failure throttling, allowlisted fields, source-only frames, privacy and fail-soft storage passed.');
}finally{assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));assert(basename(temporary).startsWith('eoz-app-log-'));await rm(temporary,{recursive:true,force:true});}
