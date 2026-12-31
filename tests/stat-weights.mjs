import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {UPGRADE_PRIORITIES} from '../app/upgrade-priorities.js';
import {blendedWeights,rankUpgrades,validateStatWeights} from '../app/upgrade-scores.js';
import {mountUpgradeSuggestions} from '../app/upgrade-suggestions.js';
import {WikiHost,CHANNEL} from '../desktop/wiki-host.cjs';
import {StatWeights} from '../desktop/stat-weights.cjs';
import {PACKAGED_RUNTIME_SOURCES} from '../scripts/packaged-runtime-sources.mjs';

const revision=(revisionId=10,hp=3)=>{
    const weights=structuredClone(UPGRADE_PRIORITIES);
    weights.WAR.HP=hp;
    return {schemaVersion:1,revisionId,weights};
};
for(const mutate of [
    r=>r.schemaVersion=2,r=>r.revisionId=0,r=>r.revisionId=1.1,r=>r.revisionId='10',
    r=>r.revisionId=Number.MAX_SAFE_INTEGER+1,r=>r.unexpected=true,r=>delete r.weights.CLR,
    r=>r.weights.fake={},r=>delete r.weights.BST.AC,r=>r.weights.WAR.extra=0,
    r=>r.weights.WAR.HASTE+=1,r=>r.weights.MNK.HP=-1,r=>r.weights.SHD.HP=10001,
    r=>r.weights.WIZ.HP=Infinity,r=>r.weights.ENC.HP=NaN,r=>r.weights.WAR.HP='3',
    r=>r.weights.ROG.HP=null,r=>Object.keys(r.weights.BER).forEach(k=>r.weights.BER[k]=0)
]){
    const r=revision();mutate(r);assert.equal(validateStatWeights(r),null,String(mutate));
}
for(const bad of [null,1,{},[],undefined])assert.equal(validateStatWeights(bad),null);
const source=revision(),active=validateStatWeights(source);
assert.deepEqual(Object.keys(active),['revisionId','weights']);
source.weights.WAR.HP=42;
assert.equal(active.weights.WAR.HP,3);
assert.equal(blendedWeights(['WAR','CLR'],active.weights).HP,2.4);
const gear={classes:['WAR','CLR'],slots:[{id:'head',current:{stats:{HP:10}},options:[{stats:{HP:15}}]}]};
assert.equal(rankUpgrades(gear,{priorities:active.weights}).rows[0].gain,12);
assert.equal(rankUpgrades(gear).rows[0].gain,4.5);

const stateDir=await mkdtemp(join(tmpdir(),'eoz-weights-')),origin='http://127.0.0.1:5731';
const window={isDestroyed:()=>false,webContents:{mainFrame:{url:origin+'/'}}};
const event={sender:window.webContents,senderFrame:window.webContents.mainFrame};
const handlers=new Map(),calls=[];
let host,enabled=true,now=0,answer=async()=>Response.json({eqlstatweights:revision()},{headers:{'X-EQL-Device-Status':'accepted'}});
const session={fetch:async url=>{
    assert.equal(new URL(url).searchParams.get('meta'),'userinfo');
    return Response.json({query:{userinfo:{id:7,name:'Synthetic account',rights:[]}}},
        {headers:{'X-EQL-Device-IP':'203.0.113.2','X-EQL-Device-Link':'synthetic-token'}});
}};
const publicSession={fetch:async(url,init)=>{calls.push({url,init});return answer(init);}};
const electron={
    session:{fromPartition:name=>name==='eye-of-zomm-wiki-public'?publicSession:session},
    ipcMain:{handle:(name,fn)=>handlers.set(name,fn),removeHandler:name=>handlers.delete(name)}
};
try{
    host=new WikiHost({electron,origin,stateDir,getMainWindow:()=>window,
        isFeatureEnabled:key=>key==='character'||key==='items'&&enabled});
    host.statWeights.now=()=>now;
    const invoke=handlers.get(CHANNEL),load=()=>invoke(event,'stat-weights-refresh');
    assert.equal(await invoke(event,'stat-weights-cache'),null);
    assert.equal(calls.length,0);
    await assert.rejects(invoke({...event,senderFrame:{}},'stat-weights-refresh'),/main app/);
    await assert.rejects(invoke(event,'stat-weights-refresh',{url:'https://example.org'}),/arguments/);
    enabled=false;assert.equal(await load(),null);enabled=true;
    const [one,two]=await Promise.all([load(),load()]);
    assert.deepEqual(one,revision());assert.deepEqual(one,two);
    assert.deepEqual(await load(),one);assert.equal(calls.length,1);
    const {url,init}=calls[0],target=new URL(url);
    assert.equal(target.origin+target.pathname,'https://eqlwiki.com/api.php');
    assert.deepEqual(Object.fromEntries(target.searchParams),{action:'eqlstatweights',format:'json',formatversion:'2',errorformat:'plaintext'});
    assert.equal(init.credentials,'omit');assert.equal(init.useSessionCookies,false);assert.equal(init.method,'GET');
    assert.equal(init.redirect,'error');assert.equal(init.body,undefined);assert.match(init.headers['X-EQL-Device'],/^v2\./);
    assert.deepEqual(await new StatWeights({stateDir}).cached(),revision());
    for(const data of [null,{...revision(11),weights:{}},revision(9),revision(10,7)]){
        now+=400_000;
        answer=async()=>Response.json({eqlstatweights:data},{headers:{'X-EQL-Device-Status':'accepted'}});
        assert.deepEqual(await load(),one);
    }
    now+=400_000;answer=async()=>{throw Error('offline');};
    assert.deepEqual(await load(),one);
    now+=400_000;answer=async()=>Response.json({eqlstatweights:revision(12)},{headers:{'X-EQL-Device-Status':'accepted'}});
    assert.deepEqual(await load(),revision(12));
    assert.deepEqual(JSON.parse(await readFile(host.statWeights.file,'utf8')),revision(12));
    now+=400_000;
    let signal;
    const requested=new Promise(start=>{
        answer=init=>new Promise((resolve,reject)=>{
            signal=init.signal;signal.addEventListener('abort',()=>reject(signal.reason));start();
        });
    });
    const pending=load();await requested;
    enabled=false;host.featuresChanged();assert(signal.aborted);
    assert.deepEqual(await pending,revision(12));
    await writeFile(host.statWeights.file,'{}');
    assert.equal(await new StatWeights({stateDir}).cached(),null);
    const exposed={},ipcCalls=[];
    vm.runInNewContext(await readFile(new URL('../desktop/preload.cjs',import.meta.url),'utf8'),{require:()=>({
        contextBridge:{exposeInMainWorld:(key,value)=>exposed[key]=value},
        ipcRenderer:{invoke:(...args)=>ipcCalls.push(args),on(){}}
    })});
    exposed.eyeOfZommWiki.cachedStatWeights('unused');
    exposed.eyeOfZommWiki.refreshStatWeights('unused');
    assert.deepEqual(ipcCalls,[[CHANNEL,'stat-weights-cache'],[CHANNEL,'stat-weights-refresh']]);
}finally{
    host?.dispose();await rm(stateDir,{recursive:true,force:true});
}

