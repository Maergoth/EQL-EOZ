import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {extractContributionBlueprints} from '../app/contribution-model.js';
import {hasEoZPageCategory} from '../app/eoz-page-category.js';
import {isGeneratedPetName} from '../app/generated-pets.js';
const require=createRequire(import.meta.url),{AutomaticLootSources}=require('../desktop/automatic-loot-sources.cjs'),{WikiClient}=require('../desktop/wiki-client.cjs');
const NOW=Date.parse('2026-10-25T12:00:00Z'),user={id:7,name:'Synthetic Editor'};
const itemSource='<onlyinclude>{{Itempage\n|itemname=Example Gauntlets\n|statsblock=AC: 12<br>HP: 80\n|notes=Keep authored notes.\n|dropsfrom=\n[[Other Vale]]\n* [[Original Guardian]]\n}}</onlyinclude>';
const npc=name=>'{{Namedmobpage\n|name='+name+'\n|zone=[[Synthetic Vale]]\n|HP=12000\n|description=Keep authored prose.\n|known_loot=\n* {{:Original Relic}}\n|common_loot=?\n}}';
const zone='{| class="zoneTopTable"\n! Notable NPCs\n| [[Original Guardian]]\n|-\n! Unique Items\n| {{:Example Gauntlets}}\n|}\n[[Category:Zones]]';
let cursor=0;
function record({event='loot',name='Example Gauntlets +5',source='Forest Warden',evidence='explicit-corpse',age=0,zoneName='Synthetic Vale',instance='unknown',logId='synthetic-log',live=true,relationZone=zoneName}={}){
 const n=++cursor,at=new Date(NOW-age).toISOString();return{id:'synthetic-log-'+n,kind:'game-log',owner:'contribution',parser:{name:'native-eq-log',version:2},capturedAt:at,input:{event,zone:zoneName,instance,logId,cursor:n,live},subject:{kind:event==='kill'?'monster':event==='zone'?'zone':'item',name:event==='kill'?source:event==='zone'?zoneName:name},relations:event==='loot'?[{type:'drop-source',name:source,item:name,zone:relationZone,instance,evidence,at}]:[],evidence:{logLine:'Private synthetic player: this text must stay local.'}};
}
function fixture(){
 const pages=new Map([['Example Gauntlets',{title:'Example Gauntlets',content:itemSource,revision:1,pageId:1}],['Forest Warden',{title:'Forest Warden',content:npc('Forest Warden'),revision:2,pageId:2}],['Cave Warden',{title:'Cave Warden',content:npc('Cave Warden'),revision:3,pageId:3}],['Synthetic Vale',{title:'Synthetic Vale',content:zone,revision:4,pageId:4}]]),writes=[],receipts=[],deferred=[];
 let serial=0,currentUser=user,lookupOverride=null,beforeSubmit=null,globalCount=null;
 const client=new WikiClient({fetchImpl:async()=>{throw Error('No external requests permitted');},now:()=>NOW,id:()=>`synthetic-plan-${++serial}`});
 client.getItemCatalog=async()=>{const names=globalCount===null?['Original Guardian']:globalCount===false?[]:globalCount.map(row=>row.title),npcs=[...new Set([...names,'Forest Warden','Cave Warden'])];return{meta:{sample:false,wikiEntitiesComplete:true,lootSourceCountsVersion:2,version:'synthetic-v1'},wikiEntities:{items:['Example Gauntlets'],npcs,titles:['Example Gauntlets',...npcs]},items:[{name:'Example Gauntlets',wikiTitle:'Example Gauntlets',lootSourceCount:names.length,lootSourceCountComplete:globalCount!==false,lootSourceNpcs:names}],npcs:npcs.map(name=>({name,wikiTitle:name}))};};
 client.status=async()=>({authenticated:Boolean(currentUser),user:currentUser,canEdit:true,canCreate:true,canUpload:true});
 client.blueprints=async()=>({...extractContributionBlueprints('== Items ==\n=== Item Page Blueprint ===\n<pre>{{Itempage|itemname=|statsblock=|dropsfrom=}}</pre>'),revision:20});
 client.findMatches=async({name,kind,requireComplete})=>{assert.equal(requireComplete===true||requireComplete===undefined,true);if(lookupOverride){const override=lookupOverride(name,kind);if(override)return override;}const page=pages.get(name);return{complete:true,rawCandidates:page?[{title:page.title,pageId:page.pageId}]:[],exact:[page?{title:page.title,pageId:page.pageId,missing:false}:{title:name,missing:true}],matches:page?[{title:page.title,pageId:page.pageId,exact:true}]:[],redirects:[]};};
 client.page=async title=>{const value=pages.get(title);return value?{...value,missing:false,redirect:false,timestamp:'2026-10-25T12:00:00Z',startTimestamp:'2026-10-25T12:00:00Z'}:{title,content:'',missing:true,redirect:false,revision:null,pageId:null,startTimestamp:'2026-10-25T12:00:00Z'};};
 client.request=async(params,{post=false}={})=>{if(params.meta==='tokens')return{query:{tokens:{csrftoken:'synthetic-token'}}};if(params.titles==='Template:Classic Era')return{query:{pages:[{title:params.titles,ns:10,pageid:50}]}};if(params.action==='edit'){assert.equal(post,true);assert.equal(params.assertuser,user.name);assert.equal(params.createonly,undefined);assert.equal(params.nocreate,'1');assert(!JSON.stringify(params).includes('Private synthetic'));const before=pages.get(params.title);if(!before||before.revision!==Number(params.baserevid))return{error:{code:'editconflict'}};writes.push({...params});pages.set(params.title,{...before,content:params.text,revision:before.revision+10});return{edit:{result:'Success',newrevid:before.revision+10,pageid:before.pageId}};}throw Error('Unexpected request '+JSON.stringify(params));};
 const nativeSubmit=client.submitPlan.bind(client);client.submitPlan=async(...args)=>{if(beforeSubmit)await beforeSubmit();return nativeSubmit(...args);};
 const engine=new AutomaticLootSources({client,now:()=>NOW,onResult:value=>receipts.push(value),onDeferred:value=>deferred.push(value)});
 engine.setAccountStatus({authenticated:true,canEdit:true,user});
 return{engine,client,pages,writes,receipts,deferred,setGlobalCount:value=>{globalCount=value;},setUser:value=>{currentUser=value;},setLookup:value=>{lookupOverride=value;},setBeforeSubmit:value=>{beforeSubmit=value;}};
}
let f=fixture(),first=record();assert.equal((await f.engine.observe(first)).accepted,true);assert.equal(f.receipts.length,1,JSON.stringify(f.deferred));assert.equal(f.writes.length,1);
{
 const held=fixture();held.engine.allowAutomaticVisit=async(visitId,account)=>visitId==='normal'&&account.id===user.id;
 for(const visitId of ['held','raid','unsure'])await held.engine.observe({...record(),visitId});
 assert.equal(held.writes.length,0,'Unanswered, raid and unsure visits cannot trigger ordinary wiki edits');
 await held.engine.observe({...record(),visitId:'normal'});assert.equal(held.writes.length,1);
}
assert.equal(f.writes[0].title,'Forest Warden');assert.equal(f.pages.get('Example Gauntlets').content,itemSource,'No reciprocal item DropsFrom mirror is authored');assert.equal(f.pages.get('Synthetic Vale').content,zone,'Source authoring does not require a zone summary write');assert.match(f.pages.get('Forest Warden').content,/Original Relic/);assert.match(f.pages.get('Forest Warden').content,/Example Gauntlets/);assert.match(f.pages.get('Forest Warden').content,/HP=12000/);assert.doesNotMatch(f.pages.get('Forest Warden').content,/Category:Synthetic Vale/,'Population is an independent fact');
await f.engine.observe(first);await f.engine.observe(record());assert.equal(f.writes.length,1,'Repeated observations never copy the reciprocal item field');await f.engine.observe(record({source:'Cave Warden'}));assert.equal(f.receipts.length,2);assert.equal(f.writes.length,2);
f=fixture();f.pages.get('Forest Warden').content+='\r\n\r\n \t';await f.engine.observe(record());assert.equal(f.receipts.length,1,'Tracking and exact source validator use the same canonicalization around trailing source whitespace');assert(hasEoZPageCategory(f.writes[0].text));
f=fixture();await f.engine.observe(record({source:'A Missing Warden'}));assert.equal(f.receipts.length,0);assert.equal(f.writes.length,0);assert.equal(f.pages.has('A Missing Warden'),false,'Unknown monster discovery stays available without automatic item redlinks');
for(const options of [{evidence:'encounter-target'},{live:false},{age:11000},{zoneName:'Unknown'},{instance:'unrecognized'},{event:'item-link'},{source:"Syntheticowner's pet"},{source:'Gabobtik'},{relationZone:'Other Vale'}]){f=fixture();await f.engine.observe(record(options));assert.equal(f.writes.length,0,JSON.stringify(options));}

