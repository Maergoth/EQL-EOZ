'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');

const API='https://eqlwiki.com/api.php';
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');

// Anonymous per-profile signing, never an account credential. No key is bundled.
// Only the main process can sign the fixed wiki client's requests.
class WikiDevice {
    #privateKey;
    #publicKey;
    #status='Ready';
    constructor({stateDir,safeStorage,enabled=true,now=Date.now}){
        this.now=now;
        if(!enabled||!stateDir)return;
        const file=path.join(stateDir,'device-signing-v1');
        try{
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
    status(){
        return this.#publicKey?{id:digest(this.#publicKey).slice(0,16),status:this.#status}:null;
    }
    wrap(transport){
        return async (url,options={})=>{
            const method=options.method||'GET';
            if(!this.#publicKey||typeof url!=='string'||(url!==API&&!url.startsWith(API+'?'))||
                !(method==='GET'&&!options.body||method==='POST'&&typeof options.body==='string')){
                return transport(url,options);
            }
            const timestamp=Math.floor(this.now()/1000);
            const nonce=crypto.randomBytes(16).toString('hex');
            const message=['EQL-EOZ-1',timestamp,nonce,method,new URL(url).href,digest(options.body||'')].join('\n');
            const signature=crypto.sign('sha256',Buffer.from(message),this.#privateKey).toString('base64');
            const proof=[this.#publicKey,timestamp,nonce,signature].join('.');
            const response=await transport(url,{...options,redirect:'error',headers:{...options.headers,'X-EQL-Device':proof}});
            const status=response.headers?.get?.('X-EQL-Device-Status');
            if(status==='invalid')this.#status='Check system clock';
            else if(status==='accepted'&&this.#status!=='Session only')this.#status='Verified';
            return response;
        };
    }
}
module.exports={WikiDevice};