const dom=new JSDOM('<main class="content"><section></section></main>'),root=dom.window.document.querySelector('section');
const find=s=>root.querySelector(s);
const items=['Original','Upgrade'].map((name,i)=>({name,wikiTitle:name,classes:['WAR'],slots:['HEAD'],stats:{HP:i?150:100}}));
const snapshot={metadata:{classes:['WAR','CLR'],level:50,name:'Tester'},equipment:{head:'a'},candidates:[{id:'a',name:'Original'}]};
const plans={matched:true,id:'one',revision:1,data:{snapshot,profile:'one'},get:()=>({locks:[],stars:[]}),owned:()=>null};
const args={pack:{items,meta:{version:'sample'},npcs:[],zones:[]},profile:{classes:['WAR','CLR']},era:'Classic'};
let reads=0,deliver;
const env={plans,itemIconHtml:()=>'',wikiUrl:title=>'https://eqlwiki.com/'+encodeURIComponent(title),
    cachedWeights:async()=>revision(),refreshWeights:()=>{reads++;return new Promise(resolve=>{deliver=resolve;});}};
const wait=()=>new Promise(done=>setTimeout(done,20));
const view=mountUpgradeSuggestions(root,env);
assert.equal(reads,0);
view.render(args);await wait();
assert.equal(reads,1);assert(find('.up-row'));
assert(find('.up-help a[href="https://eqlwiki.com/Stat_weights"]'));
assert.match(find('.up-help').textContent,/Revision 10/);
const hpRow=()=>[...find('.up-help tbody tr').cells].map(el=>el.textContent);
assert.deepEqual(hpRow(),['HP','3','1','2.4']);
find('.up-help').open=true;
const input=find('[data-up-search]');
input.value='upgrade';input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
find('.up-row details').open=true;
root.parentElement.scrollTop=73;
deliver(revision(11,5));await wait();view.render(args);
assert.equal(reads,1);assert.equal(find('[data-up-search]'),input);
assert.deepEqual(hpRow(),['HP','3','1','2.4']);
assert.match(find('[data-up-weights]').textContent,/11/);
find('[data-up-weights]').click();await wait();
assert(find('[data-up-weights]').hidden);assert(find('.up-help').open);assert(find('.up-row details').open);
assert.equal(root.parentElement.scrollTop,73);assert.equal(find('[data-up-search]').value,'upgrade');
assert.deepEqual(hpRow(),['HP','5','1','3.9']);
assert.match(find('.up-help').textContent,/Revision 11/);
view.close();view.render(args);await wait();
assert.match(find('.up-help').textContent,/Revision 11/);
deliver(revision(12,7));await wait();view.close();view.render(args);await wait();
assert.match(find('.up-help').textContent,/Revision 12/);
view.close();
const fallback=mountUpgradeSuggestions(root,{...env,cachedWeights:async()=>null,refreshWeights:async()=>{throw Error('offline');}});
fallback.render(args);await wait();assert.match(find('.up-help').textContent,/Bundled estimates/);
assert.deepEqual(hpRow(),['HP','1','1','0.9']);fallback.close();dom.window.close();
for(const name of ['desktop/stat-weights.cjs','desktop/wiki-host.cjs','desktop/preload.cjs','app/upgrade-scores.js','app/upgrade-priorities.js']){
    assert(PACKAGED_RUNTIME_SOURCES.includes(name),name);
}
console.log('Stat weights passed. Signed public GET, strict schema, offline cache, revision pinning, blended scores and UI state verified.');
