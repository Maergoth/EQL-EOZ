import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {assertViewerDisplayBudget,withoutUnavailableGltfImages,installViewerGltfImageGuard} from '../app/viewer-gltf-images.js';
import {VIEWER_GENERATED_ASSET_BYTES,VIEWER_GENERATED_TOTAL_BYTES} from '../app/viewer-worker-memory.js';
function glb(document){const json=Buffer.from(JSON.stringify(document)),size=(json.length+3)&~3,bytes=Buffer.alloc(20+size+12,32);bytes.writeUInt32LE(0x46546c67);bytes.writeUInt32LE(2,4);bytes.writeUInt32LE(bytes.length,8);bytes.writeUInt32LE(size,12);bytes.writeUInt32LE(0x4e4f534a,16);json.copy(bytes,20);bytes.writeUInt32LE(4,20+size);bytes.writeUInt32LE(0x004e4942,24+size);bytes.set([1,2,3,4],28+size);return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);}
function document(buffer){const view=new DataView(buffer);return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,view.getUint32(12,true))).trim());}
const source={asset:{version:'2.0'},buffers:[{byteLength:4}],bufferViews:[{buffer:0,byteOffset:0,byteLength:4}],accessors:[{bufferView:0}],meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],images:[{name:'unexported'},{uri:'textures/valid.png'},{bufferView:0,mimeType:'image/png'}],textures:[{source:0},{source:1},{source:2}],materials:[{name:'Stone',pbrMetallicRoughness:{baseColorFactor:[.2,.3,.4,1],baseColorTexture:{index:0},metallicRoughnessTexture:{index:1}},normalTexture:{index:2},extensions:{KHR_materials_clearcoat:{clearcoatTexture:{index:0},clearcoatFactor:.5}}}]};
const original=glb(source),checked=withoutUnavailableGltfImages(original),result=document(checked.buffer);
assert.equal(checked.removed,2);assert.equal(result.materials[0].pbrMetallicRoughness.baseColorTexture,undefined);assert.equal(result.materials[0].extensions.KHR_materials_clearcoat.clearcoatTexture,undefined);
assert.deepEqual(result.materials[0].pbrMetallicRoughness.baseColorFactor,source.materials[0].pbrMetallicRoughness.baseColorFactor);assert.deepEqual(result.materials[0].normalTexture,{index:2});assert.deepEqual(result.materials[0].pbrMetallicRoughness.metallicRoughnessTexture,{index:1});
for(const key of ['buffers','bufferViews','accessors','meshes','images','textures'])assert.deepEqual(result[key],source[key],key+' remains exact');
assert.deepEqual(new Uint8Array(checked.buffer).slice(-12),new Uint8Array(original).slice(-12),'Binary geometry chunk is byte-identical');assert.deepEqual(document(original),source,'Input buffer is not mutated');
assert.equal(withoutUnavailableGltfImages(checked.buffer).buffer,checked.buffer,'Already valid bindings preserve object identity');assert.equal(withoutUnavailableGltfImages(new ArrayBuffer(4)).removed,0);
let received;const app={async parseGltf(buffer){received=buffer;return true;},async displayParsedZone(buffer){return this.parseGltf(buffer);}};installViewerGltfImageGuard(app);await app.displayParsedZone(original);assert.equal(app.eyeOfZommMissingTextureReferences,2);assert.notEqual(received,original);await app.displayParsedZone(checked.buffer);assert.equal(app.eyeOfZommMissingTextureReferences,0);

const smallZone={zoneBuffer:new ArrayBuffer(4),objects:{one:new ArrayBuffer(3)},textures:{stone:new ArrayBuffer(2)}},limits={maxAssetBytes:4,maxTotalBytes:9};
assert.equal(assertViewerDisplayBudget(smallZone,limits),9,'Exact binary limits remain valid without a copy');
assert.throws(()=>assertViewerDisplayBudget(smallZone,{...limits,maxTotalBytes:8}),/./,'Cached aggregate payloads obey the worker limit');
assert.throws(()=>assertViewerDisplayBudget(smallZone,{...limits,maxAssetBytes:3}),/./,'Cached geometry obeys the per-asset limit');
const shared=new ArrayBuffer(4);
assert.equal(assertViewerDisplayBudget({zoneBuffer:shared,objects:{same:shared},textures:{view:new Uint8Array(shared)}},{maxAssetBytes:4,maxTotalBytes:4}),4,'Aliases do not count a retained backing buffer more than once');
assert.throws(()=>assertViewerDisplayBudget({textures:{view:new Uint8Array(new ArrayBuffer(10),2,1)}},{maxAssetBytes:4,maxTotalBytes:9}),/./,'Small views still account for their entire retained backing buffer');
assert.equal(VIEWER_GENERATED_ASSET_BYTES,128*1024*1024);assert.equal(VIEWER_GENERATED_TOTAL_BYTES,384*1024*1024);

