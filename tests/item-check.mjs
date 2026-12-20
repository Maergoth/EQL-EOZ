import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {ItemCheck} from '../desktop/item-check.cjs';
import {examinedItem,compareExaminedItem,applyItemCorrections} from '../app/item-check.js';
import {mountItemCheck} from '../app/item-check-view.js';
import {parseScreenRead} from '../app/screen-read-parser.js';
import {FEATURE_IDS,needsLog,needsCatalog} from '../app/feature-registry.js';

const minimal=Object.fromEntries(FEATURE_IDS.map(key=>[key,key==='screenReading']));
assert(!needsLog(minimal)&&!needsCatalog(minimal));
assert(needsLog({...minimal,combat:true})&&!needsCatalog({...minimal,combat:true}));
assert(needsLog({...minimal,contributions:true})&&needsCatalog({...minimal,contributions:true}));
const sample=(name='Test Blade',stats='No Trade\nAC: 9\nHP: 18\nStrength: 4\nSlot: PRIMARY\nWeight: 3.5\nSize: SMALL')=>
    parseScreenRead({text:'Item: '+name+'\n'+stats+'\nDone',confidence:92,owner:'item-check'})[0];
const article=(stats,title='Test Blade')=>({title,namespace:0,pageId:6,revision:13,content:
    '<onlyinclude>{{Itempage\n|itemname='+title+'\n|statsblock='+stats+'\n|notes=Keep NODROP and AC: 2 here.\n}}</onlyinclude>\n[[Category:Test]]'});
const page=article('MAGIC ITEM NODROP<br>\nAC: 2 HP: +18<br>STR: +3 SV FIRE: +5<br>Weight: 3.5 Size: SMALL<br>Slot: PRIMARY<br>Effect: [[Magic|Strength: 17]]');
const item=examinedItem(sample()),diff=compareExaminedItem(item,page);
assert.deepEqual([...diff.patches.keys()].sort(),['ac','flags','str','weight-label']);
assert.equal(diff.rows.find(r=>r.id==='hp').kind,'Match');
assert.equal(diff.rows.find(r=>r.id==='flags').kind,'Formatting');
assert.equal(diff.rows.find(r=>r.id==='resistFire').kind,'Check in game');
assert.equal(applyItemCorrections(page.content,diff.patches,['str','ac','flags']),page.content
    .replace('ITEM NODROP','ITEM, No Trade').replace('AC: 2 HP','AC: 9 HP').replace('STR: +3','STR: +4'));
const lore=examinedItem(sample('Test Blade','Lore Equipped, No Trade, Placeable\nAC: 9'));
for(const flags of ['LORE ITEM NO DROP','NODROP LORE ITEM','LORE ITEM NO TRADE, Placeable']){
    const old=article(flags+'<br>AC: 9'),changes=compareExaminedItem(lore,old);
    const expected='Lore Equipped, No Trade'+(flags.includes('Placeable')?', Placeable':'');
    assert.equal(applyItemCorrections(old.content,changes.patches,['flags']),old.content.replace(flags,expected));
}
for(const keys of [[],['hp'],['str','str'],['ac','notes']])assert.throws(()=>applyItemCorrections(page.content,diff.patches,keys));
const short=article('AC: 9'),added=compareExaminedItem(item,short);
assert.match(applyItemCorrections(short.content,added.patches,['hp','str']),/AC: 9<br>\n(?:HP: 18<br>\nSTR: 4|STR: 4<br>\nHP: 18)<br>/);
for(const raw of ['AC: 2 + 5','AC: 2\nAC: 3','AC: 2 {{extra}}','<!--\nAC: 2\n-->','<nowiki>\nAC: 2\n</nowiki>']){
    assert(!compareExaminedItem(item,article(raw)).patches.has('ac'),raw);
}
assert.throws(()=>compareExaminedItem(item,{content:page.content+page.content}),/single Itempage/);
assert.equal(examinedItem(sample('User:Bad')),null);
assert.equal(examinedItem(sample('A|B')),null);
assert.equal(examinedItem(sample('Test Blade','')),null);
assert.equal(examinedItem(sample('Test Blade +3')).title,'Test Blade');
for(const record of [sample('Test Blade +3'),sample('Test Blade (Augmented)'),sample('Test Blade','AC: 15\nModified: yes')])
    assert.equal(compareExaminedItem(examinedItem(record),page).patches.size,0);
const conflict=examinedItem(sample('Test Blade','AC: 5\nAC: 9\nHP: 12'));
assert(!compareExaminedItem(conflict,page).patches.has('ac'));

