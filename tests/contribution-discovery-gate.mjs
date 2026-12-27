import assert from 'node:assert/strict';
import verifierModule from '../desktop/contribution-gap-verifier.cjs';
import {JSDOM} from 'jsdom';
import {createContributionDiscoveryGate} from '../app/contribution-discovery-gate.js';
import {mountCaptureWorkspace} from '../app/capture-workspace.js';
import {createContributionQueue} from '../app/contribution-queue.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};};
let clock=Date.now(),pack={meta:{version:'synthetic-1'},items:[],npcs:[],zones:[]};
const fact={type:'mob-zone',name:'A synthetic keeper',zone:'Synthetic Vale',instance:'normal',evidence:'kill'};
const candidate={id:'synthetic-discovery',kind:'npc',name:'A synthetic keeper',title:'A synthetic keeper',zone:'Synthetic Vale',instance:'normal',membership:'missing',intent:'create',reasons:['missing-page'],relations:[fact],sources:[],fields:{level:{value:42,confirmed:false},knownLoot:{value:['Unverified Gem'],confirmed:false}},status:'needs-review'};
const proof=(extra={})=>({state:'missing',reasons:['missing-page'],canonicalTitle:candidate.name,confirmedRelations:[fact],checkedAt:new Date(clock).toISOString(),...extra});

{
    const gate=createContributionDiscoveryGate({getPack:()=>pack,now:()=>clock});
    assert.equal(gate.project(candidate),null,'Old desktop or missing API cannot reveal automatic cache misses');
    assert.equal(gate.project({...candidate,manual:true}).name,candidate.name,'Explicit manual drafts remain accessible');
    assert(gate.project({...candidate,status:'partial',planId:'real-partial-review'}),'Truthful saved partial reviews remain accessible');
    assert.equal(gate.project({...candidate,planId:'prepared-only'}),null,'A prepared automatic plan is not a published-review exception');
    assert.equal(gate.project({...candidate,fields:{level:{value:42,confirmed:true}}}),null,'An automatically confirmed field is not manual authorization');
    gate.dispose();
}
{
    let calls=0;const pending=deferred(),gate=createContributionDiscoveryGate({verify:()=>{calls++;return pending.promise;},getPack:()=>pack,now:()=>clock});
    assert.equal(gate.project({...candidate,reasons:[]}),null);await tick();assert.equal(calls,0,'Cached positives cause no HTTP request');
    assert.equal(gate.project(candidate),null);assert.equal(gate.project(candidate),null);await tick();assert.equal(calls,1,'Pending identical requests deduplicate');
    pending.resolve(proof({reasons:['missing-page','missing-source'],confirmedRelations:[fact,{...fact,name:'Unverified other NPC'}]}));await tick();
    const shown=gate.project(candidate);assert.deepEqual(shown.reasons,['missing-page']);assert.deepEqual(shown.relations,[fact]);assert.equal(shown.fields.level.value,42,'Observed primary stats can accompany a verified new page');assert.deepEqual(shown.fields.knownLoot.value,[],'Unchecked related loot stays hidden');
    assert.equal(gate.project({...candidate,instance:'raid'}),null,'A result cannot authorize another instance');
    assert.equal(gate.project({...candidate,zone:'Other Vale'}),null,'A result cannot authorize another zone');
    clock+=60001;assert.equal(gate.project(candidate),null,'Expired proof hides the row before a new check finishes');gate.dispose();
}
for(const result of [{state:'covered'},{state:'unknown'},null,proof({checkedAt:new Date(clock-60001).toISOString()}),proof({reasons:'missing-page',confirmedRelations:{bad:true}})]){
    const gate=createContributionDiscoveryGate({verify:async()=>result,getPack:()=>pack,now:()=>clock});await gate.check(candidate);assert.equal(gate.project(candidate),null,'Covered, unavailable, malformed or stale proof stays invisible');gate.dispose();
}
{
    const gate=createContributionDiscoveryGate({verify:async()=>{throw Error('synthetic offline');},getPack:()=>pack,now:()=>clock});await gate.check(candidate);assert.equal(gate.project(candidate),null,'A failed live request never reveals a fallback cache miss');gate.dispose();
}
for(const mutate of [gate=>gate.clear(),()=>{pack={...pack,meta:{version:'synthetic-2'}};}]){
    const pending=deferred(),gate=createContributionDiscoveryGate({verify:()=>pending.promise,getPack:()=>pack,now:()=>clock});const checked=gate.check(candidate);await tick();mutate(gate);pending.resolve(proof());await checked;assert.equal(gate.project(candidate,{request:false}),null,'Source/dataset changes invalidate pending proof');gate.dispose();
}
{
    const first={type:'drop-source',name:'First keeper',item:'Synthetic Gem',zone:'Synthetic Vale',instance:'normal',evidence:'explicit-corpse'},second={...first,name:'Second keeper'};
    const item={...candidate,kind:'item',name:'Synthetic Gem',title:'Synthetic Gem',membership:'present',intent:'update',reasons:['missing-source','missing-population'],relations:[first,second],sources:[first,second].map(value=>({npc:value.name,zone:value.zone,instance:value.instance,sourceEvidence:value.evidence,confirmed:false})),fields:{knownNPCs:{value:['First keeper','Second keeper']}}};
    const before=structuredClone(item),gate=createContributionDiscoveryGate({verify:async()=>proof({canonicalTitle:item.name,reasons:['missing-source'],confirmedRelations:[first]}),getPack:()=>pack,now:()=>clock});await gate.check(item);
    const visible=gate.project(item);assert.deepEqual(visible.reasons,['missing-source']);assert.deepEqual(visible.relations,[first]);assert.equal(visible.sources.length,1);assert.equal(visible.sources[0].npc,'First keeper');assert.deepEqual(visible.fields.knownNPCs.value,[]);assert.deepEqual(item,before,'Filtering is an ephemeral view and preserves captured observations');gate.dispose();
    const unrelated={...first,item:'Another Gem'},wrong={...item,relations:[unrelated]},other=createContributionDiscoveryGate({verify:async()=>proof({canonicalTitle:item.name,reasons:['missing-source'],confirmedRelations:[unrelated]}),getPack:()=>pack,now:()=>clock});await other.check(wrong);assert.equal(other.project(wrong),null,'A confirmed fact for another primary item cannot expose this item or borrow its source');other.dispose();
}

