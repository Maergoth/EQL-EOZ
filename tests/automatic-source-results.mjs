import assert from 'node:assert/strict';
import {automaticSourceReceiptKey,automaticSourceDraftKeys,automaticSourceDraftComplete,automaticUnclassifiedReviewKey,automaticUnclassifiedReviewMatches} from '../app/automatic-source-results.js';
import {createContributionQueue} from '../app/contribution-queue.js';
const pack={meta:{wikiEntitiesComplete:true,version:'synthetic'},wikiEntities:{items:['Known Blade'],npcs:['Known Mob','Other Mob'],zones:['Known Zone']},items:[{name:'Known Blade',dropSources:[]}],npcs:[{name:'Known Mob',zone:'Known Zone'},{name:'Other Mob',zone:'Known Zone'}],zones:[{name:'Known Zone'}]};
const source={itemTitle:'Known Blade',npcTitle:'Known Mob',zoneTitle:'Known Zone',instance:'normal',status:'submitted'},key=automaticSourceReceiptKey(source,{pack});
const candidate={id:'source-gap',kind:'item',name:'Known Blade',title:'Known Blade',membership:'present',intent:'update',reasons:['missing-source'],status:'needs-review',fields:{},sources:[{npc:'Known Mob',zone:'Known Zone',instance:'normal',sourceEvidence:'explicit-corpse',confirmed:false}]};
assert.deepEqual(automaticSourceDraftKeys(candidate,{pack}),[key]);assert(automaticSourceDraftComplete(candidate,[key],{pack}));
assert.equal(automaticSourceDraftComplete({...candidate,sources:[...candidate.sources,{npc:'Other Mob',zone:'Known Zone',instance:'normal',sourceEvidence:'explicit-corpse'}]},[key],{pack}),false,'A different new source remains visible');
for(const patch of [{reasons:['missing-source','tier0-verification']},{membership:'missing',intent:'create'},{manual:true},{playerText:'Contributor notes'},{planId:'pending-review'},{fields:{hp:{value:20,edited:true}}},{sources:[{...candidate.sources[0],confirmed:true}]}])assert.equal(automaticSourceDraftComplete({...candidate,...patch},[key],{pack}),false,'Other work stays visible: '+JSON.stringify(patch));
assert.equal(automaticSourceReceiptKey({...source,instance:'raid'},{pack})===key,false,'Instance receipts never cross scopes');
const unclassified={...candidate,instance:'unknown',sources:[{...candidate.sources[0],instance:'unknown'}]};
const review={...source,status:'deferred',reasonCode:'review-instance-loot',observedInstance:'unknown',sourceEvidence:'explicit-corpse'},reviewKey=automaticUnclassifiedReviewKey(review,{pack});
assert(reviewKey);assert(automaticUnclassifiedReviewMatches(unclassified,reviewKey,{pack}));
for(const changed of [{...review,status:'quiet'},{...review,status:'submitted'},{...review,observedInstance:'normal'},{...review,observedInstance:'raid'},{...review,sourceEvidence:'recent-kill'},{...review,reasonCode:'network'}])assert.equal(automaticUnclassifiedReviewKey(changed,{pack}),null);
for(const changed of [{...unclassified,name:'Another Blade',title:'Another Blade'},{...unclassified,instance:'raid'},{...unclassified,manual:true},...['npc','zone','instance','sourceEvidence'].map(field=>({...unclassified,sources:[{...unclassified.sources[0],[field]:{npc:'Other Mob',zone:'Other Zone',instance:'raid',sourceEvidence:'recent-kill'}[field]}]}))])assert(!automaticUnclassifiedReviewMatches(changed,reviewKey,{pack}),'Only the exact captured corpse source can match an unclassified notice');
assert.equal(automaticSourceDraftKeys(unclassified,{pack}),null);assert(!automaticSourceDraftComplete(unclassified,[key,reviewKey],{pack}),'Review-only matching never withdraws an unclassified draft');
const data=new Map(),storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};let queue=createContributionQueue({storage,getPack:()=>pack});
const evidence={id:'synthetic-source-evidence',kind:'game-log',capturedAt:'2026-11-26T12:00:00Z',input:{event:'loot'},evidence:{text:'Synthetic source observation',logLine:'You have looted a Known Blade from Known Mob.'}};
const add=npc=>queue.add({kind:'item',name:'Known Blade',zone:'Known Zone',instance:'normal',evidence,relations:[{type:'drop-source',name:npc,zone:'Known Zone',instance:'normal',evidence:'explicit-corpse',item:'Known Blade'}]});
const originalDraft=archived=>{const {archive,...draft}=archived;return draft;};
let draft=add('Known Mob');assert(draft);assert.equal(queue.recordAutomaticSourceReceipt({...source,status:'deferred'}),false);assert.deepEqual(queue.sourceReceiptKeys(),[]);
assert(queue.recordAutomaticSourceReceipt(source));assert.equal(queue.snapshot().length,0,'A published source-only task leaves the active queue');assert.equal(queue.archived()[0].archive.reason,'automatic-source-receipt');assert.deepEqual(originalDraft(queue.archived()[0]),draft,'The full source draft remains recoverable');
queue=createContributionQueue({storage,getPack:()=>pack});assert.deepEqual(queue.sourceReceiptKeys(),[key],'Canonical source receipts survive reload');assert.equal(queue.snapshot().length,0);
for(let n=0;n<20;n++)assert.equal(add('Known Mob'),null,'Repeated processed source events do not recreate a task');assert.equal(queue.archived().length,1,'Repeated processed events do not grow saved history');
assert(add('Other Mob'));assert.equal(automaticSourceDraftComplete(queue.snapshot()[0],queue.sourceReceiptKeys(),{pack}),false,'A genuinely different source remains reviewable');assert.notEqual(queue.suppression('item','Known Blade').reason,'submitted','A receipt does not globally mark the item submitted');
pack.meta.version='receipt-refresh';assert.deepEqual(queue.sourceReceiptKeys(),[key]);assert.equal(queue.snapshot().length,1,'A dataset refresh does not resurrect permanently published source work');assert.equal(queue.archived()[0].id,draft.id);pack.meta.version='synthetic';
console.log('Automatic source receipts: completed draft retirement, full archive recovery, repeat suppression, future sources and permanent receipts passed.');
{
    const saved=new Map(),storage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)};
    let queue=createContributionQueue({storage,getPack:()=>pack});const draft=queue.add({kind:'item',name:'Known Blade',zone:'Known Zone',instance:'normal',evidence,relations:[{type:'drop-source',name:'Known Mob',zone:'Known Zone',instance:'normal',evidence:'explicit-corpse',item:'Known Blade'}]});
    assert(draft);const decision={...source,schemaVersion:1,status:'quiet',decision:'covered',reason:'live-authored-loot',datasetVersion:pack.meta.version};
    assert.equal(queue.recordAutomaticSourceDecision({...decision,decision:'arbitrary'}),false);assert.equal(queue.recordAutomaticSourceDecision({...decision,instance:'unknown'}),false);
    assert(queue.recordAutomaticSourceDecision(decision));assert.deepEqual(queue.sourceReceiptKeys(),[],'Covered decisions never become Published receipts');assert.equal(queue.snapshot().length,0);assert.equal(queue.archived()[0].archive.reason,'automatic-source-decision');assert.equal(queue.archived()[0].archive.datasetVersion,pack.meta.version);assert.deepEqual(originalDraft(queue.archived()[0]),draft);
    queue=createContributionQueue({storage,getPack:()=>pack});assert.deepEqual(queue.sourceDecisionKeys(),[key],'Quiet decisions persist independently from Published history');assert.equal(queue.snapshot().length,0);for(let n=0;n<20;n++)assert.equal(queue.add({kind:'item',name:'Known Blade',zone:'Known Zone',instance:'normal',relations:[{type:'drop-source',name:'Known Mob',zone:'Known Zone',instance:'normal',evidence:'explicit-corpse',item:'Known Blade'}]}),null);assert.equal(queue.archived().length,1);
    const original=originalDraft(queue.archived()[0]);for(const patch of [{manual:true},{planId:'partial-plan',status:'partial'},{fields:{knownLoot:{value:['Known Blade'],edited:true}}},{matchesReviewed:true},{spawnRequest:{status:'captured'}},{reasons:['missing-source','missing-population']}])assert.equal(automaticSourceDraftComplete({...original,...patch},queue.sourceDecisionKeys(),{pack}),false,'A quiet verdict preserves protected or independently useful work');
    const npc={...candidate,kind:'npc',name:'Known Mob',title:'Known Mob',zone:'Known Zone',instance:'normal',fields:{knownLoot:{value:['Known Blade'],confirmed:false}},sources:[]};
    const zone={...candidate,kind:'zone',name:'Known Zone',title:'Known Zone',zone:'Known Zone',instance:'normal',fields:{knownLoot:{value:['Known Blade'],confirmed:false}},sources:[],relations:[{type:'drop-source',name:'Known Mob',item:'Known Blade',zone:'Known Zone',instance:'normal',evidence:'explicit-corpse'}]};
    for(const legacy of [npc,zone])assert(automaticSourceDraftComplete(legacy,queue.sourceDecisionKeys(),{pack}),'Untouched legacy source-only projections reconcile the exact same fact');
    assert(!automaticSourceDraftComplete({...zone,reasons:['missing-source','missing-population']},queue.sourceDecisionKeys(),{pack}));
    assert(!automaticSourceDraftComplete({...original,sources:[{...original.sources[0],instance:'raid'}]},queue.sourceDecisionKeys(),{pack}),'Quiet decisions cannot suppress a different instance');
    pack.meta.version='refreshed-synthetic';assert.equal(queue.sourceDecisionKeys().length,0,'A refreshed dataset invalidates old quiet policy/coverage decisions');assert.equal(queue.snapshot()[0].id,draft.id,'An invalidated quiet decision restores its original source draft');assert.deepEqual(queue.snapshot()[0].evidence,draft.evidence);assert.equal(queue.archived().length,0);
    pack.meta.version='synthetic';assert.equal(queue.snapshot().length,0,'A matching quiet decision retires the source-only task again');
    const different=queue.add({kind:'item',name:'Known Blade',zone:'Known Zone',instance:'normal',relations:[{type:'drop-source',name:'Other Mob',zone:'Known Zone',instance:'normal',evidence:'explicit-corpse',item:'Known Blade'}]});assert(different);assert(!automaticSourceDraftComplete(queue.snapshot()[0],queue.sourceDecisionKeys(),{pack}),'A genuinely different source remains reviewable');
    pack.meta.version='refreshed-synthetic';assert.deepEqual(queue.snapshot().map(candidate=>candidate.id),[different.id],'Invalidation does not duplicate an already active entity task');assert.equal(queue.archived()[0].id,draft.id,'The earlier source facts stay recoverable when a newer task is active');pack.meta.version='synthetic';
}
for(const patch of [{manual:true},{planId:'partial-plan',status:'partial'},{fields:{hp:{value:20,edited:true}}},{matchesReviewed:true},{spawnRequest:{status:'captured'}}]){
    const saved=new Map([['eql-eye-of-zomm-contributions-v1',JSON.stringify({schemaVersion:1,candidates:[{...candidate,...patch}]})]]),protectedQueue=createContributionQueue({autoReconcile:false,storage:{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)},getPack:()=>pack});
    assert(protectedQueue.recordAutomaticSourceReceipt(source));assert.equal(protectedQueue.snapshot()[0].id,candidate.id,'Publication receipts preserve authored, reviewed and unfinished work');assert.equal(protectedQueue.archived().length,0);
}
for(const method of ['recordAutomaticSourceReceipt','recordAutomaticSourceDecision']){
    let fail=false;const saved=new Map(),store={getItem:key=>saved.get(key)||null,setItem:(key,value)=>{if(fail)throw Error('Synthetic storage failure');saved.set(key,value);}},q=createContributionQueue({storage:store,getPack:()=>pack});
    const draft=q.add({kind:'item',name:'Known Blade',zone:'Known Zone',instance:'normal',relations:[{type:'drop-source',name:'Known Mob',zone:'Known Zone',instance:'normal',evidence:'explicit-corpse',item:'Known Blade'}]}),before=[...saved.values()][0];fail=true;
    assert.equal(q[method](method==='recordAutomaticSourceReceipt'?source:{...source,schemaVersion:1,status:'quiet',decision:'covered',datasetVersion:pack.meta.version}),false);assert.deepEqual(q.sourceReceiptKeys(),[]);assert.deepEqual(q.sourceDecisionKeys(),[]);assert.equal(q.snapshot()[0].id,draft.id);assert.equal(q.archived().length,0);assert.equal([...saved.values()][0],before,'Failed receipt/decision persistence preserves the queue and original saved bytes');
}
{
    const complete={...pack,wikiEntities:{...pack.wikiEntities,titles:['Known Blade','Known Zone','Known Mob','Other Mob']}};
    const queue=createContributionQueue({storage:null,getPack:()=>complete});
    const loot={type:'loot',source:'Known Mob',item:'Known Blade',sourceEvidence:{kind:'explicit-corpse'}};
    const context={at:Date.now(),live:true,logId:'fixture',zone:'Known Zone',cursor:20,visitId:'c'.repeat(32),reportId:'obs-'+'a'.repeat(32)};
    queue.consumeLog(loot,context);
    assert.equal(queue.snapshot().length,1);
    assert.equal(queue.reportedDrops(['unrelated']),false);
    assert(queue.reportedDrops([context.reportId]));
    assert.equal(queue.snapshot().length,0,'An ACK resolves an unedited source-only prompt.');
    assert.deepEqual(queue.sourceReceiptKeys(),[],'Data delivery is never an article publication.');
    queue.consumeLog({...loot,item:'Missing Blade'},{...context,cursor:21});
    queue.reportedDrops([context.reportId]);
    assert(queue.snapshot().some(row=>row.reasons.includes('missing-page')),'Article work remains.');
    const catalog={...pack,observedDrops:{'Known Mob':[{zone:'Known Zone',instance:'normal',items:[{item:'Known Blade',reports:1}]}]}};
    const other=createContributionQueue({storage:null,getPack:()=>catalog});
    other.consumeLog(loot,{...context,instance:'normal'});
    assert.equal(other.snapshot().length,0,'A matching report from a refreshed pack resolves the same source.');
    other.consumeLog(loot,{...context,instance:'raid',cursor:22});
    assert.equal(other.snapshot().length,1,'Never suppress an unrelated scope.');
}
console.log('Quiet source decisions: bounded retirement, catalog invalidation restoration, legacy projections, protected work and failed-save rollback passed.');
