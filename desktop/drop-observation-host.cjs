'use strict';
const {account,sameAccount,DETAIL_FIELDS}=require('./drop-observation-storage.cjs');
const {SQLiteDropObservationStorage}=require('./drop-observation-sqlite.cjs');
const CHANNEL='eye-of-zomm:observations';
const UPLOAD_INTERVAL_MS=60_000;
const authFailure=error=>['authentication','login','eoz-login','notloggedin','assertuserfailed','assertnameduserfailed','assertuser','account-changed'].includes(String(error.code||error.message||'').toLowerCase());
function uploadErrorMessage(error){
    const code=String(error.code||error.message||'').toLowerCase();
    if(code==='observation-pet-review')return 'A pending batch contains an unverified generated pet name. It is retained unchanged for review; no observation upload was sent.';
    if(authFailure(error))return 'Use Log in to wiki in Eye of Zomm to send pending observations. The records are retained until you sign in.';
    if(code==='eoz-email')return 'Confirm the email address on your wiki account in wiki Preferences. Pending observations will retry automatically.';
    if(['eoz-blocked','blocked','permission','permissiondenied','badaccess-groups'].includes(code))return 'This wiki account is not allowed to submit observations. Check its wiki account restrictions; pending records are retained.';
    if(['eoz-rate-limit','ratelimited','http-429'].includes(code))return 'The wiki upload allowance is in use. Pending observations will continue automatically.';
    if(code==='eoz-capacity')return 'Wiki observation storage is at its configured limit. Pending records are retained; the wiki operator must resolve capacity.';
    if(['disabled','eoz-disabled','eoz-schema','eoz-schema-unavailable'].includes(code))return 'Wiki observation storage is unavailable. Pending observations are retained for automatic retry.';
    if(code==='observation-capability')return 'The wiki does not currently support public character names. Named observations are retained unchanged.';
    return 'Observation upload was not confirmed. Pending observations are retained for retry.';
}
class DropObservationHost{
    constructor({electron,origin,getMainWindow,stateDir,client,version='development',storage,now=Date.now,setIntervalImpl=setInterval,clearIntervalImpl=clearInterval,setTimeoutImpl=setTimeout,clearTimeoutImpl=clearTimeout,autoStart=true,isFeatureEnabled=()=>true,startupAccountReady=Promise.resolve()}={}){
        const url=new URL(origin);if(url.origin!==origin||url.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('Observation collection requires the local app.');
        if(!client)throw Error('The wiki observation client is required.');
        this.electron=electron;this.origin=origin;this.getMainWindow=getMainWindow;this.client=client;this.version=version;this.now=now;this.storage=storage||new SQLiteDropObservationStorage({directory:stateDir,now});this.clearInterval=clearIntervalImpl;this.owner=null;this.epoch=0;this.closed=false;this.inflight=null;this.error=null;
        this.autoStart=autoStart;this.setTimeout=setTimeoutImpl;this.clearTimeout=clearTimeoutImpl;this.startupPending=true;
        this.startedAt=now();
        this.startupAccountReady=Promise.resolve(startupAccountReady).catch(()=>{}).then(()=>{this.startupPending=false;});
        this.characterNameSupported=false;this.instanceSupported=false;this.detailsSupported=false;this.capabilityCheck=null;
        electron.ipcMain.handle(CHANNEL,(event,action,value)=>this.handle(event,action,value));
        this.isFeatureEnabled=isFeatureEnabled;this.ready=this.storage.initialize();
        if(autoStart){this.timer=setIntervalImpl(()=>{void this.tick().catch(()=>{});},UPLOAD_INTERVAL_MS);this.timer.unref?.();void Promise.all([this.ready,this.startupAccountReady]).then(async()=>{if(this.closed)return;await this.storage.requestSoon(UPLOAD_INTERVAL_MS,{owner:this.owner});this.scheduleNext();}).catch(()=>{});}
    }
    allowed(event){const main=this.getMainWindow?.();return !this.closed&&Boolean(main&&!main.isDestroyed()&&event.sender===main.webContents&&event.senderFrame===main.webContents.mainFrame&&event.senderFrame?.url===`${this.origin}/`);}
    status(){
        const state=this.storage.status();
        // Login and new activity can wake an idle queue, but neither timer may
        // shorten the minute since the last persisted attempt or a longer retry.
        const nextAttemptAt=Math.max(state.nextAttemptAt,(state.lastAttemptAt||this.startedAt)+UPLOAD_INTERVAL_MS);
        return{...state,nextAttemptAt,characterNameSupported:this.characterNameSupported,instanceSupported:this.instanceSupported,detailsSupported:this.detailsSupported,uploading:Boolean(this.inflight),authenticated:Boolean(this.owner),account:this.owner?{...this.owner}:null,error:this.error||state.error};
    }
    publishStatus(extra={}){const main=this.getMainWindow?.();if(main&&!main.isDestroyed())main.webContents.send?.(`${CHANNEL}-state`,{...this.status(),...extra});}
    scheduleNext(){
        if(!this.autoStart||this.closed||this.storage.error||this.inflight)return;
        const due=this.status().nextAttemptAt;
        if(this.nextTimer&&this.nextDueAt===due)return;
        if(this.nextTimer)this.clearTimeout(this.nextTimer);
        this.nextDueAt=due;
        this.nextTimer=this.setTimeout(()=>{this.nextTimer=null;void this.tick().catch(()=>{});},Math.max(0,due-this.now()));
        this.nextTimer.unref?.();
    }
    async handle(event,action,value){if(!this.allowed(event))throw Error('Observation actions are available only in the main app.');await this.ready;if(!this.allowed(event))throw Error('The main app changed before observation collection.');
        if(action==='status'){if(value!==undefined&&value!==null)throw Error('Invalid observation status request.');return this.status();}
        if(action==='configure'){if(!value||typeof value!=='object'||Array.isArray(value)||!Object.keys(value).length||Object.keys(value).some(key=>!['enabled','includeCharacterName'].includes(key)||typeof value[key]!=='boolean'))throw Error('Invalid observation preference.');if(Object.hasOwn(value,'enabled'))this.epoch++;await this.storage.configure(value);if(value.enabled){await this.storage.requestSoon(0,{afterLogin:true,owner:this.owner});this.scheduleNext();}this.error=null;this.publishStatus();return this.status();}
        if(['waiting-visits','decide-visit','missing-details','add-details'].includes(action)){
            await this.startupAccountReady;
            const epoch=this.epoch,current=()=>this.allowed(event)&&this.epoch===epoch&&this.isFeatureEnabled()&&this.storage.status().enabled;
            if(!current())throw Error('Observation collection is paused.');
            if(action==='missing-details'||action==='add-details'){
                if(!this.owner||!this.detailsSupported)throw Error('Sign in to a wiki that supports details.');
                if(action==='missing-details'){
                    const rows=await this.storage.missingDetails(this.owner,value);
                    return current()?rows:[];
                }
                if(!value||typeof value.id!=='string'||!value.fields)throw Error('Invalid report details.');
                if(typeof value.fields.npc==='string'){
                    if(value.fields.npc.length>230)throw Error('The NPC name is too long.');
                    await this.client.assertNpcEvidenceAllowed(value.fields.npc,{code:'observation-pet-review'});
                    if(!current())return null;
                }
                const result=await this.storage.addDetails(this.owner,value.id,value.fields);
                if(!current())return null;
                await this.storage.requestSoon(0,{owner:this.owner});
                this.scheduleNext();this.publishStatus();
                return current()?result:null;
            }
            if(action==='waiting-visits'){
                const visits=await this.storage.waitingVisits(this.owner,true);
                return current()?visits:[];
            }
            if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||typeof value.id!=='string'||typeof value.decision!=='string')throw Error('Invalid visit choice.');
            const result=await this.storage.decideVisit(value.id,value.decision,this.owner);
            if(!current())return null;
            await this.storage.requestSoon(0,{owner:this.owner});
            this.scheduleNext();this.publishStatus();
            return current()?result:null;
        }
        if(action==='collect'){
            if(!this.isFeatureEnabled())return {featureDisabled:true,status:this.status()};if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==1||!Array.isArray(value.events))throw Error('Invalid observation collection.');
            await this.startupAccountReady;if(!this.allowed(event))throw Error('The main app changed before observation collection.');if(!this.isFeatureEnabled())return {featureDisabled:true,status:this.status()};
            try{const result=await this.storage.append(value.events,this.owner);this.error=null;if(result.stored){await this.storage.requestSoon(UPLOAD_INTERVAL_MS,{owner:this.owner});this.scheduleNext();}if(result.newVisit)this.publishStatus();return{...result,status:this.status()};}catch(error){this.error='Observations could not be saved. Pending observations were preserved.';throw error;}
        }
        throw Error('Unknown observation action.');
    }
    async accountChanged(status){
        let owner=null;try{if(status?.authenticated)owner=account(status.user);}catch{/* Invalid account status cannot grant an upload. */}
        if(sameAccount(owner,this.owner)||!owner&&!this.owner)return;
        const duringStartup=this.startupPending;this.owner=owner;this.epoch++;this.characterNameSupported=false;this.instanceSupported=false;this.detailsSupported=false;this.publishStatus();await this.ready;
        if(owner&&!this.closed&&this.isFeatureEnabled()&&this.storage.status().enabled){await this.storage.requestSoon(0,{afterLogin:!duringStartup,owner:this.owner});void this.refreshCapability().catch(()=>{});this.scheduleNext();}
    }
    async refreshCapability(){
        const owner=this.owner,epoch=this.epoch;if(!owner||this.closed)return null;
        if(this.capabilityCheck?.epoch===epoch)return this.capabilityCheck.promise;
        const current=()=>!this.closed&&epoch===this.epoch&&sameAccount(owner,this.owner);
        const task=(async()=>{try{
            const capability=await this.client.observationStatus();if(!current())return null;
            if(capability?.account&&!sameAccount(capability.account,owner))throw Error('account');
            this.characterNameSupported=capability?.enabled===true&&capability?.available===true&&Array.isArray(capability?.limits?.optionalEventFields)&&capability.limits.optionalEventFields.includes('characterName');
            this.instanceSupported=capability?.enabled===true&&capability?.available===true&&sameAccount(capability.account,owner)&&Array.isArray(capability.limits?.supplementFields)&&capability.limits.supplementFields.includes('instance');
            this.detailsSupported=this.instanceSupported&&DETAIL_FIELDS.every(key=>capability.limits.supplementFields.includes(key));
            this.publishStatus();return capability;
        }catch(error){if(current()){this.characterNameSupported=false;this.instanceSupported=false;this.detailsSupported=false;this.publishStatus();}throw error;}})();
        const check={epoch,promise:task};this.capabilityCheck=check;
        try{return await task;}finally{if(this.capabilityCheck===check)this.capabilityCheck=null;}
    }
    async tick(){
        await Promise.all([this.ready,this.startupAccountReady]);
        if(this.inflight){await this.inflight;return this.status();}
        const state=this.status();
        if(this.closed||!this.isFeatureEnabled()||!state.enabled||this.storage.error||this.now()<state.nextAttemptAt)return state;
        const epoch=this.epoch,current=()=>!this.closed&&this.isFeatureEnabled()&&epoch===this.epoch&&this.storage.status().enabled;
        const task=(async()=>{
            // Persist the attempt before network work so a restart cannot turn
            // every log event into another upload attempt.
            try{
                await this.storage.beginAttempt();if(!current())return;
                if(!this.storage.status().pending&&!this.storage.status().pendingAnswers){await this.storage.recordAttempt({success:true});return;}
                const status=await this.client.status();if(!current())return;
                if(!status.authenticated){this.owner=null;this.characterNameSupported=false;this.instanceSupported=false;this.detailsSupported=false;throw Error('authentication');}
                if(status.blocked){this.owner=account(status.user);this.characterNameSupported=false;this.instanceSupported=false;this.detailsSupported=false;throw Object.assign(Error('blocked'),{code:'eoz-blocked'});}
                const owner=account(status.user);if(!sameAccount(owner,this.owner)){this.characterNameSupported=false;this.instanceSupported=false;this.detailsSupported=false;}this.owner=owner;
                const capability=await this.refreshCapability();if(!current())return;
                if(capability?.enabled===false||capability?.available===false)throw Error('disabled');
                if(capability?.account&&!sameAccount(capability.account,owner))throw Error('account');
                const bounded=(value,fallback,min,max)=>Number.isSafeInteger(value)?Math.max(min,Math.min(max,value)):fallback;
                const hourlyLimit=bounded(capability?.limits?.hourlyBatches,12,1,120);
                const maxEvents=bounded(capability?.limits?.events,100,1,100),maxBytes=bounded(capability?.limits?.bytes,262144,8192,262144);
                const batch=await this.storage.prepareBatch(owner,this.version,{characterNameSupported:this.characterNameSupported,instanceSupported:this.instanceSupported,detailsSupported:this.detailsSupported,maxEvents,maxBytes});
                if(!current())return;
                let quotaAt=0;
                if(batch){
                    const budget=await this.storage.reserveBatchAttempt(batch.batchId,hourlyLimit,owner);
                    if(!current())return;
                    if(!budget.allowed)quotaAt=budget.nextAllowedAt;
                    else{
                        try{
                            const receipt=await this.client.submitObservations(batch,{expectedUser:owner});
                            if(!current())return;
                            await this.storage.acknowledge(batch,owner,receipt);
                            if(current()&&!batch.operation){
                                const ack=receipt.eozobservations||receipt,confirmed=new Set([...ack.accepted,...ack.duplicates]);
                                const reportedIds=batch.events.filter(event=>confirmed.has(event.id)&&event.sourceKind==='explicit-corpse'&&event.zone&&event.npc).map(event=>event.id);
                                if(reportedIds.length)this.publishStatus({reportedIds});
                            }
                        }finally{
                            // An interrupted send has no normal completion record.
                            // Keep the batch and restart its wait after a slow request.
                            if(!current())await this.storage.beginAttempt();
                        }
                    }
                }
                if(current()){
                    const remaining=await this.storage.pendingForAccount(owner,{characterNameSupported:this.characterNameSupported,instanceSupported:this.instanceSupported,detailsSupported:this.detailsSupported,existsOnly:true});if(!current())return;
                    const ownPending=!remaining&&(this.storage.status().pending||this.storage.status().pendingAnswers)?await this.storage.pendingForAccount(owner,{characterNameSupported:true,instanceSupported:true,detailsSupported:true,existsOnly:true}):true;if(!current())return;
                    this.error=!ownPending?'Pending observations belong to another wiki account. Sign out in Contribute to Wiki and sign back in with the original account; the records are retained.':!this.characterNameSupported&&this.storage.status().pendingWithCharacterName?'The wiki does not currently support public character names. Named observations are retained unchanged.':quotaAt?'The wiki hourly upload allowance is in use. Remaining observations will continue automatically.':null;
                    const delayMs=batch||remaining?Math.max(UPLOAD_INTERVAL_MS,quotaAt-this.now()):3600000;
                    await this.storage.recordAttempt({success:true,delayMs});
                }
            }catch(error){if(current()){this.error=uploadErrorMessage(error);if(authFailure(error)){this.owner=null;this.characterNameSupported=false;this.instanceSupported=false;this.detailsSupported=false;}await this.storage.recordAttempt({success:false,error:this.error,retryAfterMs:error.retryAfterMs||0});}}
        })();this.inflight=task;
        try{await task;}finally{if(this.inflight===task)this.inflight=null;this.publishStatus();if(!this.closed&&this.storage.status().enabled&&this.isFeatureEnabled())this.scheduleNext();}return this.status();
    }
    featuresChanged(){this.epoch++;if(this.isFeatureEnabled())void this.ready.then(()=>this.storage.requestSoon(UPLOAD_INTERVAL_MS,{owner:this.owner})).then(()=>this.scheduleNext()).catch(()=>{});}
    async close(){if(this.closed)return;this.closed=true;this.epoch++;if(this.timer)this.clearInterval(this.timer);if(this.nextTimer)this.clearTimeout(this.nextTimer);this.electron.ipcMain.removeHandler(CHANNEL);if(this.inflight)await this.inflight.catch(()=>{});await this.storage.close();}
    dispose(){return this.close();}
}
module.exports={DropObservationHost,CHANNEL};
