import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import {defaultBrowseEra} from '../app/contribution-era.js';
import {needsCatalog} from '../app/feature-registry.js';

const source=await readFile(new URL('../app/app.js',import.meta.url),'utf8');
const loaderStart=source.indexOf('async function loadPack('),loaderEnd=source.indexOf('async function connectBridge()',loaderStart);
const pollStart=source.indexOf('async function checkForDesktopPackRefresh()'),pollEnd=source.indexOf('function schedulePoll(',pollStart);
assert(loaderStart>=0&&loaderEnd>loaderStart&&pollStart>=0&&pollEnd>pollStart,'Renderer loader and timer remain available for behavioral testing');
const rendererFunctions=source.slice(loaderStart,loaderEnd)+source.slice(pollStart,pollEnd);
const tests=[];
const test=(name,run)=>tests.push({name,run});
const data=(version,manifestVersion)=>({meta:{schemaVersion:3,version,...(manifestVersion?{manifestVersion}:{})},zones:[{name:'Synthetic Zone'}],npcs:[],items:[]});
const info=revision=>({productionPack:true,packFileRevision:revision,dataPack:{version:'native-manifest',lastStatus:'cached'}});
const response=(value,revision='')=>new Response(typeof value==='string'?value:JSON.stringify(value),{headers:{'content-type':'application/json',...(revision?{'X-Eye-Of-Zomm-Pack-Revision':revision}:{})}});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};

function fixture(options={}){
    let currentInfo=options.info||info('file-1'),primary=options.primary||(()=>response(data('cached'),'file-1'));
    const calls=[],logs=[],schedules=[];
    let renders=0;
    const context=vm.createContext({
        needsCatalog,features:{},catalogEpoch:0,
        pack:{meta:{},zones:[],npcs:[],items:[]},basePack:null,packLoadPromise:null,packLoadRequestedRevision:'',handledPackFileRevision:'',bridgeInfo:null,
        liveEntrySnapshot:{schemaVersion:1,entries:[]},applyLiveWikiOverlay:value=>value,parser:{},settings:{},loggedZoneName:()=>'',defaultBrowseEra,
        fetch:async(url,request)=>{
            calls.push({url,request});
            if(url.endsWith('eye-of-zomm-pack.json'))return primary();
            if(options.fallback)return options.fallback(url);
            return response(data('bundled','bundled-manifest'));
        },
        api:async path=>{assert.equal(path,'/api/info');return structuredClone(currentInfo);},
        rebuildPackIndexes(){},buildEraSelect(){},buildItemSlotSelect(){},renderAll(){renders++;},$:()=>({textContent:''}),
        recordAppLog:(...args)=>logs.push(args),renderPackSyncStatus(){},schedulePackRefreshCheck:delay=>schedules.push(delay)
    });
    vm.runInContext(rendererFunctions,context,{filename:'app/app.js:pack-loader'});
    const api=vm.runInContext('({loadPack,checkForDesktopPackRefresh})',context);
    return {context,calls,logs,schedules,...api,
        setInfo:value=>{currentInfo=value;},setPrimary:value=>{primary=value;},
        primaryReads:()=>calls.filter(call=>call.url.endsWith('eye-of-zomm-pack.json')).length,
        renders:()=>renders
    };
}

test('unchanged cached bytes with stale or missing manifest metadata are parsed once across timed polls',async()=>{
    for(const startupLoad of [true,false]){
        const f=fixture();
        if(startupLoad)await f.loadPack();
        for(let index=0;index<10;index++)await f.checkForDesktopPackRefresh();
        assert.equal(f.primaryReads(),1);
        assert.equal(f.renders(),1);
        assert.equal(f.context.handledPackFileRevision,'file-1');
        assert.equal(f.schedules.length,10);
        assert(f.schedules.every(delay=>delay===30000));
    }
});

test('a genuinely replaced file loads even when the native manifest version stays unchanged',async()=>{
    const f=fixture({primary:()=>response(data('first','native-manifest'),'file-1')});
    await f.loadPack();
    f.setInfo(info('file-2'));
    f.setPrimary(()=>response(data('second','native-manifest'),'file-2'));
    await f.checkForDesktopPackRefresh();
    await f.checkForDesktopPackRefresh();
    assert.equal(f.context.pack.meta.version,'second');
    assert.equal(f.primaryReads(),2);
});

test('only the response bytes identify a handled generation when status races a same-manifest replacement',async()=>{
    const f=fixture({info:info('file-2'),primary:()=>response(data('first','native-manifest'),'file-1')});
    await f.loadPack(info('file-2'));
    assert.equal(f.context.handledPackFileRevision,'file-1');
    f.setPrimary(()=>response(data('second','native-manifest'),'file-2'));
    await f.checkForDesktopPackRefresh();
    assert.equal(f.context.pack.meta.version,'second');
    assert.equal(f.primaryReads(),2);
    // Conversely, a response newer than its status snapshot is already handled.
    f.setPrimary(()=>response(data('third'),'file-3'));
    await f.loadPack(info('file-2'),{force:true});
    f.setInfo(info('file-3'));
    await f.checkForDesktopPackRefresh();
    assert.equal(f.context.pack.meta.version,'third');
    assert.equal(f.primaryReads(),3);
});

