import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url),{WikiClient}=require('../desktop/wiki-client.cjs'),{DropObservationStorage}=require('../desktop/drop-observation-storage.cjs'),{DropObservationHost}=require('../desktop/drop-observation-host.cjs');
const owner={id:7,name:'Synthetic Reviewer'},empty={meta:{wikiEntitiesComplete:true},wikiEntities:{items:[],npcs:[],titles:[]},items:[],npcs:[],zones:[]};
const known=(...names)=>({...empty,npcs:names.map(name=>({name,wikiTitle:name})),wikiEntities:{...empty.wikiEntities,npcs:names,titles:names}});
const client=new WikiClient({now:()=>Date.parse('2026-10-25T00:00:00Z'),fetchImpl:async()=>{throw Error('Unexpected network request');},getItemCatalog:async()=>empty});
for(const name of ['Gtik','Gabektik',' gTIK '])await assert.rejects(client.assertNpcEvidenceAllowed(name,{catalog:empty}),error=>error.code==='pet-review');
await client.assertNpcEvidenceAllowed('Gtik',{catalog:known('Gtik')});
const itemOnly={...empty,items:[{name:'Gtik',wikiTitle:'Gtik'}],wikiEntities:{...empty.wikiEntities,items:['Gtik'],titles:['Gtik']}};await assert.rejects(client.assertNpcEvidenceAllowed('Gtik',{catalog:itemOnly}),error=>error.code==='pet-review','An item-only title collision is not a positively verified real NPC');
await client.assertNpcEvidenceAllowed('Gtik',{catalog:empty,manualReview:true});
await assert.rejects(client.assertNpcEvidenceAllowed("A synthetic keeper's pet",{catalog:empty,manualReview:true}),/pets cannot be contributed/);
const ambiguous=known('Gtik','GTik');await assert.rejects(client.assertNpcEvidenceAllowed('Gtik',{catalog:ambiguous}),/competing NPC identities/);await client.assertNpcEvidenceAllowed('Gtik',{catalog:ambiguous,manualReview:true});
const alias={...empty,npcs:[{name:'A synthetic keeper',wikiTitle:"A synthetic keeper's pet",aliases:['Gtik']}]};
await assert.rejects(client.assertNpcEvidenceAllowed('Gtik',{catalog:alias}),/pets cannot be contributed/);
await assert.rejects(client.assertNpcEvidenceAllowed('A synthetic keeper',{catalog:alias,manualReview:true}),/pets cannot be contributed/);
const existing={title:'Forest Warden',missing:false,namespace:0,content:'{{Namedmobpage|name=Forest Warden|known_loot=?}}'};
for(const livePage of [{title:'Gtik',missing:true,namespace:0,content:''},{title:'Gtik',missing:false,namespace:0,content:'{{Itempage|itemname=Gtik}}'}])await assert.rejects(client.assertNpcEvidenceAllowed('Gtik',{catalog:known('Gtik'),livePage}),error=>error.code==='pet-review','A contradictory current live page takes precedence over stale typed NPC membership');
await client.assertNpcEvidenceAllowed('Gtik',{catalog:known('Gtik'),livePage:{...existing,title:'Gtik'}});
client.contributionPage=async()=>existing;await client.assertNpcEvidenceAllowed('Gabektik',{catalog:empty,allowLive:true});
await assert.rejects(client.assertNpcEvidenceAllowed('Gtik',{catalog:ambiguous,livePage:existing}),/competing NPC identities/);

const hash=text=>createHash('sha256').update(text).digest('hex'),npcText='{{Namedmobpage|name=Gtik|known_loot=?}}\n[[Category:EoZ]]';
const plan=()=>({id:'synthetic-pet-plan',wikiOrigin:client.origin,expectedUser:owner,blueprintRevision:1,matchesReviewed:true,blockers:[],pages:[{id:'primary',title:'Gtik',role:'primary',operation:'create',beforeText:'',afterText:npcText,beforeHash:hash(''),afterHash:hash(npcText),status:'pending'}]});
client.persist=async()=>{};client.page=async title=>({title,missing:true,namespace:0,content:''});client.getItemCatalog=async()=>empty;
await assert.rejects(client.revalidatePendingContribution(plan()),error=>error.code==='pet-review');
client.getItemCatalog=async()=>known('Gtik');await assert.rejects(client.revalidatePendingContribution(plan()),error=>error.code==='pet-review','A supplied live missing page cannot be recreated from stale typed membership');client.getItemCatalog=async()=>empty;
const reviewed=plan();reviewed.npcNameReview={schemaVersion:1,manual:true,observedNames:['Gtik']};await client.revalidatePendingContribution(reviewed);
const digest=client.digest(reviewed);reviewed.npcNameReview.manual=false;assert.notEqual(client.digest(reviewed),digest,'The manual exception is bound to the reviewed digest');reviewed.npcNameReview.manual=true;
for(const automatic of ['automaticSource','automaticItem']){const saved=structuredClone(reviewed);saved[automatic]={schemaVersion:1};await assert.rejects(client.revalidatePendingContribution(saved),error=>error.code==='pet-review','An automatic plan cannot acquire manual authority from a saved marker');}
const unreviewed=structuredClone(reviewed);unreviewed.matchesReviewed=false;await assert.rejects(client.revalidatePendingContribution(unreviewed),error=>error.code==='pet-review');
const reference=plan();reference.pages[0]={...reference.pages[0],title:'Synthetic Relic',afterText:'{{Itempage|itemname=Synthetic Relic|dropsfrom=[[Synthetic Vale]]\n* [[Gtik]]}}\n[[Category:EoZ]]'};client.contributionPage=async title=>({title,missing:true,namespace:0,content:''});await assert.rejects(client.revalidatePendingContribution(reference),error=>error.code==='pet-review','A stale source relation is guarded independently of its primary item title');
client.page=async title=>({title,missing:false,namespace:0,content:npcText+'\nExisting prose',revision:3});await client.revalidatePendingContribution(plan());
const uncertain=plan();uncertain.pages[0].status='unknown';client.page=async title=>({title,missing:false,namespace:0,content:npcText,revision:4});await client.revalidatePendingContribution(uncertain);assert.equal(uncertain.pages[0].status,'applied');assert.equal(uncertain.pages[0].result.reconciled,true,'A previously applied exact unknown write reconciles before the new exclusion guard');