// The historical generator includes combinations retired by newer EQEmu
// versions. Keep a blocked fact reviewable instead of silently treating it as
// covered, and require positive current NPC evidence for the name exception.
assert.equal(isGeneratedPetName('Gabektik'),true,'The automatic test exercises an actual historical generated-name combination');
f=fixture();let petDecisions=[];f.engine.onDecision=value=>petDecisions.push(value);
let petOutcome=await f.engine.observe(record({source:'Gabektik'}));
assert.equal(f.writes.length,0);assert.equal(f.client.plans.size,0);assert.equal(f.deferred.length,1);assert.equal(petDecisions.length,0);
assert.equal(petOutcome.accepted,true);assert.equal(petOutcome.results[0].status,'deferred');assert.equal(petOutcome.results[0].npc,'Gabektik','The blocked relationship retains its exact source for review');

f=fixture();f.pages.set('Gabektik',{title:'Gabektik',content:npc('Gabektik'),revision:70,pageId:70});
await f.engine.observe(record({source:'Gabektik'}));
assert.equal(f.deferred.length,0);assert.equal(f.writes.length,1);assert.equal(f.writes[0].title,'Gabektik');assert.equal(f.receipts[0].npc,'Gabektik','An existing live Namedmobpage permits a real NPC whose name overlaps the generator');

