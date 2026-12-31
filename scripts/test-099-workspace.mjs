// One focused real-Chromium component check. All identities, screenshots,
// wiki replies and storage are synthetic; no game/profile/network is touched.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),temporary=await mkdtemp(join(tmpdir(),'eoz-099-workspace-'));
const at=process.argv.indexOf('--screenshots'),screenshots=at<0?null:resolve(process.argv[at+1]);
async function run({root,temporary,screenshots}){
    const {app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
    app.setPath('userData',path.join(temporary,'profile'));app.disableHardwareAcceleration();await app.whenReady();
    const html='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/app/styles.css"><link rel="stylesheet" href="/app/capture-workspace.css"><style>html,body{height:auto;min-height:100%;overflow:auto}body{display:block;padding:20px;font-family:Arial,sans-serif}.fixture-heading{color:var(--gold2)}.fixture-heading small{color:var(--muted)}#capture-settings{display:none}#character-workspace{display:none}.contribution-layout{grid-template-columns:220px minmax(0,1fr)}</style></head><body><h1 class="fixture-heading">Eye of Zomm <small>Synthetic UI fixture</small></h1><section id="capture-settings"></section><section id="contribution-workspace"></section><section id="character-workspace"></section></body></html>';
    const server=http.createServer(async(req,res)=>{try{const name=new URL(req.url,'http://fixture').pathname;if(name==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}if(!/^\/app\/[a-zA-Z0-9_./-]+\.(?:js|css|png|json)$/.test(name)){res.writeHead(404).end();return;}const target=path.resolve(root,'.'+name);if(!target.startsWith(path.join(root,'app')+path.sep)){res.writeHead(403).end();return;}res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.png')?'image/png':'application/json');res.end(await fs.readFile(target));}catch{res.writeHead(404).end();}});
    await new Promise(done=>server.listen(0,'127.0.0.1',done));const origin=`http://127.0.0.1:${server.address().port}`,errors=[];
    const window=new BrowserWindow({show:false,frame:false,useContentSize:true,width:1280,height:1000,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}});
    window.webContents.on('render-process-gone',(_event,value)=>errors.push(value.reason));window.webContents.on('console-message',detail=>{if(detail.level==='error')errors.push(detail.message);});
    window.webContents.session.webRequest.onBeforeRequest((details,done)=>done({cancel:!details.url.startsWith(origin+'/')&&!details.url.startsWith('data:')}));
    const execute=async(fn,...args)=>{const result=await window.webContents.executeJavaScript(`(async()=>{try{return{ok:true,value:await (${fn.toString()})(...${JSON.stringify(args)})};}catch(error){return{ok:false,error:String(error?.stack||error).slice(0,12000)};}})()`);if(!result.ok)throw Error('099 renderer: '+result.error);return result.value;};
    const wait=async(fn,label)=>{const end=Date.now()+8000;while(Date.now()<end){if(await fn())return;await new Promise(done=>setTimeout(done,30));}throw Error('Timed out: '+label);};
    const resize=async(width,height)=>{window.setSize(width,height);await wait(async()=>{const size=window.getContentSize();return size[0]===width&&size[1]===height&&await execute((w,h)=>innerWidth===w&&innerHeight===h,width,height);},'native and renderer viewport '+width+'x'+height);await execute(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));};
    const click=selector=>execute(selector=>{const element=document.querySelector(selector);if(!element)throw Error('Missing '+selector);element.click();},selector);
    const shot=async(name,selector,{preserveHover=false}={})=>{if(!screenshots)return;await fs.mkdir(screenshots,{recursive:true});window.showInactive();if(!preserveHover)await execute(selector=>{document.activeElement?.blur();document.querySelector(selector)?.scrollIntoView({block:'start',behavior:'instant'});},selector);await new Promise(done=>setTimeout(done,180));await fs.writeFile(path.join(screenshots,name+'.png'),(await window.capturePage()).toPNG());window.hide();};
    try{
        await window.loadURL(origin+'/');
        await execute(async()=>{
            const {createContributionQueue}=await import('/app/contribution-queue.js'),{createCharacterModel}=await import('/app/character-model.js'),{createCharacterProfiles}=await import('/app/character-profiles.js'),{characterCatalogCard}=await import('/app/character-catalog.js'),{mountCaptureWorkspace}=await import('/app/capture-workspace.js');
            const map=new Map(),storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
            const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7ZkAAAAASUVORK5CYII=';
            const pack={meta:{schemaVersion:3,version:'synthetic-099',sample:false,wikiEntitiesComplete:true},zones:[{name:'Synthetic Vale',wikiTitle:'Synthetic Vale'}],npcs:[{name:'A synthetic lich',wikiTitle:'A Synthetic Lich',zone:'Synthetic Vale'},{name:'A Synthetic Lich',wikiTitle:'A Synthetic Lich',zone:'Other Vale'}],wikiEntities:{items:['Synthetic Thorn'],npcs:['A Synthetic Lich'],zones:['Synthetic Vale'],titles:['Synthetic Thorn','Synthetic Vale']},items:[{name:'Synthetic Thorn',wikiTitle:'Synthetic Thorn',slots:['PRIMARY','SECONDARY'],classes:['ROG'],dropSources:[],stats:{HP:50,STR:5,DMG:12,DELAY:19},displayLines:['MAGIC ITEM LORE ITEM NO DROP','Effect: Synthetic Rampage (Combat, Casting Time: Instant) at Level 45','Class: ROG','Race: ALL','Skill: Piercing Atk Delay: 19']}],icons:{42:pixel}};
            const countNpcs=['A Synthetic Lich','A synthetic guard','A synthetic scout','A synthetic sentinel','A synthetic watcher','A synthetic wanderer'];pack.meta.lootSourceCountsVersion=2;pack.lootSourceCounts={'Synthetic Thorn':{lootSourceCount:6,lootSourceCountComplete:false,lootSourceNpcs:countNpcs}};pack.wikiEntities.npcs.push(...countNpcs.filter(title=>!pack.wikiEntities.npcs.includes(title)));
            const queue=createContributionQueue({storage,getPack:()=>pack});const mob=queue.add({kind:'npc',name:'A synthetic keeper',zone:'Synthetic Vale',fields:{knownLoot:['Synthetic Thorn','Redlinked Gem'],location:'120, -30, 40',respawnTime:'3h'}},true);const item=queue.add({kind:'item',name:'Synthetic Missing Blade',zone:'Synthetic Vale',fields:{ac:18,hp:143,mana:104,endurance:104,resistCorruption:1,weight:32,effects:['Combat Effect: Synthetic Rampage (Req Level 45)'],slots:['PRIMARY'],classes:['WAR'],augmentSlots:5}},true);
            const source=queue.add({kind:'item',name:'Synthetic Thorn',zone:'Synthetic Vale',relations:[{type:'drop-source',name:'A synthetic lich',zone:'Synthetic Vale',item:'Synthetic Thorn',instance:'normal',evidence:'explicit-corpse'},{type:'drop-source',name:'A distant keeper',zone:'Other Vale',item:'Synthetic Thorn',instance:'normal',evidence:'explicit-corpse'}]},true);
            const profiles=createCharacterProfiles({storage}),model=createCharacterModel({storage:profiles.storage});model.setMetadata({name:'Synthetic Keeper',server:'Test Server',classes:['ROG'],level:50,race:'Human',aaCount:120});
            const added=model.intake({id:'synthetic-card-read',sessionId:'synthetic-session',source:'manual',at:Date.now(),item:characterCatalogCard(pack.items[0],{tier:0})});if(!added.ok)throw Error(added.error);model.assign(added.candidate.id,'primary');const second=model.duplicateCandidate(added.candidate.id);if(!second.ok)throw Error(second.error);model.assign(second.candidate.id,'secondary');model.setStatSnapshot('current',{confirmed:true,stats:{HP:4321,ATK_OFFENSE:379,ATK_ACCURACY:828},at:Date.now()});profiles.register(model.snapshot().metadata);
            window.fixture={pack,map,mobId:mob.id,itemId:item.id,prepareCalls:0,prepareRequests:[],attachmentCalls:0,notices:[],selectedIcons:[],sourceId:source.id};
            const wiki={status:async()=>({authenticated:true,user:{id:1,name:'Synthetic Editor'},canEdit:true}),blueprints:async()=>({revision:123,eras:['Classic Era','Kunark Era']}),onStatus:()=>()=>{},matches:async input=>({matches:input.kind==='item'?[{title:'Synthetic Thorn'},{title:'Synthetic_Thorn'},{title:'synthetic thorn'}]:[{title:'A Synthetic Lich'},{title:'A Synthetic Lich'},{title:'A synthetic lich'}]}),preparePlan:async input=>{fixture.prepareCalls++;fixture.prepareRequests.push(structuredClone(input));return{id:'synthetic-plan',reviewDigest:'synthetic-reviewed-digest',status:'prepared',expectedUser:{name:'Synthetic Editor'},blueprintRevision:123,matches:{matches:[],checkedAt:new Date().toISOString()},blockers:[],warnings:[],pages:[{id:'synthetic-page',title:input.candidate.title,operation:'create',status:'pending',beforeText:'',afterText:'Synthetic wiki preview'}]};},prepareAttachment:async()=>{fixture.attachmentCalls++;return{attachmentId:'synthetic-attachment',thumbnail:pixel,width:1,height:1,bytes:68};},discardAttachment:async()=>({ok:true}),iconCatalog:async()=>({algorithm:6,generation:'a'.repeat(24),total:1,page:0,pageSize:48,records:[{title:'File:Item_42.png',iconId:'42',aliases:[{title:'File:Item_42.png',iconId:'42'}],dataUrl:pixel}]}),iconMatch:async()=>({algorithm:6,generation:'a'.repeat(24),total:1,page:0,pageSize:48,records:[{title:'File:Item_42.png',iconId:'42',aliases:[{title:'File:Item_42.png',iconId:'42'}],dataUrl:pixel}]})};
            const originalPrepare=wiki.preparePlan;
            wiki.preparePlan=async input=>{const prepared=await originalPrepare(input);if(input.candidate.kind==='item'){const {buildContributionDraft}=await import('/app/contribution-model.js'),draft=buildContributionDraft(input.candidate,{entries:{item:{text:'{{Itempage|statsblock=}}'}}});prepared.pages[0].afterText=draft.text;prepared.blockers=draft.blockers;fixture.preparedStats=draft.text;}return prepared;};
            fixture.workspace=mountCaptureWorkspace({document,storage,characterStorage:storage,contributionStorage:storage,capture:null,wiki,share:null,inventory:null,getPack:()=>pack,notify:message=>fixture.notices.push(message)});fixture.workspace.refresh();
        });
        assert.equal(await execute(()=>document.querySelector('[data-prepare-contribution]').disabled),false,'A preview is available without an extra destination-approval checkbox');
        assert.equal(await execute(()=>document.querySelector('[data-matches-reviewed]')),null);
        assert.equal(await execute(()=>document.querySelectorAll('[data-field-confirmed]').length),0);
        assert.equal(await execute(()=>getComputedStyle(document.querySelector('[data-field-key=knownLoot]')).display),'none');
        assert.equal(await execute(()=>document.querySelector('.contribution-match-first').compareDocumentPosition(document.querySelector('.contribution-fields'))&Node.DOCUMENT_POSITION_FOLLOWING),4);
        await click('[data-prepare-contribution]');await wait(()=>execute(()=>Boolean(document.querySelector('[data-publish-plan]'))),'explicit preview review');
        assert.equal(await execute(()=>fixture.prepareRequests.at(-1).matchesReviewed),true,'Preview preserves the host destination-review protocol');
        assert.equal(await execute(()=>document.querySelector('[data-publish-plan]').disabled),true,'A valid preview waits for one final confirmation');
        assert.equal(await execute(()=>document.querySelectorAll('[data-wiki-review] input[type=checkbox]').length),1,'Only one overall review confirmation remains');
        assert.equal(await execute(()=>document.querySelectorAll('[data-publish-plan]').length),1,'The plan has a single publish action');
        assert.equal(await execute(()=>document.querySelectorAll('[data-loot-kind]').length),0,'Loot classification cannot be overridden with a manual toggle');
        assert.deepEqual(await execute(()=>[...document.querySelectorAll('.contribution-loot-choice')].map(node=>node.textContent)),['Common Loot · at least 7 distinct monsters across the wiki','Classification needs complete cached wiki data'],'Verified whole-wiki lower bounds plus the observed monster prove Common; an unknown count cannot claim Unique');
        await shot('contribution-matching-and-loot','.contribution-match-first');
        await shot('contribution-loot-controls','.contribution-loot');
        await execute(()=>fixture.workspace.openContribution(fixture.itemId));assert.equal(await execute(()=>document.querySelectorAll('[data-base-fraction],[data-base-reviewed],[data-base-modifiers]').length),0);
        // Actual Chromium number input: incomplete exponent text becomes an
        // empty value with badInput=true. Reloading must retain a blocked
        // draft, rather than recover and publish the previous HP 143.
        // Send real character input to this isolated renderer even without OS focus.
        window.webContents.debugger.attach('1.3');
        await window.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
        await execute(()=>{const input=document.querySelector('[data-item-stat-field="hp"]');input.focus();input.select();});
        for(const text of ['1','e'])await window.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type:'char',text});
        await wait(()=>execute(()=>document.querySelector('[data-item-stat-field="hp"]').validity.badInput),'actual incomplete numeric input');
        await execute(()=>fixture.workspace.openContribution(fixture.itemId));
        assert.equal(await execute(()=>document.querySelector('[data-item-stat-field="hp"]').value),'','A remount never restores the prior number');
        await execute(()=>document.querySelector('[data-candidate-form]').requestSubmit());
        await wait(()=>execute(()=>!document.querySelector('[data-wiki-review]').hidden),'blocked invalid-input preview');
        assert.equal(await execute(()=>document.querySelector('[data-publish-plan]').disabled),true,'The remounted invalid browser input cannot publish');
        assert.equal(await execute(()=>fixture.prepareRequests.at(-1).candidate.baseRecovery.sourceFingerprint),'');
        await execute(()=>{const input=document.querySelector('[data-item-stat-field="hp"]');input.value='143';input.dispatchEvent(new Event('input',{bubbles:true}));});window.hide();
        await execute(()=>{const input=document.querySelector('[data-base-tier]');input.value='1';input.dispatchEvent(new Event('input',{bubbles:true}));});
        assert.deepEqual(await execute(()=>{const candidate=JSON.parse(fixture.map.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.itemId);return{tier:candidate.fields.tier.value,reviewTier:candidate.baseRecovery.tier,fingerprintTier:JSON.parse(candidate.baseRecovery.sourceFingerprint)[2]};}),{tier:1,reviewTier:1,fingerprintTier:1},'A manually selected observed tier is saved even when OCR supplied no tier/name suffix');
        assert.match(await execute(()=>document.querySelector('[data-base-note]').textContent),/tier 0/);
        const manualChecks=await execute(async()=>{
            const {mountItemBaseReview}=await import('/app/item-base-review-ui.js'),{applyItemBaseReview}=await import('/app/item-base-review.js'),checks=[];
            for(const hp of [29,31]){
                const host=document.createElement('section');document.body.append(host);let applied=0,candidate={kind:'item',name:'Synthetic Manual Relic',fields:{tier:{value:4},hp:{value:42},statLines:{value:[`HP: ${hp}`,'My note.'],confirmed:true,edited:true}}};
                const widget=mountItemBaseReview({host,getCandidate:()=>candidate,onApply(current,review){applied++;candidate={...current,...applyItemBaseReview(current,review)};}});
                checks.push({hp,applied,choice:host.querySelector('[data-base-choice="HP"]').value,text:candidate.fields.statLines.value,status:host.querySelector('[data-base-status]').textContent});widget.dispose();host.remove();
            }
            return checks;
        });
        assert.equal(manualChecks[0].applied,1);assert.equal(manualChecks[0].choice,'29');assert(manualChecks[0].text.includes('HP: 29'));assert(!manualChecks[0].text.includes('HP: 28'),'Opening a widget cannot replace an explicit supported base with its lower automatic default');
        assert.equal(manualChecks[1].applied,0);assert.deepEqual(manualChecks[1].text,['HP: 31','My note.']);assert.match(manualChecks[1].status,/Review the edited base/,'Unsupported manual numeric text stays intact for correction');
        // Authored tier-zero Void remains an ordinary field. Exercise real
        // mounted widgets independently, without changing the ranked fixture.
        const tierZeroVoidChecks=await execute(async()=>{
            const {mountItemBaseReview}=await import('/app/item-base-review-ui.js'),{buildContributionDraft}=await import('/app/contribution-model.js'),checks=[];
            for(const value of [0,7]){
                const host=document.createElement('section');document.body.append(host);let candidate={kind:'item',name:'Synthetic Authored Void',title:'Synthetic Authored Void',fields:{tier:{value:0}}};
                const widget=mountItemBaseReview({host,getCandidate:()=>candidate,onChange:patch=>candidate={...candidate,...patch}}),input=host.querySelector('[data-item-stat-field="resistCorruption"]');
                input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));candidate={...candidate,...widget.readPatch(candidate,{reviewed:true})};
                const draft=buildContributionDraft(candidate,{entries:{item:{text:'{{Itempage|statsblock=}}'}}});checks.push({value,field:candidate.fields.resistCorruption.value,text:draft.text,blockers:draft.blockers});widget.dispose();host.remove();
            }
            return checks;
        });
        for(const check of tierZeroVoidChecks){assert.equal(check.field,check.value);assert.deepEqual(check.blockers,[]);assert(check.text.includes('SV Void: '+check.value),'Direct tier-zero zero/positive Void is retained');}
        const evidenceLayout=await execute(()=>{const row=document.querySelector('.contribution-item-evidence'),image=row.querySelector('.contribution-image'),icon=row.querySelector('.contribution-icon-field'),match=document.querySelector('.contribution-match-first');return{first:Boolean(row.compareDocumentPosition(match)&Node.DOCUMENT_POSITION_FOLLOWING),image:image.getBoundingClientRect().toJSON(),icon:icon.getBoundingClientRect().toJSON(),fields:document.querySelectorAll('[data-field-key="fractionMaximum"],[data-field-key="exaltationSlots"],[data-field-key="augmentSlots"]').length,pickers:document.querySelectorAll('[data-icon-paste]').length,freeform:document.querySelectorAll('[data-field-key="statLines"],[data-field-key="statsblock"]').length,voidValue:document.querySelector('[data-item-stat-field="resistCorruption"]').value};});
        assert.equal(evidenceLayout.first,true,'Item screenshot and icon appear before the destination review');assert(evidenceLayout.icon.left>=evidenceLayout.image.right,'Icon paste is adjacent to the screenshot');assert.equal(evidenceLayout.fields,0,'No fractional maximum or Exaltation capacity inputs');assert.equal(evidenceLayout.pickers,1,'One shared inline icon picker');assert.equal(evidenceLayout.freeform,0,'No duplicate freeform stat block');assert.equal(evidenceLayout.voidValue,'','Contextual Void has no manufactured zero');
        assert.deepEqual(await execute(()=>Object.fromEntries([...document.querySelectorAll('[data-base-choice]')].filter(input=>input.value!=='').map(input=>[input.dataset.baseChoice,input.value]))),{AC:'16',HP:'124',MP:'90',END:'90'},'Bloodsoaked-style tier1 observations prefill editable compatible lower bases');
        assert.equal(await execute(()=>document.querySelectorAll('.item-base-table, [data-item-base-review] textarea').length),0,'One structured stat grid replaces the observed/base table and freeform editor');assert.equal(await execute(()=>document.querySelectorAll('[data-base-tier]').length),1);
        assert.equal(await execute(()=>document.querySelector('[data-base-apply]')),null,'No separate Apply step is required');
        await execute(()=>{const input=document.querySelector('[data-item-stat-field="resistCorruption"]');input.value='0';input.dispatchEvent(new Event('input',{bubbles:true}));});
        const rankedZero=await execute(async()=>{const {validateItemBaseReview}=await import('/app/item-base-review.js'),{buildContributionDraft}=await import('/app/contribution-model.js'),candidate=JSON.parse(fixture.map.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.itemId),draft=buildContributionDraft(candidate,{entries:{item:{text:'{{Itempage|statsblock=}}'}}});return{draftValue:candidate.fields.itemStatDraft.value.values.resistCorruption,observed:candidate.fields.resistCorruption.value,choice:candidate.baseRecovery.choices.SV_CORRUPTION,valid:validateItemBaseReview(candidate).ok,blockers:draft.blockers,text:draft.text,status:document.querySelector('[data-base-status]').textContent};});
        assert.equal(rankedZero.draftValue,0,'An invalid ranked zero remains in the editable draft');assert.equal(rankedZero.observed,1,'The original observed Void is preserved');assert.equal(rankedZero.choice,undefined);assert.equal(rankedZero.valid,false);assert(rankedZero.blockers.length,'A ranked contextual zero cannot authorize a base-value preview');assert.doesNotMatch(rankedZero.text||'',/SV Void: 0/);assert.match(rankedZero.status,/supported base value/);
        await execute(()=>{const input=document.querySelector('[data-item-stat-field="resistCorruption"]');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));});
        assert.equal(await execute(()=>Object.hasOwn(JSON.parse(fixture.map.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.itemId).baseRecovery.choices,'SV_CORRUPTION')),false,'Clearing a stat omits it again');
        await shot('item-form-structured-stat-fields','[data-item-base-review]');
        await execute(()=>{const input=document.querySelector('[data-base-choice="HP"]');input.value='130';input.dispatchEvent(new Event('input',{bubbles:true}));});
        assert.match(await execute(()=>document.querySelector('[data-base-status]').textContent),/one possible item progress state/,'An incompatible rounding choice stays visibly invalid');
        await execute(()=>{const input=document.querySelector('[data-base-choice="HP"]');input.value='124';input.dispatchEvent(new Event('input',{bubbles:true}));fixture.beforeTierPreview=fixture.prepareCalls;document.querySelector('[data-candidate-form]').requestSubmit();});
        await wait(()=>execute(()=>fixture.prepareCalls===fixture.beforeTierPreview+1&&!document.querySelector('[data-wiki-review]').hidden),'tiered stat preview survives automatic proposal persistence').catch(async error=>{console.error('Base preview diagnostics',await execute(()=>({calls:fixture.prepareCalls,notices:fixture.notices,hidden:document.querySelector('[data-wiki-review]').hidden,invalid:[...document.querySelectorAll('[data-candidate-form] :invalid')].map(input=>({tag:input.tagName,name:input.name,key:input.dataset.fieldValue,value:input.value,message:input.validationMessage})),candidate:JSON.parse(fixture.map.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.itemId)})));throw error;});
        const outgoing=await execute(()=>fixture.preparedStats);for(const line of ['AC: 16','HP: 124','MANA: 90','END: 90'])assert(outgoing.includes(line),`Canonical outgoing base stat: ${line}`);assert.doesNotMatch(outgoing,/Mana: 90|Endurance: 90|statsblock =\s*\?/);assert.match(outgoing,/These stats are reverse calculated from a tier 1 item/);
        await execute(()=>fixture.workspace.openContribution(fixture.itemId));assert.equal(await execute(()=>document.querySelector('[data-base-choice="HP"]').value),'124','Base proposals persist across reopening');
        await click('[data-contribution-file]');await wait(()=>execute(()=>fixture.attachmentCalls===1&&Boolean(document.querySelector('.contribution-image-drop img'))),'attached screenshot');await execute(()=>{const binary=atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7ZkAAAAASUVORK5CYII='),data=new DataTransfer();data.items.add(new File([Uint8Array.from(binary,value=>value.charCodeAt(0))],'synthetic-icon.png',{type:'image/png'}));document.querySelector('[data-icon-paste]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});await wait(()=>execute(()=>document.querySelectorAll('[data-icon-select]').length===1),'compact icon paste results');await click('[data-icon-select]');assert.equal(await execute(()=>document.querySelector('[data-field-key="iconId"] input').value),'42');
        assert.equal(await execute(()=>document.querySelector('[data-field-key=iconId] [data-icon-paste]')!==null),true,'Paste target belongs to Icon ID');
        await click('[data-choice-picker=classes] [data-choice-trigger]');
        assert.equal(await execute(()=>document.querySelector('[data-choice-picker=classes] [role=listbox]').getAttribute('aria-multiselectable')),'true');
        assert.equal(await execute(()=>document.querySelector('[data-choice-picker] input[type=checkbox]')===null),true,'Classes and slots are dropdowns, not checkbox controls');
        await click('[data-choice-picker=classes] [data-choice-option=CLR]');
        await execute(()=>{const option=document.querySelector('[data-choice-picker=classes] [data-choice-option=ROG]');option.focus();option.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true}));});
        assert.equal(await execute(()=>document.querySelector('[data-choice-picker=classes] [data-choice-option=ROG]').getAttribute('aria-selected')),'true');
        await execute(()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})));
        assert.equal(await execute(()=>document.activeElement===document.querySelector('[data-choice-picker=classes] [data-choice-trigger]')),true,'Escape returns to the class trigger');
        await click('[data-choice-picker=slots] [data-choice-trigger]');await click('[data-choice-picker=slots] [data-choice-option=SECONDARY]');
        await shot('item-form-multiselect-slots','[data-field-key=slots]');
        await execute(()=>{const trigger=document.querySelector('[data-choice-picker=slots] [data-choice-trigger]');trigger.focus();trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));});
        await execute(()=>{const picker=document.querySelector('[data-choice-picker=classes]');picker.style.cssText='position:fixed;bottom:12px;left:20px;width:280px;z-index:100';picker.querySelector('[data-choice-trigger]').click();});
        const bounds=await execute(()=>{const picker=document.querySelector('[data-choice-picker=classes]'),list=picker.querySelector('[data-choice-list]').getBoundingClientRect(),trigger=picker.querySelector('[data-choice-trigger]').getBoundingClientRect();return{up:picker.dataset.choiceUp,top:list.top,bottom:list.bottom,triggerTop:trigger.top};});
        assert.equal(bounds.up,'true');assert(bounds.top>=0&&bounds.bottom<=bounds.triggerTop,'A dropdown at the viewport edge opens upward and remains reachable');
        await execute(()=>{const picker=document.querySelector('[data-choice-picker=classes]');picker.querySelector('[data-choice-trigger]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));picker.removeAttribute('style');});
        const savedChoices=await execute(()=>JSON.parse(fixture.map.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.itemId).fields);
        assert.deepEqual(savedChoices.classes.value,['WAR','CLR','ROG']);assert.deepEqual(savedChoices.slots.value,['PRIMARY','SECONDARY']);
        const attachmentsBefore=await execute(()=>fixture.attachmentCalls);
        await execute(()=>{const pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7ZkAAAAASUVORK5CYII=',binary=atob(pixel),data=new DataTransfer();data.items.add(new File([Uint8Array.from(binary,value=>value.charCodeAt(0))],'synthetic-icon.png',{type:'image/png'}));document.querySelector('[data-icon-paste]').focus();document.querySelector('[data-icon-paste]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
        await wait(()=>execute(()=>document.querySelectorAll('[data-icon-select]').length===1),'inline icon paste matches');
        assert.equal(await execute(()=>fixture.attachmentCalls),attachmentsBefore,'Icon paste never also attaches a screenshot');
        await shot('item-form-inline-icon-paste','[data-field-key=iconId]');await click('[data-icon-select]');assert.equal(await execute(()=>document.querySelector('[data-field-key="iconId"] input').value),'42');
        // X11/native window resize and Chromium layout do not acknowledge at
        // the same time. Open the menu only after the requested viewport and
        // larger text are actually laid out; keep the strict fit assertions.
        await resize(820,900);await execute(async()=>{document.documentElement.style.setProperty('--ui-font-scale','1.53846');await document.fonts.ready;document.querySelector('[data-field-key=classes]').scrollIntoView({block:'center'});await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));document.querySelector('[data-choice-picker=classes] [data-choice-trigger]').click();});
        const largeForm=await execute(()=>{const picker=document.querySelector('[data-choice-picker=classes]'),r=picker.querySelector('[data-choice-list]').getBoundingClientRect(),trigger=picker.querySelector('[data-choice-trigger]').getBoundingClientRect();return{page:document.documentElement.scrollWidth,width:innerWidth,left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:innerHeight,trigger:{top:trigger.top,bottom:trigger.bottom},overflow:[...document.querySelectorAll('body *')].filter(node=>{const rect=node.getBoundingClientRect();return rect.width&&rect.right>innerWidth;}).slice(0,8).map(node=>({tag:node.tagName,class:node.className,right:node.getBoundingClientRect().right}))};});
        assert(largeForm.page<=largeForm.width&&largeForm.left>=0&&largeForm.right<=largeForm.width&&largeForm.top>=0&&largeForm.bottom<=largeForm.height,'Large-text multiselects fit the narrower workspace: '+JSON.stringify(largeForm));
        await shot('item-form-large-text-classes','[data-field-key=classes]',{preserveHover:true});
        await execute(()=>{const trigger=document.querySelector('[data-choice-picker=classes] [data-choice-trigger]');trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));document.documentElement.style.setProperty('--ui-font-scale','1');});await resize(1280,1000);
        await shot('contribution-screenshot-and-icon','.contribution-image');
        // Existing-page work presents the specific addition, never the full form.
        await execute(()=>fixture.workspace.openContribution(fixture.sourceId));
        assert.match(await execute(()=>document.querySelector('.contribution-change-summary').textContent),/monster.*loot|monster’s loot/);
        assert.equal(await execute(()=>document.querySelector('[data-additional-contribution]').open),false);
        assert.equal(await execute(()=>document.querySelector('[data-field-key="statLines"]')),null,'Source-only updates have no duplicate freeform stats editor');
        assert.equal(await execute(()=>document.querySelector('[data-item-base-review]')===null),true);
        assert.equal(await execute(()=>document.querySelector('[data-candidate-form]').checkValidity()),true,'Source update does not require a new spawn location');
        await click('[data-source-toggle="0"]');
        assert.equal(await execute(()=>document.querySelector('[data-source-toggle="0"]').getAttribute('aria-pressed')),'false');
        assert.doesNotMatch(await execute(()=>document.querySelector('.contribution-change-summary').textContent),/A synthetic lich \(Synthetic Vale\)/,'Excluded sources are absent from the promised additions');
        await click('[data-source-toggle="0"]');
        assert.equal(await execute(()=>document.querySelector('[data-add-source-zone]')),null,'Drop sources reuse the current Zone instead of repeating it');
        await execute(()=>{document.querySelector('[data-add-source-npc]').value='A SYNTHETIC LICH';});
        await click('[data-add-source]');
        assert.equal(await execute(()=>document.querySelectorAll('[data-source-toggle]').length),2,'Manually adding a case variant reuses the same source');
        const previousSources=await execute(()=>JSON.parse(fixture.map.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.sourceId).sources.map(source=>({npc:source.npc,zone:source.zone,instance:source.instance})));
        await execute(()=>{const zone=document.querySelector('[data-candidate-form]').elements.zone;zone.value='';zone.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-add-source-npc]').value='A new source keeper';});
        await click('[data-add-source]');
        assert.equal(await execute(()=>document.querySelectorAll('[data-source-toggle]').length),2,'A blank Zone cannot add an incomplete source');
        assert.match(await execute(()=>fixture.notices.at(-1)),/Enter the Zone above/);
        assert.equal(await execute(()=>document.activeElement===document.querySelector('[data-candidate-form]').elements.zone),true,'The missing Zone is focused for correction');
        await execute(()=>{const zone=document.querySelector('[data-candidate-form]').elements.zone;zone.value='Changed Vale';zone.dispatchEvent(new Event('input',{bubbles:true}));});
        await click('[data-add-source]');
        const updatedSources=await execute(()=>JSON.parse(fixture.map.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===fixture.sourceId).sources.map(source=>({npc:source.npc,zone:source.zone,instance:source.instance})));
        assert.deepEqual(updatedSources.slice(0,2),previousSources,'Changing the current Zone never rewrites previously captured source zones');
        assert.deepEqual(updatedSources.at(-1),{npc:'A new source keeper',zone:'Changed Vale',instance:'normal'},'The added monster uses the current Zone');
        await shot('contribution-compact-drop-sources','.contribution-source-editor');
        await execute(()=>{const zone=document.querySelector('[data-candidate-form]').elements.zone;zone.value='Synthetic Vale';zone.dispatchEvent(new Event('input',{bubbles:true}));});
        await wait(()=>execute(()=>document.querySelector('[data-potential-matches]').textContent.includes('Synthetic Thorn')),'live page matches');
        assert.equal(await execute(()=>document.querySelectorAll('[data-use-existing]').length),1,'Repeated/case-variant live titles share a destination card');
        assert.equal(await execute(()=>{const row=document.querySelector('.contribution-match-row'),title=row.querySelector('a').getBoundingClientRect(),button=row.querySelector('button').getBoundingClientRect();return button.top>=title.bottom;}),true,'Use this page sits below the title');
        await shot('contribution-targeted-source-update','.contribution-match-first');
        await execute(()=>{const node=document.querySelector('[data-gap-filter="missing-source"]');node.checked=false;node.dispatchEvent(new Event('change',{bubbles:true}));});
        assert.equal(await execute(()=>Boolean(document.querySelector('[data-candidate-id="'+fixture.sourceId+'"]'))),false);
        await execute(()=>{const node=document.querySelector('[data-gap-filter="missing-source"]');node.checked=true;node.dispatchEvent(new Event('change',{bubbles:true}));});
        assert.equal(await execute(()=>Boolean(document.querySelector('[data-candidate-id="'+fixture.sourceId+'"]'))),true);
        await shot('contribution-filtered-queue','.contribution-layout');
        // The workspace switch can scroll the document, which closes tooltips.
        // Settle that layout before giving the card keyboard focus.
        await execute(async()=>{
            document.getElementById('contribution-workspace').style.display='none';
            document.getElementById('character-workspace').style.display='grid';
            const button=document.querySelector('[data-edit-card]');
            button.scrollIntoView({block:'center',behavior:'instant'});
            await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
            button.focus({preventScroll:true});
        });
        assert.equal(await execute(()=>document.querySelector('.character-item-tooltip').hidden),false);assert.match(await execute(()=>document.querySelector('.character-item-tooltip').textContent),/Synthetic Rampage/);
        const totalBefore=await execute(()=>document.querySelector('[data-character-stat-summary]').textContent);assert.match(totalBefore,/4[,]?321/);
        await execute(()=>{const slider=document.querySelector('.character-item-tooltip [data-card-tier]');slider.focus();slider.value='3';slider.dispatchEvent(new Event('input',{bubbles:true}));});
        assert.equal(await execute(()=>document.activeElement===document.querySelector('.character-item-tooltip [data-card-tier]')),true);assert.equal(await execute(()=>document.querySelector('.character-item-tooltip').hidden),false);assert.equal(await execute(()=>document.querySelector('[data-character-stat-summary]').textContent),totalBefore);assert.match(await execute(()=>document.querySelector('.character-item-tooltip [data-card-tier-value]').textContent),/\+3/);
        assert.equal(await execute(()=>document.querySelector('[data-edit-card] [data-item-tier]').textContent),'+3','Equipment icon badge changes with hovered slider');
        assert.equal(await execute(()=>document.querySelector('[data-card-tier-unknown]')===null),true);
        // A fleeting real pointer hover is ignored; a held hover opens after350ms.
        await execute(()=>{document.activeElement?.blur();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));document.querySelector('[data-edit-card]').scrollIntoView({block:'center'});});
        // CDP drives Chromium's real hit testing/:hover independently of an OS
        // window being visible. CI's hidden Windows process and Linux Xvfb use
        // the same pointer path as screenshot mode; no synthetic DOM mouse event.
        const move=async point=>window.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x,y:point.y});
        await execute(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        await move({x:1,y:1});
        const pointer=await execute(()=>{const r=document.querySelectorAll('[data-edit-card]')[1].getBoundingClientRect();return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};});
        assert.equal(await execute(p=>document.elementFromPoint(p.x,p.y)?.closest('[data-edit-card]')?.dataset.editCard===document.querySelectorAll('[data-edit-card]')[1].dataset.editCard,pointer),true,'Settled pointer coordinates hit the intended item');
        await move(pointer);
        await new Promise(done=>setTimeout(done,100));
        assert.equal(await execute(()=>document.querySelector('.character-item-tooltip').hidden),true,'No tooltip during accidental hover');
        await wait(()=>execute(()=>!document.querySelector('.character-item-tooltip').hidden),'delayed held hover').catch(async error=>{console.error('Hover diagnostics',await execute(p=>({point:p,hit:document.elementFromPoint(p.x,p.y)?.outerHTML.slice(0,300),hover:[...document.querySelectorAll(':hover')].map(el=>el.tagName+'.'+el.className),scroll:scrollY,focused:document.hasFocus(),tooltipHidden:document.querySelector('.character-item-tooltip').hidden}),pointer));throw error;});
        // Switching icons cancels the first item's hide timer before its delayed show.
        const secondPointer=await execute(()=>{const r=document.querySelectorAll('[data-edit-card]')[0].getBoundingClientRect();return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),id:document.querySelectorAll('[data-edit-card]')[0].dataset.editCard};});
        await move(secondPointer);
        await wait(()=>execute(id=>!document.querySelector('.character-item-tooltip').hidden&&document.querySelector('[data-tooltip-card]').dataset.tooltipCard===id,secondPointer.id),'adjacent held item hover');
        await execute(()=>{document.dispatchEvent(new Event('scroll'));});
        assert.equal(await execute(()=>document.querySelector('.character-item-tooltip').hidden),true,'Page scrolling dismisses hover');
        await execute(()=>document.querySelector('[data-edit-card]').dispatchEvent(new FocusEvent('focusin',{bubbles:true})));
        await shot('character-hover-tier-and-proc','.character-sheet',{preserveHover:true});
        await execute(()=>{document.documentElement.style.setProperty('--ui-font-scale','1.53846');document.getElementById('character-workspace').style.display='none';document.getElementById('contribution-workspace').style.display='grid';fixture.workspace.openContribution(fixture.sourceId);});
        await shot('contribution-targeted-source-large-font','.contribution-match-first');
        assert.equal(await execute(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Large text fits the window');
        await execute(()=>{const node=document.querySelector('[data-gap-filter="new-npc"]');node.checked=false;node.dispatchEvent(new Event('change',{bubbles:true}));});
        await click('[data-ignore-candidate]');
        assert.equal(await execute(()=>document.querySelector('[data-candidate-form] h2').textContent),'Synthetic Missing Blade','Ignoring an entry selects only from visible filtered work');
        assert.deepEqual(errors,[]);console.log('Native workspace: targeted updates, compact source editor/current Zone/blank Zone/existing-zone preservation/case dedup, preview then single publication action without repeated approvals, source summaries, match layout, gap filters, real-pointer hover delay, tier badges, global loot classification, short recovery, screenshot attachment, inline icon paste, class/slot multiselects, equipped hover tier focus and recorded-only totals passed.');
        await execute(()=>fixture.workspace.dispose());
    }finally{if(window.webContents.debugger.isAttached())window.webContents.debugger.detach();window.destroy();await new Promise(done=>server.close(done));app.quit();}
}
try{const entry=join(temporary,'main.cjs');await writeFile(entry,`(${run.toString()})(${JSON.stringify({root,temporary,screenshots})}).catch(error=>{console.error(error.stack);require('electron').app.exit(1);});`);const electron=createRequire(import.meta.url)('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const code=await new Promise((done,reject)=>{const child=spawn(electron,[entry],{env,stdio:'inherit',windowsHide:true});child.once('error',reject);child.once('exit',done);});assert.equal(code,0);}
finally{assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
