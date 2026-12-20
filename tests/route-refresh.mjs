import assert from 'node:assert/strict';
import { installEstablishedRouteGuard } from '../app/established-route-guard.js';
import { RecastRouteClient } from '../app/recast-route-client.js';
import { RouteCorridor, runRecastRoute } from '../app/recast-route-engine.js';
import { approachOnLanding, projectRouteToGeometry, validateRouteGeometry } from '../app/route-validation.js';
import { routeGuidance } from '../app/route-guidance.js';

const p = (x,z,y=0) => ({ x, y, z });
const floor = {
    positions:new Float32Array([-350,0,-350, -350,0,350, 350,0,-350, 350,0,350]),
    indices:new Uint32Array([0,1,2,2,1,3]),
    generationBounds:[[-350,0,-350],[350,0,350]]
};
const barrier = {
    ...floor,
    positions:new Float32Array([...floor.positions, 0,0,-350, 0,20,-350, 0,0,350, 0,20,350]),
    indices:new Uint32Array([...floor.indices,4,5,6,6,5,7])
};
const start = p(-240,-40), goal = p(240,40);
const state = [];
let attempts = 0, geometry = floor;
const app = { navigationBuildToken:1, findNavigationPath:async () => {
    attempts++;
    return [start, goal];
} };
installEstablishedRouteGuard(app, { getGeometry:() => geometry, getZoneIdentity:() => 'fixture',
    quickWalk:true, onState:value => state.push(value) });
assert.deepEqual(await app.findNavigationPath(start,goal,1), [start,goal]);
assert.equal(attempts,0,'A verified unobstructed walk does not need a worker');
assert.equal(state.at(-1).direct,true);
geometry = barrier;
assert.equal(await app.findNavigationPath(start,goal,1), null);
assert.equal(attempts,1,'A wall blocks the shortcut even with a continuous floor beneath it');
assert.equal(state.at(-1).status,'rejected');

let stopped = false, complete;
const stalled = { navigationBuildToken:1, navigationWorkerPending:new Map([[1,{}]]),
    terminateNavigationWorker(){stopped=true;},
    findNavigationPath(){return new Promise(resolve=>{complete=resolve;});} };
installEstablishedRouteGuard(stalled, { getGeometry:() => floor, getZoneIdentity:() => 'fixture',
    timeoutMs:15, onState:value=>state.push(value) });
assert.equal(await stalled.findNavigationPath(start,goal,1),null);
assert(stopped);
assert.equal(state.at(-1).reason,'timeout');
complete([start,goal]);
await new Promise(resolve=>setImmediate(resolve));
assert.equal(state.at(-1).reason,'timeout','A late worker cannot restore a timed-out route');

const corridor = new RouteCorridor();
const request = { start, goal, geometry:floor, corridorKey:'same' };
try {
    // A 700 x 700 area at the old fixed resolution exceeded four million cells.
    const cold = await runRecastRoute(request, corridor);
    assert.equal(cold.ok,true,cold.reason);
    const times = [];
    for (let i=0;i<15;i++) {
        const moved = p(-239 + 4*i, -37 + i);
        const refresh = corridor.refresh({ start:moved, goal, corridorKey:'same' });
        assert.equal(refresh.generationMs,0);
        assert.deepEqual(refresh.path[0],moved);
        assert.deepEqual(refresh.path.at(-1),goal);
        assert(validateRouteGeometry(request,refresh.path).valid);
        times.push(refresh.totalMs);
    }
    assert.equal(corridor.refresh({ ...request, corridorKey:'another' }).ok,false);
    assert.equal(corridor.refresh({ ...request, goal:p(5,4) }).ok,false);
    assert.equal(corridor.refresh({ ...request, start:p(400,0) }).ok,false);
    assert.equal(corridor.refresh({ ...request, start:p(10,5,50) }).ok,false,'An unsupported new start cannot snap through a floor');
    console.log('Synthetic 700×700 corridor · initial '+cold.totalMs.toFixed(1)+' ms · 15 refreshes median '+times.sort((a,b)=>a-b)[7].toFixed(1)+' ms');
    const blocked = await runRecastRoute({ ...request, geometry:barrier }, corridor);
    assert.equal(blocked.ok,false,'Larger search cells must never approve a path through a wall');
    assert.equal(corridor.refresh(request).ok,false);
} finally {corridor.clear();}