f=fixture();f.setLookup((name,kind)=>name==='Gabektik'&&kind==='npc'?{complete:true,exact:[{title:'Forest Warden',pageId:2,missing:false}],rawCandidates:[{title:'Forest Warden',pageId:2}],matches:[],redirects:[{from:name,to:'Forest Warden'}]}:null);
await f.engine.observe(record({source:'Gabektik'}));
assert.equal(f.deferred.length,0);assert.equal(f.writes.length,1);assert.equal(f.writes[0].title,'Forest Warden');assert.equal(f.receipts[0].npc,'Forest Warden','A verified exact redirect to one known NPC preserves its canonical identity');

f=fixture();f.setLookup((name,kind)=>name==='Gabektik'&&kind==='npc'?{complete:true,exact:[{title:'Forest Warden',pageId:2,missing:false},{title:'Cave Warden',pageId:3,missing:false}],rawCandidates:[{title:'Forest Warden',pageId:2},{title:'Cave Warden',pageId:3}],matches:[],redirects:[]}:null);
petDecisions=[];f.engine.onDecision=value=>petDecisions.push(value);petOutcome=await f.engine.observe(record({source:'Gabektik'}));
assert.equal(f.writes.length,0);assert.equal(f.client.plans.size,0);assert.equal(f.deferred.length,1);assert.equal(petDecisions.length,0);assert.equal(petOutcome.results[0].status,'deferred');assert.match(f.deferred[0].reason,/competing destination pages/i,'Competing exact aliases require review rather than generator-based deletion or an arbitrary destination');
f=fixture();const rendererRecord=record();rendererRecord.parser.name='eq-log';assert.equal((await f.engine.observe(rendererRecord)).accepted,false);
f=fixture();await f.engine.observe(record({evidence:'recent-kill'}));assert.equal(f.writes.length,0);await f.engine.observe(record({event:'kill'}));await f.engine.observe(record({evidence:'recent-kill'}));assert.equal(f.receipts.length,1);
for(const options of [{logId:'other-log'},{zoneName:'Other Vale'},{age:61000}]){f=fixture();await f.engine.observe(record({event:'kill',...options}));await f.engine.observe(record({evidence:'recent-kill'}));assert.equal(f.writes.length,0);}
f=fixture();await f.engine.observe(record({event:'kill'}));await f.engine.observe(record({event:'zone'}));await f.engine.observe(record({evidence:'recent-kill'}));assert.equal(f.writes.length,0);
f=fixture();f.setUser(null);await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.deferred.length,1);assert.equal(f.deferred[0].reasonCode,undefined,'An account error never requests an unclassified placement review');
f=fixture();f.setLookup((name,kind)=>name==='Example Gauntlels'?{complete:true,exact:[{title:name,missing:true}],rawCandidates:[{title:'Example Gauntlets',pageId:1}],matches:[],redirects:[]}:null);await f.engine.observe(record({name:'Example Gauntlels +4'}));assert.equal(f.writes.length,0,'A close spelling cannot authorize a source write');
f=fixture();f.setLookup((name,kind)=>name==='Warden Alias'?{complete:true,exact:[{title:'Forest Warden',pageId:2,missing:false}],rawCandidates:[{title:'Forest Warden',pageId:2}],matches:[],redirects:[{from:name,to:'Forest Warden'}]}:null);await f.engine.observe(record({source:'Warden Alias'}));assert.equal(f.receipts[0].npc,'Forest Warden');
f=fixture();f.setLookup((name,kind)=>name==='Forest Warden'?{complete:false,exact:[],rawCandidates:[],matches:[],redirects:[]}:null);await f.engine.observe(record());assert.equal(f.writes.length,0);assert.match(f.deferred[0].reason,/incomplete/);
f=fixture();f.setBeforeSubmit(()=>f.engine.cancel());await f.engine.observe(record());assert.equal(f.writes.length,0);
f=fixture();f.setBeforeSubmit(()=>f.setUser({id:8,name:'Different Editor'}));await f.engine.observe(record());assert.equal(f.writes.length,0);
f=fixture();f.setBeforeSubmit(()=>{f.pages.get('Forest Warden').revision++;});await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.deferred.length,1);assert.equal(f.deferred[0].plan.status,'needs-attention');
const afterConflict=new AutomaticLootSources({client:f.client,now:()=>NOW,onDeferred:value=>f.deferred.push(value)});
afterConflict.setAccountStatus({authenticated:true,canEdit:true,user});
await afterConflict.observe(record());assert.equal(f.writes.length,0);assert.match(f.deferred.at(-1).reason,/previous source update/);
f=fixture();const nativePrepare=f.client.prepareObservedLootRelation.bind(f.client);f.client.prepareObservedLootRelation=async input=>{const plan=await nativePrepare(input);plan.pages[0].afterText=plan.pages[0].afterText.replace('HP=12000','HP=99999');return plan;};await f.engine.observe(record());assert.equal(f.writes.length,0);assert.match(f.deferred[0].reason,/beyond appending/);
f=fixture();f.setGlobalCount(Array.from({length:5},(_,i)=>({title:'Shared Guardian '+i,pageId:100+i})));await f.engine.observe(record());assert.equal(f.receipts.length,1);assert.equal(f.receipts[0].plan.lootClassifications['Example Gauntlets'].count,6);assert.match(f.pages.get('Forest Warden').content,/common_loot\s*=[\s\S]*Example Gauntlets/);
f=fixture();f.setGlobalCount(false);await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.deferred.length,1,'Unknown classification does not guess Unique');
// The primary regression: a cached NPC-authored edge is already effective item coverage.
for(const sourceZone of ['Synthetic Vale','']){f=fixture();const catalog=await f.client.getItemCatalog();catalog.items[0].dropSources=[{name:'Forest Warden',zone:sourceZone,instance:'normal',lootSources:[{wikiTitle:'Forest Warden',revisionId:2,field:'known_loot'}]}];f.client.getItemCatalog=async()=>catalog;let network=0;f.client.expectedUser=async()=>{network++;throw Error('No HTTP for cached positive');};const decisions=[];f.engine.onDecision=value=>decisions.push(value);await f.engine.observe(record());assert.equal(network,0);assert.equal(f.client.plans.size,0);assert.equal(f.receipts.length,0);assert.equal(f.deferred.length,0);assert.equal(decisions[0].decision,'covered');assert.equal((await f.client.history.list({user,wikiOrigin:f.client.origin})).entries.length,0);}
for(const side of ['npc','item','set']){f=fixture();const decisions=[];f.engine.onDecision=value=>decisions.push(value);if(side==='npc')f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','* {{:Example Gauntlets}}');if(side==='item')f.pages.get('Example Gauntlets').content=itemSource.replace('[[Other Vale]]','[[Synthetic Vale]]').replace('[[Original Guardian]]','[[Forest Warden]]');if(side==='set'){const catalog=await f.client.getItemCatalog();catalog.meta.lootSetsVersion=1;catalog.lootSets={'Synthetic Armor Set':{complete:true,items:['Example Gauntlets']}};f.client.getItemCatalog=async()=>catalog;f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','* {{:Synthetic Armor Set}}');}await f.engine.observe(record());assert.equal(f.writes.length,0,side);assert.equal(f.client.plans.size,0,side);assert.equal(f.receipts.length,0);assert.equal(f.deferred.length,0);assert.equal(decisions[0].decision,'covered');}
f=fixture();f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','Various armor');let decisions=[];f.engine.onDecision=value=>decisions.push(value);await f.engine.observe(record());assert.equal(decisions.length,0);assert.equal(f.writes.length,0);assert.equal(f.deferred.length,1);
f=fixture();f.pages.get('Forest Warden').content=npc('Forest Warden').replace('Keep authored prose.','Various harmless prose.').replace('[[Synthetic Vale]]','Various zones');f.pages.get('Example Gauntlets').content+='\nVarious description\n';f.pages.get('Synthetic Vale').content+='\nVarious zone prose\n';await f.engine.observe(record());assert.equal(f.writes.length,1,'Incidental Various outside the affected loot field does not veto an exact supported new source');
f=fixture();f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','Only rare elites drop a selection');await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.deferred.length,1,'Unsupported authored loot needs one review task');
async function prepared(f,instance='normal'){const account=await f.client.expectedUser(),catalog=await f.client.getItemCatalog();return f.client.prepareObservedLootRelation({relation:{item:'Example Gauntlets',npc:'Forest Warden',zone:'Synthetic Vale',instance},itemPage:await f.client.page('Example Gauntlets'),npcPage:await f.client.page('Forest Warden'),zonePage:await f.client.page('Synthetic Vale'),account:account.user,observationId:'synthetic-retry-observation',relationKey:'a'.repeat(64),evidence:'explicit-corpse',catalog});}

