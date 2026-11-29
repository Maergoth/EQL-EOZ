// Bound local archive inputs before the decoder allocates their expanded files.
// Inspect PFS tables and block headers only; compressed contents stay untouched.
const MiB=1024*1024;
export const VIEWER_ARCHIVE_LIMITS=Object.freeze({
    sourceFileBytes:128*MiB,
    sourceBytes:192*MiB,
    entryBytes:64*MiB,
    expandedBytes:256*MiB,
    filenameBytes:4*MiB,
    blockBytes:MiB,
    files:128,
    entries:65536,
    blocks:65536,
    timeoutMs:15000
});
const FILENAME_CRC=1633159881;
const uint=(bytes,offset)=>new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(offset,true);
const memoryError=label=>Object.assign(Error(`This 3D zone exceeds the safe memory limit (${label}). Try another zone or the 2D Map overlay.`),{code:'EQL_VIEWER_MEMORY_LIMIT'});
const invalidError=()=>Object.assign(Error('One of this zone\'s game archives has invalid compressed data. The 3D map could not be opened.'),{code:'EQL_VIEWER_ARCHIVE_INVALID'});
const limitLabel=bytes=>`${Math.round(bytes/MiB)} MiB`;

async function inspect(files,limits,check){
    if(!Array.isArray(files)||!files.length||files.length>limits.files)throw memoryError('too many local assets');
    let sourceBytes=0,expandedBytes=0,entries=0,blocks=0,archives=0;
    for(const file of files){
        if(!Number.isSafeInteger(file?.size)||file.size<0||typeof file.slice!=='function')throw invalidError();
        if(file.size>limits.sourceFileBytes)throw memoryError(`${limitLabel(limits.sourceFileBytes)} per asset`);
        sourceBytes+=file.size;
        if(sourceBytes>limits.sourceBytes)throw memoryError(`${limitLabel(limits.sourceBytes)} of local assets`);
    }
    for(const file of files){
        check();
        if(!/\.(?:s3d|eqg)$/i.test(String(file.name||''))){
            if(file.size>limits.entryBytes)throw memoryError(`${limitLabel(limits.entryBytes)} per expanded asset`);
            expandedBytes+=file.size;
            if(expandedBytes>limits.expandedBytes)throw memoryError(`${limitLabel(limits.expandedBytes)} expanded assets`);
            continue;
        }
        archives++;
        // Four small read windows avoid one filesystem request per block while
        // keeping inspection memory independent of the archive's full size.
        const windows=new Map(),windowBytes=64*1024;
        async function read(start,length){
            check();
            if(!Number.isSafeInteger(start)||!Number.isSafeInteger(length)||start<0||length<0||start+length>file.size)throw invalidError();
            if(!length)return new Uint8Array();
            const first=Math.floor(start/windowBytes)*windowBytes;
            if(length<=windowBytes&&start+length<=first+windowBytes){
                if(!windows.has(first)){
                    const bytes=new Uint8Array(await file.slice(first,Math.min(file.size,first+windowBytes)).arrayBuffer());
                    check();
                    if(bytes.length!==Math.min(windowBytes,file.size-first))throw invalidError();
                    windows.set(first,bytes);
                    if(windows.size>4)windows.delete(windows.keys().next().value);
                }
                return windows.get(first).subarray(start-first,start-first+length);
            }
            const bytes=new Uint8Array(await file.slice(start,start+length).arrayBuffer());
            check();
            if(bytes.length!==length)throw invalidError();
            return bytes;
        }
        if(file.size<12)throw invalidError();
        const header=await read(0,12);
        if(String.fromCharCode(...header.subarray(4,8))!=='PFS ')throw invalidError();
        const directory=uint(header,0);
        if(directory<12)throw invalidError();
        const count=uint(await read(directory,4),0);
        if(!count)throw invalidError();
        if(count>limits.entries||(entries+=count)>limits.entries)throw memoryError('too many archive entries');
        const tableEnd=directory+4+count*12,table=await read(directory+4,count*12),records=[];
        let filenameDirectories=0;
        for(let offset=0;offset<table.length;offset+=12){
            const crc=uint(table,offset),start=uint(table,offset+4),size=uint(table,offset+8);
            if(crc===FILENAME_CRC){filenameDirectories++;if(size<4||size>limits.filenameBytes)throw memoryError('archive filename directory');}
            if(size>limits.entryBytes)throw memoryError(`${limitLabel(limits.entryBytes)} per expanded asset`);
            expandedBytes+=size;
            if(expandedBytes>limits.expandedBytes)throw memoryError(`${limitLabel(limits.expandedBytes)} expanded assets`);
            if(start<12||start>file.size)throw invalidError();
            records.push({start,size});
        }
        if(filenameDirectories!==1)throw invalidError();
        records.sort((a,b)=>a.start-b.start);
        for(const record of records){
            let offset=record.start,expanded=0;
            while(expanded<record.size){
                if(++blocks>limits.blocks)throw memoryError('too many compressed blocks');
                if(offset< tableEnd&&offset+8>directory)throw invalidError();
                const block=await read(offset,8),compressed=uint(block,0),size=uint(block,4);
                if(!compressed||!size||size>limits.blockBytes||expanded+size>record.size)throw invalidError();
                const end=offset+8+compressed;
                if(end>file.size||(offset<tableEnd&&end>directory))throw invalidError();
                expanded+=size;offset=end;
            }
        }
    }
    return {archives,files:files.length,sourceBytes,expandedBytes,entries,blocks};
}

export async function inspectViewerArchives(files,{limits=VIEWER_ARCHIVE_LIMITS}={}){
    let stopped=false,timer;
    const check=()=>{if(stopped)throw Error('Local 3D asset checks timed out. Retry this zone.');};
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{stopped=true;reject(Error('Local 3D asset checks timed out. Retry this zone.'));},limits.timeoutMs);});
    try{return await Promise.race([inspect(files,limits,check),timeout]);}
    finally{stopped=true;clearTimeout(timer);}
}

export function installViewerArchiveBudget(app,{inspect=inspectViewerArchives}={}){
    const parse=app.parse;
    app.parse=async function(record,files,...args){
        const source=this.source,folder=source?.directoryHandle;
        this.setStatus?.('Checking local 3D asset memory limits…',.04);
        const budget=await inspect(files);
        if(this.source!==source||source?.directoryHandle!==folder)throw Error('The selected game folder changed. Retry this zone.');
        this.eyeOfZommArchiveBudget=budget;
        return parse.call(this,record,files,...args);
    };
}

// This function is also installed at the pinned worker's two PFS inflate seams.
// Keep it self-contained so the deterministic patch uses these exact bytes.
export function viewerInflatePfsBlock(compressed,expected,pako){
    if(!Number.isSafeInteger(expected)||expected<1||expected>1024*1024)throw Error('Local archive block exceeds the safe memory limit.');
    const inflater=new pako.Inflate(),chunks=[];
    let size=0;
    inflater.onData=chunk=>{
        size+=chunk.length;
        if(size>expected)throw Error('Local archive block expands beyond its declared size.');
        chunks.push(chunk);
    };
    inflater.push(compressed,true);
    if(inflater.err||size!==expected)throw Error('Local archive block decompressed to an unexpected size.');
    const result=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
    return result;
}
