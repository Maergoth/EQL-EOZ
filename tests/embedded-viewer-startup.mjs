import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the actual renderer owners. The real HTTP/iframe/native log proof
// lives in scripts/test-embedded-map-startup.mjs; no decoded game assets here.
const source=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
function between(start,end){
    const from=source.indexOf(start),to=source.indexOf(end,from+start.length);
    assert(from>=0&&to>from,`Missing renderer owner: ${start}`);
    return source.slice(from,to);
}
function fixture(){
    const classes=new Set(),requests=[],operations=[],calls=[],features={map:true};
    function makeFrame(){
        let src=null;
        return {dataset:{featureSrc:'./zoneviewer/viewer.html'},contentWindow:{},getAttribute:key=>key==='src'?src:null,
            set src(value){src=value;requests.push(value);},cloneNode(){const copy=makeFrame();copy.dataset={...this.dataset};return copy;},removeAttribute(){src=null;},
            addEventListener(){},replaceWith(next){frame=next;}};
    }
    let frame=makeFrame();
    const context=vm.createContext({
        featureEnabled:id=>features[id]!==false,nativeMap3D:false,activeRoute:null,scheduleRouteRefresh(){},
        mapFeatureEpoch:0,viewerProcessStopping:null,viewerReady:false,viewerFolderPath:'',viewerFolderPromise:null,viewerZoneState:{},
        viewerSyncChain:Promise.resolve(),pendingViewerSync:null,pendingViewerLocation:null,latestLocationSync:null,updateViewerFolderStatus(){},syncViewerAppearance(){},
        viewerFrameUrl:url=>url,prepareViewerBridge(){},releaseViewerBridge(){},
        viewerFrameApi:frame=>frame.contentWindow.eqlEyeOfZommViewer||null,
        document:{body:{classList:{contains:name=>classes.has(name)}}},$:selector=>selector==='#zone-viewer'?frame:null,
        bridgeInfo:{eqRootExists:true},state:()=>({zone:'Synthetic Vale',location:{x:1,y:2,z:3}}),
        queueViewerSync:operation=>{const pending=Promise.resolve().then(operation);operations.push(pending);return pending;},
        ensureViewerFolderConnected:async()=>{calls.push('folder');return true;},
        syncZoneToViewer:async()=>{calls.push('zone');return true;},syncLocationToViewer:async()=>{calls.push('location');return true;},
        Date,Promise,setTimeout:done=>{classes.delete('map-active');done();}
    });
    vm.runInContext(between('function viewerApi(','function updateViewerFolderStatus(')+
        between('function queueCurrentViewerSync(','function queueLatestLocationSync(')+
        between('async function waitForViewerApi(','async function ensureViewerFolderConnected('),context);
    return {context,features,classes,get frame(){return frame;},requests,calls,async flush(){while(operations.length)await operations.shift();}};
}

