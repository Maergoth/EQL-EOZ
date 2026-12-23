import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {WikiDevice} from '../desktop/wiki-device.cjs';
import {DatasetVault,canPersist} from '../desktop/dataset-vault.cjs';
import {BASE,sourceFor,verifyDataset,datasetURL} from '../desktop/dataset-channel.cjs';
import {AppUpdater,SIGNED_URL,signedRelease} from '../desktop/app-updater.cjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eoz-catalog-'));
const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const sign=s=>crypto.sign('sha256', Buffer.from(s),privateKey).toString('base64');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const manifest={schemaVersion:1,pack:'eqlwiki-eye-of-zomm-data.json.gz',encoding:'gzip',version:'20261222T121212Z-0123456789ab',
    generatedAt:'2026-12-22T12:12:12Z',bytes:42,sha256:hash('test')};
manifest.signature=sign(['EQL-DATASET-1',manifest.version,manifest.sha256,manifest.bytes,manifest.generatedAt].join('\n'));
const url=verifyDataset({...manifest,url:'https://example.invalid/'},publicKey);
assert.equal(url,BASE+'download/'+manifest.version);
assert(datasetURL(url));
assert(!datasetURL(url+'?external'));
assert(!datasetURL(BASE+'releases'));
assert(!datasetURL('https://eqlwiki.com.example.invalid/Special:Dataset/manifest'));
for(const altered of [{version:'../other'},{generatedAt:'2026-12-23T12:12:12Z'},{sha256:hash('other')},{bytes:43},{bytes:2**29},{signature:'bad'}]){
    assert.throws(()=>verifyDataset({...manifest,...altered},publicKey),/signature/);
}
assert.throws(()=>verifyDataset(manifest),/signature/);

async function checkDevice(){
    const device=new WikiDevice({stateDir:path.join(dir,'profile')});
    const requests=[];
    const client={publicFetch:device.wrap(async(target,init)=>{
        requests.push({target,init});
        return new Response(null,{status:200,headers:{'X-EQL-Device-Status':'accepted'}});
    },()=>assert.fail('unexpected renewal'))};
    const select=()=>sourceFor({device,client},'public',()=>assert.fail('unexpected fallback'));
    assert.equal(select().url,'public');
    await device.sync(async ctx=>{
        ctx.capture(new Headers({'X-EQL-Device-IP':'192.0.2.7','X-EQL-Device-Link':'example'}));
        return {authenticated:true,user:{name:'Test',id:123}};
    });
    const source=select();
    assert.equal(source.url,BASE+'manifest');
    await source.transport(source.url,{});
    await source.transport(url,{});
    assert.equal(requests.length,2);
    for(const {target,init} of requests){
        const [version,...fields]=init.headers['X-EQL-Device'].split('.');
        const [app,name,ip,ticket,der,time,nonce,signature]=fields;
        assert.equal(version,'v2');
        assert.equal(init.credentials,'omit');
        assert.equal(init.useSessionCookies,false);
        assert.equal(init.redirect,'error');
        assert.equal(app,'eye-of-zomm');
        const key=crypto.createPublicKey({key:Buffer.from(der,'base64'),format:'der',type:'spki'});
        const message=['EQL-APP-2',app,name,ip,ticket,time,nonce,'GET',target,hash('')].join('\n');
        assert(crypto.verify('sha256',Buffer.from(message),key,Buffer.from(signature,'base64')));
    }
    await assert.rejects(source.transport('https://example.org/',{}));
    device.reset();
    await assert.rejects(source.transport(url,{}));
    assert.equal(select().url,'public');
    assert.equal(requests.length,2);
}

