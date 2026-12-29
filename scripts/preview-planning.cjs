// Start Electron directly with this file. Use only fabricated player records,
// a read-only public catalog and a fresh profile below the ignored local folder.
'use strict';
const {app,BrowserWindow,session}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {gunzipSync}=require('node:zlib');
const root=path.resolve(__dirname,'..'),check=process.argv.includes('--check');
// Windows can close the launching shell's pipes before a preview writes
// its readiness message. Never let this open a modal Electron error box.
// This applies only to the preview's output streams, never to app errors.
for(const stream of [process.stdout,process.stderr]){
    stream.on('error',error=>{
        if(error.code!=='EPIPE')throw error;
        if(check)app.exit(1);
    });
}
const preview=path.join(root,'.local','ux-preview');
fs.mkdirSync(preview,{recursive:true});
const dir=fs.mkdtempSync(path.join(preview,'run-')),profile=path.join(dir,'profile');
const game=path.join(dir,'synthetic'),log=path.join(game,'Logs','eqlog_Rowan_Preview.txt');
for(const folder of [path.join(profile,'data'),path.join(game,'Logs'),path.join(game,'Maps')])fs.mkdirSync(folder,{recursive:true});
app.setVersion(require('../package.json').version+'-preview');
app.setPath('userData',profile);
app.setPath('sessionData',profile);
const json=(name,obj)=>fs.writeFileSync(path.join(profile,name),JSON.stringify(obj));
json('eye-of-zomm-config.json',{eqRootPath:game,logPath:log,logSelection:'manual',minimizeToTray:false});
const name='Rowan',server='Preview',zone='Old Sebilis';
const file=path.join(preview,'kunark.json.gz');
const pack=JSON.parse(new TextDecoder().decode(fs.existsSync(file)?gunzipSync(fs.readFileSync(file)):fs.readFileSync(path.join(root,'app/data/eye-of-zomm-pack.bootstrap.json'))));
const monster='Vault Keeper',now=Date.now();
const stats=(name,stats,slot,extra={})=>({name,wikiTitle:name,era:'Kunark',classes:['WAR','CLR','SHM'],slots:[slot],stats,
    contributionCard:{complete:true},displayLines:['Slot: '+slot,...Object.entries(stats).map(([k,v])=>k+': '+v),'Class: WAR CLR SHM'],
    dropSources:[{name:monster,zone,instanceType:'normal',raidInstance:false}],...extra});
const iconId=pack.items.find(i=>i.slots?.includes('FINGER')&&i.iconId)?.iconId;
const items=[stats('Ashen Band',{AC:4,HP:30},'FINGER',{iconId}),
    stats('Moonstone Signet',{HP:45,AC:8},'FINGER',{iconId}),
    stats('Band of the Last Sentinel of the Sunken Vaults',{HP:35,AC:5},'FINGER',{iconId})];
items[1].dropSources.push({name:monster,zone,instanceType:'raid',raidInstance:true});
if(check)items.push(stats('Trade Ring',{AC:4,HP:4},'FINGER',{iconId}));
const worn=[['Copper Loop','finger1',{HP:10,AC:6}],['Jade Loop','finger2',{HP:14,AC:7}],['Weathered Blade','primary',{DMG:4,DELAY:60}],['Wicker Guard','secondary',{AC:5}]];
const equipment={},candidates=[];
for(const [name,slot,values] of worn){
    const id='demo-'+slot,kind=slot.startsWith('finger')?'FINGER':slot.toUpperCase();
    const catalog=stats(name,values,kind,{dropSources:[]});items.push(catalog);
    candidates.push({id,name,wikiTitle:name,catalogIdentity:{name,wikiTitle:name,match:'exact'},slots:[kind],tier:0,baseStats:values,baseStatsComplete:true,
        observedStats:values,observedStatsComplete:true,augmentStatus:'none'});
    equipment[slot]=id;
}
for(const [i,[name,count,group,location]] of [['Bone Chips',2,'bank','Bank1-Slot2'],['Ashen Band',1,'bank','Bank1-Slot3'],['Mote of Potential',3,'inventory','General1-Slot2']].entries()){
    const id='stock-'+i;
    candidates.push({id,name,wikiTitle:name,catalogIdentity:{name,wikiTitle:name,match:'exact'},tier:0,augmentStatus:'none',
        inventoryOrigin:{key:id,group,location,baseName:name,name,itemId:90000+i,count,tier:0,importedAt:now}});
}
const metadata={name,server,classes:['WAR','CLR','SHM'],race:'Human',level:60,aaCount:3};
const model=JSON.stringify({schemaVersion:1,metadata,candidates,equipment,updatedAt:now,sequence:7,
    inventoryExport:{schemaVersion:1,rowCount:26,importedAt:now,equipmentSlotCount:23,emptyEquipmentCount:19,inventoryCount:3}});
