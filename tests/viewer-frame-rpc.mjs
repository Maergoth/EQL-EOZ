import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {postViewerRouteReady} from '../app/viewer-frame-rpc.js';
import {viewerFrameUrl,viewerParentOrigin,prepareViewerBridge,viewerFrameApi,isViewerFrameMessage,releaseViewerBridge,syncViewerFrameAppearance,installViewerFrameServer} from '../app/viewer-frame-rpc.js';
const {JSDOM}=createRequire(import.meta.url)('jsdom');
const parentUrl=new URL('http://127.0.0.1:53147/'),childUrl=new URL('http://localhost:53147/zoneviewer/viewer.html?isolated=1');
assert.equal(viewerFrameUrl('./zoneviewer/viewer.html',parentUrl,true),childUrl.href);
assert.equal(viewerFrameUrl('./zoneviewer/viewer.html',parentUrl,false),'http://127.0.0.1:53147/zoneviewer/viewer.html');
assert.equal(viewerParentOrigin(childUrl),parentUrl.origin);
const saved=new Map(['location','addEventListener','removeEventListener','eyeOfZommViewerProcess'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
const parent=new EventTarget();let stopped=0;
Object.defineProperty(globalThis,'location',{configurable:true,value:parentUrl});
globalThis.addEventListener=parent.addEventListener.bind(parent);globalThis.removeEventListener=parent.removeEventListener.bind(parent);
globalThis.eyeOfZommViewerProcess={stop:async()=>{stopped++;return true;}};
const emit=(target,details)=>{const event=new Event('message');Object.assign(event,details);target.dispatchEvent(event);};
const documentPair=[new JSDOM('<html><head></head><body></body></html>',{url:parentUrl.href}),new JSDOM('<html><head></head><body></body></html>',{url:childUrl.href})];
let stopServer,frame;
try{
    const outgoing=[],incoming=[],calls=[],child=new EventTarget();child.location=childUrl;
    frame=new EventTarget();frame.dataset={};frame.getAttribute=name=>name==='src'?childUrl.href:null;
    const parentProxy={postMessage(data,origin){assert.equal(origin,parentUrl.origin);incoming.push(data);emit(parent,{data:structuredClone(data),origin:childUrl.origin,source:frame.contentWindow});}};
    frame.contentWindow={postMessage(data,origin){assert.equal(origin,childUrl.origin);outgoing.push(data);emit(child,{data:structuredClone(data),origin:parentUrl.origin,source:parentProxy});}};
    child.parent=parentProxy;
    prepareViewerBridge(frame,childUrl.href);assert.equal(viewerFrameApi(frame),null,'The proxy is unavailable until its exact child handshake');
    emit(parent,{data:{channel:'eoz-map-frame-v1',type:'ready'},origin:parentUrl.origin,source:frame.contentWindow});
    assert.equal(viewerFrameApi(frame),null,'A different origin cannot acknowledge readiness');
    let zone='',location=null,finish;
    const api={status:()=>({mounted:true,zone,location}),overlayNavigation:()=>zone?{points:[{x:0,y:0,z:0},{x:1,y:0,z:1}]}:null,
        async loadZone(value){calls.push(['loadZone',value]);if(value==='pending')await new Promise(resolve=>{finish=resolve;});zone=value;return {ok:true};},
        syncLocation(value){calls.push(['syncLocation',value]);location=value;return {ok:true,mode:'first'};},
        setRareMobs(value){calls.push(['setRareMobs',value]);return {ok:true};}
    };
    stopServer=installViewerFrameServer(api,{window:child,document:documentPair[1].window.document});
    const proxy=viewerFrameApi(frame);assert(proxy);
    assert.equal((await proxy.loadZone('synthetic')).ok,true);
    assert.equal(proxy.status().zone,'synthetic','The status snapshot updates before the async operation resolves');
    assert.equal((await proxy.syncLocation({x:2,y:3,z:4})).mode,'first');
    assert.deepEqual(proxy.status().location,{x:2,y:3,z:4});assert.equal(proxy.overlayNavigation().points.length,2);
    const routeEvent={type:'eoz-route-candidate-ready',name:'Keeper',distance:18};
    const points=[{x:0,y:0,z:0},{x:8,y:3,z:0},{x:18,y:3,z:0}];
    const published=[];
    api.overlayNavigation=()=>({points});
    parent.addEventListener('message',event=>{
        if(event.data?.type===routeEvent.type && isViewerFrameMessage(event,frame))published.push(proxy.overlayNavigation());
    });
    const requests=outgoing.length;
    postViewerRouteReady(routeEvent,api,child);
    assert.deepEqual(published,[{points}],'Background completion publishes the new line before the next heartbeat');
    assert.equal(outgoing.length,requests,'The owner needs no follow-up RPC');
    const stale={...incoming.at(-1),state:{navigation:null}};
    emit(parent,{data:stale,origin:parentUrl.origin,source:frame.contentWindow});
    emit(parent,{data:stale,origin:childUrl.origin,source:{}});
    assert.deepEqual(proxy.overlayNavigation(),{points},'Only the exact viewer can update cached route points');
    postViewerRouteReady({...routeEvent,name:'x'.repeat(2*1024*1024)},api,child);
    assert.equal(published.length,1,'Oversized background updates stay in the viewer');
    const pending=proxy.loadZone('pending');let settled=false;pending.then(()=>{settled=true;});
    const request=outgoing.at(-1),forged={channel:'eoz-map-frame-v1',type:'response',id:request.id,result:{ok:false},state:{status:{zone:'forged'}}};
    emit(parent,{data:forged,origin:childUrl.origin,source:{}});emit(parent,{data:forged,origin:parentUrl.origin,source:frame.contentWindow});
    await Promise.resolve();assert.equal(settled,false);assert.equal(proxy.status().zone,'synthetic');
    finish();await pending;assert.equal(proxy.status().zone,'pending');
    const before=calls.length;
    emit(child,{origin:parentUrl.origin,source:{},data:{channel:'eoz-map-frame-v1',type:'request',id:'foreign',method:'setRareMobs',args:[[]]}});
    emit(child,{origin:childUrl.origin,source:parentProxy,data:{channel:'eoz-map-frame-v1',type:'request',id:'foreign-origin',method:'setRareMobs',args:[[]]}});
    emit(child,{origin:parentUrl.origin,source:parentProxy,data:{channel:'eoz-map-frame-v1',type:'request',id:'unsupported',method:'selectFolder',args:[]}});
    assert.equal(calls.length,before,'Only allowed methods from the exact owner frame execute');
    assert(!incoming.some(value=>['foreign','foreign-origin','unsupported'].includes(value.id)));
    assert.equal(isViewerFrameMessage({origin:childUrl.origin,source:frame.contentWindow},frame),true);
    assert.equal(isViewerFrameMessage({origin:parentUrl.origin,source:frame.contentWindow},frame),false);
    const parentDocument=documentPair[0].window.document;
    Object.assign(parentDocument.documentElement.dataset,{fontFamily:'system',fontSize:'20',fontMultiplier:'1'});
    parentDocument.documentElement.style.setProperty('--bg2','#010203');
    await syncViewerFrameAppearance(frame,parentDocument);
    assert.equal(documentPair[1].window.document.documentElement.style.getPropertyValue('--eoz-control-background'),'#010203');
    assert.equal(documentPair[1].window.document.documentElement.dataset.fontSize,'20');
    const abandoned=proxy.loadZone('pending');releaseViewerBridge(frame);
    await assert.rejects(abandoned,/connection closed/);assert.equal(stopped,1);
    finish();await Promise.resolve();
    await assert.rejects(proxy.syncLocation({x:0,y:0,z:0}),/connection closed/);
    console.log('Viewer RPC: exact cross-site owner, bounded allowed operations, async results with status/navigation cache, appearance, forged-message refusal and released-request cancellation passed.');
}finally{
    stopServer?.();if(frame)releaseViewerBridge(frame);for(const dom of documentPair)dom.window.close();
    for(const [name,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
}
