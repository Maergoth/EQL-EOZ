'use strict';
const path=require('node:path');
const {atomicWriteJson}=require('./atomic-write-json.cjs');
const {readBoundedFile}=require('./wiki-attachments.cjs');

const MAX_CACHE_BYTES=64*1024;
const payload=value=>value&&{schemaVersion:1,...value};

// One public table for every class. The existing wiki client handles account
// signing. No character or build is sent. Only public weights are persisted.
class StatWeights {
    constructor({client,stateDir,now=Date.now}){
        this.client=client;
        this.file=stateDir?path.join(stateDir,'stat-weights-v1.json'):null;
        this.now=now;
        this.nextCheck=0;
    }
    async cached(){
        this.loading??=this.load();
        await this.loading;
        return this.lastGood||null;
    }
    async load(){
        if(!this.file)return;
        try{
            const {validateStatWeights}=await import('../app/upgrade-scores.js');
            const bytes=await readBoundedFile(this.file,MAX_CACHE_BYTES);
            this.lastGood=payload(validateStatWeights(JSON.parse(bytes.toString('utf8'))));
        }catch{/* Missing or invalid cache leaves the bundled defaults active. */}
    }
    refresh(current){
        if(!this.pending)this.pending=this.check(current).finally(()=>{this.pending=null;});
        return this.pending;
    }
    cancel(){this.controller?.abort();}
    async check(current){
        const previous=await this.cached();
        if(!current()||this.now()<this.nextCheck)return previous;
        const {validateStatWeights}=await import('../app/upgrade-scores.js');
        if(!current())return previous;
        this.controller=new AbortController();
        try{
            // The standard wiki client signs this GET using the existing
            // account link and omits the cookie jar for public content.
            const response=await this.client.request({action:'eqlstatweights'},{
                anonymous:true,signal:AbortSignal.any([this.controller.signal,AbortSignal.timeout(6000)])
            });
            if(!current()||this.controller.signal.aborted)return previous;
            const next=payload(validateStatWeights(response?.eqlstatweights));
            if(!next)throw Error('Invalid stat weights');
            this.nextCheck=this.now()+5*60_000;
            if(previous&&previous.revisionId>=next.revisionId)return previous;
            this.lastGood=next;
            if(this.file)await atomicWriteJson(this.file,next).catch(()=>{});
            return next;
        }catch(error){
            if(current()&&!this.controller.signal.aborted&&error?.code!=='login'){
                this.nextCheck=this.now()+Math.max(60_000,error?.retryAfterMs||0);
            }
            return previous;
        }finally{this.controller=null;}
    }
}

module.exports={StatWeights};