const roster={schemaVersion:1,activeId:'preview',draft:{model:null,walkthrough:null},profiles:[{id:'preview',name,server,model,walkthrough:null}]};
json('eye-of-zomm-character-storage.json',{schemaVersion:1,values:{'eql-eye-of-zomm-character-profiles-v1':JSON.stringify(roster)}});
json('eye-of-zomm-preferences.json',{schemaVersion:1,values:{'eql-eye-of-zomm-prefs-v1':JSON.stringify({lastView:'items',era:'Kunark',routingEnabled:true,intelMyClassOnly:false})}});
pack.meta.version='local-planning-preview';pack.meta.sample=true;
pack.items.unshift(...items);
for(const raidInstance of [false,true])pack.npcs.unshift({name:monster,wikiTitle:monster,zone,avgLevel:55,era:'Kunark',raidInstance,instanceType:raidInstance?'raid':'normal',...raidInstance?{}:{loc:[210,180,0]}});
const bones=pack.items.find(i=>i.name==='Bone Chips');
if(bones)bones.dropSources.unshift({name:monster,zone,instanceType:'raid',raidInstance:true});
pack.observedDrops||={};pack.observedDrops[monster]=[{zone,instance:'normal',difficulty:'Group',items:[{item:'Ashen Band',reports:37}]}];
json('data/eye-of-zomm-pack.json',pack);
fs.writeFileSync(path.join(game,'Maps','sebilis.txt'),'L -400,-400,0,400,400,0,150,160,180\n');
fs.writeFileSync(log,'[Thu Oct 22 01:00:00 2026] Synthetic local preview.\n');
const append=line=>fs.appendFileSync(log,'['+new Date().toString().replace(/ GMT.*$/,'')+'] '+line+'\n');
global.fetch=async()=>{throw Error('Offline local preview');};
app.whenReady().then(()=>session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,done)=>{
    done({cancel:!['localhost','127.0.0.1'].includes(new URL(details.url).hostname)});
}));
if(check){BrowserWindow.prototype.show=()=>{};BrowserWindow.prototype.showInactive=()=>{};}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const errors=[];
app.on('web-contents-created',(_,wc)=>wc.on('console-message',(_event,details)=>{
    if(details.level==='error'&&/TypeError|ReferenceError|SyntaxError|Uncaught/.test(details.message))errors.push(details.message.slice(0,280));
}));
let owner;
const run=(fn,...args)=>owner.webContents.executeJavaScript('('+fn.toString()+')(...'+JSON.stringify(args)+')');
async function wait(callback,label){
    const end=Date.now()+24000;
    while(Date.now()<end){if(await callback())return;if(errors.length)throw Error(errors.join('\n'));await sleep(95);}
    throw Error('Timed out waiting for '+label);
}
async function shot(tag){
    owner.webContents.invalidate();
    await owner.capturePage(undefined,{stayHidden:true,stayAwake:true});
    await sleep(350);
    owner.webContents.invalidate();
    await owner.capturePage(undefined,{stayHidden:true,stayAwake:true});
    await sleep(150);
    const image=await owner.capturePage(undefined,{stayHidden:true,stayAwake:true});
    fs.writeFileSync(path.join(preview,tag+'.png'),image.resize({width:1160}).toPNG());
}
async function inspect(){
    await wait(()=>owner=BrowserWindow.getAllWindows().find(w=>/^http:\/\/127\.0\.0\.1:\d+\/$/.test(w.webContents.getURL())),'main');
    owner.setSize(1310,880);
    await wait(()=>run(()=>document.querySelector('#bridge-status')?.textContent==='Live log'),'log cursor');
    append('[60 WAR/CLR/SHM] Rowan (Human) ZONE: Old Sebilis (sebilis)');
    append('You have entered Old Sebilis.');
    append('Your Location is 80.00, 125.00, 0.00');
    append('Vault Keeper hits YOU for 78 points of damage.');
    append('You hit Vault Keeper for 32 points of damage.');
    append('Vault Keeper hits YOU for 144 points of damage.');
    append('You have been slain by Vault Keeper!');
    const click=selector=>run(s=>document.querySelector(s)?.click(),selector);
    await click('[data-view="items"]');
    await wait(()=>run(()=>document.querySelector('#item-current-zone').checked&&document.querySelector('#item-context').textContent.includes('Sebilis')),'Old Sebilis');
    await run(()=>{document.title='Eye of Zomm · Local preview · Rowan';
        const h=document.querySelector('[data-view-panel="items"] .eyebrow');
        if(h)h.textContent='LOCAL PREVIEW · ROWAN';});
    await wait(()=>run(()=>document.querySelector('[data-key="ashen band"] .plan-loss'))?.then(Boolean),'equipment comparison');
    if(process.argv.includes('--upgrades')){
        await click('#item-browser [data-upgrade-open]');
        await wait(()=>run(()=>Boolean(document.querySelector('.up-row'))),'upgrade suggestions');
        await shot('upgrades');
        if(!check){owner.show();owner.focus();console.log('EOZ_PREVIEW_READY '+dir);return;}
        const query=term=>run(term=>{
            const field=document.querySelector('[data-up-search]');
            field.value=term;field.dispatchEvent(new Event('input',{bubbles:true}));
        },term);
        const measure=()=>run(()=>[...document.querySelectorAll('#upgrade-suggestions,.up-row,.up-tools,.up-profile,.up-detail')].every(n=>n.scrollWidth-n.clientWidth<3));
        await query('Moonstone Signet');
        await click('.up-row summary');
        await wait(()=>run(()=>Boolean(document.querySelector('.up-sources'))),'comparison detail');
        const details=await run(()=>document.querySelector('.up-row').innerText);
        assert.match(details,/Copper Loop/);assert.match(details,/Vault Keeper/);assert.match(details,/Raid/);
        assert(await measure());
        await shot('upgrade-detail');
        await click('.up-row .plan-star');
        await wait(()=>run(()=>document.querySelector('.up-row .plan-star').getAttribute('aria-pressed')==='true'),'save an upgrade');
        await query('Vault Keeper');
        await click('[data-up-owned]');
        assert(await run(()=>document.querySelector('.up-results').innerText.includes('Ashen Band')));
        await click('[data-up-owned]');await query('');
        await click('[data-up-page="next"]');
        await wait(()=>run(()=>document.querySelector('.up-count').textContent.startsWith('31')),'next suggestions');
        owner.setSize(816,740);await sleep(300);
        await run(()=>document.documentElement.style.setProperty('--ui-font-scale','1.35'));
        await shot('upgrade-narrow');assert(await measure());
        await click('.up-help summary');assert(await measure());
        await click('[data-up-back]');
        await wait(()=>run(()=>!document.querySelector('#item-browser').hidden),'back to item browser');
        await click('[data-view="character"]');await click('#character-workspace [data-upgrade-open]');
        await wait(()=>run(()=>Boolean(document.querySelector('.up-row'))),'character shortcut');
        assert.deepEqual(errors,[]);
        console.log('Upgrade suggestions desktop checks passed');app.quit();return;
    }
    const startTour=async()=>{
        await click('[data-view="overview"]');
        await click('#start-player-tour');
        await wait(()=>run(()=>document.querySelector('#player-tour').dataset.step==='overview'),'opening tour page');
    };
    const tour=process.argv.includes('--tour');
    if(tour||(!check&&process.argv.includes('--playtest'))){
        if(tour)await startTour();
        // A test owns its lifetime. It never waits for a console reader
        // to notice a message and close a hidden interactive preview.
        if(check){
            await click('[data-tour-skip-section]');
            await click('[data-tour-skip-section]');
            await click('[data-tour-forward]');
            assert.deepEqual(await run(()=>({
                step:document.querySelector('#player-tour').dataset.step,
                label:document.querySelector('[data-tour-choice-label]').innerText,
                hidden:document.querySelector('.player-tour-choice').hidden,
                checked:document.querySelector('[data-tour-disable]').checked,
                viewer:document.querySelector('#zone-viewer').hasAttribute('src')
            })),{step:'route',label:'Disable Live Map when I select Next Page',hidden:false,checked:false,viewer:false});
            assert.deepEqual(errors,[]);
            console.log('EOZ_TOUR_PREVIEW_OK');
            app.quit();return;
        }
        owner.setTitle('Eye of Zomm · Local preview · Rowan');
        owner.show();owner.focus();console.log('EOZ_PREVIEW_READY '+dir);return;
    }
    await run(()=>{const search=document.querySelector('#item-search');search.value='Vault Keeper';search.dispatchEvent(new Event('input'));});
    await click('#item-current-zone');
    await shot('items');
    await click('[data-key="ashen band"] h3');
    await run(()=>document.querySelector('[data-key="ashen band"]').scrollIntoView({block:'nearest'}));
    await shot('compare');
    if(!check){
        owner.setTitle('Eye of Zomm · Local preview · Rowan');
        owner.show();owner.focus();console.log('EOZ_PREVIEW_READY '+dir);return;
    }
    const result=await run(()=>{
        const row=document.querySelector('[data-key="ashen band"]');
        return {delta:row.querySelector('.plan-changes').textContent,details:row.querySelector('.plan-detail').textContent.slice(0,850),
            rows:document.querySelectorAll('.plan-item').length,panels:row.querySelectorAll('table').length,wide:row.scrollWidth-row.clientWidth};
    });
    console.log(JSON.stringify(result));
    assert.equal(result.panels,2);assert.match(result.details,/Bank1-Slot3/);assert.match(result.details,/37 reports/);assert(result.wide<2);
    await click('[data-key="moonstone signet"] [data-plan="details"]');
    assert.deepEqual(await run(()=>[...document.querySelectorAll('[data-key="moonstone signet"] [data-plan="route"]')].map(el=>el.dataset.raid)),
        ['false'],'Only the known normal spawn can be routed to');
    assert.match(await run(()=>document.querySelector('[data-key="moonstone signet"] .plan-detail').innerText),/Raid/);
    await click('[data-key="moonstone signet"] h3');
    await run(()=>{const slot=document.querySelector('#item-slot');slot.value='HEAD';slot.dispatchEvent(new Event('change'));});
    assert.equal(await run(()=>document.querySelector('.item-empty-state button')?.textContent),'Show all slots');
    await click('.item-empty-state button');
    assert.equal(await run(()=>document.querySelector('#item-search').value),'Vault Keeper');
    assert.equal(await run(()=>document.querySelector('[data-key="ashen band"] h3').getAttribute('aria-expanded')),'true');
    await click('[data-key="ashen band"] .plan-star');
    await wait(()=>run(()=>document.querySelector('[data-key="ashen band"] .plan-star').getAttribute('aria-pressed')==='true'),'saved');
    await click('[data-plan="saved"]');assert.equal(await run(()=>document.querySelectorAll('.plan-item').length),1);
    await click('[data-plan="saved"]');
    await run(()=>window.eyeOfZommOverlays.control('show','intel'));
    const intel=()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('overlay.html?panel=intel'));
    const panel=fn=>intel()?.webContents.executeJavaScript('('+fn.toString()+')()');
    await wait(()=>panel(()=>Boolean(document.querySelector('#intel-body'))),'native intel');
    await panel(()=>{const search=document.querySelector('#intel-search');search.value='Vault Keeper';search.dispatchEvent(new Event('input'));});
    const findStar=()=>panel(()=>Boolean(document.querySelector('[data-value="Ashen Band"][aria-pressed="true"]')));
    await wait(findStar,'saved drop in Zone & loot');
    await panel(()=>window.eyeOfZommOverlay.action('lock',false));
    await panel(()=>window.eyeOfZommOverlay.action('pass-through',false));
    await panel(()=>window.eyeOfZommOverlay.action('resize',{width:260,height:640,edge:'se'}));
    await panel(()=>window.eyeOfZommOverlay.action('font-scale',1.4));
    await panel(()=>document.querySelector('[data-intel-section="normal"] .show-more-drops').click());
    await wait(()=>panel(()=>Boolean(document.querySelector('[data-value="Trade Ring"]'))),'expanded drops');
    await sleep(500);
    const stats=await panel(()=>{
        const card=document.querySelector('[data-value="Ashen Band"]').closest('.item-card');
        card.scrollIntoView({block:'center'});
        return {content:card.innerText,window:window.innerWidth,width:card.offsetWidth,
            overflow:Math.max(...[...document.querySelectorAll('.item-card,.intel-filter-row,#intel-body')].map(el=>el.scrollWidth-el.clientWidth))};
    });
    console.log('Intel with enlarged text',JSON.stringify(stats));
    assert.match(stats.content,/20 HP/);assert.match(stats.content,/−2 AC/);assert(stats.overflow<2);
    intel().webContents.invalidate();await intel().capturePage(undefined,{stayHidden:true,stayAwake:true});await sleep(200);
    fs.writeFileSync(path.join(preview,'overlay.png'),(await intel().capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
    await panel(()=>document.querySelector('[data-value="Ashen Band"]').click());
    await wait(()=>run(()=>document.querySelector('[data-key="ashen band"] .plan-star')?.getAttribute('aria-pressed')==='false'),'remove star from native overlay');
    await wait(()=>panel(()=>document.querySelector('[data-value="Ashen Band"]')?.getAttribute('aria-pressed')==='false'),'updated overlay');
    assert.equal(await panel(()=>document.querySelector('[data-intel-section="normal"] .show-more-drops')?.getAttribute('aria-expanded')),'true');
    await run(()=>window.eyeOfZommOverlays.control('hide','intel'));
    await click('[data-key="ashen band"] [data-plan="keep"]');
    await wait(()=>run(()=>document.querySelector('[data-key="ashen band"] [data-plan="keep"]')?.textContent==='Kept'),'keep');
    await click('[data-key="ashen band"] [data-plan="lock"]');
    await wait(()=>run(()=>document.querySelector('[data-key="ashen band"] [data-plan="lock"][aria-pressed="true"]')!==null),'lock');
    await click('[data-key="ashen band"] [data-plan="lock"][aria-pressed="true"]');
    await run(()=>{const t=document.querySelector('#item-tier');t.value='5';t.dispatchEvent(new Event('input'));});
    await click('.plan-budget summary');
    await shot('budget');
    assert.match(await run(()=>document.querySelector('.plan-budget')?.innerText),/Mote of Potential/);
    await run(()=>{const t=document.querySelector('#item-tier');t.value='0';t.dispatchEvent(new Event('input'));});
    await click('[data-view="character"]');
    await wait(()=>run(()=>document.querySelector('[data-gear-set]')!==null),'save set form');
    await run(()=>{const form=document.querySelector('[data-gear-set]');form.elements.label.value='Raid';form.requestSubmit();});
    await wait(()=>run(()=>document.querySelector('[data-plan="delete-set"]')?.dataset.value==='Raid'),'saved set');
    await click('[data-view="items"]');
    await run(()=>{const input=document.querySelector('#item-search');input.value='Bone Chips';input.dispatchEvent(new Event('input'));});
    await click('[data-key="bone chips"] h3');
    await click('[data-key="bone chips"] [data-plan="goal"]');
    await wait(()=>run(()=>document.querySelector('[data-key="bone chips"] .plan-uses')?.textContent.includes('2 of 4')),'quest counts');
    append("A merchant told you, 'I'll give you 2 gold per Bone Chips'");
    await wait(()=>run(()=>document.querySelector('[data-key="bone chips"] .plan-prices')?.textContent.includes('Vendor')),'vendor price');
    await click('[data-key="bone chips"] .plan-prices summary');
    await run(()=>{const form=document.querySelector('[data-key="bone chips"] [data-price]');form.elements.price.value='44';form.requestSubmit();});
    await wait(()=>run(()=>document.querySelector('[data-key="bone chips"] .plan-prices')?.innerText.includes('44 pp')),'save manual price');
    assert.equal(await run(()=>document.querySelector('[data-key="bone chips"] .source-more')?.open),false);
    await shot('quest');
    await click('[data-view="combat"]');
    await wait(()=>run(()=>document.querySelector('#death-recap summary')?.textContent.includes('Vault Keeper')),'recap');
    await click('#death-recap summary');await shot('combat');
    await click('[data-view="npcs"]');await click('.camp-board > summary');
    assert.deepEqual(await run(()=>[...document.querySelectorAll('.npc-card .path-npc[data-npc="Vault Keeper"]')].map(el=>el.dataset.raid)),['false']);
    assert(await run(()=>document.querySelector('.camp-board')?.textContent.includes('Vault Keeper')));
    await run(()=>{const row=[...document.querySelectorAll('[data-boss]')].find(el=>el.dataset.boss.includes('vault keeper'));row.open=true;row.querySelector('input[name=note]').value='Meet by entrance';row.querySelector('form').requestSubmit();});
    await shot('raid');
    await click('[data-view="map"]');await click('#travel-plan summary');
    await run(()=>{const field=document.querySelector('#travel-tools input');field.value='Emerald Jungle';field.dispatchEvent(new Event('input'));});
    assert.match(await run(()=>document.querySelector('#travel-plan summary').textContent),/Trakanon/);
    await shot('travel');
    await click('[data-view="overview"]');
    assert.match(await run(()=>document.querySelector('#recent-events').innerText),/Vault Keeper → (Rowan|You)/);
    const tourStep=()=>run(()=>document.querySelector('#player-tour').dataset.step);
    await startTour();
    assert.deepEqual(await run(()=>[...document.querySelectorAll('#player-tour button')].map(el=>el.textContent)),
        ['Next Page','Skip Section','Skip tutorial']);
    assert.equal(await tourStep(),'overview');
    await click('[data-tour-skip-section]');
    assert.equal(await tourStep(),'nearby');
    await shot('tour');
    await click('[data-tour-skip]');
    assert(await run(()=>document.querySelector('#player-tour').hidden && document.activeElement.id==='start-player-tour'));
    await click('[data-view="settings"]');
    const itinerary=['overview','setup','nearby','sources','location','route','items','tier','profile','inventory',
        'loot','rates','encounters','recap','triggers','timers','panels','overlays','permission','check','queue','review',
        'reports','visits','search','settings'];
    const before=await run(()=>window.eyeOfZommFeatures.getState());
    for(const [width,height,size] of [[1310,880,13],[1024,700,20]]){
        owner.setSize(width,height);
        await run(size=>{
            const slider=document.querySelector('#settings-font-size');
            slider.value=String(size);
            slider.dispatchEvent(new Event('input',{bubbles:true}));
        },size);
        await wait(()=>run(size=>Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-font-scale'))-size/13)<.01,size),'tour font size');
        await click('#replay-player-tour');
        for(const id of itinerary){
            assert.equal(await tourStep(),id);
            const issue=await run(async()=>{
                const guide=document.querySelector('#player-tour'),target=document.querySelector('[data-tour-target]');
                const example=document.querySelector('#player-tour-example');
                if(!example.hidden)await example.querySelector('img').decode();
                const visible=el=>{
                    const r=el.getBoundingClientRect();
                    return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;
                };
                if(guide.scrollWidth>guide.clientWidth+1 || guide.scrollHeight>guide.clientHeight+1)return 'guide overflow';
                for(const button of guide.querySelectorAll('button'))if(!visible(button))return button.textContent;
                if(!guide.querySelector('label').hidden&&!visible(guide.querySelector('input')))return 'opt-out';
                const r=target?.getBoundingClientRect();
                if(!r?.height||!r.width||r.top>=innerHeight||r.bottom<=0||r.left>=innerWidth)return 'highlight outside window';
                if(target.closest('main')&&r.top<guide.getBoundingClientRect().bottom-1)return 'highlight behind guide';
                if(document.querySelector('#zone-viewer').hasAttribute('src'))return 'map started';
                return '';
            });
            if(issue)throw Error('Tour '+id+' at '+width+' × '+height+' ('+size+'px): '+issue);
            if(['location','route','check'].includes(id))await shot('tour-'+id+'-'+width);
            await click('[data-tour-forward]');
        }
        assert(await run(()=>document.querySelector('#player-tour').hidden && !document.querySelector('[data-tour-target]')));
        assert.deepEqual(await run(()=>window.eyeOfZommFeatures.getState()),before);
    }
    assert.deepEqual(errors,[]);
    app.once('will-quit',()=>console.log('EOZ_PREVIEW_CHECK_OK'));
    app.quit();
}
app.once('browser-window-created',()=>void inspect().catch(async err=>{
    if(owner){try{await shot('failure');console.log(await run(()=>[document.querySelector('#item-context')?.textContent,document.querySelector('#item-plans')?.textContent,document.querySelector('.plan-item')?.innerText.slice(0,120),document.querySelector('#toast-region')?.textContent.slice(0,260)]));}catch{}}
    console.error(err.stack,errors);app.exit(1);
}));
require('../desktop/main.cjs');