const separatedLoot=npc('Forest Warden')+'\n== Raid Instance ==\n'+npc('Forest Warden');
f=fixture();f.pages.get('Forest Warden').content=separatedLoot;
await assert.rejects(prepared(f,'raid'),/Raid loot edits need manual review/);
await assert.rejects(prepared(f),/authored loot field needs review/);
await f.engine.observe(record({instance:'raid'}));assert.equal(f.deferred.length,1);assert.match(f.deferred[0].reason,/manual review/);assert.equal(f.deferred[0].reasonCode,undefined);
await f.engine.observe(record());assert.equal(f.deferred.length,2);assert.match(f.deferred[1].reason,/where this item belongs/);
assert.equal(f.deferred[1].reasonCode,'review-instance-loot');assert.equal(f.deferred[1].observedInstance,'unknown');assert.equal(f.deferred[1].sourceEvidence,'explicit-corpse');
assert.equal(f.writes.length,0);assert.equal(f.client.plans.size,0);

f=fixture();f.pages.get('Example Gauntlets').content=itemSource.replace('* [[Original Guardian]]','* [[Original Guardian]]\n=== Raid Instance ===\n[[Other Vale]]\n* [[Another Guardian]]');
await f.engine.observe(record());assert.equal(f.writes.length,0,'A partitioned authored item source stays available for manual placement');
f=fixture();f.pages.get('Forest Warden').content=npc('Forest Warden').replace('Keep authored prose.','\n== Raid Instance ==\nKeep authored prose.');
await f.engine.observe(record());assert.equal(f.writes.length,1,'A heading in description prose does not scope the loot fields');

for(const source of [npc('Forest Warden')+'\n[[Category:Raid_Encounters|Forest Warden]]',
    npc('Forest Warden').replace('|HP=','|respawn_time=Once per raid instance\n|HP=')]){
    f=fixture();f.pages.get('Forest Warden').content=source;
    await f.engine.observe(record());assert.equal(f.writes.length,0,'Explicit raid markers in the live article take precedence over an out-of-date catalog');
    assert.match(f.deferred[0].reason,/where this item belongs/);
}

