// Terminal worker output owns its generated buffers. Sending that ownership to
// the renderer needs no second copy; partial views must still exclude siblings.
export function viewerOwnedTransferBuffer(value){
    if(value==null)return null;
    if(value instanceof ArrayBuffer)return value;
    if(ArrayBuffer.isView(value)&&value.buffer instanceof ArrayBuffer){
        return value.byteOffset===0&&value.byteLength===value.buffer.byteLength
            ?value.buffer:value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);
    }
    throw new TypeError('Generated viewer asset is not an owned byte buffer.');
}

// Actor GLTF construction can retain a complete temporary graph per actor.
// Serialize construction while keeping every actor, its order and its bytes.
export async function exportViewerActorsSerial(actors,exportActor,pendingWrites=[]){
    for(const actor of actors){
        await exportActor(actor);
        // Skeletal exports defer serialization in closures holding their GLTF
        // graphs. Flush each actor's writes before constructing the next one.
        while(pendingWrites.length)await pendingWrites.shift()();
    }
}

export async function flushViewerWritesSerial(pendingWrites){
    while(pendingWrites.length)await pendingWrites.shift()();
}

// EQG zone placement resolves these exact model objects before emitting prop
// metadata. Unplaced families cannot appear in that metadata. Classic .ter
// models are integrated into the zone mesh, so a second prop GLB is redundant.
// Unclear references retain all possible prop families for legacy resolution.
export function viewerPlacedEqgModelEntries(models,groups,{integratedTerrain=true,modelNameFallback=false}={}){
    const entries=Object.entries(models||{});
    const possible=entries.filter(([,model])=>!integratedTerrain||typeof model?.name!=='string'||!model.name.toLowerCase().endsWith('.ter'));
    if(!Array.isArray(groups))return possible;
    const placed=new Set();
    for(const group of groups){
        if(!Array.isArray(group?.placeables))return possible;
        for(const placement of group.placeables){
            const raw=typeof placement?.modelFile==='string'&&placement.modelFile?placement.modelFile
                :modelNameFallback&&typeof placement?.modelName==='string'?placement.modelName:null;
            if(!raw)return possible;
            const name=raw.toLowerCase(),model=models[name]||models[name+'.mod'];
            if(!model)return possible;
            placed.add(model);
        }
    }
    return possible.filter(([,model])=>placed.has(model));
}

export const VIEWER_GENERATED_ASSET_BYTES=128*1024*1024;
export const VIEWER_GENERATED_TOTAL_BYTES=384*1024*1024;

export function assertViewerGeneratedAssetBudget(assetBytes,totalBytes,{maxAssetBytes=128*1024*1024,maxTotalBytes=384*1024*1024}={}){
    if(!Number.isSafeInteger(assetBytes)||assetBytes<0||!Number.isSafeInteger(totalBytes)||totalBytes<0||assetBytes>maxAssetBytes||totalBytes>maxTotalBytes){
        throw Object.assign(new Error('This 3D zone exceeds the safe memory budget. Use the 2D Map overlay or choose a smaller zone.'),{code:'EOZ_VIEWER_GENERATED_LIMIT'});
    }
}

// Reserve before normalization, which copies producer bytes into the virtual
// filesystem. Pending writes count too, so concurrent texture writes cannot
// pass separate checks and then exceed the aggregate budget together.
export function createViewerGeneratedAssetWriter(store,normalize,checkBudget=assertViewerGeneratedAssetBudget){
    const pending=new Map();
    const generated=key=>key.startsWith('textures/')||key.endsWith('.glb');
    const bytes=value=>value?.byteLength??value?.size??(typeof value==='string'?new TextEncoder().encode(value).byteLength:Array.isArray(value)?value.length:NaN);
    return async(key,value)=>{
        let release=()=>{};
        if(generated(key)){
            const size=bytes(value),totals=new Map();
            for(const [name,asset] of store)if(generated(name))totals.set(name,bytes(asset));
            for(const [name,leases] of pending)totals.set(name,Math.max(...[...leases].map(lease=>lease.size)));
            const leases=pending.get(key)||new Set(),reservation={size};
            leases.add(reservation);pending.set(key,leases);
            release=()=>{leases.delete(reservation);if(!leases.size)pending.delete(key);};
            totals.set(key,Math.max(...[...leases].map(lease=>lease.size)));
            try{checkBudget(size,[...totals.values()].reduce((sum,length)=>sum+length,0));}
            catch(error){release();throw error;}
        }
        try{store.set(key,await normalize(value));return true;}
        finally{release();}
    };
}
