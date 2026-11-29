import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile,rm,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// CI integration proof for the real native Map/iframe/WebGL/camera boundary.
// Real configured-folder indexing, S3D/EQG source hydration and the shipped
// parser Worker read synthetic empty PFS archives first. Only geometry parsing
// and display are then substituted for camera assertions; these empty archives
// deliberately have no zone WLD. No installed profile/game files are required.
const root=fileURLToPath(new URL('../',import.meta.url)),require=createRequire(import.meta.url),electron=require('electron');
const screenshotsIndex=process.argv.indexOf('--screenshots'),screenshots=screenshotsIndex>=0?resolve(process.argv[screenshotsIndex+1]||'ci-screenshots/map-player'):null;
if(screenshots)await mkdir(screenshots,{recursive:true});
const temporary=await mkdtemp(join(tmpdir(),'eoz-map-3d-smoke-'));
try{
    const profile=join(temporary,'profile'),game=join(temporary,'synthetic-game'),log=join(game,'Logs','eqlog_Fixture_Test.txt');
    await mkdir(join(profile,'data'),{recursive:true});await mkdir(join(game,'Maps'),{recursive:true});await mkdir(join(game,'Logs'),{recursive:true});
    await writeFile(join(game,'Maps','mistmoore.txt'),'L -200,-200,12,200,-200,12,180,190,210\nL 200,-200,12,200,200,12,180,190,210\nP -80,-100,12,216,183,92,2,Synthetic_Keeper\n');
    await writeFile(join(game,'Maps','hateplane.txt'),'L -200,-200,120,200,-200,120,180,190,210\nL -200,-200,300,200,-200,300,180,190,210\n');
    // A valid PFS header with an empty directory: synthetic, no game content.
    const emptyPfs=Buffer.alloc(16);emptyPfs.writeUInt32LE(12,0);emptyPfs.write('PFS ',4,'ascii');emptyPfs.writeUInt32LE(0x20000,8);
    for(const name of ['mistmoore.s3d','mistmoore.eqg','eozsynthetic.eqg'])await writeFile(join(game,name),emptyPfs);
    await writeFile(join(game,'mp3index.txt'),'1,synthetic-silence.mp3\r\n');
    await writeFile(join(game,'mistmoore_assets.txt'),'eozsynthetic.eqg\r\n');
    await writeFile(join(game,'mistmoore_private.txt'),'Synthetic unrelated root text must not enter the zone source.\n');
    await writeFile(join(game,'mistmoore_chr.txt'),'Synthetic unused character-list text.\n');
    await writeFile(log,`[${new Date().toISOString()}] Synthetic 3D boundary smoke begins.\n`);
    await symlink(join(game,'Logs'),join(game,'Maps','Linked'),'junction');
    await writeFile(join(profile,'eye-of-zomm-config.json'),JSON.stringify({eqRootPath:game,logPath:log,logSelection:'manual'}));
    await writeFile(join(profile,'data','eye-of-zomm-pack.json'),JSON.stringify({
        meta:{schemaVersion:3,version:'synthetic-3d-smoke',sample:true,currentEra:'Classic'},
        zones:[{name:'Mistmoore Castle',viewerName:'Mistmoore Castle',aliases:['mistmoore','The Castle of Mistmoore']},{name:'Plane of Hate',viewerName:'Plane of Hate',aliases:['hateplane']}],
        npcs:[{name:'Synthetic Keeper',zone:'Mistmoore Castle',raidInstance:false,avgLevel:26,era:'Classic',loc:[-320,-320,12]},
            {name:'Synthetic Keeper',zone:'Mistmoore Castle',raidInstance:true,avgLevel:26,era:'Classic',loc:[320,280,12]},
            {name:'Unknown Elevation Watcher',zone:'Mistmoore Castle',avgLevel:26,era:'Classic',loc:[-300,300]}],
        items:[{name:'Normal Fixture Ring',classes:['MNK'],era:'Classic',slots:['FINGER'],stats:{HP:10},dropSources:[{name:'Synthetic Keeper',zone:'Mistmoore Castle',raidInstance:false}]},
            {name:'Raid Fixture Ring',classes:['MNK'],era:'Classic',slots:['FINGER'],stats:{HP:20},dropSources:[{name:'Synthetic Keeper',zone:'Mistmoore Castle',raidInstance:true}]},
            {name:'Unknown Height Fixture Ring',classes:['MNK'],era:'Classic',slots:['FINGER'],stats:{HP:5},dropSources:[{name:'Unknown Elevation Watcher',zone:'Mistmoore Castle'}]}]
    }));
    const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
    await writeFile(join(temporary,'package.json'),JSON.stringify({name:'eoz-map-3d-smoke',version:pkg.version,main:'main.cjs'}));
    const run=async({root,log,screenshots})=>{
        const {app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
        const show=BrowserWindow.prototype.showInactive;
        // Visible, nonactivating windows let the real visibility lifecycle run.
        // This CI fixture does not prove compositing over a foreground game.
        BrowserWindow.prototype.show=function(){return show.call(this);};
        const originalFocus=BrowserWindow.prototype.focus;let focusCalls=0;
        BrowserWindow.prototype.focus=function(){focusCalls++;};
        global.fetch=async()=>{throw Error('External network disabled for synthetic 3D smoke');};
        const diagnostics=[],observedSessions=new WeakSet();
        const record=(kind,value)=>{diagnostics.push({kind,...value});if(diagnostics.length>60)diagnostics.shift();};
        const urlLabel=value=>{try{const url=new URL(value);return `${url.origin}${url.pathname}`;}catch{return String(value||'').slice(0,300);}};
        function observeWindow(window){
            const contents=window.webContents,id=contents.id;
            contents.on('console-message',(event,level,message,line,sourceId)=>{const severity=event.level??level;if(severity==='warning'||severity==='error'||Number(severity)>=2)record('console',{id,level:severity,message:String(event.message??message??'').slice(0,1200),line:event.lineNumber??line,source:urlLabel(event.sourceId??sourceId)});});
            contents.on('did-fail-load',(_event,code,description,url,mainFrame)=>record('load-failed',{id,code,description,url:urlLabel(url),mainFrame}));
            contents.on('render-process-gone',(_event,details)=>record('renderer-gone',{id,reason:details.reason,exitCode:details.exitCode}));
            if(!observedSessions.has(contents.session)){observedSessions.add(contents.session);contents.session.webRequest.onErrorOccurred({urls:['<all_urls>']},details=>record('request-failed',{url:urlLabel(details.url),error:details.error,type:details.resourceType}));}
        }
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
        const until=async(fn,label,timeout=12000)=>{const end=Date.now()+timeout;let last;while(Date.now()<end){try{const value=await fn();if(value)return value;}catch(error){last=error;}await wait(65);}throw Error(`Timed out: ${label}${last?` (${last.message})`:''}`);};
        const execute=(target,fn,...args)=>target.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);
        const mainExecute=(window,fn,...args)=>execute(window.webContents,fn,...args);
        let started=false;
        async function inspect(){
            const owner=await until(()=>BrowserWindow.getAllWindows().find(window=>/^http:\/\/127\.0\.0\.1:\d+\/$/.test(window.webContents.getURL())),'main owner');
            await until(()=>mainExecute(owner,()=>window.eyeOfZommOverlays&&document.querySelector('#bridge-status')?.textContent==='Live log'),'initial log cursor');
            const state=()=>mainExecute(owner,()=>window.eyeOfZommOverlays.getState());
            const control=(action,panel)=>mainExecute(owner,(action,panel)=>window.eyeOfZommOverlays.control(action,panel),action,panel);
            const stamp=new Date().toString().replace(/ GMT.*$/,'');
            await fs.appendFile(log,[`[${stamp}] [26 MNK] Fixture (Iksar) ZONE: The Castle of Mistmoore (mistmoore)`,`[${stamp}] Your Location is 10, 20, 12`].join('\n')+'\n');
            await until(async()=>{const value=await state();return value.snapshot?.session?.map?.location?.z===12&&value.snapshot.session.map.npcs.length===3;},'logged player and three synthetic source records');
            await control('show','map');
            const map=await until(()=>BrowserWindow.getAllWindows().find(window=>window.webContents.getURL().includes('/overlay-map.html?panel=map')),'native Map document');
            await until(()=>mainExecute(map,()=>{const button=document.querySelector('[data-map-action="mode"]');return button&&!button.disabled&&!document.hidden&&document.querySelector('#overlay-title')?.textContent==='Mistmoore Castle';}),'visible native Map controller with authoritative session and enabled controls');
            owner.hide();const before=await state(),logged=before.snapshot.session.map.location,sessionId=before.snapshot.sessionId;
            const frame=()=>map.webContents.mainFrame.frames.find(candidate=>candidate.url.includes('/zoneviewer/viewer.html?overlay=1'));
            const childExecute=(fn,...args)=>execute(frame(),fn,...args);
            const click=action=>mainExecute(map,action=>document.querySelector(`[data-map-action="${action}"]`).click(),action);
            const capture=async name=>{if(!screenshots)return;await mainExecute(map,()=>{for(const animation of document.getAnimations())if(animation.effect?.getTiming().iterations!==Infinity)animation.finish();});map.webContents.sendInputEvent({type:'mouseMove',x:120,y:20});map.webContents.invalidate();await wait(300);const image=await map.webContents.capturePage();await fs.writeFile(path.join(screenshots,name),image.toPNG());};
            const mapFocusTarget=before.snapshot.session.map.npcs.find(npc=>npc.raidInstance);
            await mainExecute(map,payload=>window.eyeOfZommOverlay.action('session:map-focus',payload),{id:mapFocusTarget.id,npc:mapFocusTarget.name,zone:'Mistmoore Castle',raidInstance:true});
            await until(()=>mainExecute(map,()=>document.querySelector('[data-map-action="follow"]').getAttribute('aria-pressed')==='false'),'2D NPC focus disables Follow');
            assert.equal(await mainExecute(map,()=>document.querySelector('[data-map-action="mode"]').textContent),'Map','NPC focus keeps the selected2D mode');
            assert.equal(frame(),undefined,'NPC focus never creates an optional3D renderer');
            assert.deepEqual((await state()).snapshot.session.map.location,logged,'2D NPC focus preserves the logged player location');
            await click('reset');
            await click('mode');
            assert.equal(await mainExecute(map,()=>document.querySelector('[data-map-action="mode"]').textContent),'Top 3D','A ready mode control must apply the requested transition before waiting for its viewer');
            try{
                await until(()=>frame()&&childExecute(()=>Boolean(window.eqlEyeOfZommViewer?.focusAtLocation&&window.eqlZoneViewer?.renderer)),'shipped overlay viewer API and WebGL renderer');
            }catch(error){
                let state;try{state=await mainExecute(map,()=>({hidden:document.hidden,ready:document.readyState,mode:document.querySelector('[data-map-action="mode"]')?.textContent,disabled:document.querySelector('[data-map-action="mode"]')?.disabled,status:document.querySelector('#overlay-status')?.textContent,mapStatus:document.querySelector('.native-map-3d-status')?.textContent,frames:[...document.querySelectorAll('iframe')].map(frame=>({src:frame.getAttribute('src'),ready:frame.contentDocument?.readyState,api:Boolean(frame.contentWindow?.eqlEyeOfZommViewer),renderer:Boolean(frame.contentWindow?.eqlZoneViewer?.renderer)}))}));}catch(snapshotError){state={error:snapshotError.message};}
                console.error('EOZ_MAP_STARTUP_DIAGNOSTICS='+JSON.stringify({state,visible:map.isVisible(),frames:map.webContents.mainFrame.frames.map(value=>urlLabel(value.url)),events:diagnostics}));throw error;
            }
            const policy=await childExecute(async()=>{
                const blocked=async(url,options)=>{try{await fetch(url,options);return false;}catch{return true;}};
                const manifest=await fetch('/api/eq-files'),map=await fetch('/api/eq-file?path=Maps%2Fmistmoore.txt&surface=overlay-map');
                const inventory=await manifest.json(),linked=await fetch('/api/eq-file?path=Maps%2FLinked%2Feqlog_Fixture_Test.txt&surface=overlay-map');
                const linkedBody=await linked.text();
                return{info:await blocked('/api/info'),log:await blocked('/api/log'),rawLog:await blocked('/api/eq-file?path=Logs%2Feqlog_Fixture_Test.txt'),
                    mutation:await blocked('/api/log/automatic',{method:'POST'}),manifest:manifest.ok,map:map.ok&&(await map.text()).includes('Synthetic_Keeper'),
                    linkedLogDenied:linked.status===404&&!linkedBody.includes('Synthetic 3D boundary smoke'),junctionOmitted:!(inventory.files||[]).some(file=>/maps[\\/]linked[\\/]/i.test(file.path)),
                    main:typeof window.eyeOfZommOverlays,updater:typeof window.eyeOfZommUpdates,native:typeof window.eyeOfZommOverlay,window:typeof window.eyeOfZommWindow,require:typeof window.require};
            });
            assert.deepEqual(policy,{info:true,log:true,rawLog:true,mutation:true,manifest:true,map:true,linkedLogDenied:true,junctionOmitted:true,main:'undefined',updater:'undefined',native:'undefined',window:'undefined',require:'undefined'},'The real child partition allows maps while denying private/mutation APIs, canonical junction escapes and native preloads');
            const hydrated=await childExecute(async()=>{
                const app=window.eqlZoneViewer,api=window.eqlEyeOfZommViewer;
                const configured=await api.useConfiguredFolder();
                if(!configured.ok)throw Error('Real configured-folder restoration failed: '+configured.reason);
                const s3d=app.zones.find(record=>record.id==='mistmoore'&&record.format==='S3D');
                const eqg=app.zones.find(record=>record.id==='mistmoore'&&record.format==='EQG');
                if(!s3d||!eqg)throw Error('The real folder index did not identify both synthetic archive formats.');
                const first=await app.source.filesForZone(s3d),second=await app.source.filesForZone(eqg);
                const summarize=async files=>Promise.all(files.map(async file=>({name:file.name,native:file instanceof File,
                    text:/\.txt$/i.test(file.name)?await file.text():null,bytes:(await file.arrayBuffer()).byteLength})));
                // Exercise structured cloning and the actual shipped parser,
                // whose honest result is no geometry for this empty archive.
                const workerResult=await new Promise((resolve,reject)=>{
                    const worker=new Worker('./zone-parser.worker.js'),progress=[];
                    const timeout=setTimeout(()=>{worker.terminate();reject(Error('Synthetic PFS Worker timed out.'));},10000);
                    worker.onmessage=event=>{const value=event.data||{};if(value.type==='progress')progress.push(value.message);
                        if(value.type==='error'||value.type==='complete'){clearTimeout(timeout);worker.terminate();resolve({type:value.type,message:value.message||'',progress});}};
                    worker.onerror=event=>{clearTimeout(timeout);worker.terminate();reject(Error(event.message||'Synthetic PFS Worker failed.'));};
                    worker.postMessage({id:845,action:'parse',zone:'mistmoore',format:'S3D',files:first});
                });
                return{source:configured.source,s3d:await summarize(first),eqg:await summarize(second),worker:workerResult,
                    excluded:!app.source.files.has('mistmoore_private.txt')&&!app.source.files.has('mistmoore_chr.txt')};
            });
            assert.equal(hydrated.source,'settings','The smoke must restore the actual configured folder, not replace the API');
            assert.deepEqual(hydrated.s3d.map(file=>file.name).sort(),['mistmoore.s3d','mp3index.txt']);
            assert.deepEqual(hydrated.eqg.map(file=>file.name).sort(),['eozsynthetic.eqg','mistmoore.eqg','mistmoore_assets.txt','mp3index.txt']);
            assert(hydrated.s3d.concat(hydrated.eqg).every(file=>file.native&&file.bytes>0),'Actual source hydration reads native cloneable File bytes over the restricted bridge');
            assert.equal(hydrated.s3d.find(file=>file.name==='mp3index.txt').text,'1,synthetic-silence.mp3\r\n');
            assert.equal(hydrated.eqg.find(file=>file.name==='mistmoore_assets.txt').text,'eozsynthetic.eqg\r\n');
            assert.equal(hydrated.excluded,true,'Zone-prefixed private/unused root text cannot be swept into EQG hydration');
            assert.equal(hydrated.worker.type,'error');assert.match(hydrated.worker.message,/The parser did not produce a zone GLB/);
            assert(hydrated.worker.progress.some(message=>message==='Decoding mistmoore (S3D)…'),'The real parser Worker receives hydrated source files before reporting the expected empty-archive result');
            const installGeometry=()=>{
                const app=window.eqlZoneViewer,api=window.eqlEyeOfZommViewer,V=app.perspective.position.constructor;
                window.syntheticFocusResults=[];
                if(api.focusAtLocation){const focus=api.focusAtLocation.bind(api);api.focusAtLocation=(...args)=>{const result=focus(...args);window.syntheticFocusResults.push(result);return result;};}
                if(api.setOverlaySelection){const select=api.setOverlaySelection.bind(api);api.setOverlaySelection=id=>{window.syntheticSelection=id;return select(id);};}
                // Keep real folder restoration, zone selection, maps and lazy
                // archive reads. Substitute geometry only for camera checks.
                app.cache.get=async()=>null;app.cache.set=async()=>{};app.cache.clearPrefix=async()=>{};
                app.parse=async()=>({objects:{},textures:{},stats:{},synthetic:true});
                // Leave api.loadZone and its real zone-ready guard intact so
                // last-logged HUD/route state follows the normal loaded identity.
                app.displayParsedZone=async()=>{
                        app.addNavigationPath([new V(-10,12,0),new V(10,12,0)]);
                        const template=app.navigationGuideGroup.children.find(child=>child.isMesh),geometry=new template.geometry.constructor();
                        geometry.setAttribute('position',new template.geometry.attributes.position.constructor(new Float32Array([-500,12,-500,-500,12,500,500,12,500,500,12,-500]),3));
                        geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();geometry.computeBoundingSphere();
                        const material=template.material.clone();material.color.setHex(0x38566a);material.opacity=1;material.transparent=false;material.depthWrite=true;material.blending=1;material.side=2;
                        const plane=new template.constructor(geometry,material);plane.name='synthetic-ci-plane-not-an-archive';plane.userData.eqlCollision=true;
                        app.clearNavigationGuide();app.zoneGroup.clear();app.zoneGroup.add(plane);app.zoneGroup.visible=true;
                        app.currentBounds.min.set(-500,10,-500);app.currentBounds.max.set(500,14,500);app.terrainBounds.copy(app.currentBounds);app.topFitBounds.copy(app.currentBounds);app.mapBounds.copy(app.currentBounds);
                        app.loadedMaterials=[material];app.mapMaterials=[];
                        app.setViewerControlsEnabled(true);app.els.overlay.hidden=true;app.els.zoneBadge.textContent='Synthetic plane (no archive)';
                        app.fp.setScene(app.scene);app.requestRender();
                };
            };
            await childExecute(installGeometry);
            await until(()=>childExecute(()=>window.eqlZoneViewer.currentZoneRecord?.id==='mistmoore'&&window.eqlZoneViewer.zoneGroup.getObjectByName('synthetic-ci-plane-not-an-archive')&&window.eqlZoneViewer.mode==='top'),'real Top camera on synthetic geometry');
            const top=await childExecute(()=>{const app=window.eqlZoneViewer;app.renderer.render(app.scene,app.camera);return{mode:app.mode,webgl:app.renderer.getContext().getParameter(app.renderer.getContext().VERSION),lost:app.renderer.getContext().isContextLost(),triangles:app.renderer.info.render.triangles,canvas:app.renderer.domElement instanceof HTMLCanvasElement};});
            assert(top.canvas&&!top.lost&&/WebGL/.test(top.webgl)&&top.triangles>=2,'Actual shipped WebGL renderer draws the synthetic plane');
            const marker=await childExecute(()=>{const app=window.eqlZoneViewer,ring=app.scene.getObjectByName('eoz-player-ground-marker');return{visible:ring?.visible,position:ring?.position.toArray(),basis:ring?.userData.groundBasis,status:window.eqlEyeOfZommViewer.status().playerMarker};});
            assert.equal(marker.visible,true);assert.deepEqual(marker.position,[-10,12.24,20]);assert.equal(marker.basis,'collision-ground');
            assert.equal(marker.status.markerVisible,true);assert.equal(await mainExecute(map,()=>document.querySelector('[data-map-auto-z]').getAttribute('aria-pressed')),'true');
            assert.equal(marker.status.arrowVisible,false,'one /loc cannot invent a facing arrow');
            const wideMarker=await childExecute(()=>{
                const app=window.eqlZoneViewer,ring=app.scene.getObjectByName('eoz-player-ground-marker'),camera=app.perspective,old={position:camera.position.clone(),up:camera.up.clone(),quaternion:camera.quaternion.clone(),target:app.orbit.target.clone()};
                app.orbit.target.copy(ring.position);camera.position.set(ring.position.x,30000,ring.position.z);camera.up.set(0,0,-1);camera.lookAt(ring.position);app.orbit.update();app.renderer.render(app.scene,camera);
                const perPixel=2*camera.position.distanceTo(ring.position)*Math.tan(camera.fov*Math.PI/360)/app.els.viewport.clientHeight,radius=5.2*ring.scale.x/perPixel;
                camera.position.copy(old.position);camera.up.copy(old.up);camera.quaternion.copy(old.quaternion);app.orbit.target.copy(old.target);app.orbit.update();app.renderer.render(app.scene,camera);return{radius};
            });
            assert(wideMarker.radius>=8.9,'whole-zone Top framing retains a nine-pixel player ring instead of a subpixel marker');
            const pointer=await mainExecute(map,()=>{const frame=document.querySelector('.native-map-3d-frame'),outer=frame.getBoundingClientRect(),inner=frame.contentDocument.querySelector('canvas').getBoundingClientRect();return{x:Math.round(outer.x+inner.x+inner.width*.65),y:Math.round(outer.y+inner.y+inner.height*.7)};});
            const beforePan=await childExecute(()=>({position:window.eqlZoneViewer.perspective.position.toArray(),target:window.eqlZoneViewer.orbit.target.toArray(),quaternion:window.eqlZoneViewer.perspective.quaternion.toArray(),buttons:{...window.eqlZoneViewer.orbit.mouseButtons}}));
            assert.equal(beforePan.buttons.LEFT,2);assert.equal(beforePan.buttons.RIGHT,0);
            map.webContents.sendInputEvent({type:'mouseMove',...pointer});map.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...pointer});
            for(let step=1;step<=5;step++){map.webContents.sendInputEvent({type:'mouseMove',x:pointer.x+step*8,y:pointer.y+step*3,modifiers:['leftButtonDown']});await wait(20);}
            map.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x:pointer.x+40,y:pointer.y+15});await wait(160);
            const afterPan=await childExecute(()=>({position:window.eqlZoneViewer.perspective.position.toArray(),target:window.eqlZoneViewer.orbit.target.toArray(),quaternion:window.eqlZoneViewer.perspective.quaternion.toArray()}));
            assert(Math.hypot(...afterPan.target.map((value,index)=>value-beforePan.target[index]))>1,'actual native left-pointer drag pans the Top target');
            assert(afterPan.quaternion.every((value,index)=>Math.abs(value-beforePan.quaternion[index])<.0001),'left drag preserves Top camera tilt');
            assert(afterPan.position.every((value,index)=>Math.abs((value-beforePan.position[index])-(afterPan.target[index]-beforePan.target[index]))<.001),'camera and target translate together');
            await click('follow');
            await capture('map-player-top.png');
            await click('mode');await until(()=>childExecute(()=>window.eqlZoneViewer.mode==='first'),'real First Person mode');
            const beforeFocus=await childExecute(()=>({camera:window.eqlZoneViewer.perspective.position.toArray(),hud:window.eqlZoneViewer.els.coord.textContent}));
            assert(Math.abs(beforeFocus.camera[0]+10)<.01&&Math.abs(beforeFocus.camera[2]-20)<.01&&Math.abs(beforeFocus.camera[1]-18)<.01,'Follow keeps the logged player centered when cycling Top to First with no new log sample');
            assert.deepEqual(await childExecute(()=>window.eqlZoneViewer.scene.getObjectByName('eoz-player-ground-marker').position.toArray()),marker.position,'The same ground marker remains present in First Person');
            await capture('map-player-first.png');
            const sources=(await state()).snapshot.session.map.npcs,raid=sources.find(npc=>npc.raidInstance),unknown=sources.find(npc=>npc.loc.length===2);
            assert(raid?.id&&unknown?.id,'Fixture retains exact normal/raid and unknown-height identities');
            const nativeAction=(name,payload)=>mainExecute(map,(name,payload)=>window.eyeOfZommOverlay.action(name,payload),name,payload);
            const focusCount=focusCalls;
            await nativeAction('session:map-focus',{id:raid.id,npc:raid.name,zone:'Mistmoore Castle',raidInstance:true});
            await until(()=>childExecute(()=>window.syntheticFocusResults.length>=1),'owner-dispatched exact raid camera focus');
            const focused=await childExecute(()=>{const app=window.eqlZoneViewer;return{mode:app.mode,camera:app.perspective.position.toArray(),hud:app.els.coord.textContent,result:window.syntheticFocusResults.at(-1),selection:window.syntheticSelection,active:[...document.querySelectorAll('.eoz-rare-marker.is-active')].map(node=>node.dataset.npc)};});
            assert.equal(focused.mode,'first');assert.notDeepEqual(focused.camera,beforeFocus.camera);assert.equal(focused.hud,beforeFocus.hud,'Inspecting an NPC cannot replace the last logged HUD position');
            assert.equal(focused.result.ok,true);assert.equal(focused.result.heightEstimated,false);assert.equal(focused.result.cameraFloorZ,12);
            assert.equal(focused.selection,raid.id);assert.equal(focused.active.length,1,'Exact source identity activates one same-name variant');
            assert.deepEqual(await childExecute(()=>window.eqlZoneViewer.scene.getObjectByName('eoz-player-ground-marker').position.toArray()),marker.position,'NPC inspection cannot move the player ground marker');
            assert.equal(await mainExecute(map,()=>document.querySelector('[data-map-auto-z]').getAttribute('aria-pressed')),'false','Inspecting a mob floor disables Auto Z');
            assert(Math.abs(focused.camera[0]+320)<.01&&Math.abs(focused.camera[2]-280)<.01&&Math.abs(focused.camera[1]-18)<.01,'Real FP camera reaches the exact raid source on the synthetic floor');
            assert.equal((await state()).snapshot.session.map.selectedNpcId,raid.id);assert.equal(owner.isVisible(),false);assert.equal(focusCalls,focusCount,'Camera preview neither opens nor activates main');
            await mainExecute(map,()=>{const slider=document.querySelector('[data-map-z]');slider.value=slider.max;slider.dispatchEvent(new Event('input',{bubbles:true}));});
            await nativeAction('session:map-focus',{id:unknown.id,npc:unknown.name,zone:'Mistmoore Castle',raidInstance:false});
            await until(()=>childExecute(()=>window.syntheticFocusResults.length>=2),'unknown-height camera focus');
            const unknownFocus=await childExecute(()=>({result:window.syntheticFocusResults.at(-1),camera:window.eqlZoneViewer.perspective.position.toArray(),hud:window.eqlZoneViewer.els.coord.textContent}));
            assert.equal(unknownFocus.result.heightEstimated,true);assert.equal(unknownFocus.result.cameraFloorZ,12);assert.equal(unknownFocus.camera[1],18,'Missing Z grounds on the actual synthetic surface, not zero');assert.equal(unknownFocus.hud,beforeFocus.hud);
            await until(()=>mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)===12),'unknown-height focus centers slice on camera floor');
            const after=await state();assert.equal(after.snapshot.sessionId,sessionId);assert.deepEqual(after.snapshot.session.map.location,logged,'Native camera motion never changes parser position or route start');
            const inspectionCamera=unknownFocus.camera;
            await fs.appendFile(log,`[${stamp}] Your Location is 13, 23, 14\n`);
            await until(()=>childExecute(()=>window.eqlZoneViewer.scene.getObjectByName('eoz-player-ground-marker')?.position.x===-13),'new log sample updates the player marker with Follow off');
            const arrow=await childExecute(()=>{const app=window.eqlZoneViewer,arrow=app.scene.getObjectByName('eoz-player-direction-arrow'),V=app.perspective.position.constructor;app.renderer.render(app.scene,app.camera);const direction=arrow.localToWorld(new V(0,0,-14)).sub(arrow.getWorldPosition(new V())).normalize();return{visible:arrow.visible,direction:direction.toArray(),status:window.eqlEyeOfZommViewer.status().playerMarker};});
            assert.equal(arrow.visible,true);assert.equal(arrow.status.arrowVisible,true);assert(arrow.direction[0]<0&&arrow.direction[2]>0,'actual heading arrow uses world X/Y mapping, not inverted client-map axes');
            assert.deepEqual(await childExecute(()=>window.eqlZoneViewer.perspective.position.toArray()),inspectionCamera,'New player evidence leaves the inspection camera unchanged');
            assert.equal(await mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)),12,'NPC/manual floor inspection survives new elevations');
            await mainExecute(map,()=>document.querySelector('[data-map-auto-z]').click());
            await until(()=>mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)===14),'Auto Z re-enable consumes latest logged height');
            await fs.appendFile(log,`[${stamp}] Your Location is 14, 24, 16\n`);
            await until(()=>mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)===16),'enabled Auto Z follows later logs');
            const cleared=await childExecute(()=>{const api=window.eqlEyeOfZommViewer;api.clearPlayerLocation();return api.status().playerMarker;});
            assert.equal(cleared.markerVisible,false);assert.equal(cleared.arrowVisible,false);assert.equal(cleared.hasKnownZ,false,'Clear removes old source height as well as both meshes');
            const embeddedMainFrame=()=>owner.webContents.mainFrame.frames.find(candidate=>{try{return new URL(candidate.url).pathname==='/zoneviewer/viewer.html';}catch{return false;}});
            assert.equal(embeddedMainFrame(),undefined,'The independently opened 3D overlay leaves the main viewer unloaded');
            await mainExecute(owner,()=>document.querySelector('[data-view="map"]').click());
            const mainFrame=await until(async()=>{
                const frame=embeddedMainFrame();
                return frame&&await execute(frame,()=>Boolean(window.eqlEyeOfZommViewer))&&frame;
            },'isolated viewer opened explicitly in Live Map');
            assert.notEqual(mainFrame.osProcessId,owner.webContents.mainFrame.osProcessId,'Desktop Live Map has its own renderer process');
            await until(()=>execute(mainFrame,()=>{
                const viewer=window.eqlZoneViewer;
                return !viewer.els.load.disabled&&viewer.els.statusText.textContent.includes('invalid compressed data');
            }),'initial synthetic main archive failure has settled');
            await execute(mainFrame,installGeometry);
            const mainAutoZ=await execute(mainFrame,async()=>{
                const api=window.eqlEyeOfZommViewer,app=window.eqlZoneViewer;
                const loaded=await api.loadZone('Mistmoore Castle');if(!loaded.ok)throw Error('Main synthetic zone failed: '+JSON.stringify(loaded));
                app.currentBounds.min.y=-500;app.currentBounds.max.y=500;app.els.clip.min='-500';app.els.clip.max='500';
                api.setView('top');api.syncLocation({x:4,y:6,z:12},{mode:'top'});
                const first={marker:app.scene.getObjectByName('eoz-player-ground-marker')?.position.toArray(),state:api.status().playerMarker,button:document.querySelector('.eoz-auto-z')?.getAttribute('aria-pressed'),slice:app.renderer.clippingPlanes.map(value=>value.constant),range:[Number(app.els.clip.min),Number(app.els.clip.max)]};
                api.setView('first');api.syncLocation({x:4,y:6,z:12},{mode:'first'});const camera=app.perspective.position.toArray();
                app.els.clip.value='300';app.els.clip.dispatchEvent(new Event('input'));api.syncLocation({x:5,y:7,z:16},{moveCamera:false});
                const manual={state:api.status().playerMarker,clip:Number(app.els.clip.value),camera:app.perspective.position.toArray()};
                document.querySelector('.eoz-auto-z').click();const enabled={state:api.status().playerMarker,slice:app.renderer.clippingPlanes.map(value=>value.constant)};
                const rejected=api.syncLocation({x:0,y:0,z:null},{moveCamera:false});
                api.syncLocation({x:2000,y:7,z:16},{moveCamera:false});const teleported=api.status().playerMarker;
                api.syncLocation({x:2000,y:7,z:16},{moveCamera:false});const stationaryAfterTeleport=api.status().playerMarker;
                api.syncLocation({x:2002,y:7,z:16},{moveCamera:false});const movedAfterTeleport=api.status().playerMarker;
                api.clearPlayerLocation();const cleared=api.status().playerMarker;
                return{first,camera,manual,enabled,rejected,teleported,stationaryAfterTeleport,movedAfterTeleport,cleared};
            });
            assert.equal(mainAutoZ.first.state.autoZ,true);assert.equal(mainAutoZ.first.button,'true');assert.deepEqual(mainAutoZ.first.marker,[-6,12.24,4]);assert.deepEqual(mainAutoZ.first.slice,[37,13]);
            assert.deepEqual(mainAutoZ.first.range,[-500,500],'Main Auto Z retains the full zone range instead of trapping the manual slider in the automatic band');
            assert.equal(mainAutoZ.manual.state.autoZ,false);assert.equal(mainAutoZ.manual.clip,300,'The actual range input can inspect a far floor outside the previous automatic slice');assert.deepEqual(mainAutoZ.manual.camera,mainAutoZ.camera,'Main record-only sync leaves camera unchanged');
            assert.equal(mainAutoZ.enabled.state.autoZ,true);assert.deepEqual(mainAutoZ.enabled.slice,[41,9]);assert.equal(mainAutoZ.rejected.ok,false,'Unknown main elevation never becomes zero');
            assert.equal(mainAutoZ.teleported.arrowVisible,false);assert.equal(mainAutoZ.stationaryAfterTeleport.arrowVisible,false,'a teleport and duplicate /loc do not reuse the previous direction');assert.equal(mainAutoZ.movedAfterTeleport.arrowVisible,true,'a new movement sample establishes direction again');
            assert.equal(mainAutoZ.cleared.markerVisible,false);assert.equal(mainAutoZ.cleared.hasKnownZ,false);
            await click('reset');await until(()=>mainExecute(map,()=>document.querySelector('[data-map-action="mode"]').textContent==='Map'&&!document.querySelector('.native-map-3d-frame')),'Reset unloads 3D iframe');
            await wait(1150);assert.equal(await mainExecute(map,()=>Boolean(document.querySelector('.native-map-3d-frame'))),false,'Retained snapshots cannot replay a consumed mob focus after Reset');
            await click('mode');await until(()=>Boolean(frame()),'new lazy iframe after choosing Top');
            await control('hide','map');await until(()=>mainExecute(map,()=>!document.querySelector('.native-map-3d-frame')),'hiding Map unloads iframe');
            assert.equal((await state()).snapshot.sessionId,sessionId);assert.equal(owner.isDestroyed(),false);
            await click('reset');
            await fs.appendFile(log,[`[${stamp}] [26 MNK] Fixture (Iksar) ZONE: Plane of Hate (hateplane)`,`[${stamp}] Your Location is 10, 20, 122`].join('\n')+'\n');
            await until(async()=>{const value=await state();return value.snapshot.session.map.zone==='Plane of Hate'&&value.snapshot.session.map.location?.z===122;},'Hate zone and logged location');
            await control('show','map');
            await until(()=>mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)===122&&Number(document.querySelector('[data-map-z]').max)>=300),'Known logged height wins over Hate fallback or ceiling midpoint');
            await mainExecute(map,()=>{const slider=document.querySelector('[data-map-z]');slider.value='135';slider.dispatchEvent(new Event('input',{bubbles:true}));});
            await fs.appendFile(log,`[${stamp}] Your Location is 11, 21, 128\n`);
            await until(async()=>{const value=await state();return value.snapshot.session.map.location?.z===128;},'later logged Hate position');
            assert.equal(await mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)),135,'New positions and heartbeats preserve a deliberate slice');
            await click('reset');assert.equal(await mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)),128,'Reset enables Auto Z at the newest known logged height');
            await fs.appendFile(log,[`[${stamp}] [26 MNK] Fixture (Iksar) ZONE: The Castle of Mistmoore (mistmoore)`,`[${stamp}] Your Location is 10, 20, 12`].join('\n')+'\n');
            await until(()=>mainExecute(map,()=>Number(document.querySelector('[data-map-z]').value)===12),'other zones keep their normal logged elevation default');
            await click('mode');
            await until(()=>frame()&&childExecute(()=>Boolean(window.eqlEyeOfZommViewer?.focusAtLocation&&window.eqlZoneViewer?.renderer)),'Crawl viewer API');
            await childExecute(installGeometry);
            await until(()=>childExecute(()=>window.eqlZoneViewer.zoneGroup.getObjectByName('synthetic-ci-plane-not-an-archive')&&window.eqlZoneViewer.mode==='top'),'Crawl Top geometry');
            await click('mode');await until(()=>childExecute(()=>window.eqlZoneViewer.mode==='first'),'Crawl First Person mode');
            // Crawl is owned by this same real main renderer. Exercise both
            // native controls, ordinary fresh log ingestion, and the actual
            // custom WebGL marker DOM without replacing the session model.
            await control('show','intel');
            const intel=await until(()=>BrowserWindow.getAllWindows().find(window=>window.webContents.getURL().includes('/overlay.html?panel=intel')),'native Intel');
            const intelExecute=(fn,...args)=>mainExecute(intel,fn,...args);
            const freshLine=async text=>fs.appendFile(log,`[${new Date().toString().replace(/ GMT.*$/,'')}] ${text}\n`);
            await until(()=>intelExecute(()=>document.querySelector('#intel-crawl-mode')&&!document.querySelector('#intel-crawl-mode').disabled&&document.querySelectorAll('.npc-row').length===3),'native Intel controls');
            assert.equal(await intelExecute(()=>document.querySelector('#intel-crawl-mode').checked),false);
            await freshLine('You have slain Unknown Elevation Watcher!');
            await until(async()=>(await state()).snapshot.session.parse.totalKills>=1,'off-mode kill ingested');
            await mainExecute(map,()=>document.querySelector('[data-map-crawl]').click());
            await until(()=>intelExecute(()=>document.querySelector('#intel-crawl-mode').checked),'Map toggle synchronizes Intel');
            assert.equal((await state()).snapshot.session.crawl.defeatedCount,0,'Enabling never replays the already ingested kill');
            await freshLine('You have slain Unknown Elevation Watcher!');
            await until(async()=>{const s=(await state()).snapshot.session;return s.crawl.defeatedCount===1&&s.map.npcs.some(npc=>npc.name==='Unknown Elevation Watcher'&&npc.defeated)&&s.intel.npcs.some(npc=>npc.name==='Unknown Elevation Watcher'&&npc.defeated);},'one shared defeated map and Intel identity');
            const deadIntel=await until(()=>intelExecute(()=>{const row=[...document.querySelectorAll('.npc-row')].find(row=>row.querySelector('.npc-name')?.textContent==='Unknown Elevation Watcher');return row?.classList.contains('is-defeated')?{strike:getComputedStyle(row.querySelector('.npc-name')).textDecorationLine,opacity:getComputedStyle(row).opacity,drops:row.querySelectorAll('.item-card').length,actionsHidden:row.querySelector('.row-actions').hidden,nameDisabled:row.querySelector('.npc-name').disabled}:null;}),'defeated native Intel presentation');
            assert.match(deadIntel.strike,/line-through/);assert(Number(deadIntel.opacity)<.6);assert.equal(deadIntel.drops,0);assert(deadIntel.actionsHidden&&deadIntel.nameDisabled);
            const deadMarker=await until(()=>childExecute(()=>{const marker=[...document.querySelectorAll('.eoz-rare-marker')].find(node=>node.dataset.npc==='Unknown Elevation Watcher');return marker?.classList.contains('is-defeated')?{strike:getComputedStyle(marker).textDecorationLine,aria:marker.getAttribute('aria-label'),disabled:marker.disabled}:null;}),'actual First Person defeated marker');
            assert.match(deadMarker.strike,/line-through/);assert.match(deadMarker.aria,/defeated/);assert.equal(deadMarker.disabled,false);
            await click('mode');await click('mode');
            await until(()=>frame()&&childExecute(()=>Boolean(window.eqlEyeOfZommViewer?.focusAtLocation&&window.eqlZoneViewer?.renderer)),'new Top viewer API');
            await childExecute(installGeometry);
            await until(()=>childExecute(()=>window.eqlZoneViewer.mode==='top'&&Boolean(document.querySelector('.eoz-rare-marker.is-defeated'))),'Top 3D retains defeated marker');
            await capture('crawl-top-defeated.png');
            if(screenshots)await fs.writeFile(path.join(screenshots,'crawl-intel-defeated.png'),(await intel.webContents.capturePage()).toPNG());
            await freshLine('You have slain Synthetic Keeper!');
            await wait(1100);assert.equal((await state()).snapshot.session.crawl.defeatedCount,1,'Same-name Normal/Raid kills remain ambiguous rather than marking both');
            await intelExecute(()=>document.querySelector('#intel-crawl-mode').click());
            await until(()=>mainExecute(map,()=>!document.querySelector('[data-map-crawl]').checked),'Intel toggle synchronizes Map');
            await until(()=>childExecute(()=>!document.querySelector('.eoz-rare-marker.is-defeated')),'disable restores actual markers');
            assert.equal(await intelExecute(()=>Boolean(document.querySelector('.npc-row.is-defeated'))),false);
            await intelExecute(()=>document.querySelector('#intel-crawl-mode').click());await until(async()=>(await state()).snapshot.session.crawl.enabled,'Crawl re-enabled');
            await freshLine('You have slain Unknown Elevation Watcher!');await until(async()=>(await state()).snapshot.session.crawl.defeatedCount===1,'new kill marks again');
            await freshLine('You have entered The Castle of Mistmoore.');
            await until(async()=>{const s=(await state()).snapshot.session;return s.crawl.enabled&&s.crawl.defeatedCount===0&&s.intel.npcs.every(npc=>!npc.defeated);},'same-zone entry clears defeated set while retaining Crawl checkbox');
            await freshLine('Your Location is 10, 20, 12');
            await until(async()=>(await state()).snapshot.session.map.location?.z===12,'location restored after reentry');
            for(const [width,fontScale]of [[520,1],[260,1],[260,1.5]]){
                intel.setContentSize(width,550);await intelExecute(fontScale=>document.documentElement.style.setProperty('--font-scale',String(fontScale)),fontScale);
                const layout=await intelExecute(()=>{const row=document.querySelector('.intel-filter-row'),range=document.querySelector('#intel-item-tier'),crawl=document.querySelector('.intel-crawl-label');return{row:row.getBoundingClientRect().toJSON(),range:range.getBoundingClientRect().toJSON(),crawl:crawl.getBoundingClientRect().toJSON(),last:row.lastElementChild===crawl};});
                assert(layout.last&&layout.crawl.right<=layout.row.right+1&&layout.range.width>=11,'Far-right Crawl leaves a usable Intel slider at '+JSON.stringify({width,fontScale,layout}));
            }
            console.log('EOZ_MAP_3D_SMOKE='+JSON.stringify({ok:true,realConfiguredFolder:true,realS3dEqgHydration:true,realParserWorker:true,syntheticGeometry:true,realWebGL:true,privateApisBlocked:true,realCameraModes:true,loggedPositionRetained:true,groundMarkerBothViews:true,screenSizedPlayerMarker:true,headingArrow:true,topLeftDragPan:true,followOffMarker:true,autoZManualReenable:true,mainViewerAutoZ:true,unknownHeightGrounded:true,resetAndHideUnload:true,hateFallbackAndManualSlice:true,crawlNativeMapIntel:true,crawlBothWebglViews:true,crawlReentryReset:true}));
            BrowserWindow.prototype.focus=originalFocus;app.exit(0);
        }
        app.on('browser-window-created',(_event,window)=>{observeWindow(window);if(started)return;started=true;void inspect().catch(error=>{console.error('EOZ_MAP_DIAGNOSTICS='+JSON.stringify(diagnostics));console.error(error?.stack||error?.message||String(error));app.exit(1);});});
        setTimeout(()=>{console.error('3D overlay smoke exceeded 55 seconds');app.exit(2);},55000).unref();require(path.join(root,'desktop/main.cjs'));
    };
    await writeFile(join(temporary,'main.cjs'),`const {app}=require('electron');app.setPath('userData',${JSON.stringify(profile)});(${run.toString()})(${JSON.stringify({root,log,screenshots})});`);
    const result=await new Promise((resolve,reject)=>{const child=spawn(electron,[temporary,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'],{windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',chunk=>output+=chunk);child.stderr.on('data',chunk=>output+=chunk);child.once('error',reject);child.once('exit',code=>resolve({code,output}));});
    assert.equal(result.code,0,result.output);assert.match(result.output,/EOZ_MAP_3D_SMOKE=.*"ok":true/);console.log(result.output.match(/EOZ_MAP_3D_SMOKE=.*/)[0]);
}finally{if(dirname(temporary)!==resolve(tmpdir())||!basename(temporary).startsWith('eoz-map-3d-smoke-'))throw Error('Unexpected 3D-smoke cleanup path');await rm(temporary,{recursive:true,force:true});}