async function checkVault(){
    const ring={isEncryptionAvailable:()=>true,encryptString:v=>Buffer.from(v),decryptString:v=>v.toString(),
        getSelectedStorageBackend:()=>'gnome_libsecret'};
    const options={directory:path.join(dir,'vault'),safeStorage:ring,platform:'linux'};
    const catalog={meta:{version:'synthetic'},items:Array.from({length:2100},(_,i)=>'PRIVATE TEST ITEM '+i),
        empty:[],npcInfo:{unique:'PRIVATE TEST INDEX'},zones:['zone A']};
    let vault=new DatasetVault(options);
    const pending=vault.save(catalog,manifest.sha256);
    assert.throws(()=>vault.save(catalog),/in progress/);
    const saved=await pending;
    assert(saved.persistent && vault.stored);
    assert.equal(vault.part(saved.revision,'items',1)[0],catalog.items[2048]);
    assert.throws(()=>vault.part(saved.revision,'items',2));
    for(const file of fs.readdirSync(options.directory))assert(!fs.readFileSync(path.join(options.directory,file)).includes(Buffer.from('PRIVATE TEST')));
    await vault.dispose();
    vault=new DatasetVault(options);
    assert.equal(vault.verifiedHash,manifest.sha256);
    assert.deepEqual({...await vault.snapshot()},catalog);
    await assert.rejects(vault.save({...catalog,bad:BigInt(7)}));
    assert.equal(vault.revision,saved.revision);
    assert.equal(fs.readdirSync(options.directory).length,1);
    await vault.save(catalog);
    assert.throws(()=>vault.part(saved.revision,'items',0),/changed/);
    const disk=fs.readFileSync(vault.file);
    await vault.dispose();
    const noSecret={...ring,getSelectedStorageBackend:()=>'basic_text'};
    assert.equal(canPersist(noSecret,'linux'),false);
    vault=new DatasetVault({...options,safeStorage:noSecret});
    assert(vault.locked);
    assert.equal((await vault.save(catalog)).persistent,false);
    assert.deepEqual({...await vault.snapshot()},catalog);
    await vault.dispose();
    assert(fs.readFileSync(vault.file).equals(disk));
    const db=new DatabaseSync(vault.file);
    db.exec('UPDATE records SET value=(SELECT value FROM records WHERE slot=1) WHERE slot=2');
    db.close();
    vault=new DatasetVault(options);
    await assert.rejects(vault.snapshot());
    assert.equal(vault.revision,'','Corruption must permit repair even at the same version');
    await vault.save(catalog);
    assert.deepEqual({...await vault.snapshot()},catalog);
    await vault.dispose();
    vault=new DatasetVault({...options,safeStorage:{...ring,encryptString:()=>{throw Error('locked');}}});
    assert.equal((await vault.save(catalog)).persistent,false);
    await vault.dispose();
}

async function checkUpdates(){
    const bytes=Buffer.from('test installer');
    const repo='Maergoth/EQL-EOZ-Releases',name='EQLWiki-Eye-of-Zomm-Setup-1.2.1-x64.exe';
    const target='https://github.com/'+repo+'/releases/download/v1.2.1/'+name;
    const data={schema:1,repository:repo,expires:Date.now()+86400000,releases:[{tag_name:'v1.2.1',assets:[
        {name,browser_download_url:target,digest:'sha256:'+hash(bytes),size:bytes.length}]}]};
    const payload=Buffer.from(JSON.stringify(data)).toString('base64');
    const envelope={payload,signature:sign('EQL-RELEASES-1\n'+payload)};
    assert.throws(()=>signedRelease(envelope,publicKey,'1.2.0',{},new Date(data.expires)));
    assert.throws(()=>signedRelease({...envelope,payload:payload+'A'},publicKey,'1.2.0',{},new Date()));
    const requests=[];
    const config={version:'1.2.0',cacheDirectory:path.join(dir,'updates'),platform:'win32',arch:'x64',releaseAuthority:publicKey,isPackaged:true,
        fetchImpl:async url=>{
            requests.push(url);
            if(url===SIGNED_URL)return Response.json(envelope);
            assert.equal(url,target);
            return new Response(bytes);
        }};
    const app=new AppUpdater(config);
    assert.equal((await app.check()).status,'available');
    assert.equal((await app.download()).status,'ready');
    assert.deepEqual(requests,[SIGNED_URL,target]);
    const restored=new AppUpdater(config);
    await restored.initialize();
    assert.equal(restored.snapshot().status,'ready');
    const file=path.join(config.cacheDirectory,'ready.json');
    const record=JSON.parse(fs.readFileSync(file));
    record.release.signedIndex.payload+='!';
    fs.writeFileSync(file,JSON.stringify(record));
    const modified=new AppUpdater(config);
    await modified.initialize();
    assert.notEqual(modified.snapshot().status,'ready');
    const rejected=new AppUpdater({...config,fetchImpl:async url=>{
        assert.equal(url,SIGNED_URL);
        return Response.json(data.releases);
    }});
    assert.equal((await rejected.check()).status,'unavailable');
}
try {
    await checkDevice();
    await checkVault();
    await checkUpdates();
    console.log('Dataset handoff passed. Signed requests, encrypted storage, offline restart, session isolation and signed installers.');
} finally { fs.rmSync(dir,{force:true,recursive:true}); }
