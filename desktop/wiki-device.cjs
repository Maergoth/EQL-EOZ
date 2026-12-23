'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {isIP}=require('node:net');
const {WikiError}=require('./wiki-client.cjs');

const API='https://eqlwiki.com/api.php';
const APP='eye-of-zomm';
const {datasetURL}=require('./dataset-channel.cjs');
const REFRESH_AFTER_MS=14*60*1000;
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const encode=value=>Buffer.from(value,'utf8').toString('base64url');
const changed=()=>new WikiError('account-changed','The wiki account changed. Try again under the current login.');

// The profile key identifies an installation. Only the dedicated wiki session
// can confirm a name. Its short-lived link grants no account permissions.
class WikiDevice {
    #privateKey;
    #publicKey;
    #status='Ready';
    #identity;
    #pending;
    #generation=0;
    #paused=false;
    constructor({stateDir,safeStorage,enabled=true,now=Date.now}){
        this.now=now;
        if(!enabled)return;
        try{
            const file=path.join(stateDir,'device-signing-v1');
            fs.mkdirSync(stateDir,{recursive:true,mode:0o700});
            if(fs.existsSync(file)){
                const stat=fs.lstatSync(file);
                if(!stat.isFile()||stat.size>8192)throw Error('Unreadable profile key');
                const data=fs.readFileSync(file);
                const pem=data[0]===1?safeStorage.decryptString(data.subarray(1)):data.toString('utf8');
                this.#privateKey=crypto.createPrivateKey(pem);
            }else{
                const pair=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
                this.#privateKey=pair.privateKey;
                const pem=this.#privateKey.export({type:'pkcs8',format:'pem'});
                const secure=safeStorage?.isEncryptionAvailable()===true &&
                    (process.platform!=='linux'||['gnome_libsecret','kwallet','kwallet5','kwallet6'].includes(safeStorage.getSelectedStorageBackend?.()));
                const data=secure?Buffer.concat([Buffer.from([1]),safeStorage.encryptString(pem)]):pem;
                fs.writeFileSync(file,data,{flag:'wx',mode:0o600});
            }
            if(this.#privateKey.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Unsupported profile key');
        }catch{
            // A locked keyring or unwritable profile must not disable offline use.
            this.#privateKey=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey;
            this.#status='Session only';
        }
        this.#publicKey=crypto.createPublicKey(this.#privateKey).export({type:'spki',format:'der'}).toString('base64');
    }
    hasVerifiedLink(){ return Boolean(!this.#paused && this.#identity?.link); }
    get sessionRevision(){ return this.#generation; }
    status(){
        return this.#publicKey?{id:digest(this.#publicKey).slice(0,16),status:this.#status}:null;
    }
    reset(paused=false){
        this.#generation++;
        this.#paused=paused;
        this.#identity=undefined;
        this.#pending=undefined;
        if(this.#status!=='Session only')this.#status='Ready';
    }
    // One userinfo response supplies both the usual account status and the
    // signing context. The IP and link never enter that status or disk storage.
    async sync(readStatus){
        if(!this.#publicKey)return readStatus();
        if(this.#paused)throw changed();
        if(this.#pending)return this.#pending;
        const generation=this.#generation,started=this.now();
        this.#pending=(async()=>{
            let ip,link;
            const status=await readStatus({
                header:['context',APP,this.#publicKey].join('.'),
                capture(headers){
                    ip=headers.get('X-EQL-Device-IP');
                    link=headers.get('X-EQL-Device-Link');
                }
            });
            if(this.#generation!==generation)throw changed();
            const user=status.authenticated&&status.user;
            if(!user||!Number.isInteger(user.id)||user.id<=0||!user.name?.trim()){
                // A guest stays signed out until the next explicit login sync.
                this.#identity=null;
            }else if(typeof ip==='string'&&isIP(ip)&&typeof link==='string'&&/^[A-Za-z0-9_-]{2,512}$/.test(link)){
                this.#identity={id:user.id,name:encode(user.name),ip:encode(ip),link,started};
            }else{
                this.#identity={unavailable:true,started};
            }
            return status;
        })();
        try{return await this.#pending;}
        catch(error){
            if(generation===this.#generation)this.#identity=undefined;
            throw error;
        }
        finally{if(generation===this.#generation)this.#pending=undefined;}
    }
    #proof(identity,method,url,body){
        const timestamp=Math.floor(this.now()/1000);
        const nonce=crypto.randomBytes(16).toString('hex');
        const fields=[APP,identity.name,identity.ip,identity.link];
        const message=['EQL-APP-2',...fields,timestamp,nonce,method,new URL(url).href,digest(body||'')].join('\n');
        const signature=crypto.sign('sha256',Buffer.from(message),this.#privateKey).toString('base64');
        return ['v2',...fields,this.#publicKey,timestamp,nonce,signature].join('.');
    }
    wrap(transport,refresh){
        return async (url,options={})=>{
            const method=options.method||'GET';
            if(!this.#publicKey||typeof url!=='string'||(url!==API&&!url.startsWith(API+'?')&&!(method==='GET'&&datasetURL(url)))||
                !(method==='GET'&&!options.body||method==='POST'&&typeof options.body==='string')){
                return transport(url,options);
            }
            const generation=this.#generation;
            let original=this.#identity;
            for(let attempt=0;;attempt++){
                options.signal?.throwIfAborted();
                if(this.#paused||this.#generation!==generation)throw changed();
                const identity=this.#identity;
                if(this.#pending)await this.#pending;
                else if(identity===undefined||(identity&&(this.now()<identity.started||this.now()-identity.started>=REFRESH_AFTER_MS)))await refresh();
                options.signal?.throwIfAborted();
                if(this.#generation!==generation)throw changed();
                const current=this.#identity;
                if(current===null)throw new WikiError('login','Log in to EQL Wiki to check live wiki data. Offline data is still available.');
                if(!current||current.unavailable)throw new WikiError('wiki-sync','Refresh your wiki login to check live data.');
                if(original?.id&&(current.id!==original.id||current.name!==original.name))throw changed();
                original=current;
                const proof=this.#proof(current,method,url,options.body);
                const response=await transport(url,{...options,redirect:'error',headers:{...options.headers,'X-EQL-Device':proof}});
                if(this.#generation!==generation){
                    if(method==='GET'){
                        await response.body?.cancel().catch(()=>{});
                        throw changed();
                    }
                    return response;
                }
                const status=response.headers?.get?.('X-EQL-Device-Status');
                if(status==='ip-changed'||status==='stale-link'){
                    if(this.#identity===current)this.#identity=undefined;
                    // Never repeat a submission, even on a changed connection.
                    if(method==='GET'&&!attempt){
                        await response.body?.cancel().catch(()=>{});
                        continue;
                    }
                }
                if(status==='invalid')this.#status='Check system clock';
                else if(status==='accepted'&&this.#status!=='Session only')this.#status='Verified';
                if(method==='GET'&&response.ok&&status!=='accepted'){
                    await response.body?.cancel().catch(()=>{});
                    throw new WikiError('wiki-sync','The wiki could not confirm this lookup. Refresh your wiki login and check the system clock.');
                }
                return response;
            }
        };
    }
}
module.exports={WikiDevice};