const workers = [];
const client = new RecastRouteClient({ workerFactory:()=>{
    const events = {};
    const worker = {addEventListener:(key,fn)=>events[key]=fn, terminate(){}, postMessage(message,transfer){
        Object.assign(this,{message,transfer});
    },fire:(key,data)=>events[key]({data})};
    workers.push(worker);
    return worker;
}});
const pending = client.route(request);
const first = workers[0];
first.fire('message',{id:first.message.id,result:{ok:true,corridorKey:'same'}});
await pending;
assert.equal(client.refresh({ ...request, corridorKey:'another' }),null);
const update = client.refresh(request);
assert.equal(first.message.request.geometry,undefined,'Cached queries send only two points and a key');
assert.equal(first.transfer.length,0);
const next = client.route(request);
assert.equal((await update).reason,'superseded');
first.fire('error');
const replacement = workers[1];
replacement.fire('message',{id:replacement.message.id,result:{ok:true}});
assert.equal((await next).ok,true,'A terminated worker cannot fail its successor');
client.destroy();

const floors = [p(0,0),p(100,0),p(100,0,50),p(0,0,50)];
assert.equal(routeGuidance(floors,p(4,0,50)).nearestSegment,2);
assert.equal(routeGuidance([p(0,0),p(100,0)],p(100,0,50)).cueKind,'off-route');
// A shallow, supported channel can put both facing risers inside the same
// footprint. Missing support, an uncapped wall or a taller lip stays blocked.
function street({open=false,obstacle=false,wall=false,gap=false}={}) {
    const positions=[],indices=[];
    const quad=(a,b,c,d)=>{
        const i=positions.length/3;
        positions.push(...a,...b,...c,...d);
        indices.push(i,i+1,i+2,i+2,i+1,i+3);
    };
    const flat=(x0,x1,y)=>quad([x0,y,-24],[x0,y,24],[x1,y,-24],[x1,y,24]);
    const face=(x,low,high,left=-24,right=24)=>quad([x,low,left],[x,high,left],[x,low,right],[x,high,right]);
    flat(-32,-1,0);flat(1,32,0);
    if(gap){flat(-1,-.3,-1);flat(.3,1,-1);}
    else if(!open)flat(-1,1,-1);
    face(-1,-1,0);face(1,-1,0);
    if(obstacle)face(0,-1,6,-2,2);
    if(wall)face(25,0,15);
    return {positions:new Float32Array(positions),indices:new Uint32Array(indices),generationBounds:[[-32,-2,-24],[32,18,24]]};
}
for(const options of [{},{open:true},{obstacle:true},{gap:true}]){
    const req={geometry:street(options)};
    for(const direction of [1,-1]){
        const walk=projectRouteToGeometry(req,[p(-20*direction,-1),p(20*direction,1)]);
        assert.equal(validateRouteGeometry(req,walk).valid,!options.open&&!options.obstacle&&!options.gap,'A recessed floor needs both risers, continuous support and clearance');
    }
}
const landing=street({wall:true});
const approach=approachOnLanding(landing,[p(10,0),p(23,0)]);
assert(approach&&approach.at(-1).x<23&&approach.at(-1).x>=19);
assert(validateRouteGeometry({geometry:landing},approach).valid);
assert.equal(approachOnLanding(landing,[p(10,0),p(26,0)]),null,'Never stop on the wrong side of a wall');
assert.equal(approachOnLanding(landing,[p(10,0),p(23,0,1)]),null,'No floor changes at an approach');
const blockedApproach=await runRecastRoute({geometry:landing,start:p(10,0),goal:p(26,0),allowApproach:true,fast:true});
assert(!blockedApproach.ok,'A nearby endpoint must not make a partial path eligible');
const road={geometry:street(),start:p(-23,0),goal:p(23,0),fast:true,allowApproach:true};
const result=await runRecastRoute(road);
assert(result.ok,result.reason);
assert(validateRouteGeometry(road,result.path).valid);
assert.deepEqual(result.path[0],road.start);
assert.deepEqual(result.path.at(-1),road.goal);
console.log('Route refresh: worker recovery, corridor reuse, stacked floors, paired risers and same-floor approaches passed.');
