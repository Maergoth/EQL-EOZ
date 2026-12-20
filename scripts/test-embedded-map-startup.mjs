// Actual production startup/log owner and sandboxed embedded viewer boundary.
// Synthetic files and disposable profiles only. Empty archives deliberately
// cannot decode geometry: this checks when decoding starts, not map memory use.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const temporary=await mkdtemp(join(tmpdir(),'eoz-embedded-map-startup-'));
const screenshotIndex=process.argv.indexOf('--screenshot'),screenshot=screenshotIndex<0?null:resolve(process.argv[screenshotIndex+1]);

async function run({root,log,scenario,screenshot}){
    const Module=require('node:module'),load=Module._load,clipboard=[];
    Module._load=function(name,...args){
        const value=load.call(this,name,...args);
        return name==='electron'?{...value,clipboard:{...value.clipboard,writeText:command=>clipboard.push(command)}}:value;
    };
    const {app,BrowserWindow,dialog}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
    BrowserWindow.prototype.show=()=>{};BrowserWindow.prototype.showInactive=()=>{};
    global.fetch=async()=>{throw Error('External network disabled for synthetic embedded-map startup');};
    dialog.showOpenDialog=async()=>({canceled:true,filePaths:[]});
    const requests=[],failures=[];
    app.on('session-created',session=>{
        session.webRequest.onBeforeRequest((details,done)=>done({cancel:!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\//.test(details.url)&&!details.url.startsWith('data:')&&!details.url.startsWith('about:')}));
        session.webRequest.onCompleted(details=>{
            const url=new URL(details.url);
            if(url.pathname.startsWith('/zoneviewer/')||url.pathname==='/api/eq-file')requests.push({path:url.pathname,file:url.searchParams.get('path')});
        });
    });
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    const execute=(window,fn,...args)=>window.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);
    const until=async(predicate,label,timeout=12000)=>{
        const deadline=Date.now()+timeout;let last;
        while(Date.now()<deadline){try{const result=await predicate();if(result)return result;}catch(error){last=error;}await wait(25);}
        throw Error(`Timed out: ${label}${last?'; '+last.message:''}`);
    };
    let started=false;
    async function inspect(){
        const owner=await until(()=>BrowserWindow.getAllWindows().find(window=>/^http:\/\/127\.0\.0\.1:\d+\/$/.test(window.webContents.getURL())),'actual main renderer');
        owner.webContents.on('render-process-gone',(_event,details)=>failures.push(details.reason));
        const logReady=()=>execute(owner,()=>document.querySelector('#bridge-status')?.textContent==='Live log'&&document.querySelector('#titlebar-version')?.textContent!=='v—');
        const currentView=()=>execute(owner,()=>document.querySelector('.nav-button.is-active')?.dataset.view);
        await until(logReady,'initial log ready');
        await execute(owner,()=>window.eyeOfZommPreferences.update({'eql-eye-of-zomm-prefs-v1':JSON.stringify({lastView:'map',mapMode:'first'})}));
        const reloaded=new Promise(resolve=>owner.webContents.once('did-finish-load',resolve));
        owner.webContents.reload();
        await reloaded;
        await until(logReady,'log ready after a saved Live Map session');
        assert.equal(await currentView(),'overview','A saved Live Map tab never opens the 3D viewer on startup');
        const stamp=()=>new Date().toISOString();
        await fs.appendFile(log,`[${stamp()}] You have entered The Castle of Mistmoore.\n[${stamp()}] Your Location is 10, 20, 12\n`);
        await until(async()=>{
            const state=await execute(owner,()=>window.eyeOfZommOverlays.getState());
            return state.snapshot?.session?.zone==='Mistmoore Castle'&&state.snapshot.session.map?.location?.x===20;
        },'ordinary Overview zone and location activity');
        for(let index=1;index<=3;index++)await fs.appendFile(log,`[${stamp()}] Your Location is ${10+index}, ${20+index}, 12\n`);
        await until(async()=>{
            const state=await execute(owner,()=>window.eyeOfZommOverlays.getState());
            return state.snapshot?.session?.map?.location?.x===23;
        },'later location delivery without embedded viewer');
        await wait(400);
        assert.equal(await execute(owner,()=>document.querySelector('#zone-viewer')?.getAttribute('src')),null,'Overview log polling leaves the embedded viewer unmounted');
        assert.deepEqual(requests,[],'Overview startup and zone/location updates request neither the3D viewer nor game archive bytes');
        if(screenshot){
            owner.setContentSize(1280,900);
            await execute(owner,()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
            await fs.mkdir(path.dirname(screenshot),{recursive:true});
            const image=await owner.capturePage(undefined,{stayHidden:true,stayAwake:true});
            assert(!image.isEmpty());await fs.writeFile(screenshot,image.toPNG());
        }
        const beforeExplicit=requests.length;
        if(scenario==='overlay-route'){
            await execute(owner,async()=>{
                const routing=document.querySelector('#settings-routing-enabled');if(!routing.checked)routing.click();
                await window.eyeOfZommOverlays.control('show','intel');
            });
            const intel=await until(()=>BrowserWindow.getAllWindows().find(window=>/\/overlay\.html\?panel=intel/.test(window.webContents.getURL())),'actual native Intel');
            await until(()=>execute(intel,()=>typeof window.eyeOfZommOverlay?.action==='function'),'native action bridge');
            await execute(intel,()=>window.eyeOfZommOverlay.action('session:route',{npc:'Synthetic Keeper',zone:'Mistmoore Castle',raidInstance:false}));
            await until(()=>execute(owner,()=>document.querySelector('#route-status')?.textContent.includes('Open Live Map')),'native route is saved without loading');
            await until(()=>execute(intel,()=>document.querySelector('#overlay-status')?.textContent.includes('Copied /waypoint 20, 10, 12 to clipboard')),'clipboard feedback in Zone & loot');
            assert.deepEqual(clipboard,['/waypoint 20, 10, 12']);
            assert.equal(await currentView(),'overview');
            assert.deepEqual(requests,[],'The native route request cannot start 3D in the background');
        }
        await execute(owner,()=>document.querySelector('[data-view="map"]').click());
        await until(()=>requests.some(request=>request.path==='/zoneviewer/viewer.html'),'explicit viewer document request');
        await until(()=>requests.some(request=>request.path==='/api/eq-file'&&request.file==='mistmoore.s3d'),'explicit local archive request');
        await until(async()=>{
            const log=await fs.readFile(path.join(app.getPath('userData'),'logs','eye-of-zomm.log'),'utf8');
            return log.includes('"event":"map.zone-load-start","stage":"map-viewer"');
        },'private map load milestone');
        assert(requests.length>beforeExplicit);
        assert.equal(await currentView(),'map');
        const released=await execute(owner,()=>{
            const viewer=document.querySelector('#zone-viewer');
            document.querySelector('[data-view="settings"]').click();
            return !viewer.isConnected&&document.querySelector('#zone-viewer').getAttribute('src')===null;
        });
        assert.equal(await currentView(),'settings','Settings remains reachable during the zone load');
        assert.equal(released,true,'Leaving Live Map detaches the WebGL iframe even with a route');
        if(scenario==='overlay-route')assert(await execute(owner,()=>document.querySelector('#route-status')?.textContent.includes('Open Live Map')),'Leaving preserves the destination for the next explicit map selection');
        assert.deepEqual(failures,[]);
        const report='EOZ_EMBEDDED_MAP_STARTUP='+JSON.stringify({scenario,savedMapStartsInOverview:true,overviewStartupNoViewer:true,ordinaryZoneAndLocNoViewer:true,explicitViewer:true,explicitArchive:true,settingsReachable:true,geometryDecoded:false,installedProfile:false,externalNetwork:false});
        process.stdout.write(report+'\n',()=>app.exit(0));
    }
    app.on('browser-window-created',()=>{if(!started){started=true;void inspect().catch(error=>{console.error(error.stack||String(error));app.exit(1);});}});
    setTimeout(()=>{console.error('Embedded map startup fixture exceeded35seconds');app.exit(2);},35000).unref();
    require(path.join(root,'desktop','main.cjs'));
}

try{
    const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
    await writeFile(join(temporary,'package.json'),JSON.stringify({name:'eoz-embedded-map-startup-fixture',version,main:'main.cjs'}));
    for(const scenario of ['live-map','overlay-route']){
        const profile=join(temporary,scenario,'profile'),game=join(temporary,scenario,'synthetic-game'),log=join(game,'Logs','eqlog_Synthetic_Server.txt');
        await mkdir(join(profile,'data'),{recursive:true});await mkdir(join(game,'Logs'),{recursive:true});await mkdir(join(game,'Maps'),{recursive:true});
        await writeFile(log,`[${new Date().toISOString()}] Synthetic embedded-map startup.\n`);
        const emptyPfs=Buffer.alloc(16);emptyPfs.writeUInt32LE(12,0);emptyPfs.write('PFS ',4,'ascii');emptyPfs.writeUInt32LE(0x20000,8);
        await writeFile(join(game,'mistmoore.s3d'),emptyPfs);await writeFile(join(game,'Maps','mistmoore.txt'),'L -100,-100,12,100,100,12,150,150,150\n');
        await writeFile(join(profile,'eye-of-zomm-config.json'),JSON.stringify({eqRootPath:game,logPath:log,logSelection:'manual',frontendCacheVersion:version}));
        await writeFile(join(profile,'data','eye-of-zomm-pack.json'),JSON.stringify({meta:{schemaVersion:3,version:'embedded-map-synthetic',sample:true,currentEra:'Classic'},zones:[{name:'Mistmoore Castle',viewerName:'mistmoore',aliases:['mistmoore','The Castle of Mistmoore']}],npcs:[{name:'Synthetic Keeper',wikiTitle:'Synthetic Keeper',zone:'Mistmoore Castle',raidInstance:false,avgLevel:26,era:'Classic',loc:[20,10,12]}],items:[],icons:{}}));
        await writeFile(join(temporary,'main.cjs'),`const {app}=require('electron');app.setPath('userData',${JSON.stringify(profile)});(${run.toString()})(${JSON.stringify({root,log,scenario,screenshot:scenario==='live-map'?screenshot:null})}).catch(error=>{console.error(error.stack||String(error));app.exit(1);});`);
        const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
        const result=await new Promise((done,reject)=>{
            const child=spawn(require('electron'),[temporary,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:45000});let output='';
            const collect=data=>{output=(output+data).slice(-100000);};child.stdout.on('data',collect);child.stderr.on('data',collect);child.once('error',reject);child.once('close',(code,signal)=>done({code,signal,output}));
        });
        assert.equal(result.code,0,result.output||`Embedded map fixture exited by ${result.signal}`);
        const report=result.output.match(/EOZ_EMBEDDED_MAP_STARTUP=.*/)?.[0];
        assert(report?.includes(`"scenario":"${scenario}"`),result.output||`Missing startup proof for ${scenario}`);
        console.log(report);
    }
}finally{
    assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));assert(basename(temporary).startsWith('eoz-embedded-map-startup-'));
    await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