f=fixture();const raidCatalog=await f.client.getItemCatalog();
raidCatalog.npcs.push({name:'Forest Warden',wikiTitle:'Forest Warden',raidInstance:true,zone:'Synthetic Vale'});
f.client.getItemCatalog=async()=>raidCatalog;
await f.engine.observe(record());assert.equal(f.writes.length,0,'Cached same-zone raid membership sends otherwise ordinary markup for review');assert.match(f.deferred[0].reason,/where this item belongs/);

f=fixture();const fromOlderVersion=await prepared(f),savedRaid=f.client.plans.get(fromOlderVersion.id);
savedRaid.automaticSource.instance='raid';savedRaid.reviewDigest=f.client.digest(savedRaid);
const blockedRaid=await f.client.submitPlan({planId:savedRaid.id,reviewDigest:savedRaid.reviewDigest});
assert.equal(blockedRaid.status,'opted-out');assert.match(blockedRaid.automaticOptOut.reason,/Raid loot edits need manual review/);assert.equal(f.writes.length,0);
savedRaid.pages[0].status='unknown';f.pages.get('Forest Warden').content=savedRaid.pages[0].afterText;
const reconciledRaid=await f.client.submitPlan({planId:savedRaid.id,reviewDigest:savedRaid.reviewDigest});
assert.equal(reconciledRaid.status,'submitted');assert(reconciledRaid.pages[0].result.reconciled,'A previously applied write still reconciles without sending a new request');assert.equal(f.writes.length,0);

f=fixture();f.pages.get('Forest Warden').content=separatedLoot;
const manualRaid=await f.client.preparePlan({candidate:{kind:'item',name:'Example Gauntlets',title:'Example Gauntlets',intent:'update',instance:'raid',fields:{},sources:[{npc:'Forest Warden',zone:'Synthetic Vale',instance:'raid',confirmed:true}]},matchesReviewed:true});
assert.deepEqual(manualRaid.blockers,[]);assert.equal((await f.client.submitPlan({planId:manualRaid.id,reviewDigest:manualRaid.reviewDigest})).status,'submitted');
const [ordinaryHalf,raidHalf]=f.pages.get('Forest Warden').content.split('== Raid Instance ==');
assert.doesNotMatch(ordinaryHalf,/Example Gauntlets/);assert.match(raidHalf,/Example Gauntlets/,'Explicitly reviewed manual work still targets the raid section');

f=fixture();let retry=await prepared(f);f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','Various armor');let stopped=await f.client.submitPlan({planId:retry.id,reviewDigest:retry.reviewDigest});assert.equal(stopped.status,'opted-out');assert.equal(stopped.automaticOptOut.decision,'review');assert.equal(f.writes.length,0);assert.equal((await f.client.history.list({user,wikiOrigin:f.client.origin})).entries.length,0);
f=fixture();retry=await prepared(f);f.pages.get('Example Gauntlets').content=itemSource.replace('[[Other Vale]]','[[Synthetic Vale]]').replace('[[Original Guardian]]','[[Forest Warden]]');stopped=await f.client.submitPlan({planId:retry.id,reviewDigest:retry.reviewDigest});assert.equal(stopped.automaticOptOut.decision,'covered');assert.equal(f.writes.length,0,'Saved retry rechecks live opposite-side coverage before writing');
f=fixture();retry=await prepared(f);const stored=f.client.plans.get(retry.id);stored.pages[0].status='unknown';f.pages.get('Forest Warden').content=stored.pages[0].afterText;f.pages.get('Forest Warden').revision+=10;stopped=await f.client.submitPlan({planId:retry.id,reviewDigest:retry.reviewDigest});assert.equal(stopped.status,'submitted');assert.equal(stopped.pages[0].status,'applied');assert(stopped.pages[0].result.reconciled);assert.equal(f.writes.length,0);assert.equal((await f.client.history.list({user,wikiOrigin:f.client.origin})).entries[0].status,'submitted','An actual uncertain prior write retains its truthful receipt');
f=fixture();retry=await prepared(f);f.pages.get('Forest Warden').content=retry.pages[0].afterText;stopped=await f.client.submitPlan({planId:retry.id,reviewDigest:retry.reviewDigest});assert.equal(stopped.automaticOptOut.decision,'covered');assert.equal((await f.client.history.list({user,wikiOrigin:f.client.origin})).entries.length,0,'An externally covered pending plan cannot claim our publication');
f=fixture();retry=await prepared(f);const legacy=f.client.plans.get(retry.id);delete legacy.automaticSource.schemaVersion;legacy.reviewDigest=f.client.digest(legacy);stopped=await f.client.submitPlan({planId:legacy.id,reviewDigest:legacy.reviewDigest});assert.equal(f.writes.length,0);assert.equal(stopped.status,'opted-out','Legacy reciprocal plans cannot bypass the one-author retry contract');
f=fixture();f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','Various armor');let manual=await f.client.preparePlan({candidate:{kind:'item',name:'Example Gauntlets',title:'Example Gauntlets',intent:'update',instance:'normal',fields:{},sources:[{npc:'Forest Warden',zone:'Synthetic Vale',instance:'normal',confirmed:true}]},matchesReviewed:true});assert.equal((await f.client.submitPlan({planId:manual.id,reviewDigest:manual.reviewDigest})).status,'submitted','Explicit reviewed manual contribution remains available');
// A note about an item is not the authored source itself. Retain its useful
// review task instead of claiming the observed drop is already covered.
for(const note of ['* {{:Original Relic}} (see [[Example Gauntlets]])','* {{:Original Relic}} (see [[Synthetic Armor Set]])']){
 f=fixture();const catalog=await f.client.getItemCatalog();catalog.meta.lootSetsVersion=1;catalog.lootSets={'Synthetic Armor Set':{complete:true,items:['Example Gauntlets']}};f.client.getItemCatalog=async()=>catalog;f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}',note);const outcome=await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.deferred.length,1,'Incidental item/set notes remain a useful review');assert.equal(outcome.results[0].status,'deferred');
}
for(const body of ['Always drops two pieces of [[Synthetic Armor Set]]','<ul><li>Always drops 2 pieces of [[Synthetic Armor Set]]</li></ul>']){
 f=fixture();const catalog=await f.client.getItemCatalog();catalog.meta.lootSetsVersion=1;catalog.lootSets={'Synthetic Armor Set':{complete:true,items:['Example Gauntlets']}};f.client.getItemCatalog=async()=>catalog;f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}',body);const outcome=await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.deferred.length,0);assert.equal(outcome.results[0].decision,'covered','Mistress-style explicit quantity sets still cover members');
}
f=fixture();f.pages.get('Example Gauntlets').content=itemSource.replace('|dropsfrom=','|drops_from=').replace('[[Other Vale]]','[[Synthetic Vale]]').replace('[[Original Guardian]]','[[Forest Warden]]');const aliasOutcome=await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.deferred.length,0);assert.equal(aliasOutcome.results[0].decision,'covered','The supported source-field alias never causes reciprocal backfill');
console.log('Automatic loot sources: cached/live positive union, no mirrored writes, one supported NPC author, strict native evidence, quiet broad coverage, complete sets, unsupported review and safe persisted retries passed.');