function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};}
const bundle=readFileSync(new URL('../app/zoneviewer/ZoneViewerApp.js',import.meta.url),'utf8');
function actualMethod(start,end){const from=bundle.indexOf(start),to=bundle.indexOf(end,from);assert(from>=0&&to>from,`Pinned viewer method exists: ${start}`);return bundle.slice(from,to+1);}
const pendingBitmap=deferred(),bitmaps=[];
class Texture{constructor(image){this.image=image;}}
const runtime=vm.createContext({Map,Uint8Array,String,Blob,At:Texture,mt:'srgb',as:value=>value,createImageBitmap:blob=>{bitmaps.push(blob);return pendingBitmap.promise;},console});
const attach=vm.runInContext(`({${actualMethod('attachLocalTexture(e){','}copyTextureSampling(')}}).attachLocalTexture`,runtime);
const decode=vm.runInContext(`({${actualMethod('decodeLocalTexture(e){','}updateMaterials(')}}).decodeLocalTexture`,runtime);
const pixelBytes=new Uint8Array([137,80,78,71,1,2,3,4]).buffer,material={userData:{},map:null},asset={path:'synthetic.png',buffer:pixelBytes};
const rendered={image:null},textureApp={
    rawTextures:new Map(),texturePromises:new Map(),els:{textures:{checked:true}},
    parseGltf(){},attachLocalTexture:attach,decodeLocalTexture:decode,
    textureCandidates:()=>['synthetic.png'],copyTextureSampling:()=>{},requestRender(){},
    async displayParsedZone(){this.rawTextures=new Map([['synthetic.png',asset],['unused.png',{path:'unused.png',buffer:new ArrayBuffer(16)}]]);this.attachLocalTexture(material);return rendered;}
};
installViewerGltfImageGuard(textureApp);
assert.equal(await textureApp.displayParsedZone({textures:{'synthetic.png':pixelBytes}}),rendered);
assert.equal(textureApp.rawTextures.size,0,'Successful display releases unused raw index entries');
assert.equal(bitmaps.length,1);assert.deepEqual(new Uint8Array(await bitmaps[0].arrayBuffer()),new Uint8Array(pixelBytes),'Actual decoder captured unchanged image bytes before alias cleanup');
const image={width:2,height:1,pixels:[1,2,3,4]};pendingBitmap.resolve(image);
const texture=await textureApp.texturePromises.get(asset.path);
await Promise.resolve();
assert.equal(texture.image,image);assert.equal(material.map,texture);assert.equal(material.userData.eqlOriginalMap,texture,'Actual delayed texture attachment survives index cleanup');
assert.equal(material.userData.eqlLocalTexturePath,asset.path);

const generations=[],generationApp={rawTextures:new Map(),parseGltf(){},displayParsedZone(){const done=deferred(),index=new Map([['retained',new ArrayBuffer(1)]]);this.rawTextures=index;generations.push({done,index});return done.promise;}};
installViewerGltfImageGuard(generationApp);
const first=generationApp.displayParsedZone({}),second=generationApp.displayParsedZone({});
generations[0].done.resolve('first');assert.equal(await first,'first');
assert.equal(generations[0].index.size,0);assert.equal(generations[1].index.size,1,'Older completion cannot clear a newer display index');
const failure=new Error('Synthetic display failure'),rejects=assert.rejects(second,error=>error===failure);
generations[1].done.reject(failure);await rejects;
assert.equal(generations[1].index.size,0,'Failed display also releases its own raw index');
const borrowed=new Map([['keep',true]]),noIndexApp={rawTextures:borrowed,parseGltf(){},displayParsedZone(){return true;}};installViewerGltfImageGuard(noIndexApp);await noIndexApp.displayParsedZone({});assert.equal(borrowed.size,1,'Unchanged earlier indexes remain owned by their creator');
const syncApp={rawTextures:new Map(),parseGltf(){},displayParsedZone(){this.rawTextures=new Map([['unused',true]]);throw failure;}};installViewerGltfImageGuard(syncApp);await assert.rejects(syncApp.displayParsedZone({}),error=>error===failure);assert.equal(syncApp.rawTextures.size,0,'Synchronous failure releases an index already created by display');
let started=false;const boundedApp={rawTextures:borrowed,parseGltf(){},displayParsedZone(){started=true;}};installViewerGltfImageGuard(boundedApp);
// A byte-length-only synthetic view exercises the real default cap without
// allocating a128MiB fixture or creating a WebGL context.
const oversized=new Uint8Array(1);Object.defineProperty(oversized,'byteLength',{value:VIEWER_GENERATED_ASSET_BYTES+1});
await assert.rejects(boundedApp.displayParsedZone({zoneBuffer:oversized}),error=>error.code==='EOZ_VIEWER_GENERATED_LIMIT');assert.equal(started,false,'Oversized legacy cache fails before any scene construction or texture decode');assert.equal(borrowed.size,1);

console.log('GLTF bindings and below-budget pixels remain unchanged; cached binary budgets, actual queued texture attachment and generation-owned raw index cleanup pass.');