{
    const zones=[{name:'Raid Vale'},{name:'Plain Vale'}];
    const mixedPack={...pack,zones,wikiRelationshipCoverage:{'Raid Vale':{kind:'zone',hasRaidHeader:true},'Plain Vale':{kind:'zone',hasRaidHeader:false}}};
    const item='Mixed Gem',relations=['Raid Vale','Plain Vale','Plain Vale'].map((zone,i)=>({
        type:'drop-source',name:'Keeper '+i,item,zone,instance:i===2?'raid':'unknown',evidence:'explicit-corpse'
    }));
    const draft={...candidate,kind:'item',name:item,title:item,instance:'raid',zone:'Raid Vale',reasons:['missing-source'],relations};
    let reviewed;
    const gate=createContributionDiscoveryGate({getPack:()=>mixedPack,now:()=>clock,review:async request=>{
        reviewed=request.relations;
        return proof({canonicalTitle:item,reasons:['missing-source'],confirmedRelations:reviewed});
    }});
    await gate.check(draft,{interactive:true});
    assert.deepEqual(reviewed.map(row=>row.instance),['raid','normal','raid'],'A raid choice cannot leak to an ordinary zone or overwrite an explicit label');
    assert.equal(gate.project(draft).relations.length,3);
    assert.deepEqual(relations.map(row=>row.instance),['unknown','unknown','raid']);
    gate.dispose();
}

