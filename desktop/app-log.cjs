'use strict';

// Local application diagnostics only. Never serialize error messages, arbitrary
// console arguments, URLs, game logs, account data or host filesystem paths.
const fs=require('node:fs');
const path=require('node:path');
const APP_LOG_EVENTS=Object.freeze([
    'app.start','app.ready','app.startup.stage','app.startup.failed','app.fatal','app.promise-rejection','app.shutdown',
    'window.load','window.ready','window.load-failed','window.preload-failed','window.unresponsive','window.responsive',
    'renderer.gone','renderer.error','renderer.rejection','renderer.ready','renderer.startup-stalled','renderer.memory','child.gone',
    'log.choose','log.choose-failed','log.info-failed','log.read-failed','log.lookup-slow','log.line-too-long','log.missing','log.ready',
    'dataset.refresh-failed','dataset.refresh-start','dataset.refresh-stage','dataset.refresh-finished',
    'app-update.start','app-update.stage','app-update.finished',
    'contribution.replay-start','contribution.replay-finished','contribution.replay-failed',
    'map.zone-load-start','map.zone-load-finished','map.viewer-failed','storage.warning'
]);
const APP_LOG_STAGES=Object.freeze([
    'profile','loopback','game-folder','pack-refresh','overlay','frontend-cache','contribution-storage','character-storage',
    'observations','create-window','renderer','game-log','log-picker','log-discovery','log-read','map-viewer','main-process','shutdown',
    'contribution-replay','update-initialize','update-check','update-metadata','update-download','update-verify','update-stage','update-install','update-handoff',
    'pack-prepare','pack-manifest','pack-cache','pack-download','pack-checksum','pack-decompress','pack-parse','pack-write'
]);
const EVENTS=new Set(APP_LOG_EVENTS),STAGES=new Set(APP_LOG_STAGES);
const REASONS=new Set(['clean-exit','abnormal-exit','killed','crashed','oom','launch-failed','integrity-failure','memory-eviction',
    'selected','cancelled','automatic','manual','missing','unreadable','timed-out','recovered']);
const PROCESS_TYPES=new Set(['GPU','Utility','Tab','Zygote','Sandbox helper','Unknown']);
const STATUSES=new Set(['started','complete','failed','cancelled','deferred','partial','timed-out','current','bundled-current','updated','unavailable','available','ready','opened','launched']);
const ERROR_NAMES=new Set(['Error','TypeError','RangeError','SyntaxError','ReferenceError','URIError','EvalError','AggregateError','DOMException']);
const ERROR_CODES=new Set([
    'ENOENT','EACCES','EPERM','EBUSY','ENOSPC','EMFILE','ENFILE','ENOMEM','EIO','EROFS','ENOTDIR','EISDIR','EEXIST',
    'ECONNRESET','ECONNREFUSED','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','EPIPE','ECANCELED',
    'ERR_ABORTED','ERR_FAILED','ERR_CONNECTION_CLOSED','ERR_CONNECTION_RESET','ERR_CONNECTION_REFUSED','ERR_CONNECTION_TIMED_OUT',
    'ERR_NAME_NOT_RESOLVED','ERR_INTERNET_DISCONNECTED','ERR_CERT_DATE_INVALID','ERR_CERT_AUTHORITY_INVALID','ERR_INVALID_URL',
    'ERR_MODULE_NOT_FOUND','MODULE_NOT_FOUND','ERR_REQUIRE_ESM','ERR_INVALID_ARG_TYPE','ERR_OUT_OF_RANGE',
    'SQLITE_CANTOPEN','SQLITE_FULL','SQLITE_IOERR','SQLITE_CORRUPT','SQLITE_BUSY','SQLITE_READONLY'
]);
const DEFAULT_BYTES=256*1024,REPEAT_MS=30000,MAX_REPEAT_KEYS=128,BURST_MS=10000,MAX_BURST_RECORDS=24;
const BURST_EXEMPT=new Set(['app.start','app.ready','app.startup.stage','app.startup.failed','app.fatal','app.promise-rejection','app.shutdown',
    'window.load','window.ready','window.load-failed','window.preload-failed','window.unresponsive','window.responsive',
    'renderer.gone','renderer.ready','renderer.startup-stalled','child.gone','log.choose','log.choose-failed',
    'dataset.refresh-start','dataset.refresh-stage','dataset.refresh-finished','app-update.start','app-update.stage','app-update.finished',
    'contribution.replay-start','contribution.replay-finished','contribution.replay-failed']);
