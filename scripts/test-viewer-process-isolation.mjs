// Production main, preload and cross-site viewer. Synthetic private profile;
// deliberately hang only the map renderer, then exercise the surviving shell.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const temporary=await mkdtemp(join(tmpdir(),'eoz-viewer-isolation-'));

async function run({root}){
    const {app,BrowserWindow,dialog,ipcMain}=require('electron'),assert=require('node:assert/strict'),path=require('node:path');
    BrowserWindow.prototype.show=()=>{};BrowserWindow.prototype.showInactive=()=>{};
    dialog.showOpenDialog=async()=>({canceled:true,filePaths:[]});
    global.fetch=async()=>{throw Error('External network disabled for isolated map test');};
    app.on('session-created',session=>session.webRequest.onBeforeRequest((details,done)=>done({cancel:!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\//.test(details.url)&&!details.url.startsWith('data:')&&!details.url.startsWith('about:')&&!details.url.startsWith('blob:')})));
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    const until=async(predicate,label,timeout=15000)=>{const deadline=Date.now()+timeout;let last;while(Date.now()<deadline){try{const result=await predicate();if(result)return result;}catch(error){last=error;}await wait(30);}throw Error(`Timed out: ${label}${last?'; '+last.message:''}`);};
    const execute=(owner,fn,...args)=>owner.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);
    const bounded=async promise=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('The main renderer did not respond while its map was hung')),2000);})]);}finally{clearTimeout(timer);}};
    let holdFirstStop=true,releaseStop;
    const handle=ipcMain.handle.bind(ipcMain);
    ipcMain.handle=(channel,listener)=>handle(channel,channel==='eye-of-zomm:viewer-process'?async(event,action)=>{
        if(action==='stop'&&holdFirstStop){
            holdFirstStop=false;
            await new Promise(resolve=>{releaseStop=resolve;});
        }
        return listener(event,action);
    }:listener);
    let started=false;
    async function inspect(){
        const owner=await until(()=>BrowserWindow.getAllWindows().find(window=>/^http:\/\/127\.0\.0\.1:\d+\/$/.test(window.webContents.getURL())),'production shell');
        await until(()=>execute(owner,()=>document.querySelector('#titlebar-version')?.textContent!=='v—'&&document.querySelector('#settings-map-status')),'shell controls');
        await execute(owner,()=>document.querySelector('[data-view="map"]').click());
        const map=await until(()=>owner.webContents.mainFrame.frames.find(frame=>/^http:\/\/localhost:\d+\/zoneviewer\/viewer\.html\?isolated=1$/.test(frame.url)),'cross-site map frame');
        await until(()=>map.executeJavaScript('Boolean(window.eqlEyeOfZommViewer&&document.querySelector("canvas"))'),'actual viewer module');
        const mainPid=owner.webContents.getOSProcessId(),mapPid=map.osProcessId;
        assert(mapPid>0);assert.notEqual(mapPid,mainPid,'Map JavaScript and workers belong to a different renderer process');
        const access=await execute(owner,()=>{try{void document.querySelector('#zone-viewer').contentWindow.eqlEyeOfZommViewer;return true;}catch{return false;}});
        assert.equal(access,false,'The shell cannot synchronously enter the heavy map renderer');
        assert.equal(await map.executeJavaScript('typeof window.eyeOfZommCharacterStorage'), 'undefined','Isolated map has no main preload authority');
        const denied=await map.executeJavaScript('Promise.all(["/api/info","/api/log","/data/eye-of-zomm-pack.json"].map(path=>fetch(path).then(response=>response.status)))');
        assert.deepEqual(denied,[403,403,403]);
        await map.executeJavaScript('setTimeout(()=>{while(true){}},0);true');
        await wait(150);
        const opened=await bounded(execute(owner,()=>{document.querySelector('[data-view="settings"]').click();return document.querySelector('.nav-button.is-active')?.dataset.view;}));
        assert.equal(opened,'settings','Settings opens while map JavaScript is in an infinite loop');
        assert.equal(await bounded(execute(owner,()=>document.querySelector('#zone-viewer').getAttribute('src'))),null,'Leaving the map detaches its renderer context');
        await until(()=>releaseStop,'previous renderer stop requested');
        await execute(owner,()=>document.querySelector('[data-view="map"]').click());
        assert.equal(await bounded(execute(owner,()=>document.querySelector('#zone-viewer').getAttribute('src'))),null,'Reopen waits for the old renderer stop before navigating');
        releaseStop();
        const recovered=await until(()=>owner.webContents.mainFrame.frames.find(frame=>/^http:\/\/localhost:\d+\/zoneviewer\/viewer\.html\?isolated=1$/.test(frame.url)),'new map frame');
        await until(()=>recovered.executeJavaScript('Boolean(window.eqlEyeOfZommViewer)'),'usable map after explicit reopen');
        assert.notEqual(recovered.osProcessId,mainPid);
        await recovered.executeJavaScript('setTimeout(()=>{while(true){}},0);true');
        await until(()=>bounded(execute(owner,()=>!document.querySelector('#map-viewer-error').hidden&&document.querySelector('#zone-viewer').getAttribute('src')===null)),'map-only watchdog failure UI',12000);
        assert.equal(await bounded(execute(owner,()=>document.querySelector('#map-viewer-retry').hidden)),false);
        await execute(owner,()=>document.querySelector('#map-viewer-retry').click());
        const retried=await until(()=>owner.webContents.mainFrame.frames.find(frame=>/^http:\/\/localhost:\d+\/zoneviewer\/viewer\.html\?isolated=1$/.test(frame.url)),'retried map frame');
        await until(()=>retried.executeJavaScript('Boolean(window.eqlEyeOfZommViewer)'),'usable map after Retry');
        assert.equal(await execute(owner,()=>document.querySelector('#map-viewer-error').hidden),true);
        await retried.executeJavaScript('window.eqlEyeOfZommViewer.selectFolder()');
        await until(()=>execute(owner,()=>document.querySelector('.nav-button.is-active')?.dataset.view==='settings'),'isolated folder action opens trusted Settings');
        assert.equal(owner.webContents.isCrashed(),false);
        console.log('EOZ_VIEWER_ISOLATION='+JSON.stringify({distinctRenderer:true,mainPreloadAbsent:true,readOnlyBoundary:true,hungMapSettingsResponsive:true,explicitReopen:true,watchdogRecovery:true,retry:true,trustedSettingsAction:true,syntheticProfile:true,realArchives:false}));
        app.exit(0);
    }
    app.on('browser-window-created',()=>{if(!started){started=true;void inspect().catch(error=>{console.error(error.stack||String(error));app.exit(1);});}});
    setTimeout(()=>{console.error('Viewer process isolation fixture exceeded45seconds');app.exit(2);},45000).unref();
    require(path.join(root,'desktop','main.cjs'));
}
try{
    const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version,profile=join(temporary,'profile'),game=join(temporary,'synthetic-game');
    await mkdir(join(profile,'data'),{recursive:true});await mkdir(join(game,'Logs'),{recursive:true});
    await writeFile(join(profile,'eye-of-zomm-config.json'),JSON.stringify({eqRootPath:game,frontendCacheVersion:version}));
    await writeFile(join(profile,'data','eye-of-zomm-pack.json'),JSON.stringify({meta:{schemaVersion:3,version:'isolation-synthetic'},zones:[{name:'Synthetic Zone'}],npcs:[],items:[]}));
    await writeFile(join(temporary,'package.json'),JSON.stringify({name:'eoz-viewer-isolation-fixture',version,main:'main.cjs'}));
    await writeFile(join(temporary,'main.cjs'),`const {app}=require('electron');app.setPath('userData',${JSON.stringify(profile)});(${run.toString()})(${JSON.stringify({root})}).catch(error=>{console.error(error.stack||String(error));app.exit(1);});`);
    const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
    const result=await new Promise((done,reject)=>{const child=spawn(require('electron'),[temporary,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:55000});let output='';const collect=data=>{output=(output+data).slice(-60000);};child.stdout.on('data',collect);child.stderr.on('data',collect);child.once('error',reject);child.once('exit',(code,signal)=>done({code,signal,output}));});
    assert.equal(result.code,0,result.output||`Isolation fixture exited by ${result.signal}`);
    console.log(result.output.match(/EOZ_VIEWER_ISOLATION=.*/)?.[0]||result.output);
}finally{
    assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));assert(basename(temporary).startsWith('eoz-viewer-isolation-'));
    await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