// Review/backoff memo stores decisions, never permission or complete wiki plans.
f=fixture();let checks=0;const nativeAccount=f.client.expectedUser.bind(f.client);f.client.expectedUser=async(...args)=>{checks++;return nativeAccount(...args);};const memoCatalog=await f.client.getItemCatalog();f.client.getItemCatalog=async()=>memoCatalog;f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','Various armor');await f.engine.observe(record());const initialChecks=checks;assert.equal(f.deferred.length,1);await f.engine.observe(record());assert.equal(checks,initialChecks,'Repeated unsupported fact uses bounded review memo before HTTP');assert.equal(f.deferred.length,1,'One useful task does not emit repeat warnings');memoCatalog.meta.version='synthetic-v2';await f.engine.observe(record());assert(checks>initialChecks,'A changed dataset invalidates the decision memo');const beforeExpiry=checks;f.engine.now=()=>NOW+31000;await f.engine.observe(record({age:-31000}));assert(checks>beforeExpiry,'Review decisions expire after bounded backoff');assert(f.engine.decisions.size<=1000);assert([...f.engine.decisions.values()].every(entry=>!entry.value.plan),'Decision cache excludes page/plan bodies');
// Legacy multi-target plans may retain a confirmed prior write, but remaining
// mirrors are stopped and the existing partial work stays reviewable.
f=fixture();retry=await prepared(f);const partial=f.client.plans.get(retry.id),written=partial.pages[0];written.status='unknown';f.pages.get(written.title).content=written.afterText;f.pages.get(written.title).revision+=10;const original=await f.client.page('Example Gauntlets');partial.pages.push({id:'legacy-mirror',title:original.title,role:'item-source',operation:'replace-reviewed',beforeText:original.content,afterText:original.content+'\nLegacy reciprocal mirror',baseRevision:original.revision,beforeHash:written.beforeHash,afterHash:written.afterHash,startTimestamp:original.startTimestamp,status:'pending'});delete partial.automaticSource.schemaVersion;partial.reviewDigest=f.client.digest(partial);stopped=await f.client.submitPlan({planId:partial.id,reviewDigest:partial.reviewDigest});assert.equal(stopped.status,'partial');assert.equal(stopped.pages[0].status,'applied');assert(stopped.pages[0].result.reconciled);assert.equal(stopped.pages[1].status,'pending');assert.equal(f.writes.length,0);assert.equal((await f.client.history.list({user,wikiOrigin:f.client.origin})).entries[0].status,'partly-submitted');
console.log('Native decision memo: dataset/TTL invalidation, no repeated attention or write permission; legacy partial exact-write reconciliation passed.');

