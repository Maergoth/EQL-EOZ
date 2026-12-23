import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {installZoneLoadGuard} from '../app/zone-load-guard.js';
import {selectViewerZoneOption} from '../app/viewer-zone-selection.js';

const source=await readFile(new URL('../app/zoneviewer/viewer.html',import.meta.url),'utf8');
const from=source.indexOf('let collisionExportSerial ='),to=source.indexOf('function removeRenderedPath()',from);
const loadFrom=source.indexOf('    async loadZone(zoneName) {'),loadTo=source.indexOf('    syncLocation(',loadFrom);
const routeFrom=source.indexOf('function scheduleCandidateRoute('),routeTo=source.indexOf('function clearRareMobs(',routeFrom);
assert(from>=0&&to>from&&loadFrom>=0&&loadTo>loadFrom&&routeFrom>=0&&routeTo>routeFrom);
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const geometry={positions:new Float32Array([0,0,0,1,0,0,0,0,1]),indices:new Uint32Array([0,1,2]),stats:{sourceMeshes:1,vertices:3,triangles:1,skippedTriangles:0}};

function fixture({overlayMode=false,exportGeometry,meshResult}={}){
    const exports=[],candidateCalls=[];
    let established;
    const select={value:'S3D:synthetic',disabled:false,options:[{value:''},{value:'S3D:synthetic',textContent:'Synthetic'},{value:'S3D:second',textContent:'Second'}],dispatchEvent(){}};
    const app={source:{},zoneGroup:{},currentZoneRecord:null,selectedFloorIndices:new Set(),renderer:{},navigationBuildToken:1,
        els:{zoneSelect:select,statusText:{textContent:'Synthetic ready'}},
        selectedZoneRecord(){const [format,id]=select.value.split(':');return {format,id};},
        clearNavigationGuide(){},resetLoadedZone(){},applyFloorSelection(){},
        async loadSelectedZone(){this.currentZoneRecord=this.selectedZoneRecord();this.currentZoneKey=select.value;}
    };
    const context=vm.createContext({app,overlayMode,loadedZoneIdentity:'',lastSyncedLocation:null,lastSyncedGround:null,
        performance,setTimeout,clearTimeout,Event:class{},selectViewerZoneOption,installZoneLoadGuard,
        installEstablishedRouteGuard:(_app,options)=>{established=options;},
        RecastRouteClient:class{destroy(){}cancel(){}async route(request){candidateCalls.push('route');return meshResult?.(request)??{ok:false,status:'fallback',reason:'synthetic-no-path'};}},
        exportViewerCollisionGeometry:async(root,options)=>{exports.push({root,options});return exportGeometry?exportGeometry(options):geometry;},
        root:{querySelectorAll:()=>[]},headingTracker:{reset(){}},clearRareMobs(){},playerState:{clear(){}},routeGuidanceLayer:{hidden:false},waitForZoneSelect:async()=>select,
        cropCollisionGeometryForRoute:async()=>({ok:false,reason:'synthetic-crop-stop'}),certifyDirectDrop:async()=>({ok:false}),replacePathWithCandidate:()=>false
    });
    vm.runInContext(source.slice(from,to)+source.slice(routeFrom,routeTo),context,{filename:'viewer.html:collision'});
    const api=vm.runInContext(`({${source.slice(loadFrom,loadTo)}})`,context);
    return {app,context,exports,candidateCalls,api,established,
        ensure:()=>vm.runInContext('ensureCollisionGeometryExport()',context),
        state:()=>vm.runInContext('({identity:loadedZoneIdentity,geometry:collisionGeometry,promise:collisionGeometryPromise,collision:collisionGeometryState,candidate:candidateRouteState})',context),
        requestCandidate(){app.navigationTarget={key:'synthetic-target',requestStart:{x:0,y:0,z:0},ground:{x:1,y:0,z:1}};return vm.runInContext("scheduleCandidateRoute('Synthetic destination')",context);}
    };
}

async function until(predicate){for(let attempts=0;attempts<100;attempts++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,1));}throw Error('Synthetic collision task did not settle');}

