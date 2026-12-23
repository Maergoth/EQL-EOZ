import {inheritViewerAppearance} from './appearance.js';

const CHANNEL='eoz-map-frame-v1',connections=new WeakMap();
const METHODS=['useConfiguredFolder','loadZone','syncLocation','clearPlayerLocation','setAutoZ','setRareMobs','setActiveRareMob','setView','resolveMapDestination','pathTo','clearPath','resize','dispose'];
const MAX_MESSAGE=2*1024*1024;
const bounded=value=>{try{return JSON.stringify(value).length<=MAX_MESSAGE;}catch{return false;}};

export function viewerFrameUrl(source='./zoneviewer/viewer.html',location=globalThis.location,native=Boolean(globalThis.eyeOfZommAppLog)){
    const url=new URL(source,location.href);
    if(native&&location.hostname==='127.0.0.1'){url.hostname='localhost';url.search='?isolated=1';}
    return url.href;
}
export function viewerParentOrigin(location=globalThis.location){
    return location.hostname==='localhost'&&new URLSearchParams(location.search).get('isolated')==='1'?`http://127.0.0.1:${location.port}`:location.origin;
}
export function postViewerEvent(value,window=globalThis.window){
    window.parent?.postMessage(value,viewerParentOrigin(window.location));
}
const frameState=api=>({status:api.status(),navigation:api.overlayNavigation()});
export function postViewerRouteReady(value,api,window=globalThis.window){
    // Recast can finish after pathTo has already returned a marker. Send
    // the new validated ribbon with the event so the bridge's capture
    // listener updates the cached points before the owner publishes them.
    if(viewerParentOrigin(window.location)===window.location.origin)return postViewerEvent(value,window);
    const message={...value,channel:CHANNEL,state:frameState(api)};
    if(bounded(message))postViewerEvent(message,window);
}
function frameOrigin(frame){try{return new URL(frame.getAttribute('src'),globalThis.location.href).origin;}catch{return '';}}

export function prepareViewerBridge(frame,url=frame?.getAttribute('src')){
    if(!frame||!url)return null;
    const origin=new URL(url,globalThis.location.href).origin;
    if(origin===globalThis.location.origin)return null;
    if(connections.has(frame))return connections.get(frame);
    const pending=new Map(),prefix=globalThis.crypto.randomUUID();
    let sequence=0,ready=false,closed=false,status={},navigation=null,heartbeat=null;
    const startup=setTimeout(()=>fail('startup'),15000);
    function fail(reason){
        if(closed)return;
        close();frame.dataset.viewerFailed='1';
        frame.dispatchEvent(new CustomEvent('eoz-viewer-failed',{bubbles:true,detail:{reason}}));
    }
    function close(){
        if(closed)return;closed=true;ready=false;clearTimeout(startup);clearInterval(heartbeat);
        globalThis.removeEventListener('message',receive,true);
        for(const entry of pending.values()){clearTimeout(entry.timer);entry.reject(Error('The Live Map connection closed.'));}
        pending.clear();
    }
    function call(method,args=[],timeout=8000){
        const rejected=message=>{const promise=Promise.reject(Error(message));promise.catch(()=>{});return promise;};
        if(closed)return rejected('The Live Map connection closed.');
        if(pending.size>=32)return rejected('The Live Map is busy. Retry this action.');
        const id=`${prefix}:${++sequence}`,message={channel:CHANNEL,type:'request',id,method,args};
        if(!bounded(message))return rejected('This Live Map request is too large.');
        const promise=new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>{pending.delete(id);reject(Error('The Live Map stopped responding.'));if(method!=='pathTo')fail(method==='__ping'?'unresponsive':'request-timeout');},timeout);
            pending.set(id,{resolve,reject,timer});
            try{frame.contentWindow.postMessage(message,origin);}catch(error){pending.delete(id);clearTimeout(timer);reject(error);}
        });
        // Several presentation setters are intentionally fire-and-forget.
        // Their failures still reach the app-owned recovery UI.
        promise.catch(()=>{});return promise;
    }
    function receive(event){
        if(closed||event.source!==frame.contentWindow||event.origin!==origin||!bounded(event.data))return;
        const value=event.data;
        if(value?.channel!==CHANNEL)return;
        if(value.state&&typeof value.state==='object'){
            status=value.state.status||{};navigation=value.state.navigation||null;
        }
        if(value.type==='ready'){
            ready=true;clearTimeout(startup);
            if(!heartbeat)heartbeat=setInterval(()=>{void call('__ping',[],6000).catch(()=>{});},3000);
            frame.dispatchEvent(new CustomEvent('eoz-viewer-connected'));
        }else if(value.type==='response'&&pending.has(value.id)){
            const entry=pending.get(value.id);pending.delete(value.id);clearTimeout(entry.timer);
            if(value.error)entry.reject(Error('The Live Map could not complete that action.'));else entry.resolve(value.result);
        }
    }
    const api={status:()=>status,overlayNavigation:()=>navigation};
    for(const method of METHODS)api[method]=(...args)=>call(method,args,method==='loadZone'?45000:method==='pathTo'?6000:8000);
    const connection={api,origin,receive,close,get ready(){return ready;},appearance:snapshot=>call('__appearance',[snapshot])};
    connections.set(frame,connection);globalThis.addEventListener('message',receive,true);
    return connection;
}
export function viewerFrameApi(frame){
    if(!frame?.getAttribute('src'))return null;
    if(frameOrigin(frame)===globalThis.location.origin){try{return frame.contentWindow?.eqlEyeOfZommViewer||null;}catch{return null;}}
    const connection=prepareViewerBridge(frame);return connection?.ready?connection.api:null;
}
export function isViewerFrameMessage(event,frame){
    if(!frame||event.source!==frame.contentWindow||event.origin!==frameOrigin(frame))return false;
    return true;
}
export function releaseViewerBridge(frame){
    const connection=connections.get(frame);
    if(!connection)return;
    connection.close();connections.delete(frame);
    return globalThis.eyeOfZommViewerProcess?.stop?.().catch(()=>{});
}

