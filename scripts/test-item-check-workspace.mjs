// Launch the real main/preload with an isolated profile, a synthetic window,
// offline OCR and an intercepted shortcut. Never capture the player's desktop.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {FEATURE_IDS} from '../app/feature-registry.js';

async function fixture({root,profile}){
    const electron=require('electron'),{app,BrowserWindow,session}=electron;
    const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
    app.setPath('userData',profile);app.disableHardwareAcceleration();
    BrowserWindow.prototype.show=BrowserWindow.prototype.showInactive=BrowserWindow.prototype.focus=()=>{};
    const fail=error=>{console.error(error.stack||error);app.exit(1);};
    process.on('uncaughtException',fail);process.on('unhandledRejection',fail);
    setTimeout(()=>fail(Error('Fixture timed out.')),60000).unref();
    const callbacks=new Map(),requests=[];
    let frames=0,packs=0,logs=0;
    const wrapped={...electron,globalShortcut:{
        register(key,fn){callbacks.set(key,fn);return true;},unregister(key){callbacks.delete(key);}
    },desktopCapturer:{getSources:async()=>{
        frames++;
        const thumbnail=electron.nativeImage.createFromPath(path.join(root,'tests/fixtures/screen-read/item.png'));
        return [{id:'window:23:0',name:'EverQuest Legends',thumbnail}];
    }},dialog:{...electron.dialog,showErrorBox:(title,message)=>fail(Error(title+' '+message))}};
    const load=Module._load;
    Module._load=function(n,...args){return n==='electron'?wrapped:load.call(this,n,...args);};
    global.fetch=async(url,init)=>{
        const target=new URL(url);
        if(target.hostname!=='eqlwiki.com'||target.pathname!=='/api.php')throw Error('Offline test');
        const title=target.searchParams.get('titles');
        requests.push({title,method:init.method,credentials:init.credentials});
        const content='<onlyinclude>{{Itempage|statsblock=NODROP<br>AC: 10<br>HP: 45<br>Class: WAR PAL<br>Race: ALL}}</onlyinclude>';
        return Response.json({query:{pages:[{ns:0,title,pageid:41,revisions:[{revid:42,slots:{main:{content}}}]}]}});
    };
    const restrict=ses=>ses.webRequest.onBeforeRequest((d,done)=>{
        const url=new URL(d.url);
        if(url.pathname.includes('eye-of-zomm-pack'))packs++;
        if(url.pathname==='/api/log')logs++;
        done({cancel:['http:','https:'].includes(url.protocol)&&url.hostname!=='127.0.0.1'});
    });
    const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
    const until=async test=>{for(let i=0;i<250;i++){const result=await test();if(result)return result;await wait(80);}throw Error('Timed out: '+test.toString());};
    const metrics=()=>app.getAppMetrics().reduce((total,m)=>({workingSetMiB:total.workingSetMiB+m.memory.workingSetSize/1024,
        cpuSeconds:total.cpuSeconds+m.cpu.cumulativeCPUUsage}),{workingSetMiB:0,cpuSeconds:0});
    await app.whenReady();restrict(session.defaultSession);app.on('session-created',restrict);
    require(path.join(root,'desktop/main.cjs'));
    const win=await until(()=>BrowserWindow.getAllWindows().find(w=>/^http:\/\/127\.0\.0\.1:\d+\/$/.test(w.webContents.getURL())));
    win.webContents.setBackgroundThrottling(false);
    const run=fn=>win.webContents.executeJavaScript('('+fn.toString()+')()');
    await until(()=>run(()=>!!document.querySelector('.item-key-form button:not(:disabled)')));
    await wait(1000);
    await run(()=>{
        const form=document.querySelector('.item-key-form');
        form.elements.modifiers.value='Ctrl+Shift';
        form.elements.modifiers.dispatchEvent(new Event('change'));
        form.elements.key.value='Y';form.requestSubmit();
    });
    const trigger=await until(()=>callbacks.get('Ctrl+Shift+Y'));
    await wait(1200);
    assert.deepEqual({frames,packs,logs,requests},{frames:0,packs:0,logs:0,requests:[]});
    const baseline=metrics();trigger();trigger();
    await until(()=>run(()=>document.querySelector('.item-check-dialog')?.open));
    const review=await run(()=>document.querySelector('.item-check-dialog').innerText);
    console.log(review);
    assert.match(review,/Synthetic Test Blade/);assert.match(review,/Formatting/);
    assert.deepEqual(requests,[{title:'Synthetic Test Blade',method:'GET',credentials:'omit'}]);
    assert.equal(frames,1);
    assert.equal(await run(()=>document.querySelectorAll('[data-change]').length),0);
    assert.equal(await run(()=>document.querySelector('.item-check-dialog').scrollWidth<=document.querySelector('.item-check-dialog').clientWidth),true);
    const after=metrics();
    await run(()=>document.querySelector('[data-check-close]').click());
    await wait(1500);
    const idle=metrics();await wait(5000);
    const end=metrics();
    assert.deepEqual({frames,packs,logs,queries:requests.length},{frames:1,packs:0,logs:0,queries:1});
    await run(()=>window.eyeOfZommCapture.setReadingEnabled(false));
    assert.equal(callbacks.has('Ctrl+Shift+Y'),false);trigger();await wait(100);
    assert.equal(frames,1);
    console.log(JSON.stringify({baseline,after,idle,end,frames,packs,logs,requests}));
    console.log('Single-shot item check, isolated OCR, dormant log, dataset, shortcut and permission guards passed.');
    app.exit(0);
}
const root=fileURLToPath(new URL('../',import.meta.url));
const temp=await mkdtemp(join(tmpdir(),'eoz-item-check-')),profile=join(temp,'profile'),game=join(temp,'game');
const require=createRequire(import.meta.url),electron=require('electron');
try{
    const logPath=join(game,'Logs','eqlog_Test_Synthetic.txt');
    await mkdir(join(game,'Logs'),{recursive:true});await mkdir(profile);
    await writeFile(logPath,'[Thu Dec 17 12:00:00 2026] You have entered Synthetic Vale.\n');
    const features=Object.fromEntries(FEATURE_IDS.map(id=>[id,id==='screenReading']));
    await writeFile(join(profile,'eye-of-zomm-config.json'),JSON.stringify({eqRootPath:game,logSelection:'manual',logPath,features,screenReadingEnabled:true}));
    await writeFile(join(temp,'package.json'),JSON.stringify({name:'eoz-item-check-fixture',main:'main.cjs',version:require('../package.json').version}));
    await writeFile(join(temp,'main.cjs'),'('+fixture.toString()+')('+JSON.stringify({root,profile})+').catch(e=>{console.error(e);require("electron").app.exit(1)})');
    const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
    const code=await new Promise((done,fail)=>{
        const child=spawn(electron,[temp,'--disable-gpu','--mute-audio'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:75000});
        child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);child.once('error',fail);child.once('close',done);
    });
    if(code!==0)throw Error('Item check workspace fixture failed.');
}finally{await rm(temp,{recursive:true,force:true,maxRetries:4});}
