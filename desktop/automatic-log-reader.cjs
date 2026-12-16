'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const modules=Promise.all(['parser.js','contribution-evidence.js','zone-identity.js','log-line-buffer.js','drop-observations.js'].map(name=>import(pathToFileURL(path.join(__dirname,'..','app',name)).href)));

// Witness actual bytes read from the configured log. Renderer observe-log IPC
// remains useful for local drafts, but cannot authorize automatic wiki edits.
class AutomaticLogReader {
    constructor({getPack=()=>({}),onObservation=()=>{},onReset=()=>{},now=Date.now}={}){
        this.getPack=getPack;this.onObservation=onObservation;this.onReset=onReset;this.now=now;
        this.parser=null;this.source='';this.offset=0;this.partial='';this.discarding=false;this.cursor=0;this.chain=Promise.resolve();this.disposed=false;this.revision=0;
    }
    reset(force=false){if(!force&&!this.parser&&!this.source)return;this.revision++;this.parser=null;this.source='';this.offset=0;this.partial='';this.discarding=false;this.cursor=0;this.onReset();}
    ingest(window){
        const task=this.chain.then(()=>this.read(window));this.chain=task.catch(()=>{});return task;
    }
    async read(window={}){
        if(this.disposed)return;
        if(!window.logExists){this.reset();return;}
        if(typeof window.logPath!=='string'||typeof window.text!=='string'||window.text.length>3*1024*1024||
            !Number.isSafeInteger(window.startOffset)||!Number.isSafeInteger(window.newOffset)||window.startOffset<0||window.newOffset<window.startOffset)return;
        const beforeModules=this.revision;
        const [{EQLogParser},{logContributionObservation},{loggedZoneName},{frameLogLines},{dropObservationVisit}]=await modules;
        if(this.disposed||this.revision!==beforeModules)return;
        const reset=!this.parser||this.source!==window.logPath||window.reset===true||window.startOffset>this.offset;
        if(!reset&&window.startOffset<this.offset)return;
        let text=window.text;
        if(reset){
            this.reset(true);this.parser=new EQLogParser();this.parser.setCharacterFromFilename(window.logPath);
            this.source=window.logPath;this.offset=window.startOffset;this.partial='';this.cursor=0;
            // A bounded initial tail may begin inside a line. Seed state only;
            // reopening a log never retroactively edits the wiki.
            this.discarding=window.startOffset>0;
        }
        const revision=this.revision,pack=await this.getPack()||{};
        if(this.disposed||revision!==this.revision)return;
        this.parser.setLogIdentityPack(pack);
        if(reset&&window.logContext)this.parser.seedLogContext(window.logContext);
        const framed=frameLogLines(text,{partial:this.partial,discarding:this.discarding});
        this.partial=framed.partial;this.discarding=framed.discarding;
        this.offset=window.newOffset;
        for(const line of framed.lines){
            if(this.disposed)return;
            const event=this.parser.parse(line,{recordSession:!reset});this.cursor++;
            if(event?.type==='zone')event.zone=this.parser.zone=loggedZoneName(pack.zones||[],event.zone,event.zoneShortName);
            if(reset||!event||!['kill','loot','zone'].includes(event.type))continue;
            const at=Date.parse(line.match(/^\[([^\]]+)\]/)?.[1]||'');
            if(!Number.isFinite(at)||this.now()-at>10000||at-this.now()>2000)continue;
            const zone=loggedZoneName(pack.zones||[],this.parser.zone,this.parser.zoneShortName);
            const record=logContributionObservation(event,{live:true,at,zone,instance:this.parser.logContext.instance,logId:this.source,cursor:this.cursor,
                logLine:line,playerNames:[this.parser.character,...this.parser.knownPlayerNames].filter(Boolean)}, {now:this.now()});
            if(record){
                if(this.parser.logContext.anchorAt>0)record.visitId=dropObservationVisit(this.source,null,this.parser.logContext);
                // Do not wait for network writes on the log-serving HTTP path.
                try{Promise.resolve(this.onObservation({...record,parser:{name:'native-eq-log',version:1}})).catch(()=>{});}catch{}
            }
        }
    }
    dispose(){this.disposed=true;this.partial='';this.discarding=false;this.parser=null;}
}
module.exports={AutomaticLogReader};