export async function syncViewerFrameAppearance(frame,document){
    if(!frame?.getAttribute('src'))return;
    if(frameOrigin(frame)===globalThis.location.origin){inheritViewerAppearance(document,frame.contentDocument);return;}
    const connection=prepareViewerBridge(frame);if(!connection?.ready)return;
    const root=document.documentElement,palette=document.defaultView.getComputedStyle(root);
    const snapshot={dataset:{fontFamily:root.dataset.fontFamily,localFontFamily:root.dataset.localFontFamily,fontSize:root.dataset.fontSize,fontMultiplier:root.dataset.fontMultiplier},colorScheme:palette.colorScheme,color:palette.color,values:{}};
    for(const name of ['--bg2','--text','--line'])snapshot.values[name]=palette.getPropertyValue(name);
    await connection.appearance(snapshot);
}

export function installViewerFrameServer(api,{window=globalThis.window,document=globalThis.document}={}){
    if(window.location.hostname!=='localhost'||new URLSearchParams(window.location.search).get('isolated')!=='1')return()=>{};
    const origin=viewerParentOrigin(window.location);
    const state=()=>frameState(api);
    const post=value=>window.parent.postMessage({channel:CHANNEL,...value},origin);
    let active=0,disposed=false;
    const receive=async event=>{
        const message=event.data;
        if(disposed||event.source!==window.parent||event.origin!==origin||message?.channel!==CHANNEL||message.type!=='request'||typeof message.id!=='string'||message.id.length>100||!Array.isArray(message.args)||!bounded(message)||active>=32)return;
        if(!METHODS.includes(message.method)&&!['__ping','__appearance'].includes(message.method))return;
        active++;
        try{
            let result;
            if(message.method==='__appearance'){
                const snapshot=message.args[0];
                if(!snapshot||!snapshot.dataset||!snapshot.values)throw Error('Invalid appearance');
                inheritViewerAppearance({documentElement:{dataset:snapshot.dataset},defaultView:{getComputedStyle:()=>({colorScheme:snapshot.colorScheme,color:snapshot.color,getPropertyValue:key=>snapshot.values[key]||''})}},document);
                result={ok:true};
            }else if(message.method==='__ping')result={ok:true};
            else result=await api[message.method](...message.args);
            const reply={type:'response',id:message.id,result,state:state()};
            if(!bounded(reply))throw Error('Oversized map response');
            post(reply);
        }catch{post({type:'response',id:message.id,error:true,state:state()});}
        finally{active--;}
    };
    window.addEventListener('message',receive);
    post({type:'ready',state:state()});
    return()=>{disposed=true;window.removeEventListener('message',receive);};
}
