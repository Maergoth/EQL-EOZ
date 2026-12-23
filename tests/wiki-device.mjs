import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {WikiDevice} from '../desktop/wiki-device.cjs';
import {WikiClient} from '../desktop/wiki-client.cjs';
import {WikiHost} from '../desktop/wiki-host.cjs';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'eoz-device-'));
const endpoint='https://eqlwiki.com/api.php';
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
let time=1798736400123;
const now=()=>time;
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
    const calls=[],contexts=[],statuses=[];
    const original={id:47,name:'Éowyn Test',rights:['edit']};
    let user=original,ip='203.0.113.7',link='synthetic-link_1';
    const get=endpoint+'?action=query&titles=Test%20Title%2FExample&redirects=1';
    const result=(status='accepted')=>Response.json({query:{}},{headers:{'X-EQL-Device-Status':status}});
    const send=async (url,init)=>{calls.push({url,init});return result(statuses.shift());};
    const session={fetch:async (url,init)=>{
        if(new URL(url).searchParams.get('meta')!=='userinfo')return send(url,init);
        contexts.push({url,init});
        return Response.json({query:{userinfo:user}},{headers:{'X-EQL-Device-IP':ip,'X-EQL-Device-Link':link}});
    }};
    const client=new WikiClient({device,session,publicFetch:send});
    const read=()=>client.request({action:'query',titles:'Test',prop:'info'},{anonymous:true});
    const [,,status]=await Promise.all([
        client.publicFetch(get,{headers:{Accept:'application/json'},credentials:'omit',useSessionCookies:false}),
        client.fetch(get,{credentials:'include'}),
        client.status()
    ]);
    await client.request({action:'parse',title:'Test'},{post:true});
    assert.equal(status.user.name,user.name);
    assert.equal(status.canEdit,true);
    assert.equal(JSON.stringify(status).includes(link),false);
    assert.equal(JSON.stringify(status).includes(ip),false);
    assert.equal(contexts.length,1,'First public read, private request and status share a single login sync');
    assert.equal(contexts[0].init.credentials,'include');
    assert.equal(contexts[0].init.redirect,'error');
    assert.equal(new URL(contexts[0].url).searchParams.get('uiprop'),'rights|blockinfo');
    assert.equal(device.status().status,'Verified');
    for(const {url,init} of calls){
        const [version,app,name64,ip64,ticket,der,stamp,nonce,sig]=init.headers['X-EQL-Device'].split('.');
        assert.equal(version,'v2');assert.equal(app,'eye-of-zomm');
        assert.equal(name64,Buffer.from(user.name).toString('base64url'));
        assert.equal(ip64,Buffer.from(ip).toString('base64url'));
        assert.equal(ticket,link);
        assert.equal(contexts[0].init.headers['X-EQL-Device'],'context.eye-of-zomm.'+der);
        const pub=crypto.createPublicKey({key:Buffer.from(der,'base64'),format:'der',type:'spki'});
        assert.equal(hash(der).slice(0,16),device.status().id);
        assert.equal(stamp,'1798736400');assert.match(nonce,/^[a-f0-9]{32}$/);
        const message=['EQL-APP-2',app,name64,ip64,ticket,stamp,nonce,init.method||'GET',url,hash(init.body||'')].join('\n');
        assert.ok(crypto.verify('sha256',Buffer.from(message),pub,Buffer.from(sig,'base64')));
        assert.equal(init.redirect,'error');
    }
    assert.notEqual(calls[0].init.headers['X-EQL-Device'],calls[1].init.headers['X-EQL-Device']);
    assert.deepEqual(calls.slice(0,2).map(call=>call.init.credentials).sort(),['include','omit']);
    assert.equal(calls.find(call=>call.init.credentials==='omit').init.headers.Accept,'application/json');
    for(const url of ['http://eqlwiki.com/api.php','https://example.org/api.php',endpoint+'other','https://eqlwiki.com/data.gz']){
        await client.fetch(url);assert.equal(calls.at(-1).init.headers,undefined);
    }
    await client.fetch(endpoint,{method:'POST',body:new FormData()});assert.equal(calls.at(-1).init.headers,undefined);
    assert.equal(new WikiDevice({...options,enabled:false}).status(),null);
    time+=14*60*1000;ip='2001:db8::4';link='synthetic-link_2';
    await Promise.all([read(),read()]);
    assert.equal(contexts.length,2,'Expired context refreshed once');
    assert.equal(calls.at(-1).init.useSessionCookies,false);
    assert.equal(calls.at(-1).init.credentials,'omit');
    assert.equal(calls.at(-1).init.headers['X-EQL-Device'].split('.')[3],Buffer.from(ip).toString('base64url'));

    let before=calls.length;
    statuses.push('ip-changed');ip='2001:db8::9';
    await read();
    assert.equal(contexts.length,3);assert.equal(calls.length,before+2);
    assert.equal(calls.at(-1).init.headers['X-EQL-Device'].split('.')[3],Buffer.from(ip).toString('base64url'));
    before=calls.length;
    statuses.push('stale-link','stale-link');
    await assert.rejects(read(),{code:'wiki-sync'});
    assert.equal(calls.length,before+2,'GET attempts capped');
    statuses.push('ip-changed');
    before=calls.length;
    await client.request({action:'parse',title:'Test'},{post:true});
    assert.equal(calls.length,before+1,'POST never retried');
    statuses.push('invalid');
    await assert.rejects(read(),{code:'wiki-sync'});
    assert.equal(device.status().status,'Check system clock');

    user={id:48,name:'Second User'};
    statuses.push('stale-link');
    before=calls.length;
    await assert.rejects(read(),{code:'account-changed'});
    assert.equal(calls.length,before+1,'Do not retry under a different account');
    await read();
    assert.equal(calls.at(-1).init.headers['X-EQL-Device'].split('.')[2],Buffer.from(user.name).toString('base64url'));

    before=calls.length;
    for(const guest of [{anon:true,id:0,name:ip},{temp:true,id:70,name:'Temporary'}]){
        user=guest;
        assert.equal((await client.status()).authenticated,false);
        const synced=contexts.length;
        await assert.rejects(read(),{code:'login'});
        await assert.rejects(read(),{code:'login'});
        assert.equal(contexts.length,synced,'No polling for a logged-out account');
    }
    user=original;
    for(const [badAddress,badLink] of [['not-an-IP',link],[ip,''],[ip,'invalid.link']]){
        ip=badAddress;link=badLink;
        assert.equal((await client.status()).authenticated,true);
        await assert.rejects(read(),{code:'wiki-sync'});
    }
    assert.equal(calls.length,before,'No unsigned fallback');
    assert.equal(JSON.stringify(device).includes(user.name),false);
    for(const value of [user.name,'203.0.113.7','synthetic-link_1']){
        assert.equal(fs.readFileSync(path.join(options.stateDir,'device-signing-v1')).includes(value),false);
    }

    const events=[],account={clearStorageData:async()=>{user={id:0,anon:true,name:'Guest'};},clearCache:async()=>{}};
    let resume;
    account.fetch=async(url,init)=>{
        const snapshot=user;
        if(user===original)await new Promise(resolve=>{resume=resolve;});
        return Response.json({query:{userinfo:snapshot}},{headers:{'X-EQL-Device-IP':'192.0.2.6','X-EQL-Device-Link':'valid-link'}});
    };
    const electron={session:{fromPartition:partition=>partition==='persist:eye-of-zomm-wiki'?account:{fetch:send}},ipcMain:{handle(){},removeHandler(){}}};
    const host=new WikiHost({electron,stateDir:path.join(root,'host'),onStatus:value=>events.push(value)});
    try{
        let active=true;
        const pending=host.client.featureContext.run({feature:'contributions',current:()=>active},
            ()=>host.client.request({action:'parse',title:'Test'},{post:true}));
        active=false;
        resume();
        await assert.rejects(pending,{code:'feature-disabled'});
        assert.equal(calls.length,before,'No delayed submission after disabling the feature');
        host.device.reset();
        const delayed=host.discoveryVerifier.fetch(get,{credentials:'omit',useSessionCookies:false});
        await host.logout();
        resume();
        await assert.rejects(delayed,{code:'account-changed'});
        await assert.rejects(host.client.publicFetch(get),{code:'login'});
        assert.equal(calls.length,before,'No stale lookup after logout');
        assert.equal(events.some(e=>e.authenticated),false);
        user={id:53,name:'Next User'};
        await host.publishStatus();
        await host.discoveryVerifier.fetch(get,{credentials:'omit',useSessionCookies:false});
        assert.equal(calls.length,before+1);
        assert.equal(calls.at(-1).init.headers['X-EQL-Device'].split('.')[2],Buffer.from(user.name).toString('base64url'));
        assert.ok(!JSON.stringify(events).includes('valid-link'));
    }finally{host.dispose();}
    console.log('Signed wiki login, public read isolation, scoped retries, identity changes and logout passed.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