const original={FormData:globalThis.FormData,document:globalThis.document,window:globalThis.window,discovery:globalThis.eyeOfZommDiscovery};
clock=Date.now();
async function workspace({verify,wikiForPack=()=>({}),manual=false,seed=true,active=true,itemName='',instance='normal',knownLoot=null,raidHeader=true,openWikiPage=null,onNotice=null}={},run){
    const dom=new JSDOM('<section class="view '+(active?'is-active':'')+'"><div id="contribution-workspace"></div></section><section class="view"><div id="character-workspace"></div></section><div id="capture-settings"></div>',{url:'http://127.0.0.1/',pretendToBeVisual:true});Object.assign(globalThis,{FormData:dom.window.FormData,document:dom.window.document,window:dom.window});
    const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)},pack={meta:{version:'synthetic-workspace',sample:false,wikiEntitiesComplete:true},items:[],npcs:[],zones:[{name:'Synthetic Vale'}],wikiRelationshipCoverage:{'Synthetic Vale':{kind:'zone',schemaVersion:1,hasRaidHeader:raidHeader}},wikiEntities:{items:[],npcs:[],zones:['Synthetic Vale'],titles:['Synthetic Vale']}};
    if(knownLoot){pack.items.push({name:knownLoot.item,dropSources:[]});pack.npcs.push({name:knownLoot.npc,zone:'Synthetic Vale'});}
    const queue=createContributionQueue({storage,getPack:()=>pack}),draft=seed?queue.add(itemName?{kind:'item',name:itemName,zone:candidate.zone,instance,fields:{hp:12}}:{kind:'npc',name:candidate.name,zone:candidate.zone,instance,fields:{level:42},relations:[fact]},manual):null,shows=[],notices=[],navigations=[];
    globalThis.eyeOfZommDiscovery={show:async value=>{shows.push(value);return value;},action:async()=>({})};
    let sourceResult;
    const wiki={status:async()=>({authenticated:false}),blueprints:async()=>({eras:[]}),onStatus:()=>()=>{},onAutomaticSourceResult:callback=>{sourceResult=callback;return()=>{};},...(verify?{verifyDiscovery:verify}:{}),...wikiForPack(pack)};
    const view=mountCaptureWorkspace({document:dom.window.document,storage,characterStorage:storage,contributionStorage:storage,wiki,capture:null,inventory:null,share:null,getPack:()=>pack,openWikiPage,notify:(message,options)=>{notices.push(message);onNotice?.(options);},navigate:value=>navigations.push(value)});
    try{await run({dom,data,storage,pack,draft,view,shows,notices,navigations,sourceResult,rows:()=>[...dom.window.document.querySelectorAll('[data-candidate-id]')],editor:()=>dom.window.document.querySelector('[data-candidate-form]')});}finally{view.dispose();dom.window.close();Object.assign(globalThis,{FormData:original.FormData,document:original.document,window:original.window,eyeOfZommDiscovery:original.discovery});}
}
await workspace({},async({draft,view,rows,editor,navigations})=>{assert.equal(rows().length,0);assert.equal(editor(),null);view.openContribution(draft.id);assert.equal(editor(),null);assert.deepEqual(navigations,[],'A hidden legacy draft cannot be opened by its stale ID');});
await workspace({manual:true},async({rows,editor})=>{assert.equal(rows().length,1);assert(editor(),'Manual new-page creation works without live admission API');});
{
    let request;
    const wikiForPack=pack=>{
        pack.zones.push({name:'Raid Vale',aliases:['Raid Alias']});
        pack.wikiRelationshipCoverage['Raid Vale']={kind:'zone',hasRaidHeader:true};
        return {preparePlan:async payload=>{request=payload;return {id:'manual-check',pages:[],blockers:[]};}};
    };
    await workspace({manual:true,instance:'unknown',raidHeader:false,wikiForPack},async({dom,editor,data})=>{
        await tick();
        dom.window.HTMLElement.prototype.scrollIntoView=()=>{};
        const choice=()=>editor().querySelector('[data-raid-choice]');
        const changeZone=zone=>{const input=editor().elements.zone;input.value=zone;input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));};
        assert(choice().hidden);
        changeZone('Raid Alias');assert(!choice().hidden);
        changeZone('Raid');assert(choice().hidden,'A partial zone name cannot enable the raid question');
        changeZone('Synthetic Vale');assert(choice().hidden);
        editor().querySelector('[data-field-key="location"] input').value='1, 2, 3';
        assert(editor().checkValidity());
        editor().requestSubmit();await tick();
        assert.equal(request?.candidate.zone,'Synthetic Vale');
        assert.equal(request?.candidate.instance,'normal','An ordinary section can be previewed without a raid question');
        assert.equal(JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates[0].instance,'unknown','Preview placement cannot label a visit');
    });
}
{
    let network=0;
    await workspace({seed:false,knownLoot:{item:'Old Blade',npc:'Test Keeper'},wikiForPack:()=>({reviewDiscovery(){network++;}})},async({dom,rows,editor})=>{
        const doc=dom.window.document,find=selector=>doc.querySelector(selector);
        const form=find('[data-add-contribution]');
        for(const name of ['Crystal Blade','Crystal Ring','Old Blade']){
            form.elements.name.value=name;form.requestSubmit();
        }
        assert.equal(rows().length,3);
        find('[data-pages="new"]').click();assert.equal(rows().length,2);
        const first=editor().elements.title.value;
        find('[data-candidate-next]').click();assert.notEqual(editor().elements.title.value,first);
        find('[data-candidate-previous]').click();assert.equal(editor().elements.title.value,first);
        find('[data-pages="all"]').click();
        const search=find('[data-queue-search]');
        search.value='ring';search.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
        assert.equal(rows().length,1);
        search.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
        assert.equal(editor().elements.title.value,'Crystal Ring');
        assert(find('[data-candidate-next]').disabled);
        search.value='';search.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
        find('[data-pages="updates"]').click();assert.equal(rows().length,1);
        assert.equal(editor().elements.title.value,'Old Blade');
        await tick();assert.equal(network,0);
    });
}
// Exercise the actual renderer -> verifier projection. The live log does
// not supply the normal/raid classification used in hand-built API fixtures.
for(const [instance,expected] of [['normal','missing'],['raid','missing'],['normal','covered'],['normal','unknown']]){
    const item='Synthetic Journal Gem',npc='A synthetic watcher',zone='Synthetic Vale',reads=[],opened=[];
    let verifier,review,notice;
    const wikiForPack=pack=>{
        const pages={
            [item]:`{{Itempage|itemname=${item}|statsblock=HP: 5${expected==='unknown'?'':'|dropsfrom='}}}`,
            [npc]:`{{Namedmobpage|name=${npc}|zone=[[${zone}]]|known_loot=${expected==='covered'?'{{:'+item+'}}':'None'}|common_loot=?}}`
        };
        verifier=new verifierModule.ContributionGapVerifier({getPack:()=>pack,fetchImpl:async url=>{
            const title=new URL(url).searchParams.get('titles');reads.push(title);
            const content=(instance==='raid'?'== Raid Instance ==\n':'')+pages[title];
            return Response.json({query:{pages:[{title,ns:0,pageid:1,revisions:[{revid:11,slots:{main:{contentmodel:'wikitext',content}}}]}]}});
        }});
        return {verifyDiscovery:value=>verifier.check(value),reviewDiscovery:value=>review=verifier.check(value,{allowNetwork:true})};
    };
    try{
        await workspace({seed:false,knownLoot:{item,npc},raidHeader:instance==='raid',wikiForPack,openWikiPage:title=>opened.push(title),onNotice:options=>notice=options},async({dom,data,view,editor,notices})=>{
            const at=Date.now(),document=dom.window.document;
            view.consumeLog({type:'loot',item,source:npc,sourceEvidence:{kind:'explicit-corpse'},at},{live:true,at,zone,cursor:1});await tick();
            const saved=()=>JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates.find(row=>row.kind==='item');
            assert.equal(saved().instance,'unknown');assert.equal(editor(),null);assert.deepEqual(reads,[]);
            const row=document.querySelector('[data-contribution-row-id]');
            assert(row.textContent.includes(npc)&&row.textContent.includes(zone),'Show which relationship is being checked');
            assert.equal(Boolean(row.querySelector('[data-review-instance="raid"]')),instance==='raid');
            if(instance==='normal'){
                assert.equal(row.querySelector('[data-review-gap]').textContent,'Check live wiki');
                row.querySelector('[data-select-observation]').click();
                assert(!document.querySelector('[data-observation-details] [data-review-instance="raid"]'));
                assert.deepEqual(reads,[]);
            }
            row.querySelector(`[data-review-instance="${instance}"]`).click();await tick();
            assert.equal((await review).state,expected);await tick();
            assert.deepEqual(reads,[item,npc]);assert.deepEqual(opened,[]);
            if(expected==='covered'){
                assert.equal(editor(),null);assert(!row.isConnected);assert.match(notices.at(-1),/already covers/);
                assert.equal(saved(),undefined,'A covered drop leaves the active queue');
                view.cancelSource();view.refresh();await tick();
                assert.equal(document.querySelector('[data-contribution-row-id]'),null,'Clearing live proof does not restore a covered drop');
                return;
            }
            if(expected==='unknown'){
                assert.equal(editor(),null);assert(row.isConnected);assert(!saved().manual);
                assert.match(notices.at(-1),/no drop-source field/);assert.equal(notice.actionLabel,'View monster');
                notice.onAction();assert.deepEqual(opened,[npc]);return;
            }
            assert.equal(editor().elements.raid.checked,instance==='raid');
            assert.equal(editor().querySelector('[data-raid-choice]').hidden,instance!=='raid');
            assert(editor().querySelector('[data-source-instance]').textContent.includes(instance==='raid'?'Raid Zone':'Normal Zone'));
            assert.equal(saved().instance,instance);assert.equal(saved().sources[0].instance,'unknown');
            assert.equal(saved().relations.find(fact=>fact.type==='drop-source').instance,'unknown');
            assert(!saved().manual,'The chosen scope must still pass the live discovery gate');
        });
    }finally{verifier?.dispose();}
}
{
    const item="Synthetic Student's Log",other='Synthetic Jade Visor',npc='A synthetic courier',zone='Synthetic Vale';
    const checks=[],wikiForPack=pack=>{
        pack.items.push({name:other,dropSources:[]});
        return {verifyDiscovery:async()=>null,reviewDiscovery:request=>{
            const promise=deferred();checks.push({request,...promise});return promise.promise;
        }};
    };
    await workspace({seed:false,knownLoot:{item,npc},wikiForPack},async({dom,view,editor,notices,data})=>{
        const at=Date.now(),document=dom.window.document;
        for(const [cursor,name] of ['Illegible Scroll',item,other].entries()){
            view.consumeLog({type:'loot',item:name,source:npc,sourceEvidence:{kind:'explicit-corpse'},at},{live:true,at,zone,cursor:cursor+1});
        }
        await tick();
        let rows=[...document.querySelectorAll('[data-contribution-row-id]')];
        assert.equal(rows.length,2);
        const selected=name=>{
            assert.deepEqual(rows.filter(row=>row.classList.contains('is-active')).map(row=>row.querySelector('strong').textContent),[name]);
            assert.equal(document.querySelector('[data-observation-details] h2').textContent,name);
            assert.equal(editor(),null,'Selecting an unclassified observation never grants edit permission');
        };
        rows[1].querySelector('strong').click();selected(other);
        rows[0].click();selected(item);
        const step=direction=>document.querySelector('[data-candidate-'+direction+']').click();
        step('next');selected(other);
        step('previous');selected(item);
        const search=document.querySelector('[data-queue-search]');
        search.value='Student';search.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
        assert(document.querySelector('[data-candidate-next]').disabled);
        search.value='';search.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
        assert(!document.querySelector('[data-candidate-next]').disabled);
        rows=[...document.querySelectorAll('[data-contribution-row-id]')];
        assert.equal(checks.length,0,'Selection does not request a live check or assume an instance');
        assert(JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates.every(row=>row.instance==='unknown'));
        rows[1].querySelector('[data-review-instance="normal"]').click();await tick();selected(other);
        rows[0].querySelector('[data-select-observation]').click();selected(item);
        document.querySelector('[data-observation-details] [data-review-instance="raid"]').click();await tick();
        assert.deepEqual(checks.map(({request})=>[request.name,request.instance]),[[other,'normal'],[item,'raid']]);
        checks[0].resolve({checkedAt:Date.now(),state:'unknown',reasons:[]});await tick();
        selected(item);assert.equal(notices.length,0,'A delayed answer for another item does not take over the selection');
        checks[1].resolve({checkedAt:Date.now(),state:'unknown',reasons:[]});await tick();selected(item);
        rows[1].querySelector('small').click();selected(other);
    });
}
{
    const item='Synthetic Parcel',npc='A synthetic courier',zone='Synthetic Vale',visitId='a'.repeat(32);
    const wikiForPack=pack=>{
        pack.npcs[0].zone='Another Vale';
        return {verifyDiscovery:async()=>null,reviewDiscovery:async()=>({checkedAt:Date.now(),state:'covered',reasons:[]})};
    };
    await workspace({seed:false,knownLoot:{item,npc},wikiForPack},async({dom,view,storage,pack,notices})=>{
        const at=Date.now(),kill={type:'kill',victim:npc,at},context={live:true,at,zone,visitId,cursor:1};
        const rows=()=>[...dom.window.document.querySelectorAll('[data-contribution-row-id]')];
        view.consumeLog(kill,context);await tick();
        assert.equal(rows().length,2);
        rows().find(row=>row.querySelector('strong').textContent===npc).querySelector('[data-review-instance="normal"]').click();await tick();
        assert.match(notices.at(-1),/already covers/);
        assert.equal(rows().length,0,'Both views of the same covered population observation leave the list immediately');
        view.cancelSource();view.refresh();await tick();assert.equal(rows().length,0);
        const queue=createContributionQueue({storage,getPack:()=>pack});
        assert.equal(queue.snapshot().length,0,'Restart keeps covered observations retired');
        queue.consumeLog(kill,{...context,cursor:2});assert.equal(queue.snapshot().length,0,'Repeat in the same visit');
        queue.consumeLog(kill,{...context,cursor:3,instance:'normal'});assert.equal(queue.snapshot().length,0,'Repeat in the checked scope');
        queue.consumeLog(kill,{...context,cursor:4,instance:'raid',visitId:'b'.repeat(32)});
        assert(queue.snapshot().some(row=>row.kind==='npc'),'A different instance remains reviewable');
    });
}
{
    const item='Synthetic Gift',npc='A synthetic visitor',zone='Synthetic Vale',checks=[];
    const wikiForPack=pack=>{
        pack.npcs[0].zone='Another Vale';
        return {verifyDiscovery:async()=>null,reviewDiscovery:async request=>{
            checks.push(request);
            const confirmedRelations=request.relations.filter(row=>row.type==='zone-population');
            return {checkedAt:new Date().toISOString(),state:request.instance==='raid'?'unknown':'missing',reasons:['missing-population'],confirmedRelations};
        }};
    };
    await workspace({seed:false,knownLoot:{item,npc},wikiForPack},async({dom,view,editor})=>{
        const at=Date.now();view.consumeLog({type:'kill',victim:npc,at},{live:true,at,zone,cursor:1});await tick();
        const rows=[...dom.window.document.querySelectorAll('[data-contribution-list] .contribution-scope-review')];
        assert.equal(rows.length,2,'Both the monster and zone population checks need an instance');
        const panel=dom.window.document.querySelector('[data-contribution-editor]');
        const selected=panel.querySelector('[data-observation-details] h2').textContent;
        panel.querySelector('[data-candidate-next]').click();
        assert.notEqual(panel.querySelector('[data-observation-details] h2').textContent,selected);
        assert.equal(checks.length,0,'Moving within local observations makes no live checks');
        const row=rows.find(node=>node.querySelector('strong').textContent===zone);
        row.querySelector('[data-review-instance="raid"]').click();await tick();
        assert.equal(editor(),null,'An inconclusive check never grants edit permission');
        row.querySelector('[data-review-instance="normal"]').click();await tick();
        assert.deepEqual(checks.map(check=>check.relations.find(fact=>fact.type==='zone-population').instance),['raid','normal']);
        assert.equal(editor().querySelector('h2').textContent,zone);
    });
}
{
    const loot={item:'Synthetic Dropped Blade',npc:'A synthetic keeper'},zone='Synthetic Vale';
    await workspace({seed:false,knownLoot:loot,verify:async()=>proof({state:'unknown',reasons:[]})},async({dom,data,view,sourceResult,rows,editor})=>{
        const receipt=dom.window.document.querySelector('.contribution-latest-result'),result={status:'deferred',reasonCode:'review-instance-loot',instance:'normal',observedInstance:'unknown',sourceEvidence:'explicit-corpse',item:loot.item,npc:loot.npc,zone,reason:'Choose the loot section manually.'};
        sourceResult(result);assert(receipt.hidden,'Native review can arrive before its corresponding capture');
        receipt.querySelector('[data-review-unclassified-source]').click();assert.equal(editor(),null,'A review action never creates a missing draft');
        const at=Date.now();view.consumeLog({type:'loot',item:loot.item,source:loot.npc,sourceEvidence:{kind:'explicit-corpse'},quantity:1,at},{live:true,at,zone,logId:'synthetic-log',cursor:1});await tick();
        assert.equal(rows().length,0,'Unknown placement cannot pass the automatic discovery gate');
        assert.equal(receipt.hidden,false);assert.match(receipt.textContent,/Choose the loot section manually/);
        sourceResult({...result,reasonCode:'network'});assert(receipt.hidden,'General failures do not expose the unclassified draft');
        sourceResult({...result,observedInstance:'normal'});assert(receipt.hidden,'Only a deferral from unknown evidence can surface this draft');
        sourceResult({...result,zone:'Unrelated Vale'});assert(receipt.hidden,'A different exact zone cannot claim the draft');
        sourceResult(result);receipt.dataset.reviewDraftId='different-draft';receipt.querySelector('[data-review-unclassified-source]').click();assert.equal(editor(),null,'An exact source cannot take over a different draft ID');
        const filter=dom.window.document.querySelector('[data-gap-filter="missing-source"]');filter.checked=false;filter.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
        sourceResult(result);receipt.querySelector('[data-review-unclassified-source]').click();
        assert(editor(),'Explicit review opens the existing manual contribution editor');
        assert.equal(editor().querySelector('[data-raid-choice]').hidden,false);assert.equal(editor().elements.raid.indeterminate,true);assert.match(editor().querySelector('.contribution-source-row small').textContent,/Instance unconfirmed/);
        const saved=JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates.find(value=>value.name===loot.item);
        assert.equal(saved.manual,true);assert.equal(saved.instance,'unknown');assert.equal(saved.sources[0].instance,'unknown');assert(receipt.hidden);
        editor().elements.raid.checked=true;editor().elements.raid.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
        assert.match(editor().querySelector('.contribution-source-row small').textContent,/Raid Zone/,'The source label follows the editor’s explicit manual placement');
        editor().querySelector('[data-ignore-candidate]').click();sourceResult(result);assert(receipt.hidden);receipt.querySelector('[data-review-unclassified-source]').click();assert.equal(editor(),null,'An old notice cannot restore a dismissed draft');
    });
}
{
    const calls=[],raid=deferred();await workspace({itemName:'Synthetic Unknown Blade +4',instance:'unknown',verify:request=>{calls.push(request);return request.instance==='raid'?raid.promise:Promise.resolve(proof({canonicalTitle:request.name,confirmedRelations:[]}));}},async({dom,data,draft,rows,editor})=>{
        assert.equal(editor(),null);await tick();assert.equal(rows().length,1);assert(editor(),'Tier recovery can mount after unknown-instance item proof');assert.equal(editor().elements.raid.indeterminate,true,'Unknown instance has a visible mixed-state control');assert.match(editor().querySelector('[data-instance-unknown]').textContent,/Instance unconfirmed/);
        const saved=()=>JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===draft.id);
        assert.equal(saved().instance,'unknown','Rendering and recovery initialization never manufacture Normal');assert.equal(saved().fields.tier.value,4);assert.equal(calls.length,1,'Implicit form saving retains the exact proved projection');
        const stats=editor().querySelector('[data-item-stat-field="hp"]');stats.value='14';stats.dispatchEvent(new dom.window.Event('input',{bubbles:true}));assert.equal(saved().instance,'unknown');assert(editor());assert.equal(calls.length,1,'Editing stats does not silently select an instance');
        editor().elements.raid.checked=true;editor().elements.raid.dispatchEvent(new dom.window.Event('input',{bubbles:true}));assert.equal(editor(),null,'An explicit instance change hides the old proof immediately');assert.equal(saved().instance,'raid');await tick();assert.equal(calls.at(-1).instance,'raid');
        raid.resolve(proof({canonicalTitle:'Synthetic Unknown Blade',confirmedRelations:[]}));await tick();assert(editor());assert.equal(editor().elements.raid.checked,true);
        editor().elements.raid.checked=false;editor().elements.raid.dispatchEvent(new dom.window.Event('input',{bubbles:true}));await tick();assert.equal(saved().instance,'normal','An explicit unchecked choice can select Normal');assert.equal(calls.at(-1).instance,'normal');assert(editor());
    });
}
{
    let calls=0;await workspace({active:false,verify:async()=>{calls++;return proof();}},async({view,dom,draft,rows,navigations})=>{
        await tick();view.refresh();await tick();assert.equal(calls,0,'Inactive background renders do not check persisted misses');assert.equal(rows().length,0);
        dom.window.document.querySelector('.view').classList.add('is-active');view.refresh();await tick();assert.equal(calls,1,'Opening Discoveries starts admission');assert.equal(rows().length,1);
        dom.window.document.querySelector('.view').classList.remove('is-active');view.cancelSource();view.refresh();await tick();assert.equal(calls,1,'Source reset and background refresh hide receipts without rechecking every saved row');
        view.openContribution(draft.id);await tick();assert.equal(calls,2,'An explicit request may check while the panel is closed');assert.deepEqual(navigations,['contribute']);
    });
}
{
    let calls=0,gate;gate=createContributionDiscoveryGate({getPack:()=>pack,freshnessMs:15,verify:async()=>{calls++;return proof({checkedAt:new Date().toISOString()});},onChange:()=>gate.project(candidate,{request:false})});await gate.check(candidate);await new Promise(resolve=>setTimeout(resolve,30));assert.equal(calls,1,'An inactive expiry callback hides the receipt without periodic network work');assert.equal(gate.project(candidate,{request:false}),null);gate.dispose();
}
for(const state of ['covered','unknown'])await workspace({verify:async()=>proof({state,reasons:[]})},async({rows,editor})=>{assert.equal(rows().length,0);await tick();assert.equal(rows().length,0);assert.equal(editor(),null);});
{
    const pending=deferred();await workspace({verify:()=>pending.promise},async({rows,editor})=>{assert.equal(rows().length,0);assert.equal(editor(),null);pending.resolve(proof());await tick();assert.equal(rows().length,1);assert.equal(editor().elements.name.value,candidate.name);assert.equal(editor().querySelector('[data-field-key="level"] input').value,'42');});
}
for(const outcome of ['missing','covered','unknown','failure','source-change','zone-change','projection-change']){
    const pending=deferred();await workspace({verify:()=>pending.promise,seed:false},async({view,rows,editor,shows,notices,data})=>{
        const at=Date.now(),context={live:true,at,zone:'Synthetic Vale',instance:'normal',logId:'synthetic-log',cursor:1},kill={type:'kill',victim:candidate.name,at};
        const result=view.consumeLog(kill,context);assert(result.prompt);assert.equal(rows().length,0);assert.equal(editor(),null);assert.deepEqual(shows,[]);assert.deepEqual(notices,[],'There is no immediate toast while lookup is pending');
        const location=view.consumeLog({type:'location',y:1,x:2,z:3,at:at+1000},{...context,at:at+1000,cursor:2});assert.equal(location.locationCaptured,null,'Pending proof cannot silently arm a /loc request');
        if(outcome==='source-change')view.cancelSource();
        if(outcome==='zone-change')view.consumeLog({type:'zone',zone:'Other Vale',at:at+2000},{...context,zone:'Other Vale',at:at+2000,cursor:3});
        if(outcome==='projection-change')view.consumeLog({...kill,at:at+2000},{...context,instance:'raid',at:at+2000,cursor:3});
        await tick();if(outcome==='failure')pending.reject(Error('offline'));else pending.resolve(proof({state:['covered','unknown'].includes(outcome)?outcome:'missing',reasons:['covered','unknown'].includes(outcome)?[]:['missing-page']}));await tick();await tick();
        if(outcome==='missing'){assert.equal(shows.length,1);assert.equal(notices.length,1);assert.equal(rows().length,1);assert(editor());const opened=await view.beginDiscoveryContribution({...shows[0],id:shows[0].id});assert.equal(opened.ok,true);assert.equal(JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===result.candidate.id).manual,true,'A fresh confirmed Contribute click promotes deliberate manual review');}
        else if(['unknown','failure'].includes(outcome)){assert.equal(shows.length,1,'A complete pack can suggest local spawn capture while the wiki is unavailable');assert.equal(rows().length,0);assert.equal(editor(),null);}
        else{assert.equal(shows.length,0,outcome+' cannot open a stale/unconfirmed prompt');assert.equal(notices.length,0,outcome+' cannot emit a fallback toast');if(['covered','unknown','failure'].includes(outcome))assert.equal(rows().length,0);}
        if(outcome==='unknown'){const opened=await view.beginDiscoveryContribution({id:'spawn-'+result.candidate.id,purpose:'spawn-location',candidateId:result.candidate.id,name:result.candidate.name});assert.equal(opened.ok,false);assert.notEqual(JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates.find(candidate=>candidate.id===result.candidate.id).manual,true,'An unknown or stale popup request cannot promote an automatic draft');}
        assert(data.get('eql-eye-of-zomm-contributions-v1'),'Hidden observations remain saved without exposing them');
    });
}
{
    const realNow=Date.now,at=Date.now(),requests=[],sessionReads=[],lookups=[];
    let clock=at,verifier,passive=0;Date.now=()=>clock;
    const linked='Synthetic Dataset Review Opal',savedManual='Synthetic Existing Manual Draft';
    const wikiForPack=pack=>{
        verifier=new verifierModule.ContributionGapVerifier({getPack:()=>pack,now:()=>clock,fetchImpl:async url=>{
            const title=new URL(url).searchParams.get('titles');requests.push(title);
            return new Response(JSON.stringify({query:{pages:[{title,ns:0,missing:true}]}}));
        }});
        return {verifyDiscovery:value=>{passive++;return verifier.check(value);},reviewDiscovery:value=>verifier.check(value,{allowNetwork:true}),
            status:async()=>{sessionReads.push('status');return {authenticated:false};},blueprints:async()=>{sessionReads.push('blueprints');throw Error('synthetic offline');},
            matches:async value=>{lookups.push(value.name);return {matches:[]};}};
    };
    try{
        await workspace({wikiForPack,active:false,manual:true,itemName:savedManual},async({view,dom,data,draft})=>{
            const document=dom.window.document,discoveryPanel=document.querySelector('#contribution-workspace').closest('.view'),characterPanel=document.querySelector('#character-workspace').closest('.view');
            const record=()=>JSON.parse(data.get('eql-eye-of-zomm-contributions-v1')).candidates.find(row=>row.id===draft.id);
            const evidence=row=>({id:row.id,manual:row.manual,title:row.title,name:row.name,notes:row.playerText,createdAt:row.createdAt,hp:row.fields.hp.value,status:row.status});
            const original=evidence(record());
            for(let cursor=1;cursor<=1000;cursor++){
                const event={type:'item-links',items:[linked],at:clock};
                view.consumeLog(event,{live:true,at:clock,cursor,logId:'synthetic-offline',zone:'Synthetic Vale'});
            }
            characterPanel.classList.add('is-active');view.refresh();await tick();
            assert.equal(passive,0,'Closed Discoveries never scans saved log candidates during gameplay or Character browsing');
            characterPanel.classList.remove('is-active');discoveryPanel.classList.add('is-active');view.refresh();await tick();await tick();
            const button=[...document.querySelectorAll('[data-review-gap]')].find(node=>node.textContent.includes(linked));
            assert(button,'Offline observations offer an explicitly labeled review');const checksAtOpen=passive;
            clock+=3600000;for(let i=0;i<12;i++)view.refresh();await tick();
            assert.equal(passive,checksAtOpen,'Repeated active refresh and idle expiry do not rescan the same offline projection');
            assert.equal(document.querySelector('[data-review-gap]'),button,'The tentative row keeps its actual button across idle refreshes');
            assert.deepEqual(requests,[]);assert.deepEqual(sessionReads,[]);assert.deepEqual(lookups,[]);
            button.click();for(let i=0;i<12;i++)await tick();
            assert.deepEqual(requests,[linked],'The explicit button permits just the selected page lookup');
            assert.equal(document.querySelector('[data-candidate-form] h2')?.textContent,linked);
            assert.deepEqual(evidence(record()),original,'A pre-existing manual draft survives gameplay and reviewing a separate item unchanged');
            clock+=60002;view.refresh();await tick();assert.deepEqual(requests,[linked]);assert(document.querySelector('[data-prepare-contribution]').disabled,'Stale review cannot preview or publish');
        });
    }finally{verifier?.dispose();Date.now=realNow;}
}
console.log('Discovery admission: pending/covered/unknown/failed/stale hidden, persisted queue and editor gated, manual/partial reviews preserved, confirmed facts only, exact source/dataset/instance lifetime and disarmed async spawn prompts passed.');
