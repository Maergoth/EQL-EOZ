import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {viewerOwnedTransferBuffer,exportViewerActorsSerial,flushViewerWritesSerial,viewerPlacedEqgModelEntries,assertViewerGeneratedAssetBudget,createViewerGeneratedAssetWriter} from '../app/viewer-worker-memory.js';

function replaceOnce(source,before,after){
    if(source.split(before).length!==2)throw Error('The pinned viewer worker memory seam changed: '+before.slice(0,85));
    return source.replace(before,after);
}
function replaceMarked(source,start,end,replacement){
    const at=source.indexOf(start),to=source.indexOf(end,at);
    if(at<0||to<at||source.indexOf(start,at+start.length)>=0)throw Error('Conflicting viewer worker memory markers.');
    return source.slice(0,at)+replacement+source.slice(to+end.length);
}
export function patchViewerWorkerMemory(source){
    const transferStart='function $l(e){return (/*EOZ_OWNED_TRANSFER_V1*/',transferEnd=')(e)}';
    const transfer=transferStart+viewerOwnedTransferBuffer.toString().replace(/\r\n/g,'\n')+transferEnd;
    source=source.includes(transferStart)?replaceMarked(source,transferStart,transferEnd,transfer)
        :replaceOnce(source,'function $l(e){return e?e.slice(0):null}',transfer);
    const actorsStart='await (/*EOZ_ACTOR_EXPORT_SERIAL_V1*/',actorsEnd=')(t.objects,n,this.writePromises)';
    const actors=actorsStart+exportViewerActorsSerial.toString().replace(/\r\n/g,'\n')+actorsEnd;
    if(source.includes(actorsStart)&&!source.includes(actorsEnd))source=replaceOnce(source,')(t.objects,n)',actorsEnd);
    source=source.includes(actorsStart)?replaceMarked(source,actorsStart,actorsEnd,actors)
        :replaceOnce(source,'await Promise.all(t.objects.map(s=>n(s)))',actors);
    const writesStart='await (/*EOZ_PENDING_WRITES_SERIAL_V1*/',writesEnd=')(this.writePromises)';
    const writes=writesStart+flushViewerWritesSerial.toString().replace(/\r\n/g,'\n')+writesEnd;
    source=source.includes(writesStart)?replaceMarked(source,writesStart,writesEnd,writes)
        :replaceOnce(source,'await Promise.all(this.writePromises.map(async r=>await r()))',writes);
    for(const [start,end,before,after]of [
        ['(/*EOZ_CLASSIC_EQG_PROP_MODELS_V1*/',')(this.models,this.zone.terrain.placeableGroups)',
            'for(let[m,x]of Object.entries(this.models))m.includes("ter_")||await this.writeModels(m,x);',
            value=>'for(let[m,x]of '+value+')m.includes("ter_")||await this.writeModels(m,x);'],
        ['(/*EOZ_MODERN_EQG_PROP_MODELS_V1*/',')(this.models,this.zone.terrain.placeableGroups,{integratedTerrain:false,modelNameFallback:true})',
            'for(let[d,p]of Object.entries(this.models))await this.writeModels(d,p);',
            value=>'for(let[d,p]of '+value+')await this.writeModels(d,p);']
    ]){
        const replacement=start+viewerPlacedEqgModelEntries.toString().replace(/\r\n/g,'\n')+end;
        source=source.includes(start)?replaceMarked(source,start,end,replacement):replaceOnce(source,before,after(replacement));
    }
    const oldTransferList='unmatchedObjectNames:w.unmatched.slice(0,100)}},E)';
    const transferList='unmatchedObjectNames:w.unmatched.slice(0,100)}},[...new Set(E)])';
    if(!source.includes(transferList))source=replaceOnce(source,oldTransferList,transferList);
    const writerStart='var eozGeneratedWriter=(/*EOZ_GENERATED_WRITER_V1*/',writerEnd='/*EOZ_GENERATED_WRITER_END*/';
    const writer=writerStart+createViewerGeneratedAssetWriter.toString().replace(/\r\n/g,'\n')+')(sn,DA,('+assertViewerGeneratedAssetBudget.toString().replace(/\r\n/g,'\n')+'));'+
        'async function Ee(e,t,r,n=void 0){return eozGeneratedWriter(Ii(e,t,n),r)}'+writerEnd;
    source=source.includes(writerStart)?replaceMarked(source,writerStart,writerEnd,writer)
        :replaceOnce(source,'async function Ee(e,t,r,n=void 0){return sn.set(Ii(e,t,n),await DA(r)),!0}',writer);
    // Older producer paths ignored asynchronous filesystem writes. Await their
    // budget result so overflow reaches the worker's existing error response.
    for(const [before,after]of [
        ['Ee("textures",i.replace(".bmp",".dds").toLowerCase(),this.files[i].buffer,o)','await Ee("textures",i.replace(".bmp",".dds").toLowerCase(),this.files[i].buffer,o)'],
        ['Ee("textures",a.replace(".bmp",".dds").toLowerCase(),this.files[a].buffer,c)','await Ee("textures",a.replace(".bmp",".dds").toLowerCase(),this.files[a].buffer,c)'],
        ['this.data[w]=M.buffer,Ee(s,w,new Uint8Array(this.data[w]))','this.data[w]=M.buffer,await Ee(s,w,new Uint8Array(this.data[w]))'],
        ['this.data[y]=T.buffer,Ee(s,y,new Uint8Array(this.data[y]))','this.data[y]=T.buffer,await Ee(s,y,new Uint8Array(this.data[y]))']
    ])if(!source.includes(after))source=replaceOnce(source,before,after);
    return source;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
    const file=new URL('../app/zoneviewer/zone-parser.worker.js',import.meta.url),source=await readFile(file,'utf8'),result=patchViewerWorkerMemory(source);
    if(result!==source)await writeFile(file,result);
    console.log('Viewer worker memory: owned transfers, streamed actor writes and generated-asset budgets.');
}