// New source publication may independently summarize verified Unique gear on
// an existing zone row. This is never a reciprocal item-page mirror/backfill.
async function summaryFixture(){const f=fixture(),catalog=await f.client.getItemCatalog();catalog.items[0].stats={AC:12,HP:80};f.client.getItemCatalog=async()=>catalog;f.pages.get('Synthetic Vale').content=zone.replace('{{:Example Gauntlets}}','?');return f;}
f=await summaryFixture();await f.engine.observe(record());assert.equal(f.writes.length,2);assert.deepEqual(f.writes.map(page=>page.title),['Forest Warden','Synthetic Vale']);assert(f.writes.every(page=>hasEoZPageCategory(page.text)),'Both independently validated automatic page bodies include the fixed tracking footer');assert.equal(f.pages.get('Example Gauntlets').content,itemSource);assert.match(f.pages.get('Synthetic Vale').content,/Unique Items\n\|\s*\{\{:Example Gauntlets\}\}/);assert.equal(f.receipts[0].plan.pages[1].role,'zone-loot');assert.equal((await f.client.history.list({user,wikiOrigin:f.client.origin})).entries[0].pages.length,2);
for(const modify of [
 f=>{const ordinary=f.pages.get('Synthetic Vale').content;f.pages.get('Synthetic Vale').content=ordinary+'\n== Raid Instance ==\n'+ordinary;},
 f=>{f.pages.get('Synthetic Vale').content=zone.replace('! Unique Items','! Other Information');},
 f=>{f.pages.get('Synthetic Vale').content=zone.replace('{{:Example Gauntlets}}','Various rare items');},
 f=>{f.pages.get('Synthetic Vale').content=zone.replace('{{:Example Gauntlets}}','{{:Unknown Conditional Armor Pool}}');},
 f=>{f.pages.get('Example Gauntlets').content=itemSource.replace('AC: 12<br>HP: 80','WT: 0.1');},
 async f=>{const catalog=await f.client.getItemCatalog();catalog.items[0].lootSourceCount=6;catalog.items[0].lootSourceNpcs=Array.from({length:6},(_,i)=>'Canonical Guardian '+i);},
 async f=>{const catalog=await f.client.getItemCatalog();catalog.meta.lootSetsVersion=1;catalog.lootSets={'Synthetic Armor Set':{complete:true,items:['Example Gauntlets']}};f.pages.get('Synthetic Vale').content=zone.replace('{{:Example Gauntlets}}','{{:Synthetic Armor Set}}');}
]){f=await summaryFixture();await modify(f);await f.engine.observe(record());assert.equal(f.writes.length,1,'Optional unsupported/ineligible/already-covered summary never blocks a supported new source');assert.equal(f.writes[0].title,'Forest Warden');}
f=await summaryFixture();retry=await prepared(f);const planned=f.client.plans.get(retry.id);planned.pages[1].afterText+='\nUnrelated change';planned.reviewDigest=f.client.digest(planned);stopped=await f.client.submitPlan({planId:planned.id,reviewDigest:planned.reviewDigest});assert.equal(stopped.status,'opted-out');assert.equal(f.writes.length,0,'Summary validator rejects any unrelated saved change');
f=await summaryFixture();retry=await prepared(f);const uncertain=f.client.plans.get(retry.id);uncertain.pages[0].status='unknown';f.pages.get('Forest Warden').content=uncertain.pages[0].afterText;f.pages.get('Forest Warden').revision+=10;stopped=await f.client.submitPlan({planId:retry.id,reviewDigest:retry.reviewDigest});assert.equal(stopped.status,'submitted');assert(stopped.pages[0].result.reconciled);assert.deepEqual(f.writes.map(page=>page.title),['Synthetic Vale'],'An exact confirmed source permits its independently eligible pending summary retry');
f=await summaryFixture();retry=await prepared(f);const pending=f.client.plans.get(retry.id);pending.pages[0].status='unknown';f.pages.get('Forest Warden').content=pending.pages[0].afterText;f.pages.get('Forest Warden').revision+=10;f.pages.get('Example Gauntlets').content=itemSource.replace('AC: 12<br>HP: 80','WT: 0.1');stopped=await f.client.submitPlan({planId:retry.id,reviewDigest:retry.reviewDigest});assert.equal(stopped.status,'partial');assert.equal(f.writes.length,0);assert.equal(stopped.pages[0].status,'applied');assert.equal(stopped.pages[1].status,'pending','Removed live item stats stop an optional summary without erasing the source receipt');
f=fixture();retry=await prepared(f);const failed=f.client.plans.get(retry.id);failed.pages[0].status='failed';failed.pages[0].result={code:'write',message:'Prior request failed'};failed.historyAttempt={at:new Date(NOW).toISOString(),status:'failed'};f.pages.get('Forest Warden').content=npc('Forest Warden').replace('* {{:Original Relic}}','Various armor');stopped=await f.client.submitPlan({planId:retry.id,reviewDigest:retry.reviewDigest});assert.equal(stopped.status,'needs-attention');assert(stopped.historyAttempt);assert.equal((await f.client.history.list({user,wikiOrigin:f.client.origin})).entries.length,1,'Changed policy preserves the truthful history of actual failed attempts');
console.log('Independent zone summaries: verified Unique gear only, existing supported rows/sets, no Common or statless insertion, exact partial retry, live-stat removal and truthful failed-attempt history passed.');