test('startup and concurrent timer loads share one pending parse',async()=>{
    const gate=deferred(),entered=deferred();
    const f=fixture({primary:()=>({ok:true,headers:new Headers({'X-Eye-Of-Zomm-Pack-Revision':'file-1'}),json:async()=>{entered.resolve();await gate.promise;return data('cached');}})});
    const startup=f.loadPack();
    await entered.promise;
    const callers=Array.from({length:8},()=>f.loadPack(info('file-1')));
    gate.resolve();
    await Promise.all([startup,...callers]);
    assert.equal(f.primaryReads(),1);
    assert.equal(f.renders(),1);
    assert.equal(f.context.packLoadPromise,null);
});

test('newer concurrent requests wait for one follow-up parse and capture their revision before awaiting',async()=>{
    const gate=deferred(),entered=deferred();
    let reads=0,active=0,maxActive=0;
    const f=fixture({primary:()=>{
        const revision=++reads===1?'file-1':'file-2';
        return {ok:true,headers:new Headers({'X-Eye-Of-Zomm-Pack-Revision':revision}),json:async()=>{
            active++;maxActive=Math.max(maxActive,active);
            if(revision==='file-1'){entered.resolve();await gate.promise;}
            active--;return data(revision);
        }};
    }});
    const first=f.loadPack(info('file-1'));
    await entered.promise;
    const snapshot=info('file-2'),newer=f.loadPack(snapshot);
    snapshot.packFileRevision='mutated-after-request';
    const others=Array.from({length:5},()=>f.loadPack(info('file-2')));
    gate.resolve();
    await Promise.all([first,newer,...others]);
    assert.equal(f.primaryReads(),2);
    assert.equal(maxActive,1);
    assert.equal(f.context.pack.meta.version,'file-2');
    assert.equal(f.context.handledPackFileRevision,'file-2');
});

test('explicit refresh retries the same file while idle',async()=>{
    const f=fixture();
    await f.loadPack(info('file-1'));
    await f.loadPack(info('file-1'));
    assert.equal(f.primaryReads(),1);
    await f.loadPack(info('file-1'),{force:true});
    assert.equal(f.primaryReads(),2);
});

test('unchanged invalid JSON and schemas retain bundled data and retry on manual refresh or changed bytes',async()=>{
    for(const invalid of ['{"unfinished":',data('bad-schema')]){
        if(typeof invalid==='object')invalid.meta.schemaVersion='invalid';
        const f=fixture({primary:()=>response(invalid,'file-1')});
        for(let index=0;index<10;index++)await f.checkForDesktopPackRefresh();
        assert.equal(f.primaryReads(),1);
        assert.equal(f.context.pack.meta.version,'bundled');
        assert.equal(f.context.handledPackFileRevision,'file-1');
        await f.loadPack(info('file-1'),{force:true});
        assert.equal(f.primaryReads(),2);
        f.setInfo(info('file-2'));
        f.setPrimary(()=>response(data('repaired'),'file-2'));
        await f.checkForDesktopPackRefresh();
        assert.equal(f.context.pack.meta.version,'repaired');
        assert.equal(f.primaryReads(),3);
    }
});

test('transient request, HTTP and body-read failures remain retryable',async()=>{
    const failures=[
        ()=>{throw new TypeError('Synthetic network failure');},
        ()=>new Response('Unavailable',{status:503,headers:{'X-Eye-Of-Zomm-Pack-Revision':'file-1'}}),
        ()=>({ok:true,headers:new Headers({'X-Eye-Of-Zomm-Pack-Revision':'file-1'}),json:async()=>{throw new TypeError('Synthetic interrupted body');}})
    ];
    for(const primary of failures){
        const f=fixture({primary});
        for(let index=0;index<3;index++)await f.checkForDesktopPackRefresh();
        assert.equal(f.primaryReads(),3);
        assert.equal(f.context.handledPackFileRevision,'');
        assert.equal(f.context.pack.meta.version,'bundled');
    }
});

test('same-generation failed loads share their rejection and release the loader for a later retry',async()=>{
    const gate=deferred(),entered=deferred();
    const f=fixture({primary:async()=>{entered.resolve();await gate.promise;throw new Error('Synthetic request failure');},fallback:()=>{throw new Error('Synthetic missing fallback');}});
    const first=f.loadPack(info('file-1'));
    await entered.promise;
    const results=Promise.allSettled([first,...Array.from({length:5},()=>f.loadPack(info('file-1')))]);
    gate.resolve();
    assert((await results).every(result=>result.status==='rejected'));
    assert.equal(f.primaryReads(),1);
    assert.equal(f.context.packLoadPromise,null);
    f.setPrimary(()=>response(data('recovered'),'file-1'));
    await f.loadPack(info('file-1'));
    assert.equal(f.context.pack.meta.version,'recovered');
    assert.equal(f.primaryReads(),2);
});

test('older bridges without revision metadata retain the manifest refresh fallback',async()=>{
    const f=fixture({info:{productionPack:true,dataPack:{version:'native-manifest'}},primary:()=>response(data('cached','native-manifest'))});
    await f.loadPack();
    await f.checkForDesktopPackRefresh();
    assert.equal(f.primaryReads(),1);
    f.setInfo({productionPack:true,dataPack:{version:'new-manifest'}});
    f.setPrimary(()=>response(data('updated','new-manifest')));
    await f.checkForDesktopPackRefresh();
    await f.checkForDesktopPackRefresh();
    assert.equal(f.context.pack.meta.version,'updated');
    assert.equal(f.primaryReads(),2);
});

let failures=0;
for(const {name,run}of tests){
    try{await run();console.log(`PASS renderer pack refresh: ${name}`);}
    catch(error){failures++;console.error(`FAIL renderer pack refresh: ${name}\n${error.stack}`);}
}
if(failures)process.exitCode=1;
