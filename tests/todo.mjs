import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {changeList,visibleItems,ordered,readList,questIndex} from '../app/todo-model.js';
import {createTodoSession} from '../app/todo-session.js';
import {equipmentTarget,mountTodo} from '../app/todo.js';
import {WikiTodo} from '../desktop/wiki-todo.cjs';

const item={name:'Example Shield',iconId:45,slots:['SECONDARY'],acquisitionSources:[
    {kind:'related',wikiTitle:'Lost_Shield'}, {kind:'related',wikiTitle:'Lost Shield'}, {kind:'drop',wikiTitle:'A skeleton'}]};
const gear=equipmentTarget(item,item.acquisitionSources,{percent:12,character:'Robin'});
const initial=JSON.stringify({version:1,items:[{title:'Travel',notes:'<b>private</b>',slider:true,progress:35}]});
const saved=changeList(initial,{action:'add',...gear});
assert.equal(changeList(saved,{action:'add',...gear}),saved);
assert.equal(ordered(visibleItems(saved))[0].title,item.name);
assert.equal(visibleItems(saved)[0].progress,35);
assert.throws(()=>changeList(saved,{action:'remove',id:'Travel#'}));
assert.throws(()=>readList('null'));
assert.throws(()=>changeList(initial,{action:'add',title:'X',gear:{...gear.gear,icon:'https://example.org'}}));
assert.deepEqual(questIndex([item]),[{title:'Lost Shield',items:[item.name]}]);

const user={id:1,name:'Robin'},status={authenticated:true,user},option='userjs-eql-todo-v1';
let raw=initial,writes=0,reads=0,changed,now=1000;
const api=new WikiTodo({async request(params,opts){
    assert.equal(params.assertuser,user.name);
    if(params.action==='eqlplayers'){
        assert.equal(params.mygear,'1');
        return {eqlplayers:{characters:[{name:'Mage',server:'Test',classes:['WAR','CLR','MAG'],level:42,equipment:[{slot:'Left ear',title:'Ring'}]}]}};
    }
    if(params.action==='options'){
        assert.equal(opts.post,true);
        assert.equal(params.optionname,option);
        assert.equal(params.token,'test');
        raw=params.optionvalue;writes++;
        return {options:'success'};
    }
    reads++;
    return {query:{userinfo:{...user,options:{[option]:raw,other:'private'}},tokens:{csrftoken:'test'}}};
}});
const wiki={todo:p=>api.run(p,()=>true),status:async()=>status,onStatus:cb=>{changed=cb;}};
const dom=new JSDOM('<main></main>',{url:'https://local.example/'});
const storage=dom.window.localStorage;
const session=createTodoSession({storage,wiki,now:()=>now});
const list=await session.refresh();
assert(list.linked);
assert(!JSON.stringify(list).includes('private'));
const first=await session.overlay({command:'list'});
assert.equal(reads,1);
assert(!JSON.stringify(first).includes('notes'));
await session.add(gear);
assert.equal(writes,1);
assert.match(readList(raw).items[1].gear.icon,/Item_45\.png$/);
await assert.rejects(session.overlay({command:'complete',revision:first.revision,index:0,done:true}));
const next=await session.overlay({command:'list'});
await session.overlay({command:'complete',revision:next.revision,index:0,done:true});
assert.equal(readList(raw).items[1].progress,100);
assert.equal(readList(raw).items[0].notes,'<b>private</b>');
raw=initial;
await assert.rejects(session.edit({action:'complete',id:'Travel#',done:true}));
assert.equal(writes,2);
await session.refresh(true);
const old=session.state().serial;
changed({authenticated:false});
assert.equal(session.state().items.length,0);
await assert.rejects(session.overlay({command:'complete',index:0,revision:old,done:true}));
await session.add({title:'Local reminder',task:true});
changed(status);
assert.equal((await session.refresh()).items[0].title,'Travel');
assert.equal((await session.switchList()).items[0].title,'Local reminder');
assert.equal(writes,2);
await assert.rejects(api.run({user:{id:2,name:'Robin'}},()=>true));
session.dispose();

const root=dom.window.document.querySelector('main'),tick=()=>new Promise(r=>setTimeout(r,12));
const ui=mountTodo(root,{storage,wiki,canSync:()=>true,canOverlay:()=>true,icon:()=>'',lookup:()=>null,notify:assert.fail,
    wikiUrl:t=>'https://eqlwiki.com/'+encodeURIComponent(t),getPack:()=>({items:[item]})});
ui.show(true);
await tick();
const el=s=>root.querySelector(s);
el('[data-list-mode="characters"]').click();
await tick();
assert.match(el('.todo-loadout a.todo-edit').href,/User:Robin#eql-character\?name=Mage&server=Test&slot=Left\+ear/);
assert.equal(writes,2);
el('[data-list-mode="quests"]').click();
el('[data-list-add]').click();
await tick();
el('[data-list-mode="list"]').click();
assert.match(root.textContent,/Lost Shield/);
assert(!root.textContent.includes('private'));
el('[data-list-done="0"]').click();
await tick();
assert.equal(readList(raw).items.find(r=>r.title==='Lost Shield').progress,100);
changed({authenticated:false});
await tick();
assert(!root.textContent.includes('Travel'));
assert(el('[data-list-mode="characters"]').hidden);
ui.show(false);ui.dispose();dom.window.close();
console.log('To-do list, linked characters, conflict handling, private overlay and offline isolation passed.');
