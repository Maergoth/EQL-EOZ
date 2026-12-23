// Exercise production main/preload logging with real sandboxed renderers and
// disposable profiles. No installed profile, real game log or wiki is opened.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const electron=process.env.EOZ_TEST_ELECTRON_BINARY||require('electron');
const screenshotIndex=process.argv.indexOf('--screenshot'),screenshot=screenshotIndex<0?null:resolve(process.argv[screenshotIndex+1]);
const temporary=await mkdtemp(join(tmpdir(),'eoz-app-logging-'));

async function run({root,profile,scenario,screenshot}){
    const electron=require('electron'),{app,BrowserWindow}=electron,Module=require('node:module'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
    const logfile=path.join(profile,'logs','eye-of-zomm.log'),opened=[],recoveryPrompts=[];
    const privateSentinels=['PRIVATE_RENDERER_CHARACTER','PRIVATE_RENDERER_TOKEN','PRIVATE_RENDERER_PATH'];
    let owner=null,started=false;
    const wait=milliseconds=>new Promise(done=>setTimeout(done,milliseconds));
    const until=async(predicate,label,timeout=15000)=>{
        const end=Date.now()+timeout;let lastError;
        while(Date.now()<end){try{const value=await predicate();if(value)return value;}catch(error){lastError=error;}await wait(40);}
        throw Error(`Timed out: ${label}${lastError?'; '+lastError.message:''}`);
    };
    const execute=(window,fn,...args)=>window.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);
    const readLog=async()=>{
        const text=await fs.readFile(logfile,'utf8');
        return {text,records:text.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))};
    };
    const hasEvent=async event=>{const log=await readLog();return log.records.some(record=>record.event===event)&&log;};
    const blockExternal=session=>session.webRequest.onBeforeRequest((details,done)=>done({cancel:!/^http:\/\/127\.0\.0\.1:\d+\//.test(details.url)&&!details.url.startsWith('data:')&&!details.url.startsWith('about:')}));
    app.on('session-created',blockExternal);
    global.fetch=async()=>{throw Error('Synthetic fixture disables external network');};
    function RecordedWindow(options){
        const window=new BrowserWindow(options);
        window.show=()=>window.showInactive();window.focus=()=>{};
        blockExternal(window.webContents.session);
        if(options.webPreferences?.preload===path.join(root,'desktop','preload.cjs')&&!owner){
            owner=window;
            if(scenario==='blank-start'){
                const load=window.loadURL.bind(window);
                let firstLoad=true;
                window.loadURL=url=>{
                    if(!firstLoad)return load(url);
                    firstLoad=false;
                    return load('about:blank');
                };
            }
        }
        return window;
    }
    Object.setPrototypeOf(RecordedWindow,BrowserWindow);RecordedWindow.prototype=BrowserWindow.prototype;
    const nativeLoad=Module._load;
    Module._load=function(name,...args){
        if(name==='electron')return {...electron,BrowserWindow:RecordedWindow,
            shell:{...electron.shell,openPath:async target=>{opened.push(target);return '';}},
            dialog:{...electron.dialog,showOpenDialog:async()=>({canceled:true,filePaths:[]}),
                showMessageBox:(parent,options)=>new Promise(resolve=>{
                    recoveryPrompts.push({parent,options,choose:response=>resolve({response})});
                    options?.signal?.addEventListener('abort',()=>resolve({response:options.cancelId}),{once:true});
                }),
                showErrorBox:(_title,message)=>{throw Error('Unexpected application error dialog: '+String(message).slice(0,240));}}
        };
        return nativeLoad.call(this,name,...args);
    };
    async function inspect(){
        await until(()=>owner&&!owner.isDestroyed(),'production main window');
        await until(()=>hasEvent('app.start'),'native startup log on disk');
        await until(()=>hasEvent('app.startup.stage'),'native startup milestones');
        await until(()=>hasEvent('window.load'),'native window load milestone');
        if(scenario==='blank-start'){
            await until(()=>owner.webContents.getURL()==='about:blank','deliberately blank renderer');
            const blank=await execute(owner,()=>document.body.textContent==='');assert.equal(blank,true);
            assert((await readLog()).records.some(record=>record.event==='app.start'),'The native diagnostic file exists while startup is blank, before any renderer crash');
            const stalled=await until(()=>hasEvent('renderer.startup-stalled'),'native renderer startup watchdog while the page remains blank',18000);
            assert(stalled.records.find(record=>record.event==='renderer.startup-stalled').durationMs>=14000,'The actual native watchdog waits for renderer readiness');
            assert(!stalled.records.some(record=>record.event==='renderer.ready'),'A blank document never falsely acknowledges application readiness');
            const startupPrompt=await until(()=>recoveryPrompts[0],'startup recovery prompt while the renderer is blank');
            assert.equal(startupPrompt.parent,owner);
            assert.deepEqual(startupPrompt.options.buttons,['Reload window','Open app logs','Dismiss']);
            startupPrompt.choose(1);
            await until(()=>opened.length===1,'open logs without renderer');
            assert.equal(path.resolve(opened[0]),path.resolve(path.dirname(logfile)));
            owner.webContents.forcefullyCrashRenderer();
            await until(()=>hasEvent('renderer.gone'),'renderer crash recorded independently of a working page');
            const crashPrompt=await until(()=>recoveryPrompts[1],'crash recovery prompt');
            assert.match(crashPrompt.options.message,/stopped working/i);
            crashPrompt.choose(0);
            await until(()=>hasEvent('renderer.ready'),'usable renderer after prompt reload');
            assert(await execute(owner,()=>Boolean(document.querySelector('.app-shell .topbar'))));
            assert.equal(recoveryPrompts.length,2,'Recovery prompts stop when the application is usable');
            const log=await readLog();assert(log.records.length>0);
            const proof={scenario,nativeStartupWithoutRenderer:true,blankRenderer:true,startupWatchdog:true,crashLogged:true,nativePromptOpensLogs:true,nativePromptReloads:true,records:log.records.length};
            await fs.writeFile(path.join(profile,'proof.json'),JSON.stringify(proof));
            console.log('EOZ_APP_LOGGING='+JSON.stringify(proof));
            app.quit();return;
        }
        await until(()=>/^http:\/\/127\.0\.0\.1:\d+\/$/.test(owner.webContents.getURL()),'production loopback main');
        await until(()=>execute(owner,()=>document.readyState==='complete'&&typeof window.eyeOfZommAppLog?.openFolder==='function').catch(()=>false),'shipped preload logging API');
        await until(()=>hasEvent('renderer.ready'),'actual renderer ready milestone');
        const memoryLog=await until(()=>hasEvent('renderer.memory'),'native renderer memory measurement');
        const memory=memoryLog.records.find(record=>record.event==='renderer.memory');
        assert(Object.keys(memory).some(key=>['workingSetKiB','peakWorkingSetKiB','privateKiB'].includes(key)));
        assert(!Object.hasOwn(memory,'pid'),'Renderer measurements exclude process IDs');
        const replayLog=await until(()=>hasEvent('contribution.replay-finished'),'native journal replay milestone');
        const replay=replayLog.records.find(record=>record.event==='contribution.replay-finished');
        assert.equal(replay.stage,'contribution-replay');
        assert.equal(replay.status,'complete');assert.equal(replay.records,0);assert.equal(replay.pages,1);
        assert(Number.isFinite(replay.durationMs),'Replay logs a bounded duration through the trusted preload');
        assert(replayLog.records.some(record=>record.event==='dataset.refresh-start'&&record.stage==='pack-refresh'),'Dataset checks log a separate native stage');
        const cache=await execute(owner,async()=>{
            const info=await fetch('/api/info').then(result=>result.json());
            const index=await window.eyeOfZommCatalog.describe();
            const meta=await window.eyeOfZommCatalog.readPart(index.revision,'meta',0);
            const blocked=await Promise.all(['eye-of-zomm-pack.json','eye-of-zomm-pack.bootstrap.json']
                .map(async name=>(await fetch('/data/'+name)).status));
            return {observed:info.packFileRevision,served:index.revision,pack:meta.version,blocked};
        });
        assert.match(cache.observed,/^[a-f0-9]{32}$/);
        assert.deepEqual(cache.blocked,[404,404],'Neither full catalog is served over loopback');
        assert.equal(cache.served,cache.observed,'The catalog IPC and status endpoint must agree on the active revision');
        assert.equal(cache.pack,'app-logging-synthetic');
        await until(()=>hasEvent('log.missing'),'waiting for an absent or unconfigured game log');
        if(scenario==='missing-log'){
            const stored=JSON.parse(await fs.readFile(path.join(profile,'eye-of-zomm-character-storage.json'),'utf8'));
            const queue=JSON.parse(stored.values['eql-eye-of-zomm-contributions-v1']);
            assert.deepEqual(queue.archive[0].sources,{legacy:true},'Unexpected archive data survives a usable renderer launch');
        }
        const first=await readLog();
        assert(first.records.every(record=>typeof record.at==='string'&&typeof record.version==='string'&&typeof record.event==='string'),'Native diagnostics are structured JSON lines');
        assert.equal(first.records.filter(record=>record.event==='log.missing').length,1,'Repeated polling does not duplicate the unchanged missing-log state');
        await execute(owner,()=>{document.querySelector('[data-view="settings"]').click();document.querySelector('[data-settings-topic="support"]').click();document.getElementById('open-app-logs').click();});
        await until(()=>execute(owner,()=>document.getElementById('app-log-status').textContent.includes('App logs opened')&&!document.getElementById('open-app-logs').disabled),'Settings Open app logs button and success status');
        assert.equal(opened.length,1);assert.equal(path.resolve(opened[0]),path.resolve(path.dirname(logfile)),'The shipped IPC opens only the native app log folder');
        if(screenshot){
            owner.setContentSize(1280,1100);
            await execute(owner,()=>{document.querySelector('#app-log-settings details').open=true;const search=document.querySelector('#settings-search');search.value='eye-of-zomm.previous.log';search.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.content').scrollTop=0;return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));});
            await wait(100);
            const rectangle=await execute(owner,()=>{const box=document.querySelector('#settings-topic-support').getBoundingClientRect();return {x:0,y:0,width:document.documentElement.clientWidth,height:Math.min(document.documentElement.clientHeight,Math.ceil(box.bottom+12))};});
            await fs.mkdir(path.dirname(screenshot),{recursive:true});await fs.writeFile(screenshot,(await owner.capturePage(rectangle)).toPNG());
        }
        const foreign=new BrowserWindow({show:false,webPreferences:{preload:path.join(root,'desktop','preload.cjs'),sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}});
        try{
            await foreign.loadURL(owner.webContents.getURL());
            assert.equal(await execute(foreign,async()=>{try{return (await window.eyeOfZommAppLog.openFolder())?.ok===false;}catch{return true;}}),true,'A different webContents with the same URL cannot use the trusted logging IPC');
            assert.equal(opened.length,1);
            await execute(foreign,()=>window.eyeOfZommAppLog.record('renderer.error',{stage:'renderer',source:location.origin+'/app.js',line:543210,column:1,error:{name:'RangeError'}}));
            await wait(80);
            assert(!(await readLog()).records.some(record=>record.event==='renderer.error'&&record.line===543210),'An unrelated renderer cannot insert an app diagnostic even with an allowed event and same-origin source');
        }finally{foreign.destroy();}
        const beforeError=(await readLog()).records.filter(record=>record.event==='renderer.error').length;
        await execute(owner,sentinels=>{setTimeout(()=>{throw Error(`${sentinels[0]} token=${sentinels[1]} C:\\${sentinels[2]}\\eqlog_PRIVATE_RENDERER_CHARACTER_Server.txt`);},0);},privateSentinels);
        await until(async()=>((await readLog()).records.filter(record=>record.event==='renderer.error').length>beforeError),'uncaught renderer exception captured by production wiring');
        const beforeRejection=(await readLog()).records.filter(record=>record.event==='renderer.rejection'&&record.error?.name==='URIError').length;
        await execute(owner,sentinels=>{setTimeout(()=>{void Promise.reject(new URIError(`token=${sentinels[1]} C:\\${sentinels[2]}\\private.txt`));},0);},privateSentinels);
        await until(async()=>((await readLog()).records.filter(record=>record.event==='renderer.rejection'&&record.error?.name==='URIError').length>beforeRejection),'unhandled renderer rejection captured by production wiring');
        const recorded=await readLog();
        for(const value of [...privateSentinels,profile])assert(!recorded.text.includes(value),'Native app logging never stores raw exception messages, account names, tokens or private paths');
        assert(!recorded.text.includes('eqlog_'),'Waiting/error diagnostics do not copy game log filenames');
        assert(!recorded.text.includes('PRIVATE_RENDERER'),'No raw renderer exception text survives redaction');
        // The diagnostics file remains useful when the visible page is blank.
        await execute(owner,()=>{document.body.replaceChildren();});
        assert.equal(await execute(owner,()=>document.body.childElementCount),0);
        assert.equal((await readLog()).records.some(record=>record.event==='app.start'),true);
        await fs.writeFile(path.join(profile,'proof.json'),JSON.stringify({scenario,actualMainPreload:true,startupMilestones:true,missingGameLog:true,rendererException:true,rendererRejection:true,privateDetailsExcluded:true,foreignFrameDenied:true,nativeLogSurvivesBlankPage:true,records:recorded.records.length}));
        console.log('EOZ_APP_LOGGING='+JSON.stringify({scenario,actualMainPreload:true,startupMilestones:true,missingGameLog:true,rendererException:true,rendererRejection:true,privateDetailsExcluded:true,foreignFrameDenied:true,nativeLogSurvivesBlankPage:true,records:recorded.records.length}));
        app.quit();
    }
    app.on('browser-window-created',()=>{if(!started){started=true;void inspect().catch(error=>{console.error(error.stack||String(error));app.exit(1);});}});
    setTimeout(()=>{console.error('Native app logging fixture exceeded 50 seconds: '+scenario);app.exit(2);},50000).unref();
    require(path.join(root,'desktop','main.cjs'));
}

try{
    const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
    await writeFile(join(temporary,'package.json'),JSON.stringify({name:'eoz-app-logging-fixture',version,main:'main.cjs'}));
    const proofs=[];
    for(const scenario of ['unconfigured-log','missing-log','blank-start']){
        const profile=join(temporary,scenario,'profile'),game=join(temporary,scenario,'synthetic-game');
        await mkdir(join(profile,'data'),{recursive:true});await mkdir(join(profile,'crash-dumps'),{recursive:true});await mkdir(join(game,'Logs'),{recursive:true});
        await writeFile(join(profile,'eye-of-zomm-config.json'),JSON.stringify({eqRootPath:game,logPath:scenario==='missing-log'?join(game,'Logs','eqlog_SyntheticMissing_Server.txt'):'',logSelection:scenario==='missing-log'?'manual':'automatic',frontendCacheVersion:version}));
        if(scenario==='missing-log'){
            const archive=[{id:'synthetic-legacy-archive',kind:'item',name:'Synthetic Archive',sources:{legacy:true},archive:{reason:'known-complete'}}];
            await writeFile(join(profile,'eye-of-zomm-character-storage.json'),JSON.stringify({schemaVersion:1,values:{'eql-eye-of-zomm-contributions-v1':JSON.stringify({schemaVersion:1,candidates:[],archive})}}));
        }
        await writeFile(join(profile,'data','eye-of-zomm-pack.json'),JSON.stringify({meta:{schemaVersion:3,version:'app-logging-synthetic',sample:true},zones:[],npcs:[],items:[]}));
        await writeFile(join(temporary,'main.cjs'),`const {app}=require('electron');app.setPath('userData',${JSON.stringify(profile)});app.setPath('crashDumps',${JSON.stringify(join(profile,'crash-dumps'))});(${run.toString()})(${JSON.stringify({root,profile,scenario,screenshot:scenario==='unconfigured-log'?screenshot:null})}).catch(error=>{console.error(error.stack||String(error));app.exit(1);});`);
        const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
        const result=await new Promise((done,reject)=>{
            const child=spawn(electron,[temporary,'--disable-gpu','--mute-audio'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:60000});let output='';
            const collect=data=>{output=(output+data).slice(-200000);};child.stdout.on('data',collect);child.stderr.on('data',collect);child.once('error',reject);child.once('exit',(code,signal)=>done({code,signal,output}));
        });
        assert.equal(result.code,0,result.output||`Native app logging fixture exited by ${result.signal}`);
        const proof=JSON.parse(await readFile(join(profile,'proof.json'),'utf8'));assert.equal(proof.scenario,scenario);proofs.push(proof);
        assert((await readFile(join(profile,'logs','eye-of-zomm.log'),'utf8')).includes('"app.start"'),'Native log remains on disk after the actual application exits');
    }
    console.log('Production app logging native integration passed: '+JSON.stringify({isolatedProfiles:true,realGameLogs:false,installedProfile:false,externalNetwork:false,proofs}));
}finally{
    assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));assert(basename(temporary).startsWith('eoz-app-logging-'));
    await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
