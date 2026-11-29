import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {viewerPlacedEqgModelEntries} from '../app/viewer-worker-memory.js';
import {patchViewerWorkerMemory} from '../scripts/patch-viewer-worker-memory.mjs';

const worker=readFileSync(new URL('../app/zoneviewer/zone-parser.worker.js',import.meta.url),'utf8');
assert.equal(patchViewerWorkerMemory(worker),worker);
const terrain={name:'synthetic.ter'},placed={name:'kept.mod'},unused={name:'unused.mod'};
const models={'synthetic.ter':terrain,'kept.mod':placed,'kept-alias':placed,'unused.mod':unused};
const names=rows=>rows.map(([name])=>name);
const groups=[{placeables:[{modelFile:'synthetic.ter'},{modelFile:'KEPT.MOD'},{modelFile:'kept'}]}];
assert.deepEqual(names(viewerPlacedEqgModelEntries(models,groups)),['kept.mod','kept-alias'],'Exact placement identity retains every alias of a referenced model');
assert.deepEqual(names(viewerPlacedEqgModelEntries(models,[])),[],'No prop placements means no prop GLTF generation');
for(const unknown of [undefined,[{}],[{placeables:[{}]}],[{placeables:[{modelFile:'unresolved'}]}]]){
    assert.deepEqual(names(viewerPlacedEqgModelEntries(models,unknown)),['kept.mod','kept-alias','unused.mod'],'Uncertain placement retains all possible props while avoiding a proven integrated terrain duplicate');
}
assert.deepEqual(names(viewerPlacedEqgModelEntries(models,[{placeables:[{modelName:'kept'}]}],{integratedTerrain:false,modelNameFallback:true})),['kept.mod','kept-alias'],'Modern EQG keeps its modelName fallback');
assert.deepEqual(names(viewerPlacedEqgModelEntries(models,[{placeables:[{modelFile:'synthetic.ter'}]}],{integratedTerrain:false,modelNameFallback:true})),['synthetic.ter'],'A modern terrain model remains eligible when it is not integrated by the classic path');

for(const [marker,end]of [
    ['(/*EOZ_CLASSIC_EQG_PROP_MODELS_V1*/',')(this.models,this.zone.terrain.placeableGroups)'],
    ['(/*EOZ_MODERN_EQG_PROP_MODELS_V1*/',')(this.models,this.zone.terrain.placeableGroups,{integratedTerrain:false,modelNameFallback:true})']
]){
    const at=worker.indexOf(marker),to=worker.indexOf(end,at);assert(at>=0&&to>at);
    assert.equal(worker.slice(at+marker.length,to),viewerPlacedEqgModelEntries.toString().replace(/\r\n/g,'\n'));
}

// Run the actual classic EQG exporter with synthetic model/GLTF boundaries.
// This proves generation selection and zone/placement parity, not real decode
// throughput or rendering acceptance. Real-zone validation remains separate.
const from=worker.indexOf('async function fp(e)'),to=worker.indexOf('var ra=',from);assert(from>=0&&to>from);
const actual=worker.slice(from,to),marker='(/*EOZ_CLASSIC_EQG_PROP_MODELS_V1*/',at=actual.indexOf(marker),end=')(this.models,this.zone.terrain.placeableGroups)',until=actual.indexOf(end,at);
const before=actual.slice(0,at)+'Object.entries(this.models)'+actual.slice(until+end.length);
class Node{setTranslation(){return this;}setScale(){return this;}setRotation(){return this;}addChild(){return this;}}
class Document{createBuffer(){return {};}createScene(){return new Node();}createNode(){return new Node();}}
class Writer{registerExtensions(){return this;}async writeBinary(){return new Uint8Array([71,76,66,1]);}}
async function execute(source){
    const calls=[],stored={},geometry={mats:[],polys:[],verts:[]};
    const host={zone:{name:'synthetic.zon',terrain:{regions:[],placeableGroups:structuredClone(groups)}},
        models:{'synthetic.ter':{name:'synthetic.ter',geometry},'kept.mod':{name:'kept.mod',geometry},'unused.mod':{name:'unused.mod',geometry}},
        async writeModels(name,model){calls.push({name,model});}};
    const run=vm.runInNewContext('('+source+')',{
        Ne:Document,Ie:{create:()=>[]},rr:1,hr:Writer,Ir:[],Ee:async(directory,name,value)=>{stored[directory+'/'+name]=value;},
        ta:async function(placement,metadata,key){(metadata.objects[key]??=[]).push(placement);},console:{log(){},warn(){}}
    });
    await run.call(host,'synthetic');return {calls:calls.map(call=>call.name),stored};
}
const baseline=await execute(before),optimized=await execute(actual);
assert.deepEqual(baseline.calls,['synthetic.ter','kept.mod','unused.mod']);
assert.deepEqual(optimized.calls,['kept.mod'],'Actual classic exporter generates only the placed prop and no redundant terrain GLB');
assert.equal(optimized.stored['zones/synthetic.json'],baseline.stored['zones/synthetic.json'],'All original placement records and terrain metadata remain byte-for-byte unchanged');
assert.deepEqual(new Uint8Array(optimized.stored['zones/synthetic.glb']),new Uint8Array(baseline.stored['zones/synthetic.glb']),'The zone geometry writer path is unchanged');
console.log('Actual EQG exporter:3-to-1 synthetic model generation, integrated terrain omission, exact/case/alias placement identity, conservative unresolved fallback and unchanged zone output passed.');
