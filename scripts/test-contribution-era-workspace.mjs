// Production Contribute DOM + page builder in sandboxed Electron. Services,
// accounts, blueprints and private drafts are synthetic; publication is denied.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),temporary=await mkdtemp(join(tmpdir(),'eoz-contribution-era-'));
const argument=process.argv.indexOf('--screenshots'),screenshots=argument<0?null:resolve(process.argv[argument+1]);
async function run({root,temporary,screenshots}){
    const {app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
    app.setPath('userData',path.join(temporary,'profile'));app.disableHardwareAcceleration();await app.whenReady();
    const html='<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/app/styles.css"><link rel="stylesheet" href="/app/capture-workspace.css"><section class="view is-active"><div id="contribution-workspace"></div></section><div id="character-workspace" hidden></div><div id="capture-settings" hidden></div>';
    const server=http.createServer(async(req,res)=>{try{
        const pathname=new URL(req.url,'http://fixture').pathname;
        if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
        if(!/^\/app\/[a-zA-Z0-9_./-]+\.(?:js|css|json|png|woff2)$/.test(pathname)){res.writeHead(404).end();return;}
        const target=path.resolve(root,'.'+pathname);if(!target.startsWith(path.join(root,'app')+path.sep)){res.writeHead(403).end();return;}
        res.setHeader('Content-Type',pathname.endsWith('.js')?'text/javascript':pathname.endsWith('.css')?'text/css':pathname.endsWith('.png')?'image/png':pathname.endsWith('.woff2')?'font/woff2':'application/json');res.end(await fs.readFile(target));
    }catch{res.writeHead(404).end();}});
    await new Promise(done=>server.listen(0,'127.0.0.1',done));const origin=`http://127.0.0.1:${server.address().port}`,errors=[];
    const window=new BrowserWindow({show:false,useContentSize:true,width:1200,height:850,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}});
    window.webContents.on('console-message',detail=>{if(detail.level==='error')errors.push(detail.message);});
    window.webContents.session.webRequest.onBeforeRequest((details,done)=>done({cancel:!details.url.startsWith(origin+'/')&&!details.url.startsWith('data:')}));
    const execute=async(fn,...args)=>{const result=await window.webContents.executeJavaScript(`(async()=>{try{return{ok:true,value:await (${fn.toString()})(...${JSON.stringify(args)})};}catch(error){return{ok:false,error:String(error?.stack||error)}}})()`);if(!result.ok)throw Error(result.error);return result.value;};
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    const until=async(fn,label)=>{const deadline=Date.now()+12000;while(Date.now()<deadline){if(await fn())return;await wait(30);}throw Error('Timed out: '+label);};
    const watchdog=setTimeout(()=>app.exit(2),25000);
    try{
        await window.loadURL(origin+'/');
        await execute(async()=>{
            const {CONTRIBUTION_ERA_CUTOVER_AT}=await import('/app/contribution-era.js'),{createContributionQueue}=await import('/app/contribution-queue.js'),{mountCaptureWorkspace}=await import('/app/capture-workspace.js'),{buildContributionDraft,patchContributionPrimary}=await import('/app/contribution-model.js');
            const cutoff=Date.parse(CONTRIBUTION_ERA_CUTOVER_AT),now=cutoff+1000;Date.now=()=>now;
            const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
            const pack={meta:{schemaVersion:3,version:'synthetic-classic-catalog',sample:false,wikiEntitiesComplete:true,currentEra:'Classic'},items:[],npcs:[{name:'Existing Synthetic Warden',wikiTitle:'Existing Synthetic Warden'}],zones:[{name:'Synthetic Launch Vale'}],wikiEntities:{items:[],npcs:['Existing Synthetic Warden'],titles:['Existing Synthetic Warden','Synthetic Launch Vale']}};
            const queue=createContributionQueue({storage,getPack:()=>pack,now:()=>now,autoReconcile:false});
            const earlier=queue.add({kind:'npc',name:'Synthetic Earlier Warden',zone:'Synthetic Launch Vale',era:'Classic Era',createdAt:new Date(cutoff-86400000).toISOString(),fields:{level:52,notable:false,location:'10, 20, 30'}},true);
            const existing=queue.add({kind:'npc',name:'Existing Synthetic Warden',title:'Existing Synthetic Warden',zone:'Synthetic Launch Vale',era:'Classic Era',fields:{level:53,notable:false,location:'10, 20, 30'}},true);
            queue.update(existing.id,{intent:'update',fields:{level:{value:53,confirmed:true,edited:true},notable:{value:false,confirmed:true},location:{value:'10, 20, 30',confirmed:true}}});
            const blueprints={revision:17,eras:['Classic Era'],entries:{npc:{text:'{{Classic Era}}\n{{Namedmobpage\n|name=?\n|level=?\n}}'}}};
            const classic='{{Classic Era}}\n{{Namedmobpage\n|name=Existing Synthetic Warden\n|zone=[[Synthetic Launch Vale]]\n|level=40\n|known_loot=?\n}}';
            const calls={prepare:[],submit:0,blueprints:0,warnings:[]},wiki={
                status:async()=>({authenticated:true,canEdit:true,canUpload:false,user:{id:17,name:'Synthetic Reviewer'}}),onStatus:()=>()=>{},
                blueprints:async()=>{calls.blueprints++;return blueprints;},matches:async()=>({matches:[],redirects:[],complete:true}),
                preparePlan:async input=>{const candidate=input.candidate,draft=candidate.intent==='update'?patchContributionPrimary(classic,candidate):buildContributionDraft(candidate,blueprints,{publicationAt:now});
                    const plan={id:'synthetic-era-plan-'+(calls.prepare.length+1),reviewDigest:'synthetic-reviewed-digest',status:'prepared',blueprintRevision:17,expectedUser:{id:17,name:'Synthetic Reviewer'},warnings:draft.warnings||[],blockers:draft.blockers||[],matches:{matches:[],redirects:[],checkedAt:new Date(now).toISOString()},pages:[{id:'page-0',title:candidate.title,operation:candidate.intent==='update'?'replace-reviewed':'create',status:'pending',beforeText:candidate.intent==='update'?classic:'',afterText:draft.text}]};calls.prepare.push({candidate:structuredClone(candidate),plan});return plan;},
                submitPlan:async()=>{calls.submit++;throw Error('No wiki publication is allowed in this fixture');}
            };
            const capture={status:async()=>({readingEnabled:false,enabled:false,phase:'disabled'}),read:async()=>({records:[],lastSequence:0}),onStatus:()=>()=>{},onObservation:()=>()=>{}};
            const view=mountCaptureWorkspace({document,storage,characterStorage:storage,contributionStorage:storage,wiki,capture,share:null,inventory:null,achievements:null,characterRepository:null,getPack:()=>pack,getProfile:()=>({era:'Classic',classes:['WAR']}),notify:message=>calls.warnings.push(message)});
            window.fixture={values,storage,pack,earlier,existing,view,calls,now};view.refresh();
        });
        await until(()=>execute(()=>Boolean(document.querySelector('[data-candidate-form] input[name=era]'))),'Classic draft editor');
        assert.equal(await execute(()=>fixture.calls.blueprints),0,'Displaying the era field uses local data');
        const initial=await execute(()=>{const field=document.querySelector('[data-candidate-form] input[name=era]');return{value:field.value,readonly:field.readOnly,note:field.closest('label').querySelector('small').textContent,select:Boolean(document.querySelector('[data-candidate-form] select[name=era]')),catalogEra:fixture.pack.meta.currentEra,storedEra:JSON.parse(fixture.values.get('eql-eye-of-zomm-contributions-v1')).candidates.find(value=>value.id===fixture.earlier.id).era};});
        assert.deepEqual(initial,{value:'Kunark Era',readonly:true,note:'New EoZ pages use Kunark Era. Correct the era on the wiki after publication if needed.',select:false,catalogEra:'Classic',storedEra:'Classic Era'});
        await execute(()=>document.querySelector('[data-candidate-form]').requestSubmit());
        try{await until(()=>execute(()=>fixture.calls.prepare.length===1),'Earlier draft preview');}catch(error){console.error(await execute(()=>({warnings:fixture.calls.warnings,valid:document.querySelector('[data-candidate-form]').checkValidity(),invalid:[...document.querySelector('[data-candidate-form]').elements].filter(field=>!field.checkValidity()).map(field=>({name:field.name,value:field.value,message:field.validationMessage,html:field.outerHTML}))})));throw error;}
        assert.match(await execute(()=>fixture.calls.prepare[0].plan.pages[0].afterText),/^\{\{Kunark Era\}\}/);
        assert.equal(await execute(()=>fixture.calls.prepare[0].candidate.era),'Classic Era','Rendering the publication era does not retcon private earlier evidence');
        await execute(()=>{const form=document.querySelector('[data-add-contribution]');form.elements.kind.value='npc';form.elements.name.value='Synthetic Kunark Warden';form.requestSubmit();});
        await until(()=>execute(()=>document.querySelector('[data-candidate-form] input[name=name]')?.value==='Synthetic Kunark Warden'),'New manual draft');
        await execute(()=>{for(const [key,value]of [['notable','false'],['location','10, 20, 30']]){const field=document.querySelector(`[data-field-key=${key}] [data-field-value]`);if(field){field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));}}});
        assert.deepEqual(await execute(()=>{const field=document.querySelector('[data-candidate-form] input[name=era]');return{value:field.value,readonly:field.readOnly,note:field.closest('label').querySelector('small').textContent};}),{value:'Kunark Era',readonly:true,note:initial.note});
        if(screenshots){await fs.mkdir(screenshots,{recursive:true});await execute(()=>{document.activeElement?.blur();for(let node=document.querySelector('[data-candidate-form] input[name=era]');node;node=node.parentElement)node.scrollTop=0;document.querySelector('.contribution-sidebar').scrollTop=0;window.scrollTo(0,0);document.querySelector('[data-contribution-editor]').scrollIntoView({block:'start'});});window.showInactive();await execute(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));await wait(160);const rectangle=await execute(()=>{const editor=document.querySelector('[data-contribution-editor]').getBoundingClientRect(),note=document.querySelector('[data-candidate-form] input[name=era]').closest('label').getBoundingClientRect(),x=Math.max(0,Math.floor(editor.left)),y=Math.max(0,Math.floor(editor.top)),width=Math.min(innerWidth-x,Math.ceil(editor.width)),height=Math.min(600,innerHeight-y);if(note.top<y||note.bottom>y+height)throw Error('The release capture must include the readonly era and override note');return{x,y,width,height};});await fs.writeFile(path.join(screenshots,'kunark-submissions.png'),(await window.capturePage(rectangle)).toPNG());window.hide();}
        await execute(()=>document.querySelector('[data-candidate-form]').requestSubmit());await until(()=>execute(()=>fixture.calls.prepare.length===2),'New manual draft preview');
        assert.match(await execute(()=>fixture.calls.prepare[1].plan.pages[0].afterText),/^\{\{Kunark Era\}\}/);
        await execute(()=>fixture.view.openContribution(fixture.existing.id));
        await until(()=>execute(()=>document.querySelector('[data-candidate-form] input[name=title]')?.value==='Existing Synthetic Warden'),'Existing Classic draft');
        assert.deepEqual(await execute(()=>{const field=document.querySelector('[data-candidate-form] input[name=era]');return{value:field.value,type:field.type};}),{value:'Classic Era',type:'hidden'});
        await execute(()=>document.querySelector('[data-candidate-form]').requestSubmit());await until(()=>execute(()=>fixture.calls.prepare.length===3),'Existing Classic update preview');
        assert.match(await execute(()=>fixture.calls.prepare[2].plan.pages[0].afterText),/^\{\{Classic Era\}\}/);
        assert.equal(await execute(()=>fixture.calls.submit),0);assert.deepEqual(errors,[]);
        await execute(()=>fixture.view.dispose());
        console.log('Native Contribute era: actual readonly Kunark field and post-publication override note; earlier Classic draft, stale Classic-only blueprint and Classic browse profile cannot select Classic for a new page; existing Classic update preserved. Production builder with publication clock; synthetic services; zero wiki writes.');
    }finally{clearTimeout(watchdog);window.destroy();await new Promise(done=>server.close(done));app.quit();}
}
try{const entry=join(temporary,'main.cjs');await writeFile(entry,`(${run.toString()})(${JSON.stringify({root,temporary,screenshots})}).catch(error=>{console.error(error.stack);require('electron').app.exit(1)});`);const electron=createRequire(import.meta.url)('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const code=await new Promise((done,reject)=>{const child=spawn(electron,[entry],{env,stdio:'inherit',windowsHide:true});child.once('error',reject);child.once('exit',done);});assert.equal(code,0);}finally{assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