const get=(object,key)=>{try{return object?.[key];}catch{return undefined;}};
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const inside=(root,target)=>{const relative=path.relative(root,target);return relative!==''&&!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative);};

function createAppLog(options={}){
    const requestedDirectory=get(options,'directory'),requestedRoot=get(options,'sourceRoot'),requestedBytes=get(options,'maxFileBytes');
    const directory=typeof requestedDirectory==='string'&&requestedDirectory.length<4096&&!requestedDirectory.includes('\0')&&path.isAbsolute(requestedDirectory)?path.resolve(requestedDirectory):null;
    const sourceRoot=typeof requestedRoot==='string'&&path.isAbsolute(requestedRoot)?path.resolve(requestedRoot):path.resolve(__dirname,'..');
    const maxFileBytes=integer(requestedBytes,1024,DEFAULT_BYTES)?requestedBytes:DEFAULT_BYTES;
    const clock=typeof get(options,'now')==='function'?get(options,'now'):Date.now;
    const requestedVersion=get(options,'version'),version=typeof requestedVersion==='string'&&requestedVersion.length<=64&&/^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[a-zA-Z0-9.-]+)?$/.test(requestedVersion)?requestedVersion:'unknown';
    const filePath=directory?path.join(directory,'eye-of-zomm.log'):null,previousPath=directory?path.join(directory,'eye-of-zomm.previous.log'):null;
    const repeats=new Map();let burstStart=null,burstRecords=0,burstSuppressed=0;
    function timestamp(){try{const value=clock();if(typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=8640000000000000)return value;}catch{/* A broken clock never breaks the app. */}return Date.now();}
    function source(value){
        if(typeof value!=='string'||value.length>200||! /^(?:app|desktop)\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\.(?:[cm]?js|html)$/.test(value)||value.split('/').some(part=>part==='.'||part==='..'))return undefined;
        try{const root=fs.realpathSync(sourceRoot),target=fs.realpathSync(path.resolve(sourceRoot,...value.split('/')));if(inside(root,target)&&fs.statSync(target).isFile())return value;}catch{/* Unknown or external sources are omitted. */}
        return undefined;
    }
    function errorValue(error){
        if(!error||typeof error!=='object')return undefined;
        const name=get(error,'name'),code=get(error,'code'),result={name:ERROR_NAMES.has(name)?name:'Error'};
        if(ERROR_CODES.has(code))result.code=code;
        const stack=get(error,'stack'),frames=[];
        if(typeof stack==='string')for(const line of stack.slice(0,32768).split(/\r?\n/).slice(1,33)){
            const match=line.match(/(?:^|[\\/])((?:app|desktop)[\\/][A-Za-z0-9_.\\/-]+\.(?:[cm]?js|html)):(\d{1,8}):(\d{1,8})(?:\)|\s|$)/);
            if(!match)continue;
            const relative=source(match[1].replaceAll('\\','/')),lineNumber=Number(match[2]),column=Number(match[3]);
            if(!relative||!integer(lineNumber,0,10000000)||!integer(column,0,10000000))continue;
            const frame={source:relative,line:lineNumber,column};if(!frames.some(value=>JSON.stringify(value)===JSON.stringify(frame)))frames.push(frame);
            if(frames.length===8)break;
        }
        if(frames.length)result.frames=frames;return result;
    }
    function stat(file){try{const value=fs.lstatSync(file);if(!value.isFile()||value.isSymbolicLink()||value.nlink>1)throw Error('Unsafe diagnostic destination');return value;}catch(error){if(error.code==='ENOENT')return null;throw error;}}
    function append(line){
        if(!directory)return false;
        let descriptor;
        try{
            fs.mkdirSync(directory,{recursive:true,mode:0o700});const folder=fs.lstatSync(directory);if(!folder.isDirectory()||folder.isSymbolicLink())return false;
            const prior=stat(previousPath);if(prior?.size>maxFileBytes)fs.unlinkSync(previousPath);
            const current=stat(filePath),bytes=Buffer.byteLength(line,'utf8');
            if(current&&current.size+bytes>maxFileBytes){
                if(current.size>maxFileBytes)fs.truncateSync(filePath,0);
                if(stat(previousPath))fs.unlinkSync(previousPath);
                fs.renameSync(filePath,previousPath);
            }
            descriptor=fs.openSync(filePath,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_APPEND|(fs.constants.O_NOFOLLOW||0),0o600);
            const opened=fs.fstatSync(descriptor);if(!opened.isFile()||opened.nlink>1)return false;
            fs.fchmodSync(descriptor,0o600);fs.writeFileSync(descriptor,line,'utf8');fs.fsyncSync(descriptor);return true;
        }catch{/* Logging failure must never hide the original application error. */return false;}
        finally{if(descriptor!==undefined)try{fs.closeSync(descriptor);}catch{/* Fail soft during shutdown. */}}
    }
    function record(event,details={}){
        try{
            if(!EVENTS.has(event))return false;
            const time=timestamp(),entry={at:new Date(time).toISOString(),version,event};
            const stage=get(details,'stage'),reason=get(details,'reason'),processType=get(details,'processType'),status=get(details,'status');
            if(STAGES.has(stage))entry.stage=stage;if(REASONS.has(reason))entry.reason=reason;if(PROCESS_TYPES.has(processType))entry.processType=processType;
            if(STATUSES.has(status))entry.status=status;
            if(event==='contribution.replay-finished')for(const field of ['records','pages']){
                const value=get(details,field);if(integer(value,0,10000000))entry[field]=value;
            }
            const error=errorValue(get(details,'error'));if(error)entry.error=error;
            const relative=source(get(details,'source'));if(relative)entry.source=relative;
            for(const field of ['line','column']){const value=get(details,field);if(relative&&integer(value,0,10000000))entry[field]=value;}
            const duration=get(details,'durationMs'),exitCode=get(details,'exitCode');
            if(typeof duration==='number'&&Number.isFinite(duration)&&duration>=0&&duration<=86400000)entry.durationMs=Math.round(duration);
            if(integer(exitCode,-2147483648,4294967295))entry.exitCode=exitCode;
            if (event === 'renderer.memory') {
                for (const field of ['workingSetKiB','peakWorkingSetKiB','privateKiB']) {
                    const value = get(details,field);
                    if (integer(value,1,2**40)) entry[field] = value;
                }
                if (!entry.workingSetKiB && !entry.peakWorkingSetKiB && !entry.privateKiB) return false;
            }
            const fingerprint=JSON.stringify({...entry,at:undefined,durationMs:undefined}),last=repeats.get(fingerprint);
            if(last&&time>=last.at&&time-last.at<REPEAT_MS){last.suppressed=Math.min(1000000,last.suppressed+1);return false;}
            if(burstStart===null||time<burstStart||time-burstStart>=BURST_MS){burstStart=time;burstRecords=0;}
            if(!BURST_EXEMPT.has(event)&&burstRecords>=MAX_BURST_RECORDS){burstSuppressed=Math.min(1000000,burstSuppressed+1);return false;}
            const suppressed=(last?.suppressed||0)+burstSuppressed;if(suppressed)entry.suppressed=suppressed;
            let line=JSON.stringify(entry)+'\n';
            while(Buffer.byteLength(line,'utf8')>maxFileBytes&&entry.error?.frames?.length){entry.error.frames.pop();line=JSON.stringify(entry)+'\n';}
            if(Buffer.byteLength(line,'utf8')>maxFileBytes||!append(line))return false;
            if(!BURST_EXEMPT.has(event))burstRecords++;burstSuppressed=0;
            repeats.delete(fingerprint);repeats.set(fingerprint,{at:time,suppressed:0});while(repeats.size>MAX_REPEAT_KEYS)repeats.delete(repeats.keys().next().value);
            return true;
        }catch{return false;}
    }
    return {filePath,record};
}
module.exports={createAppLog,APP_LOG_EVENTS,APP_LOG_STAGES};
