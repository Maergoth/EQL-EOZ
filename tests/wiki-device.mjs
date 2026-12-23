import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {WikiDevice} from '../desktop/wiki-device.cjs';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'eoz-device-'));
const endpoint='https://eqlwiki.com/api.php';
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const now=()=>1798736400123;
const options={stateDir:path.join(root,'one'),now,safeStorage:{
    isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=>'gnome_libsecret',
    encryptString:s=>Buffer.from(s).reverse(),decryptString:b=>Buffer.from(b).reverse().toString()
}};
try{
    const device=new WikiDevice(options),second=new WikiDevice(options);
    assert.deepEqual(device.status(),second.status());
    assert.match(device.status().id,/^[0-9a-f]{16}$/);
    assert.deepEqual(Object.keys(device.status()),['id','status']);
    assert.notEqual(new WikiDevice({stateDir:path.join(root,'two')}).status().id,device.status().id);
    const calls=[];
    const send=device.wrap(async (url,init)=>{calls.push({url,init});return {headers:{get:()=> 'accepted'}};});
    const get=endpoint+'?action=query&titles=Test%20Title%2FExample&redirects=1';
    await send(get,{headers:{Accept:'application/json'},credentials:'omit'});
    await send(get,{credentials:'include'});
    await send(endpoint,{method:'POST',body:'action=edit&title=Test'});
    assert.equal(device.status().status,'Verified');
    for(const {url,init} of calls){
        const [der,stamp,nonce,sig]=init.headers['X-EQL-Device'].split('.');
        const pub=crypto.createPublicKey({key:Buffer.from(der,'base64'),format:'der',type:'spki'});
        assert.equal(hash(der).slice(0,16),device.status().id);
        assert.equal(stamp,'1798736400');assert.match(nonce,/^[a-f0-9]{32}$/);
        const message=['EQL-EOZ-1',stamp,nonce,init.method||'GET',url,hash(init.body||'')].join('\n');
        assert.ok(crypto.verify('sha256',Buffer.from(message),pub,Buffer.from(sig,'base64')));
        assert.equal(init.redirect,'error');
    }
    assert.notEqual(calls[0].init.headers['X-EQL-Device'],calls[1].init.headers['X-EQL-Device']);
    assert.equal(calls[0].init.credentials,'omit');assert.equal(calls[1].init.credentials,'include');
    assert.equal(calls[0].init.headers.Accept,'application/json');
    for(const url of ['http://eqlwiki.com/api.php','https://example.org/api.php',endpoint+'other','https://eqlwiki.com/data.gz']){
        await send(url);assert.equal(calls.at(-1).init.headers,undefined);
    }
    await send(endpoint,{method:'POST',body:new FormData()});assert.equal(calls.at(-1).init.headers,undefined);
    assert.equal(new WikiDevice({...options,enabled:false}).status(),null);
    console.log('Automatic profile signing and transport scope passed.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