{
    const f=fixture();
    assert.equal(f.ensure(),null,'A route cannot export a zone that has not loaded');
    assert.equal((await f.api.loadZone('synthetic')).ok,true);
    assert.equal(f.state().collision.status,'idle');
    assert.equal(f.state().promise,null);
    assert.equal((await f.api.loadZone('synthetic')).ok,true,'Repeated same-zone synchronization remains usable');
    await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(f.exports.length,0,'Loading and synchronizing a displayed or hidden zone does not flatten collision geometry');
    const first=f.established.getGeometry(),second=f.ensure();
    assert.equal(first,second,'Established validation and candidate routes share the pending export');
    assert.equal(await first,geometry);
    assert.equal(f.exports.length,1);
    assert.equal(f.ensure(),geometry,'Later routes reuse the completed zone geometry');
    assert.equal(f.state().collision.status,'ready');
    await f.api.loadZone('second');
    assert.equal(f.state().geometry,null,'A zone change releases the previous flattened arrays');
    assert.equal(f.state().promise,null);
    assert.equal(f.exports.length,1,'Changing zone does not eagerly create its next arrays');
    await f.ensure();
    assert.equal(f.exports.length,2,'The next zone exports only on its first route demand');
}
{
    const pending=deferred(),f=fixture({exportGeometry:()=>pending.promise});
    await f.api.loadZone('synthetic');
    const first=f.established.getGeometry();
    await until(()=>f.exports.length===1);
    assert.equal(f.requestCandidate(),true);
    await f.api.loadZone('second');
    assert.equal(f.exports[0].options.shouldCancel(),true,'A zone change revokes an in-flight export lease');
    pending.resolve(geometry);
    assert.equal(await first,null,'An old export cannot install its arrays into the new zone');
    assert.equal(f.state().geometry,null);
    assert.equal(f.state().promise,null);
    await until(()=>!['waiting-geometry','preparing'].includes(f.state().candidate.status));
    assert.equal(f.candidateCalls.length,0,'A stale candidate cannot enter Recast after the zone changes');
}
{
    const pending=deferred(),f=fixture({exportGeometry:()=>pending.promise});
    await f.api.loadZone('synthetic');
    assert.equal(f.requestCandidate(),true,'A direct candidate route starts geometry when there was no established line');
    await until(()=>f.exports.length===1);
    const shared=f.established.getGeometry();
    pending.resolve(geometry);
    assert.equal(await shared,geometry);
    await until(()=>f.state().candidate.status==='fallback');
    assert.equal(f.exports.length,1,'Concurrent candidate and established validation export once');
}
{
    const f=fixture({overlayMode:true});
    assert.equal((await f.api.loadZone('synthetic')).ok,true);
    assert.equal(f.established.getGeometry(),null,'The native 3D overlay leaves route ownership in the main viewer');
    assert.equal(f.ensure(),null);
    assert.equal(f.exports.length,0);
}
{
    const pending = deferred();
    const f = fixture({exportGeometry:() => pending.promise});
    await f.api.loadZone('synthetic');
    let expire;
    f.context.setTimeout=(callback,delay)=> {
        if(delay===4500){expire=callback;return 0;}
        return setTimeout(callback,delay);
    };
    f.requestCandidate();
    await until(()=>f.exports.length===1);
    expire();
    assert.equal(f.state().candidate.reason,'timeout');
    assert.equal(f.state().promise,null,'A stuck export must not poison the next attempt');
    assert(f.exports[0].options.shouldCancel());
    pending.resolve(geometry);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(f.state().geometry,null,'A late export cannot revive a timed-out search');
    assert.equal(await f.ensure(),geometry,'The next route can retry in the current zone');
}
{
    const start={x:0,y:0,z:0},goal={x:500,y:0,z:0};
    let count=100, cancelled=false, outcome='goal-unreachable';
    const margins=[];
    const f=fixture({meshResult:request=>{
        assert(request.fast&&request.allowApproach);
        if(outcome==='cancel') cancelled=true;
        return {ok:false,status:'fallback',reason:cancelled?'goal-unreachable':outcome,disconnected:cancelled||outcome==='goal-unreachable'};
    }});
    f.context.cropCollisionGeometryForRoute=async(_g,_route,{margin=64})=>{
        margins.push(margin);
        return {ok:true,geometry,stats:{sourceTriangles:5000,selectedTriangles:count,margin}};
    };
    const walk=()=>f.established.meshWalk(start,goal,geometry,()=>cancelled);
    assert.equal(await walk(),null);
    assert.equal(f.candidateCalls.length,0,'Use the validated line planner first for large, sparse open areas');
    margins.length=0;
    count=500;
    await walk();
    assert.deepEqual(margins,[64,256],'A disconnected street gets just one wider search');
    margins.length=0;
    outcome='validation-failed';
    await walk();
    assert.deepEqual(margins,[64],'Do not retry a wider corridor after a failed clearance check');
    margins.length=0;
    outcome='endpoint-missing';
    await walk();
    assert.deepEqual(margins,[64],'Missing endpoint polygons are not a disconnected corridor');
    margins.length=0;
    outcome='cancel';
    assert.equal(await walk(),null);
    assert.deepEqual(margins,[64],'Do not begin a second search for a superseded destination');
}
{
    const wider=deferred(), margins=[], rendered=[];
    let expired=false;
    const f=fixture({meshResult:()=>margins.length===1 ? {ok:false,disconnected:true} : wider.promise});
    await f.api.loadZone('synthetic');
    f.context.cropCollisionGeometryForRoute=async(_g,_path,{margin=64})=>{
        margins.push(margin);
        return {ok:true,geometry,stats:{sourceTriangles:400,selectedTriangles:400,margin}};
    };
    f.context.replacePathWithCandidate=result=>{rendered.push(result);return true;};
    const start={x:0,y:0,z:0},goal={x:1,y:0,z:1};
    f.app.navigationTarget={key:'synthetic-target',requestStart:start,ground:goal};
    const request=f.established.meshWalk(start,goal,geometry,()=>expired);
    await until(()=>f.candidateCalls.length===2);
    expired=true;
    f.requestCandidate();
    const result={ok:true,status:'ready',path:[start,goal]};
    wider.resolve(result);
    await request;
    await until(()=>rendered.length===1);
    assert.equal(rendered[0],result,'The slow worker can complete after the initial response deadline');
    assert.deepEqual(margins,[64,256],'Handoff does not cancel and rebuild the wider search');
}
console.log('Viewer collision demand, bounded corridor retries, sparse terrain, old-zone ownership and overlay routing boundaries passed.');