let enabled=false,edits=false,at=100000,triggers=0,records=[sample()],failure=false,respond;
const calls=[],keys=new Map();
const service=new ItemCheck({key:'Ctrl+Shift+Y',enabled:()=>enabled,canEdit:()=>edits,now:()=>at,
    shortcut:{register(key,fn){keys.set(key,fn);return true;},unregister:key=>keys.delete(key)},trigger:()=>triggers++,save:async()=>{},show(){},
    capture:{readOpenItems:async()=>records,cancelItemCheck(){}},
    client:{async page(title,options){
        calls.push(title);assert.equal(options.anonymous,true);assert(options.resolveRedirects);
        if(failure)throw Object.assign(Error('offline'),{retryAfterMs:30000});
        if(title==='Pending Blade')return new Promise(resolve=>{respond=resolve;});
        return title===page.title?page:{namespace:0,title,missing:true};
    }}
});
const start=()=>service.handle('check-start');
assert.equal(keys.size,0);
await assert.rejects(start(),/Enable Screen/);
enabled=true;service.sync();
await assert.rejects(service.configure('Ctrl+Shift+O'),/supported/);
const hotkey=keys.get('Ctrl+Shift+Y');hotkey();hotkey();assert.equal(triggers,1);
const checked=await start();
assert(!checked.cached);assert((await start()).cached);
assert.equal(calls.length,1);
await assert.rejects(service.handle('check-preview',{id:checked.id,selected:['ac'],confirmedBase:true}),/again/);
const again=await start();
await assert.rejects(service.handle('check-preview',{id:again.id,selected:['ac'],confirmedBase:true}),/Wiki contributions/);
edits=true;
await assert.rejects(service.handle('check-preview',{id:again.id,selected:['ac']}),/original base/);
records=[sample('New Blade')];
await assert.rejects(start(),/Wait 5/);assert.equal(calls.length,1);
at+=5000;records.push(sample('Other Blade'));
const multi=await start();
assert.deepEqual(multi.choices,['New Blade','Other Blade']);assert.equal(calls.length,1);
const missing=await service.handle('check-select',{id:multi.id,index:1});
assert.deepEqual(calls,['Test Blade','Other Blade']);
assert(missing.missing);assert.equal(missing.draft.ac,9);
records=[sample('Other Blade +1')];assert.deepEqual((await start()).draft,{});
records=[];await assert.rejects(start(),/No item/);assert.equal(calls.length,2);
at+=61000;failure=true;records=[sample()];
await assert.rejects(start(),/could not finish/);
failure=false;at+=16000;await assert.rejects(start(),/Wait 14/);assert.equal(calls.length,3);
at+=15000;records=[sample('Pending Blade')];
const pending=start();
while(!respond)await new Promise(resolve=>setImmediate(resolve));
await assert.rejects(start(),/in progress/);
enabled=false;service.sync();hotkey();assert.equal(triggers,1);
assert.equal(keys.size,0);respond(page);
await assert.rejects(pending,/canceled/);
service.dispose();

const {window}=new JSDOM('<div id="root"></div>'),doc=window.document,find=selector=>doc.querySelector(selector);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
window.HTMLDialogElement.prototype.close=function(){this.open=false;this.onclose?.();};
let incoming=checked,keyListener,preview,submitted,draft;
const capture={itemCheckStatus:async()=>({available:true}),onCheckOpenItem(fn){keyListener=fn;return ()=>{};},
    onStatus:()=>()=>{},checkOpenItem:async()=>incoming,closeItemCheck:async()=>{},previewItemChanges:async value=>{
        preview=value;
        return {id:'p',reviewDigest:'d',expectedUser:{name:'Reviewer'},warnings:[],blockers:[],
            pages:[{title:'Test Blade',baseRevision:13,beforeText:page.content,afterText:'<b>literal source</b>'}]};
    }};
const view=mountItemCheck({root:find('#root'),capture,source:()=>({}),enabled:()=>true,openDraft:(name,fields)=>{draft={name,fields};return true;},
    wiki:{submitPlan:async value=>{submitted=value;return {status:'submitted',pages:[page]};}}});
await tick();assert(!find('dialog').open);keyListener();await tick();
assert(find('dialog').open);assert.equal(doc.querySelectorAll('[data-change]:checked').length,0);
find('[data-change][value=ac]').click();assert(find('[data-preview-item]').disabled);
find('[data-confirm-base]').click();find('[data-preview-item]').click();await tick();
assert.deepEqual(preview.selected,['ac']);assert(!submitted);assert(find('[data-publish-item]').disabled);assert(!find('pre b'));
find('[data-change][value=str]').click();assert(!find('[data-publish-item]'));
find('[data-preview-item]').click();await tick();find('[data-confirm-edit]').click();find('[data-publish-item]').click();await tick();
assert.deepEqual(submitted,{planId:'p',reviewDigest:'d'});
find('[data-check-close]').click();incoming=missing;keyListener();await tick();assert(!draft);
find('[data-new-draft]').click();assert.equal(draft.name,'Other Blade');assert.equal(draft.fields.ac,9);
view.dispose();window.close();
console.log('Open item OCR, local queue prerequisites, bounded live requests, selective edits, duplicate/modified fields and review gates passed.');