for(const namespace of [0,10,undefined]){f=fixture();const title='Staff of Elemental Mastery: Water';f.pages.set(title,{title,namespace,content:itemSource.replaceAll('Example Gauntlets',title),revision:71,pageId:71});const catalog=await f.client.getItemCatalog();catalog.wikiEntities.items.push(title);catalog.wikiEntities.titles.push(title);catalog.items.push({name:title,wikiTitle:title,lootSourceCount:0,lootSourceCountComplete:true,lootSourceNpcs:[]});f.client.getItemCatalog=async()=>catalog;await f.engine.observe(record({name:title}));assert.equal(f.writes.length,namespace===0?1:0,'Colon source requires verified mainspace: '+namespace);if(namespace===0)assert.match(f.pages.get('Forest Warden').content,/\{\{:Staff of Elemental Mastery: Water\}\}/);}
console.log('Native colon titles: verified mainspace Staff of Elemental Mastery: Water works; nonmain/unknown namespace proofs cannot authorize writes.');

for(const important of [false,true]){f=fixture();f.setGlobalCount(Array.from({length:6},(_,i)=>({title:'Actual Basic Guardian '+i})));const catalog=await f.client.getItemCatalog(),basicRecord=catalog.items[0];basicRecord.contributionCard={schemaVersion:1,complete:true,questContext:false};basicRecord.stats={WT:2.5,DMG:3};basicRecord.slots=['PRIMARY','SECONDARY'];basicRecord.displayLines=['Slot: PRIMARY SECONDARY','Skill: Piercing Atk Delay: 24','DMG: 3 BACKSTAB: 3','WT: 2.5 Size: SMALL','Class: ALL except CLR PAL DRU MNK SHM','Race: ALL'];f.client.getItemCatalog=async()=>catalog;f.pages.get('Example Gauntlets').content='{{Itempage|itemname=Example Gauntlets|statsblock='+basicRecord.displayLines.join('<br>')+(important?'<br>HP: 5':'')+'|dropsfrom=[[Other Vale]]\n* [[Original Guardian]]}}';f.pages.get('Forest Warden').content=npc('Forest Warden').replace('|common_loot=?','|common_loot=Various basic weapons');const quiet=[];f.engine.onDecision=value=>quiet.push(value);await f.engine.observe(record());assert.equal(f.writes.length,0);assert.equal(f.client.plans.size,0);assert.equal(quiet.length,important?0:1);assert.equal(f.deferred.length,important?1:0);if(!important)assert.equal(quiet[0].decision,'routine');}
console.log('Live broad basic gear: ordinary metadata stays quiet; newly visible HP overrides stale cached basic classification and remains reviewable.');

// Feed live native observations through the actual admission path. Only
// the account and transport are synthetic; no wiki requests leave the test.
{
 const f=fixture();let time=NOW,editAttempts=0,assertions=0;
 f.engine.now=f.client.now=()=>time;
 const request=f.client.request.bind(f.client),expectedUser=f.client.expectedUser.bind(f.client);
 f.client.expectedUser=(...args)=>{assertions++;return expectedUser(...args);};
 f.client.fetch=async()=>{editAttempts++;return new Response(null,{status:429,headers:{'Retry-After':'120'}});};
 f.client.request=(params,options)=>params.action==='edit'?WikiClient.prototype.request.call(f.client,params,options):request(params,options);
 const observe=source=>f.engine.observe({...record({source}),capturedAt:new Date(time).toISOString()});
 await observe('Forest Warden');
 const plan=f.deferred[0].plan;
 assert.equal(plan.status,'needs-attention');assert.equal(plan.pages[0].result.code,'http-429');
 assert.equal(plan.pages[0].result.retryAfterMs,120000);assert.equal(editAttempts,1);
 const before=assertions;time+=61000;
 await observe('Cave Warden');assert.equal(assertions,before,'An edit-stage Retry-After pauses preflights for all source observations');
 time+=60000;
 await observe('Forest Warden');assert(assertions>before,'New checks are eligible after Retry-After');
 assert.equal(editAttempts,1,'An interrupted plan still requires review and cannot resubmit the edit automatically');
 assert.equal(f.writes.length,0);assert.equal(f.receipts.length,0);f.engine.dispose();
}
{
 let time=NOW,attempts=0,overloaded=false;
 const engine=new AutomaticLootSources({now:()=>time,client:{
  expectedUser:async expected=>{
   assert.deepEqual(expected,user);attempts++;
   if(overloaded)throw Object.assign(Error('Busy'),{code:'http-429',retryAfterMs:120000});
   throw Error('Synthetic preflight boundary');
  }
 }});
 async function observe(label){
  const value=record({source:label});value.capturedAt=new Date(time).toISOString();
  return engine.observe(value);
 }
 for(let i=0;i<1000;i++)await observe('Signed Out Mob '+i);
 assert.equal(attempts,0,'Signed-out loot observations cannot initiate a wiki status or source lookup');
 engine.setAccountStatus({authenticated:true,blocked:true,canEdit:false,user});
 await observe('Blocked Mob');assert.equal(attempts,0);
 engine.setAccountStatus({authenticated:true,canEdit:true,user});
 for(let i=0;i<8;i++)await observe('Distinct Mob '+i);
 assert.equal(attempts,3,'Distinct automatic source checks share one installation-wide admission budget');
 time+=61000;overloaded=true;await observe('Busy Mob');assert.equal(attempts,4);
 engine.cancel();time+=61000;await observe('During Retry After');assert.equal(attempts,4);
 time+=60000;await observe('Recovered Budget');assert.equal(attempts,5);
 engine.dispose();
}