{
    const f=fixture();
    assert.equal(f.context.embeddedViewerNeeded(),false);
    assert.equal(f.context.mountEmbeddedViewer(),false);
    assert.equal(await f.context.waitForViewerApi(),null);
    f.context.queueCurrentViewerSync();await f.flush();
    assert.deepEqual(f.requests,[],'Ordinary Overview does not request even the embedded viewer document');
    assert.deepEqual(f.calls,[],'Background startup cannot index folders or decode a zone');

    f.classes.add('map-active');f.frame.contentWindow.eqlEyeOfZommViewer={synthetic:true};
    assert.equal(f.context.embeddedViewerNeeded(),true);
    f.context.queueCurrentViewerSync();
    f.context.queueCurrentViewerSync(); // viewer-ready while the first open is in flight
    await f.flush();
    assert.deepEqual(f.requests,['./zoneviewer/viewer.html'],'Opening Live Map mounts one viewer');
    assert.deepEqual(f.calls,['folder','zone','location'],'Explicit Map synchronizes the current zone and latest logged position');
    f.context.syncZoneToViewer=async()=>{f.calls.push('failed-zone');return false;};
    f.context.queueCurrentViewerSync();
    f.context.queueCurrentViewerSync();
    await f.flush();
    assert.deepEqual(f.calls.slice(3),['folder','failed-zone'],'A failed zone gets no queued duplicate behind an explicit retry');
    f.context.queueCurrentViewerSync();
    await f.flush();
    assert.deepEqual(f.calls.slice(5),['folder','failed-zone'],'A later request is free to retry');
    assert.equal(await f.context.waitForViewerApi(),f.frame.contentWindow.eqlEyeOfZommViewer);
    f.context.mountEmbeddedViewer();assert.equal(f.requests.length,1,'Repeated readiness checks retain the same iframe');
    f.classes.delete('map-active');
    const original=f.frame;
    f.context.unmountEmbeddedViewer();
    assert.notEqual(f.frame,original,'Leaving an idle map detaches the viewer realm');
    assert.equal(f.frame.getAttribute('src'),null);
    assert.equal(f.context.mapFeatureEpoch,1,'Old work cannot become current after a fresh mount');
}
{
    const f=fixture();
    let finish;
    const stopping=new Promise(resolve=>{finish=resolve;});
    f.context.releaseViewerBridge=()=>stopping;
    f.classes.add('map-active');f.context.mountEmbeddedViewer();
    f.classes.delete('map-active');f.context.unmountEmbeddedViewer();
    f.classes.add('map-active');f.context.mountEmbeddedViewer();
    assert.equal(f.frame.getAttribute('src'),null,'Keep the replacement frame detached during stop');
    f.classes.delete('map-active');f.context.unmountEmbeddedViewer();
    finish();await stopping;
    assert.equal(f.frame.getAttribute('src'),null,'Leaving again cancels the pending reopen');
    f.classes.add('map-active');f.context.mountEmbeddedViewer();
    assert.equal(f.requests.length,2,'Reopening after teardown mounts a fresh viewer once');
}
{
    const f=fixture();f.classes.add('map-active');f.context.mountEmbeddedViewer();
    f.frame.dataset.viewerFailed='1';
    let finish;const stopping=new Promise(resolve=>{finish=resolve;});f.context.releaseViewerBridge=()=>stopping;
    f.context.unmountEmbeddedViewer();
    finish(false);await stopping;
    assert.equal(f.frame.getAttribute('src'),null,'A bounded stop cannot bypass the watchdog failure screen');
    delete f.frame.dataset.viewerFailed;f.context.mountEmbeddedViewer();
    assert.equal(f.requests.length,2,'Explicit Retry can mount after the stop deadline');
}
{
    const f=fixture();f.context.activeRoute={name:'Synthetic Keeper'};
    assert.equal(f.context.embeddedViewerNeeded(),false,'Saving a route alone must not mount the viewer');
    f.context.nativeMap3D=true;
    assert.equal(f.context.embeddedViewerNeeded(),true,'A visible native 3D map needs the route owner');
    f.context.activeRoute=null;
    assert.equal(f.context.embeddedViewerNeeded(),false,'A native 3D map without a route does not need a second viewer');
    f.context.nativeMap3D=false;
    f.context.queueCurrentViewerSync();await f.flush();
    assert.deepEqual(f.requests,[]);assert.deepEqual(f.calls,[]);
    f.classes.add('map-active');
    f.features.map=false;assert.equal(f.context.embeddedViewerNeeded(),false);
    assert.equal(f.context.mountEmbeddedViewer(),false);assert.equal(await f.context.waitForViewerApi(),null,'A route never bypasses disabled Map');
}
{
    const f=fixture();f.classes.add('map-active');
    assert.equal(await f.context.waitForViewerApi(),null,'Leaving Map during viewer startup stops readiness polling');
    assert.equal(f.requests.length,1);assert.deepEqual(f.calls,[]);
    f.frame.contentWindow.eqlEyeOfZommViewer={late:true};
    assert.equal(await f.context.waitForViewerApi(),null,'A late iframe does not reactivate background use');
    f.classes.add('map-active');assert.equal(await f.context.waitForViewerApi(),f.frame.contentWindow.eqlEyeOfZommViewer,'Reopening Map can use the existing ready document');
}

{
    const f=fixture();f.classes.add('map-active');f.frame.dataset.viewerFailed='1';
    f.context.queueCurrentViewerSync();await f.flush();
    assert.equal(await f.context.waitForViewerApi(),null);
    assert.deepEqual(f.requests,[],'A failed viewer stays detached until the user explicitly retries');
}
console.log('Embedded viewer lifecycle: idle Overview, saved route waits for Live Map, one mount, inactive release and stale readiness cancellation passed.');
