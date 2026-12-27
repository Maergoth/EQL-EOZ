// Real Chromium form/persistence/preview checks with a synthetic wiki account,
// local Help blueprint fixture and isolated temporary profile. No wiki writes.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),temporary=await mkdtemp(join(tmpdir(),'eoz-zone-creation-'));
const at=process.argv.indexOf('--screenshots'),screenshots=at<0?null:resolve(process.argv[at+1]);
async function run({root,temporary,screenshots,blueprintSource}){
    const {app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
    app.setPath('userData',path.join(temporary,'profile'));app.disableHardwareAcceleration();await app.whenReady();
    const html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/app/styles.css"><link rel="stylesheet" href="/app/capture-workspace.css"><style>html,body{height:auto;min-height:100%;overflow:auto}body{display:block;padding:20px}#capture-settings,#character-workspace{display:none}.contribution-layout{grid-template-columns:220px minmax(0,1fr)}</style></head><body><section id="capture-settings"></section><section id="contribution-workspace"></section><section id="character-workspace"></section></body></html>';
    const server=http.createServer(async(req,res)=>{try{const name=new URL(req.url,'http://fixture').pathname;if(name==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}if(name==='/blueprint'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({source:blueprintSource}));return;}if(!/^\/app\/[a-zA-Z0-9_./-]+\.(?:js|css|png|json)$/.test(name)){res.writeHead(404).end();return;}const target=path.resolve(root,'.'+name);if(!target.startsWith(path.join(root,'app')+path.sep)){res.writeHead(403).end();return;}res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.png')?'image/png':'application/json');res.end(await fs.readFile(target));}catch{res.writeHead(404).end();}});
    await new Promise(done=>server.listen(0,'127.0.0.1',done));const origin=`http://127.0.0.1:${server.address().port}`,errors=[];
    const window=new BrowserWindow({show:false,frame:false,useContentSize:true,width:1280,height:1000,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}});
    window.webContents.on('render-process-gone',(_event,value)=>errors.push(value.reason));window.webContents.on('console-message',detail=>{if(detail.level==='error')errors.push(detail.message);});
    window.webContents.session.webRequest.onBeforeRequest((details,done)=>done({cancel:!details.url.startsWith(origin+'/')&&!details.url.startsWith('data:')}));
    const execute=async(fn,...args)=>{const result=await window.webContents.executeJavaScript(`(async()=>{try{return{ok:true,value:await (${fn.toString()})(...${JSON.stringify(args)})};}catch(error){return{ok:false,error:String(error?.stack||error).slice(0,12000)};}})()`);if(!result.ok)throw Error('Zone renderer: '+result.error);return result.value;};
    const wait=async(fn,label)=>{const end=Date.now()+8000;while(Date.now()<end){if(await fn())return;await new Promise(done=>setTimeout(done,30));}throw Error('Timed out: '+label);};
    const change=(key,value)=>execute((key,value)=>{const input=document.querySelector(`[data-field-key="${key}"] [data-field-value]`);if(!input)throw Error('Missing zone field '+key);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));},key,value);
    const shot=async(name,selector)=>{if(!screenshots)return;await fs.mkdir(screenshots,{recursive:true});window.showInactive();await execute(selector=>{document.activeElement?.blur();document.querySelector(selector).scrollIntoView({block:'start',behavior:'instant'});},selector);await new Promise(done=>setTimeout(done,180));await fs.writeFile(path.join(screenshots,name+'.png'),(await window.capturePage()).toPNG());window.hide();};
    const preview=async count=>{await execute(()=>document.querySelector('[data-candidate-form]').requestSubmit());await wait(()=>execute(count=>fixture.requests.length===count&&!document.querySelector('[data-wiki-review]').hidden,count),'zone preview '+count);return execute(()=>fixture.drafts.at(-1));};
    try{
        await window.loadURL(origin+'/');
        await execute(async()=>{
            const {createContributionQueue}=await import('/app/contribution-queue.js'),{mountCaptureWorkspace}=await import('/app/capture-workspace.js'),{extractContributionBlueprints,buildContributionDraft}=await import('/app/contribution-model.js');
            const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)},pack={meta:{schemaVersion:3,version:'synthetic-zone-creation',sample:false,wikiEntitiesComplete:true},items:[],npcs:[],zones:[],wikiEntities:{items:[],npcs:[],zones:[],titles:[]}},queue=createContributionQueue({storage,getPack:()=>pack});
            const zone=queue.add({kind:'zone',name:'Synthetic Forgotten Vale',instance:'raid'},true),empty=queue.add({kind:'zone',name:'Synthetic Uncharted Vale'},true),blueprints=extractContributionBlueprints((await(await fetch('/blueprint')).json()).source,1);
            window.fixture={data,zoneId:zone.id,emptyId:empty.id,requests:[],drafts:[],notices:[]};
            const wiki={status:async()=>({authenticated:true,user:{id:1,name:'Synthetic Editor'},canEdit:true}),blueprints:async()=>blueprints,onStatus:()=>()=>{},preparePlan:async request=>{fixture.requests.push(structuredClone(request));const draft=buildContributionDraft(request.candidate,blueprints);fixture.drafts.push(structuredClone(draft));return{id:'synthetic-zone-plan-'+fixture.requests.length,reviewDigest:'synthetic-reviewed-digest',status:'prepared',expectedUser:{name:'Synthetic Editor'},blueprintRevision:1,blockers:draft.blockers,warnings:draft.warnings,pages:[{id:'zone',title:request.candidate.title,operation:'create',status:'pending',beforeText:'',afterText:draft.text}]};}};
            wiki.contributionHistory=async()=>({schemaVersion:1,account:{id:1,name:'Synthetic Editor'},entries:[],nextCursor:null});fixture.wiki=wiki;fixture.mount=()=>{fixture.workspace=mountCaptureWorkspace({document,storage,characterStorage:storage,contributionStorage:storage,capture:null,wiki,share:null,inventory:null,getPack:()=>pack,notify:message=>fixture.notices.push(message)});fixture.workspace.refresh();};fixture.mount();
        });
        assert.equal(await execute(()=>document.querySelector('[data-candidate-form]').elements.zone.type),'hidden');assert.equal(await execute(()=>document.querySelector('[name="raid"]').hidden),true);
        assert.equal(await execute(()=>document.querySelector('[data-zone-raid-availability]').required),false);assert.equal(await execute(()=>document.querySelector('[data-zone-raid-details]').hidden),true);
        assert.equal(await execute(()=>document.querySelector('[data-zone-raid-availability]').value),'unknown');
        assert.equal(await execute(()=>document.querySelector('[data-zone-raid-option]').open),false);
        await execute(()=>document.querySelector('[data-zone-raid-option] summary').click());
        await change('raidAvailability','yes');assert.equal(await execute(()=>document.querySelector('[data-zone-raid-details]').hidden),false);
        await execute(()=>{const form=document.querySelector('[data-candidate-form]');form.elements.playerText.value='A normal overview from a synthetic survey.';form.elements.playerText.dispatchEvent(new Event('input',{bubbles:true}));});
        const normal={levelRange:'24–37',minPlayerLevel:'19',monsterTypes:'Synthetic forest creatures',notableNPCs:'The named vale keeper',relatedQuests:'A quest, with punctuation\nAnother synthetic quest',adjacentZones:'Synthetic Neighbor',whoName:'The Forgotten Vale',respawnTime:'22 minutes',succor:'-60, 325, 120',zem:'107',mapFilename:'Synthetic_Vale_Map.png',mapNotes:'Enter through the western gate.',knownNPCs:'A wandering guard'},raid={raidOverview:'A separate synthetic raid overview.',raidLevelRange:'54–61',raidMinPlayerLevel:'47',raidMonsterTypes:'Synthetic raid dragons',raidNotableNPCs:'The raid keeper',raidRelatedQuests:'A raid quest, with punctuation',raidAdjacentZones:'Synthetic Raid Entrance',raidWhoName:'The Forgotten Vale Raid',raidRespawnTime:'72 hours',raidSuccor:'11, 22, 33',raidZem:'153',raidMapFilename:'Synthetic_Raid_Map.png',raidMapNotes:'The raid portal is on the upper floor.'};
        for(const [key,value]of Object.entries({...normal,...raid}))await change(key,value);
        const yes=await preview(1);assert.deepEqual(yes.blockers,[]);assert.match(yes.text,/^= Raid Instance =$/m);assert.match(yes.text,/^== Map ==$/m);assert.match(yes.text,/^== Raid Map ==$/m);assert.doesNotMatch(yes.text,/@@[A-Z_]+@@/);
        for(const value of ['A normal overview from a synthetic survey.',...Object.values(normal).flatMap(value=>value.split('\n')).filter(value=>value!=='A wandering guard'),...Object.values(raid)])assert(yes.text.includes(value),value+' survives the real shared blueprint');
        assert.deepEqual(await execute(()=>fixture.requests[0].candidate.fields.relatedQuests.value),['A quest, with punctuation','Another synthetic quest']);assert.equal(await execute(()=>fixture.requests[0].candidate.instance),'normal');
        assert(!yes.text.match(/Notable NPCs:[\s\S]*?\|-/)?.[0].includes('A wandering guard'),'Ordinary population is not promoted to Notable NPCs');
        await shot('zone-creation-overview','[data-zone-creation]');
        await execute(()=>{document.querySelector('[data-zone-normal-optional]').open=true;});await shot('zone-normal-details','.zone-creation-normal');
        await execute(()=>{document.querySelector('[data-zone-raid-optional]').open=true;});await shot('zone-raid-details','[data-zone-raid-details]');
        for(const [index,answer]of ['no','unknown'].entries()){
            await change('raidAvailability',answer);assert.equal(await execute(()=>document.querySelector('[data-zone-raid-details]').hidden),true);
            const draft=await preview(index+2);assert.deepEqual(draft.blockers,[]);assert.doesNotMatch(draft.text,/^= Raid Instance =$/m);assert.doesNotMatch(draft.text,/^== Raid Map ==$/m);assert(!draft.text.includes(raid.raidOverview));assert.match(draft.text,/^== Map ==$/m);
            assert.equal(await execute(()=>JSON.parse(fixture.data.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.zoneId).fields.raidOverview.value),raid.raidOverview,'Hidden raid details remain saved');
            await execute(()=>{fixture.workspace.dispose();fixture.mount();fixture.workspace.openContribution(fixture.zoneId);});assert.equal(await execute(()=>document.querySelector('[data-zone-raid-availability]').value),answer);assert.equal(await execute(()=>document.querySelector('[data-zone-raid-details]').hidden),true);
        }
        await change('raidAvailability','yes');assert.equal(await execute(()=>document.querySelector('[data-field-key="raidMapNotes"] textarea').value),raid.raidMapNotes,'Returning to Yes restores the hidden details');
        window.setSize(820,900);await execute(()=>{document.documentElement.style.setProperty('--ui-font-scale','1.53846');document.querySelector('[data-zone-normal-optional]').open=true;});assert.equal(await execute(()=>document.documentElement.scrollWidth<=innerWidth),true,'The zone form fits a narrow window with large text');await shot('zone-details-large-text','.zone-creation-normal');
        await execute(()=>fixture.workspace.openContribution(fixture.emptyId));const empty=await preview(4);assert.deepEqual(empty.blockers,[]);assert.match(empty.text,/^== Map ==\s+''Map needed\.''/m);assert.doesNotMatch(empty.text,/^= Raid Instance =$/m);assert(!empty.text.includes('A wandering guard'));assert.doesNotMatch(empty.text,/@@[A-Z_]+@@/);
        // The same real Chromium workspace exercises the row controls and the
        // History restore flow with an isolated synthetic ledger.
        const controlIds=await execute(async()=>{
            fixture.workspace.dispose();const {createContributionQueue}=await import('/app/contribution-queue.js'),q=createContributionQueue({storage:{getItem:key=>fixture.data.get(key)??null,setItem:(key,value)=>fixture.data.set(key,value),removeItem:key=>fixture.data.delete(key)},getPack:()=>({meta:{wikiEntitiesComplete:true},items:[],npcs:[],zones:[],wikiEntities:{titles:[],items:[],npcs:[],zones:[]}})});
            const npc=q.add({kind:'npc',name:'Synthetic ignored keeper'},true),item=q.add({kind:'item',name:'Synthetic dismissed gem'},true);fixture.ignoreSnapshot={schemaVersion:1,entries:[]};fixture.ignoreListeners=new Set();
            fixture.wiki.contributionIgnores=async()=>structuredClone(fixture.ignoreSnapshot);fixture.wiki.onContributionIgnoresChanged=callback=>{fixture.ignoreListeners.add(callback);return()=>fixture.ignoreListeners.delete(callback);};
            fixture.wiki.ignoreContributionEntity=async target=>{fixture.ignoreSnapshot={schemaVersion:1,entries:[{id:'synthetic-native-ignore',...target,basis:'exact',canonicalTitle:null,createdAt:'2026-10-25T12:00:00.000Z'}]};for(const listener of fixture.ignoreListeners)listener(fixture.ignoreSnapshot);return fixture.ignoreSnapshot;};
            fixture.wiki.restoreContributionEntity=async()=>{fixture.ignoreSnapshot={schemaVersion:1,entries:[]};for(const listener of fixture.ignoreListeners)listener(fixture.ignoreSnapshot);return fixture.ignoreSnapshot;};fixture.mount();fixture.workspace.openContribution(npc.id);return{npc:npc.id,item:item.id};
        });
        const positions=await execute(()=>Array.from(document.querySelectorAll('.contribution-row-controls'),node=>{
            const dismiss=node.querySelector('[data-dismiss-discovery]').getBoundingClientRect();
            const ignore=node.querySelector('[data-ignore-forever]')?.getBoundingClientRect();
            const card=node.closest('article').getBoundingClientRect();
            return {right:card.right-dismiss.right,hasIgnore:Boolean(ignore),safe:!ignore||ignore.right<dismiss.left,width:dismiss.width};
        }));
        assert(positions.some(x=>x.hasIgnore)&&positions.some(x=>!x.hasIgnore),'Queue must contain both button layouts');
        assert(positions.every(x=>x.safe&&x.width>0&&Math.abs(x.right-positions[0].right)<0.5),'Dismiss stays at the right edge with Ignore on its left');
        await execute(ids=>document.querySelector(`[data-dismiss-discovery="${ids.item}"]`).click(),controlIds);
        assert.equal(await execute(ids=>Boolean(document.querySelector(`[data-candidate-id="${ids.item}"]`)),controlIds),false);assert.equal(await execute(()=>document.querySelector('[data-candidate-form] [name="name"]').value),'Synthetic ignored keeper');
        await shot('discovery-queue-controls','[data-contribution-list]');
        await execute(ids=>document.querySelector(`[data-ignore-forever="${ids.npc}"]`).click(),controlIds);await wait(()=>execute(ids=>!document.querySelector(`[data-candidate-id="${ids.npc}"]`),controlIds),'forever ignore hides NPC');
        await execute(()=>document.querySelector('[data-contribution-tab="history"]').click());await wait(()=>execute(()=>Boolean(document.querySelector('[data-ignore-restore]'))),'History ignore manager');await shot('contribution-history-ignores','[data-ignore-list]');
        await execute(()=>document.querySelector('[data-ignore-restore]').click());await wait(()=>execute(ids=>Boolean(document.querySelector(`[data-candidate-id="${ids.npc}"]`)),controlIds),'History Restore reveals retained NPC');
        assert.deepEqual(errors,[]);await execute(()=>fixture.workspace.dispose());console.log('Native zone creation: optional raid section, fixed Dismiss position, shared blueprint previews, normal/raid isolation, optional placeholders, comma-safe titles, saved/reopened drafts, hidden raid retention and large-text layout passed.');
    }finally{window.destroy();await new Promise(done=>server.close(done));app.quit();}
}
try{const blueprintSource=await readFile(join(root,'tests/fixtures/zone-page-blueprint.wiki'),'utf8'),entry=join(temporary,'main.cjs');await writeFile(entry,`(${run.toString()})(${JSON.stringify({root,temporary,screenshots,blueprintSource})}).catch(error=>{console.error(error.stack);require('electron').app.exit(1);});`);const electron=createRequire(import.meta.url)('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const code=await new Promise((done,reject)=>{const child=spawn(electron,[entry],{env,stdio:'inherit',windowsHide:true});child.once('error',reject);child.once('exit',done);});assert.equal(code,0);}
finally{assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
