// Actual main/preload and process restarts, with a disposable synthetic profile.
// The parent owns every Electron child, pipe, watchdog and temporary pathname.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
const args=process.argv.slice(2);
assert(args.length===0||(args.length===2&&args[0]==='--screenshot'&&args[1]),'Use --screenshot <output.png>');
const screenshot=args.length?resolve(args[1]):null;
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),temporary=await mkdtemp(join(tmpdir(),'eoz-character-storage-'));
const profile=join(temporary,'profile'),game=join(temporary,'synthetic-game'),require=createRequire(import.meta.url),proofs=[];
let occupied;
async function native({root,temporary,profile,port,phase,seed,screenshot}){
    const electron=require('electron'),{app,BrowserWindow,session}=electron,Module=require('node:module'),path=require('node:path'),fs=require('node:fs/promises'),http=require('node:http'),assert=require('node:assert/strict');
    app.setPath('userData',profile);app.disableHardwareAcceleration();
    const watchdog=setTimeout(()=>{console.error(`Character storage fixture watchdog (${phase})`);app.exit(2);},30000);watchdog.unref();
    const original=Module._load;function HiddenWindow(options){const win=new BrowserWindow({...options,show:false});win.show=()=>{};win.focus=()=>{};return win;}Object.setPrototypeOf(HiddenWindow,BrowserWindow);HiddenWindow.prototype=BrowserWindow.prototype;
    const preferredPort=53147,listenAttempts=[];
    const expectFallback=phase==='fallback'||phase==='denied';
    const execute=(win,fn,...args)=>win.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);
    const otherPreferences={
        'eql-eye-of-zomm-contribution-filters-v1':['review','new-npc'],
        'eql-eye-of-zomm-release-seen-v1':{schemaVersion:1,seen:['1.0.21']},
        'eql-eye-of-zomm-ocr-areas-v1':[{key:'synthetic-calibration',region:{x:0.1,y:0.1,width:0.5,height:0.5},referenceSize:{width:640,height:480}}],
        'eql-eye-of-zomm-wiki-discovery-ignored-v1':{schemaVersion:2,ignored:['item|synthetic ignored item'],legacyIgnored:[]}
    };
    let listeningServer;
    const create=http.createServer;
    http.createServer=function(...args){
        const server=create.apply(this,args),listen=server.listen;
        server.listen=function(requestedPort,host,...rest){
            listenAttempts.push([requestedPort,host]);
            if(requestedPort===preferredPort&&phase==='denied'){
                const error=Object.assign(new Error('Synthetic preferred-port bind denial'),{code:'EACCES'});
                process.nextTick(()=>server.emit('error',error));
                return server;
            }
            listeningServer=server;
            return listen.call(this,requestedPort===preferredPort?port:requestedPort,host,...rest);
        };
        return server;
    };
    global.fetch=async()=>{throw Error('No external fixture requests');};
    let legacyRequests=0;
    const loadFailures=[];
    function pageURL(raw){
        if(!raw)return '(empty)';
        const url=new URL(raw);
        return url.protocol==='http:'&&url.hostname==='127.0.0.1'?url.origin+url.pathname:url.protocol;
    }
    app.on('web-contents-created',(_event,contents)=>contents.on('did-fail-load',(_event,code,description,url,isMainFrame)=>{
        if(isMainFrame){loadFailures.push({url:pageURL(url),code,description});if(loadFailures.length>5)loadFailures.shift();}
    }));
    await app.whenReady();
    session.defaultSession.webRequest.onBeforeRequest((details,done)=>{
        const url=new URL(details.url);
        if(phase==='denied'&&url.origin==='http://127.0.0.1:53147'&&listeningServer?.address()?.port!==preferredPort){
            legacyRequests++;
            return done({cancel:true});
        }
        done({cancel:['http:','https:'].includes(url.protocol)&&url.hostname!=='127.0.0.1'});
    });
    if(phase==='legacy'){
        // Model an installed profile with preferences saved by an older release.
        // The legacy process alone intercepts HTTP. Each production startup
        // then gets a fresh network service with real loopback HTTP handling.
        const legacyOrigin='http://127.0.0.1:53147/';
        const protocol=session.defaultSession.protocol;
        protocol.handle('http',request=>new Response(request.url===legacyOrigin?'<!DOCTYPE html>':'',{
            status:request.url===legacyOrigin?200:404,headers:{'Content-Type':'text/html','Cache-Control':'no-store'}
        }));
        const seedView=new electron.WebContentsView({webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
        try{
            await seedView.webContents.loadURL(legacyOrigin);
            await execute(seedView,values=>{
                for(const [key,value] of Object.entries(values))localStorage.setItem(key,JSON.stringify(value));
            },{
                ...otherPreferences,
                'eql-eye-of-zomm-prefs-v1':{lastView:'timers'},
                'eql-eye-of-zomm-timers-v1':{schemaVersion:1,definitions:[
                    {id:'fixture-keep',label:'Camp respawn',type:'text',trigger:'a synthetic sentinel has been slain',durationSeconds:360},
                    {id:'fixture-remove',label:'Rebuff reminder',type:'manual',durationSeconds:900}
                ]},
                'synthetic-unrelated-key':true
            });
            session.defaultSession.flushStorageData();
        }finally{
            seedView.webContents.close();
            protocol.unhandle('http');
        }
        app.quit();
        return;
    }
    const fixtureElectron={...electron,BrowserWindow:HiddenWindow};
    if(phase==='denied'){
        fixtureElectron.dialog={...electron.dialog,async showMessageBox(...args){
            console.error('Unexpected dialog after synthetic EACCES:',args.at(-1)?.message,'Listen attempts:',listenAttempts);
            app.exit(1);
            return {response:1};
        }};
    }
    Module._load=function(name,...args){return name==='electron'?fixtureElectron:original.call(this,name,...args);};
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    async function until(fn,label){
        const end=Date.now()+15000;
        let lastError;
        while(Date.now()<end){
            try{const value=await fn();if(value)return value;}catch(error){lastError=error;}
            await wait(30);
        }
        const log=await fs.readFile(path.join(profile,'logs','eye-of-zomm.log'),'utf8').catch(()=>'');
        const events=log.trim().split('\n').filter(Boolean).slice(-12).map(line=>{
            const {event,stage,error,exitCode}=JSON.parse(line);
            return {event,stage,code:error?.code,exitCode};
        });
        const diagnostics={
            phase,listenAttempts,bound:listeningServer?.address()||null,lock:app.hasSingleInstanceLock(),
            windows:BrowserWindow.getAllWindows().map(win=>pageURL(win.webContents.getURL())),
            loadFailures,events
        };
        throw Error(`${label}: ${JSON.stringify(diagnostics)}`,{cause:lastError});
    }
    const work=(async()=>{
        const owner=await until(()=>BrowserWindow.getAllWindows().find(win=>/^http:\/\/127\.0\.0\.1:\d+\/$/.test(win.webContents.getURL())),'actual main root');
        await until(()=>execute(owner,()=>document.readyState==='complete'&&Boolean(document.querySelector('#character-workspace [data-character-inventory]'))),'actual Character workspace');
        const origin=new URL(owner.webContents.getURL()).origin;
        const expectedAttempts=[[preferredPort,'127.0.0.1']];
        if(expectFallback)expectedAttempts.push([0,'127.0.0.1']);
        assert.deepEqual(listenAttempts,expectedAttempts,`${phase}: startup listen attempts`);
        const address=listeningServer.address();
        assert.equal(address.address,'127.0.0.1');
        assert.ok(address.port>0);
        assert.equal(origin,`http://127.0.0.1:${address.port}`,'The main renderer opens on the bound port');
        const expectedView=phase==='denied'?'timers':'settings';
        await until(()=>execute(owner,view=>document.querySelector('[data-view-panel].is-active')?.dataset.viewPanel===view,expectedView),
            `${phase}: restore the saved view before the user interacts`);
        await until(()=>execute(owner,()=>document.querySelector('[data-definition-id="fixture-keep"] strong')?.textContent==='Camp respawn'),
            `${phase}: restore the legacy custom trigger`);
        const migrated=await execute(owner,async()=>(await window.eyeOfZommPreferences.read()).values);
        assert.equal(legacyRequests,0,'Migration must never contact the old loopback server');
        for(const [key,value] of Object.entries(otherPreferences))assert.deepEqual(JSON.parse(migrated[key]),value,`${phase}: restore ${key}`);
        assert.equal(Object.hasOwn(migrated,'synthetic-unrelated-key'),false,'Only known app preferences migrate');
        assert.deepEqual(await execute(owner,()=>Array.from(document.querySelectorAll('[data-gap-filter]:checked'),input=>input.dataset.gapFilter).sort()),
            ['new-npc','review'],'The Contribute UI reads its migrated filters');
        const removeSelector='[data-definition-id="fixture-remove"]';
        assert.equal(await execute(owner,selector=>Boolean(document.querySelector(selector)),removeSelector),phase==='denied',
            'A deleted timer stays deleted across origin and process changes');
        if(phase==='denied'){
            if(screenshot){
                owner.setContentSize(1280,950);
                await execute(owner,()=>{
                    document.querySelector('[data-definition-id="fixture-keep"]').click();
                    document.querySelector('.content').scrollTop=0;
                });
                await owner.capturePage(undefined,{stayHidden:true,stayAwake:true});
                await wait(300);
                const rectangle=await execute(owner,()=>{
                    const panel=document.querySelector('#timer-settings').getBoundingClientRect();
                    const section=document.querySelector('.trigger-editor-section').getBoundingClientRect();
                    const x=Math.floor(panel.left),y=Math.floor(panel.top);
                    return {x,y,width:Math.floor(panel.right)-x,height:Math.min(innerHeight,Math.ceil(section.bottom+8))-y};
                });
                const image=await owner.capturePage(rectangle,{stayHidden:true,stayAwake:true});
                assert(!image.isEmpty(),'Capture the restored triggers from the real app renderer');
                await fs.mkdir(path.dirname(screenshot),{recursive:true});
                await fs.writeFile(screenshot,image.toPNG());
            }
            await execute(owner,selector=>{
                document.querySelector(selector).click();
                document.querySelector('[data-timer-action="remove-selected"]').click();
                document.querySelector('[data-view="settings"]').click();
            },removeSelector);
            await until(()=>execute(owner,selector=>!document.querySelector(selector),removeSelector),'Remove a migrated timer in the app');
        }
        const result=await execute(owner,async(phase,seed)=>{
            const api=window.eyeOfZommCharacterStorage;if(!api)throw Error('Missing shipped Character persistence bridge');
            const before=await api.read();if(before.error)throw Error(before.error);
            const values=(await api.read()).values;
            return {values,origin:location.origin,legacy:localStorage.getItem('synthetic-origin-only-marker')};
        },phase,seed);
        if(phase==='seed')await execute(owner,()=>localStorage.setItem('synthetic-origin-only-marker','first-origin'));
        for(const [key,value]of Object.entries(seed))assert.equal(result.values[key],key==='eql-eye-of-zomm-contributions-v1'?value:null,`${phase}: contribution bytes survive while migrated Character keys stay retired`);
        const roster=JSON.parse(seed['eql-eye-of-zomm-character-profiles-v1']);
        const repository=await execute(owner,async()=>{const api=window.eyeOfZommCharacterRepository,b=await api.bootstrap(),c=await api.getCore({profileId:b.activeProfileId}),item=await api.get({profileId:b.activeProfileId,id:'storage-ring'});return {bootstrap:b,core:c,item};});
        assert(repository.bootstrap.ok);assert.equal(repository.bootstrap.activeProfileId,'storage-primary');assert.equal(repository.bootstrap.profiles.length,2);
        assert.equal(repository.core.core.metadata.name,'Storage Fixture');assert.equal(repository.core.core.equipment.finger1,'storage-ring');
        assert.deepEqual(repository.item.item,JSON.parse(seed['eql-eye-of-zomm-character-v1']).candidates[0],'Raw legacy physical record survives database migration and real process/origin changes');
        assert(repository.bootstrap.migration.source.sha256,'The authoritative database retains verified original-source provenance');
        {
            try{await until(()=>execute(owner,()=>document.querySelector('[data-character-identity]')?.textContent.includes('Storage Fixture')&&Boolean(document.querySelector('[data-slot-id="finger1"] [data-equipped-card]'))),'The actual Character UI restores private-file metadata and equipped gear');}
            catch(error){const state=await execute(owner,()=>({identity:document.querySelector('[data-character-identity]')?.textContent?.slice(0,300),equipped:Array.from(document.querySelectorAll('[data-equipped-card]'),node=>node.getAttribute('data-equipped-card')),select:Array.from(document.querySelector('[data-character-select]')?.options||[],option=>({value:option.value,label:option.textContent})).slice(0,5),status:document.querySelector('[data-character-status]')?.textContent?.slice(0,300)}));throw Error(`${error.message}: ${JSON.stringify(state)}`,{cause:error});}
            const selection=await execute(owner,()=>{const select=document.querySelector('[data-character-select]');return {active:select?.value,profiles:Array.from(select?.options||[]).filter(option=>option.value!=='__new__').map(option=>({id:option.value,label:option.textContent}))};});assert.equal(selection.active,'storage-primary');assert.deepEqual(selection.profiles,[{id:'storage-secondary',label:'Storage Alternate (Synthetic)'},{id:'storage-primary',label:'Storage Fixture (Synthetic)'}],'The actual Character Select restores both saved profiles after process/origin changes');
            await until(()=>execute(owner,()=>Array.from(document.querySelectorAll('[data-candidate-id] strong'),node=>node.textContent).includes('a stored copper watcher')),'The actual Contribute queue restores the independent manual review draft');
            const contributionState=await execute(owner,()=>({rows:Array.from(document.querySelectorAll('[data-candidate-id] strong'),node=>node.textContent),saved:JSON.parse(localStorage.getItem('eql-eye-of-zomm-contributions-v1')).candidates}));
            assert.equal(contributionState.saved.find(candidate=>candidate.name==='a stored copper watcher')?.manual,true,'Explicit manual review intent survives native-file restoration');
            assert(contributionState.saved.some(candidate=>candidate.name==='a stored automatic watcher'&&candidate.manual!==true),'An unverified automatic draft remains durably saved');
            assert(!contributionState.rows.includes('a stored automatic watcher'),'A restored automatic draft stays hidden without fresh live proof');
        }
        if(phase==='same')assert.equal(result.legacy,'first-origin','Real process restart on the same origin retains ordinary localStorage');
        if(expectFallback)assert.equal(result.legacy,null,'The fallback origin has no preferred-origin localStorage marker');
        const foreign=new BrowserWindow({show:false,webPreferences:{preload:path.join(root,'desktop/preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
        try{
            await foreign.loadURL(origin+'/overlay.html?panel=parse');
            const denied=await execute(foreign,async()=>{
                const api=window.eyeOfZommCharacterStorage,prefs=window.eyeOfZommPreferences;
                if(!prefs)throw Error('Missing desktop preferences bridge in the shipped preload');
                const calls=[()=>api.read(),...['eql-eye-of-zomm-character-v1','eql-eye-of-zomm-character-walkthrough-v1','eql-eye-of-zomm-character-profiles-v1','eql-eye-of-zomm-contributions-v1'].map(key=>()=>api.write({key,value:'bad'})),()=>api.flush(),
                    ()=>prefs.read(),()=>prefs.update({'eql-eye-of-zomm-timers-v1':'{}'})];
                return Promise.all(calls.map(async fn=>{try{await fn();return false;}catch{return true;}}));
            });
            assert.deepEqual(denied,Array(8).fill(true),'A foreign renderer cannot access Character data or migrated preferences');
        }finally{foreign.destroy();}
        await execute(owner,()=>window.eyeOfZommCharacterStorage.flush());
        await fs.writeFile(path.join(temporary,`result-${phase}.json`),JSON.stringify({ok:true,phase,origin,listenAttempts,fileAuthoritative:true,foreignDenied:true,rosterProfiles:roster.profiles.length,activeProfileRestored:roster.activeId==='storage-primary',legacySameOrigin:phase==='same',fallbackOrigin:expectFallback,actualCharacterUi:true,actualContributionUi:true,manualReviewRestored:true,unverifiedAutomaticHidden:true,sqliteRepository:true,legacyRetired:true}));
        clearTimeout(watchdog);app.quit();
    })();
    require(path.join(root,'desktop/main.cjs'));
    await work;
}
try{
    await mkdir(join(profile,'data'),{recursive:true});await mkdir(join(game,'Logs'),{recursive:true});await writeFile(join(game,'Logs','eqlog_Storage_Fixture.txt'),'');
    const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
    await writeFile(join(temporary,'package.json'),JSON.stringify({name:'eoz-character-storage-fixture',version:pkg.version,main:'main.cjs'}));
    await writeFile(join(profile,'eye-of-zomm-config.json'),JSON.stringify({eqRootPath:game,logPath:join(game,'Logs','eqlog_Storage_Fixture.txt'),frontendCacheVersion:pkg.version}));
    await writeFile(join(profile,'data','eye-of-zomm-pack.json'),JSON.stringify({meta:{schemaVersion:3,version:'synthetic-character-storage',sample:true},zones:[],npcs:[],items:[]}));
    const seed={
        'eql-eye-of-zomm-character-v1':JSON.stringify({schemaVersion:1,metadata:{name:'Storage Fixture',server:'Synthetic',classes:['WAR'],level:60,aaCount:25},candidates:[{id:'storage-ring',name:'Synthetic Storage Ring',wikiTitle:'Synthetic Storage Ring',catalogIdentity:{name:'Synthetic Storage Ring',wikiTitle:'Synthetic Storage Ring',match:'manual'},slots:['FINGER'],tier:4,fraction:0,observedStats:{HP:40},augmentStatus:'none'}],equipment:{finger1:'storage-ring'},statSnapshots:{base:{stats:{HP:100},confirmed:true}},sequence:1}),
        'eql-eye-of-zomm-character-walkthrough-v1':JSON.stringify({schemaVersion:1,flowVersion:2,step:'details',active:false,sessionId:'',sourceId:'',startedAt:0,completedAt:0,inventoryAfterAt:0,inventoryAccepted:false,statsAfterAt:0,statsAfterSequence:0,statsAccepted:false,statsDraft:'',statsDirty:false,legacy:{schemaVersion:1,active:false,step:'details',items:[],ignored:[{name:'synthetic removed ring',tier:3,fraction:0,augments:[]}]}})
    };
    const alternateModel=JSON.parse(seed['eql-eye-of-zomm-character-v1']);alternateModel.metadata.name='Storage Alternate';alternateModel.candidates=[];alternateModel.equipment={};
    seed['eql-eye-of-zomm-character-profiles-v1']=JSON.stringify({schemaVersion:1,activeId:'storage-primary',draft:{model:null,walkthrough:null},profiles:[{id:'storage-primary',name:'Storage Fixture',server:'Synthetic',model:seed['eql-eye-of-zomm-character-v1'],walkthrough:seed['eql-eye-of-zomm-character-walkthrough-v1']},{id:'storage-secondary',name:'Storage Alternate',server:'Synthetic',model:JSON.stringify(alternateModel),walkthrough:null}]});
    // Seed the current normalized queue contract. Legacy reconciliation has
    // separate migration tests; this gate deliberately compares exact bytes
    // across real process/cache/origin changes without triggering that migration.
    // The visible review is explicitly manual. A separate automatic draft must
    // survive the same restarts while staying hidden without live gap proof.
    const manualDraft={id:'contribution-1',key:'npc|a stored copper watcher|synthetic vale',aliasKeys:[],kind:'npc',name:'a stored copper watcher',title:'a stored copper watcher',zone:'Synthetic Vale',instance:'unknown',era:'',playerText:'',fields:{level:{value:35,confirmed:false}},sources:[],relations:[],evidence:[],status:'needs-review',membership:'unknown',canonicalTitle:null,revisionId:null,reasons:['catalog-unknown'],intent:'review',manual:true};
    const automaticDraft={...manualDraft,id:'contribution-2',key:'npc|a stored automatic watcher|synthetic vale',name:'a stored automatic watcher',title:'a stored automatic watcher'};delete automaticDraft.manual;
    seed['eql-eye-of-zomm-contributions-v1']=JSON.stringify({schemaVersion:1,sequence:2,cursor:0,candidates:[manualDraft,automaticDraft],archive:[],registry:[manualDraft,automaticDraft].map(candidate=>({key:`npc|${candidate.name}|missing-page|`,state:'queued',at:'2026-10-24T00:00:00.000Z'})),ignored:[],seenLogIds:[]});
    await writeFile(join(profile,'eye-of-zomm-character-storage.json'),JSON.stringify({schemaVersion:1,values:seed}));
    const probe=http.createServer();await new Promise(done=>probe.listen(0,'127.0.0.1',done));const port=probe.address().port;await new Promise(done=>probe.close(done));
    // Upgrade first on a denied preferred port, then exercise a normal restart,
    // a cache upgrade on that same port and a real occupied-port fallback.
    for(const phase of ['legacy','denied','seed','same','fallback']){
        if(phase==='same'){const config=JSON.parse(await readFile(join(profile,'eye-of-zomm-config.json'),'utf8'));config.frontendCacheVersion='synthetic-previous-version';await writeFile(join(profile,'eye-of-zomm-config.json'),JSON.stringify(config));}
        if(phase==='fallback'){occupied=http.createServer((_req,res)=>res.writeHead(503).end());await new Promise(done=>occupied.listen(port,'127.0.0.1',done));}
        await writeFile(join(temporary,'main.cjs'),`(${native.toString()})(${JSON.stringify({root,temporary,profile,port,phase,seed,screenshot})}).catch(error=>{console.error(error.stack||String(error));require('electron').app.exit(1);});`);
        const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
        const result=await new Promise((done,reject)=>{const child=spawn(require('electron'),[temporary,`--user-data-dir=${profile}`,'--no-proxy-server','--disable-gpu','--mute-audio'],{env,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:40000});let output='';const collect=chunk=>{output=(output+chunk).slice(-200000);};child.stdout.on('data',collect);child.stderr.on('data',collect);child.once('error',reject);child.once('close',code=>done({code,output}));});
        assert.equal(result.code,0,`Character storage phase ${phase} failed: ${result.output}`);
        if(phase==='legacy')continue;
        proofs.push(JSON.parse(await readFile(join(temporary,`result-${phase}.json`),'utf8')));
        assert.equal(JSON.parse(await readFile(join(profile,'eye-of-zomm-config.json'),'utf8')).frontendCacheVersion,pkg.version,'Real cache-upgrade handling completes without clearing Character data');
    }
    assert.equal(proofs[1].origin,proofs[2].origin);assert.notEqual(proofs[2].origin,proofs[3].origin);
    console.log('EOZ_CHARACTER_STORAGE='+JSON.stringify({ok:true,actualMainPreload:true,processes:proofs.length,rosterProfiles:2,contributionQueue:true,cacheUpgrade:true,occupiedPreferredPort:true,deniedPreferredPort:true,privateFileSurvives:true,sqliteRepository:true,verifiedLegacyMigration:true,foreignFramesDenied:true,proofs,installedProfile:false}));
}finally{
    if(occupied)await new Promise(done=>occupied.close(done));
    assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));assert.ok(basename(temporary).startsWith('eoz-character-storage-'));
    await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