const directory=await mkdtemp(join(tmpdir(),'eoz-pet-upload-'));let now=Date.UTC(2026,11,7,12),catalog=empty,serial=0;const requests=[];
const uploadClient=new WikiClient({now:()=>now,getItemCatalog:async()=>catalog,fetchImpl:async(url,init={})=>{
    const p=init.method==='POST'?new URLSearchParams(init.body):new URL(url).searchParams;requests.push(Object.fromEntries(p));
    if(p.get('meta')==='userinfo')return Response.json({query:{userinfo:{...owner,rights:['edit']}}});
    if(p.get('meta')==='tokens')return Response.json({query:{tokens:{csrftoken:'SYNTHETIC-TOKEN'}}});
    assert.equal(p.get('action'),'eozobservations');if(p.get('operation')==='status')return Response.json({eozobservations:{schemaVersion:1,enabled:true,available:true,account:owner,limits:{events:100,bytes:262144,hourlyBatches:12}}});
    const sent=JSON.parse(p.get('batch'));return Response.json({eozobservations:{schemaVersion:1,batchId:sent.batchId,account:owner,accepted:sent.events.map(value=>value.id),duplicates:[],conflicts:[],rejected:[],receivedAt:new Date(now).toISOString()}});
}});
const event=(id,npc)=>({id,kind:'kill',observedAt:new Date(now).toISOString(),zone:'Synthetic Vale',npc,item:'',quantity:1,instance:'unknown',sourceKind:'kill-line'});
const mixed={schemaVersion:1,batchId:'synthetic_frozen_batch',clientVersion:'old-version',events:[event('synthetic_valid_event','Forest Warden'),event('synthetic_pet_event','Gtik')]},frozen=JSON.stringify(mixed);
await assert.rejects(uploadClient.submitObservations(mixed,{expectedUser:owner}),error=>error.code==='observation-pet-review');assert.equal(JSON.stringify(mixed),frozen);assert.equal(requests.length,0,'A mixed immutable batch sends neither the valid subset nor authentication/upload requests');
const disguised={...mixed,events:[{...mixed.events[0],npcTitle:'Gtik'}]};await assert.rejects(uploadClient.submitObservations(disguised),error=>error.code==='observation-pet-review');
catalog=ambiguous;await assert.rejects(uploadClient.submitObservations(mixed),error=>error.code==='observation-pet-review');assert.equal(requests.length,0);
catalog=itemOnly;await assert.rejects(uploadClient.submitObservations(mixed),error=>error.code==='observation-pet-review');assert.equal(requests.length,0);
let host;
try{
    catalog=empty;const store=new DropObservationStorage({directory,now:()=>now,id:()=>`synthetic_batch_${++serial}`});await store.initialize();await store.append(mixed.events,owner);const batch=await store.prepareBatch(owner,'old-version');await store.close();
    const disk=await readFile(store.file,'utf8'),restart=new DropObservationStorage({directory,now:()=>now,id:()=>`synthetic_batch_${++serial}`});await restart.initialize();assert.deepEqual(await restart.prepareBatch(owner,'new-version'),batch);
    const main={isDestroyed:()=>false,webContents:{send(){},mainFrame:{url:'http://127.0.0.1:1234/'}}};host=new DropObservationHost({electron:{ipcMain:{handle(){},removeHandler(){}}},origin:'http://127.0.0.1:1234',getMainWindow:()=>main,stateDir:directory,storage:restart,client:uploadClient,now:()=>now,autoStart:false});await host.ready;await host.accountChanged({authenticated:true,user:owner});now=host.status().nextAttemptAt;await host.tick();
    assert.equal(host.status().pending,2);assert.match(host.status().error,/retained unchanged for review/);assert.equal(requests.filter(value=>value.operation==='submit').length,0);
    const calls=requests.length;await host.tick();assert.equal(requests.length,calls,'The retained batch follows normal persisted backoff instead of retrying immediately');assert.deepEqual(await restart.prepareBatch(owner,'new-version'),batch,'The hold changes no IDs, event hashes, account binding or frozen envelope');
    assert.notEqual(await readFile(store.file,'utf8'),disk,'Only normal attempt/backoff scheduling changed');
    catalog=known('Gtik','Forest Warden');now=host.status().nextAttemptAt;await host.tick();assert.equal(host.status().pending,0,'A later verified real NPC catalog allows the exact preserved batch to drain');const sent=requests.find(value=>value.operation==='submit');assert.deepEqual(JSON.parse(sent.batch),batch);
}finally{await host?.close();await rm(directory,{recursive:true,force:true});}
console.log('Native pet guards: raw/canonical/ambiguous identities, manual digest authority, automatic/stale-plan holds, exact unknown reconciliation and immutable observation batch retention/backoff/recovery passed.');
