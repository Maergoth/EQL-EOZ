import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {classifyCachedLoot,cachedLootKindLabel} from '../app/loot-classification.js';
import {createWikiResolver} from '../app/wiki-identity.js';
import {buildContributionDraft,extractContributionBlueprints,patchContributionPrimary,patchContributionRelationship,contributionZoneLootEntries} from '../app/contribution-model.js';
import {contributionLootMarkup} from '../app/contribution-editor.js';
import {assertGlobalLootCountContract,globalLootWarning} from '../scripts/global-loot-count-contract.mjs';
const require=createRequire(import.meta.url),{WikiClient}=require('../desktop/wiki-client.cjs');
const npcNames=Array.from({length:6},(_,index)=>'Synthetic Guardian '+index);
function pack(count,{complete=true,modern=true}={}){
    const names=npcNames.slice(0,count),item={name:'Synthetic Shared Powder',wikiTitle:'Synthetic Shared Powder',dropSources:names.flatMap(name=>[{name,zone:'First Vale',instance:'normal'},{name,zone:'Second Vale',instance:'raid'}])};
    if(modern)Object.assign(item,{lootSourceCount:names.length,lootSourceCountComplete:complete,lootSourceNpcs:names});
    return {meta:{version:'synthetic-count-v1',generatedAt:'2026-10-25T12:00:00Z',sample:false,wikiEntitiesComplete:true,...(modern?{lootSourceCountsVersion:2}:{})},wikiEntities:{items:[item.name,'Powder Alias'],npcs:[...npcNames,'Guardian Alias'],titles:[item.name,'Powder Alias',...npcNames,'Guardian Alias']},items:[{...item,aliases:['Powder Alias']}],npcs:npcNames.map((name,index)=>({name,wikiTitle:name,aliases:index===0?['Guardian Alias']:[]}))};
}
let proof=classifyCachedLoot(pack(5),'Synthetic Shared Powder');
assert.deepEqual(contributionZoneLootEntries('<nowiki>{| class="zoneTopTable"\n! Unique Items\n| {{:Ignored Example}}\n|}</nowiki>\n{| class="zoneTopTable"\n! Unique Items\n| {{:Synthetic Unique}}\n|-\n! Common Loot\n| [[Synthetic Common]]\n|}\n== Raid Instance ==\n{| class="zoneTopTable"\n! Common Loot\n| {{:Synthetic Raid Common}}\n|}'),[{itemTitle:'Synthetic Unique',kind:'unique',card:'zone:0',sourceKind:'zone',instance:'normal'},{itemTitle:'Synthetic Common',kind:'common',card:'zone:0',sourceKind:'zone',instance:'normal'},{itemTitle:'Synthetic Raid Common',kind:'common',card:'zone:1',sourceKind:'zone',instance:'raid'}],'Only active zone summary loot cells classify items, preserving explicit normal/raid scope');
assert.equal(proof.kind,'unique');assert.equal(proof.count,5);assert.equal(proof.complete,true);
proof=classifyCachedLoot(pack(5),'Powder Alias',['Synthetic Guardian 5']);
assert.equal(proof.kind,'common');assert.equal(proof.count,6,'The new sixth source counts before choosing the destination section');
const sharedPack=pack(5),sharedResolver=createWikiResolver(sharedPack),expectedLabel=cachedLootKindLabel(sharedPack,'Powder Alias',['Synthetic Guardian 5']);
assert.deepEqual(cachedLootKindLabel(sharedPack,'Powder Alias',['Synthetic Guardian 5'],{resolver:sharedResolver}),expectedLabel,'Shared resolver classification preserves aliases and the proposed sixth source');
proof=classifyCachedLoot(pack(5),'Synthetic Shared Powder',['Guardian Alias','Synthetic_Guardian_0']);
assert.equal(proof.kind,'unique');assert.equal(proof.count,5,'Aliases, zones and normal/raid variants do not inflate distinct monster count');
proof=classifyCachedLoot(pack(6),'Synthetic Shared Powder');assert.equal(proof.kind,'common');
proof=classifyCachedLoot(pack(5,{complete:false}),'Synthetic Shared Powder');assert.equal(proof.kind,null);assert.match(proof.reason,/source coverage or sync newer data/);
proof=classifyCachedLoot(pack(6,{complete:false}),'Synthetic Shared Powder');assert.equal(proof.kind,'common','Six verified canonical sources establish a Common lower bound');
proof=classifyCachedLoot(pack(5,{modern:false}),'Synthetic Shared Powder');assert.equal(proof.kind,null);assert.equal(proof.count,5,'An older dataset proves positive sources but cannot establish complete absence');
proof=classifyCachedLoot(pack(6,{modern:false}),'Synthetic Shared Powder');assert.equal(proof.kind,'common');assert.equal(proof.count,6,'Older rich canonical NPC records still support a Common lower bound');
const legacyCounts=pack(5);legacyCounts.meta.lootSourceCountsVersion=1;
assert.equal(classifyCachedLoot(legacyCounts,'Synthetic Shared Powder').kind,null,'Version 1 canonical names cannot establish complete Unique proof');
const legacyRedlinks=pack(6);legacyRedlinks.meta.lootSourceCountsVersion=1;legacyRedlinks.npcs=[];
assert.equal(classifyCachedLoot(legacyRedlinks,'Synthetic Shared Powder').count,0,'Old count names without actual rich NPC identity cannot establish a Common lower bound');
const legacyVerified=pack(6);legacyVerified.meta.lootSourceCountsVersion=1;
assert.equal(classifyCachedLoot(legacyVerified,'Synthetic Shared Powder').kind,'common','Version 1 positives remain a lower bound when actual rich NPC identities verify every name');
const inconsistent=pack(5);inconsistent.items[0].lootSourceCount=4;assert.equal(classifyCachedLoot(inconsistent,'Synthetic Shared Powder').kind,null);
const repeated=pack(5);repeated.items[0].lootSourceNpcs.push('Guardian Alias');repeated.items[0].lootSourceCount=6;assert.equal(classifyCachedLoot(repeated,'Synthetic Shared Powder').kind,null,'Duplicate aliases cannot turn five monsters into six');
const sample=pack(6);sample.meta.sample=true;assert.equal(classifyCachedLoot(sample,'Synthetic Shared Powder').kind,null,'Sample records are not wiki source evidence');
assert.equal(classifyCachedLoot({},'Synthetic Shared Powder').kind,null);
assert.equal(classifyCachedLoot(pack(5),'Missing Item').kind,null,'A missing item has no proven complete global count');
const statless=pack(6);statless.items=[];statless.lootSourceCounts={'Synthetic Shared Powder':{lootSourceCount:6,lootSourceCountComplete:true,lootSourceNpcs:npcNames}};assert.equal(classifyCachedLoot(statless,'Synthetic Shared Powder').kind,'common','Statless items retain global counts without a browse-item record');
statless.lootSourceCounts['Missing Item']={lootSourceCount:2,lootSourceCountComplete:true,lootSourceNpcs:npcNames.slice(0,2)};assert.equal(classifyCachedLoot(statless,'Missing Item').kind,'unique','An explicit global index entry can cover an item known only from authored NPC loot');
const gated=pack(5);gated.lootSourceCounts={'Synthetic Shared Powder':{lootSourceCount:5,lootSourceCountComplete:true,lootSourceNpcs:npcNames.slice(0,5)},'Statless Shared Material':{lootSourceCount:6,lootSourceCountComplete:false,lootSourceNpcs:npcNames}};assert.deepEqual(assertGlobalLootCountContract(gated),{items:2,richItems:1,complete:1,incomplete:1,commonLowerBounds:1});
assert.equal(globalLootWarning(gated,assertGlobalLootCountContract(gated)),'','Individual incomplete counts are expected');
const noProof=structuredClone(gated);
noProof.items[0].lootSourceCountComplete=noProof.lootSourceCounts['Synthetic Shared Powder'].lootSourceCountComplete=false;
noProof.lootSets={
    'Unresolved group':{complete:false,possibleItemsComplete:false,source:{revisionId:191}},
    'Known stub':{complete:false,possibleItemsComplete:true},
    'Finite group':{complete:true}
};
const warning=globalLootWarning(noProof,assertGlobalLootCountContract(noProof));
assert.match(warning,/None of the 2 item titles/);
assert.match(warning,/Unresolved group.*revision 191/);
assert.doesNotMatch(warning,/Known stub|Finite group/);
assert.equal(classifyCachedLoot(noProof,'Statless Shared Material').kind,'common','A lower bound of six is still useful');
assert.equal(classifyCachedLoot(noProof,'Synthetic Shared Powder').complete,false);
// Display names can merge distinct wiki titles. The full exported count
// index retains exact identities even if one title has no rich item card.
const spellings=pack(6);
spellings.lootSourceCounts={
    'Synthetic Shared Powder':{lootSourceCount:6,lootSourceCountComplete:true,lootSourceNpcs:npcNames},
    'Synthetic shared Powder':{lootSourceCount:2,lootSourceCountComplete:false,lootSourceNpcs:npcNames.slice(0,2)},
    "Keeper's Ring":{lootSourceCount:2,lootSourceCountComplete:true,lootSourceNpcs:npcNames.slice(0,2)},
    'Keeper`s Ring':{lootSourceCount:6,lootSourceCountComplete:true,lootSourceNpcs:npcNames}
};
spellings.items.push({name:"Keeper's Ring",wikiTitle:"Keeper's Ring"});
assert.equal(classifyCachedLoot(spellings,'Synthetic Shared Powder').kind,'common');
const lower=classifyCachedLoot(spellings,'Synthetic_shared_Powder');
assert.equal(lower.itemTitle,'Synthetic shared Powder');
assert.equal(lower.count,2);
assert.equal(lower.kind,null,'A separate count cannot borrow Common or completeness from a similarly spelled item');
assert.equal(classifyCachedLoot(spellings,'Keeper`s Ring').kind,'common');
assert.equal(classifyCachedLoot(spellings,"Keeper's Ring").kind,'unique');
assert.equal(classifyCachedLoot(spellings,'Powder Alias').kind,'common','Ordinary aliases still resolve to the canonical item');
const twoCards=structuredClone(spellings);
const untyped=pack(1),canonical="Captain's Badge",redirect='Captain`s Badge';
untyped.lootSourceCounts={[canonical]:{lootSourceCount:1,lootSourceCountComplete:true,lootSourceNpcs:[npcNames[0]]}};
untyped.wikiEntities.titles.push(canonical,redirect);
assert.equal(classifyCachedLoot(untyped,canonical).kind,null,'Separate public titles remain ambiguous without a redirect proof');
untyped.wikiEntities.titles.pop();
untyped.wikiEntities.titles.push({name:redirect,wikiTitle:canonical});
for(const name of [canonical,redirect]){
    const resolved=createWikiResolver(untyped).resolve('item',name);
    assert.equal(resolved.typed,false,'A generic redirect cannot authorize a contribution');
    assert.equal(resolved.canonicalTitle,canonical);
    assert.equal(classifyCachedLoot(untyped,name).kind,'unique');
}
untyped.wikiEntities.titles.push(redirect);
assert.equal(classifyCachedLoot(untyped,canonical).kind,null,'An additional independent page still triggers review');
twoCards.items.push({name:'Keeper`s Ring',wikiTitle:'Keeper`s Ring'});
const review=cachedLootKindLabel(twoCards,"Keeper's Ring");
assert.equal(review.proof.count,2,'Keep the exact recorded count under name ambiguity');
assert.equal(review.proof.kind,null,'An ambiguous name still requires review before declaring Unique');
assert.match(review.label,/review the exact item and monster titles/i);
assert.doesNotMatch(review.proof.reason,/sync/i,'A complete count with a spelling collision does not need a new dataset');
const distinct=pack(6);
const pages=['A Sentinel','A sentinel'];
distinct.npcs.push(...pages.map(wikiTitle=>({name:wikiTitle,wikiTitle})));
distinct.items[0].lootSourceNpcs=[...npcNames.slice(0,4),...pages];
distinct.meta.wikiRelationshipCoverageVersion=1;
distinct.wikiRelationshipCoverage=Object.fromEntries(pages.map((wikiTitle,i)=>[wikiTitle,{
    schemaVersion:1,kind:'npc',wikiTitle,revisionId:i+1,complete:false
}]));
assert.equal(classifyCachedLoot(distinct,'Synthetic Shared Powder').kind,'common','Separate revision-backed NPC titles retain their exact counts');
const missingRevision=structuredClone(distinct);
delete missingRevision.wikiRelationshipCoverage[pages[0]].revisionId;
assert.equal(classifyCachedLoot(missingRevision,'Synthetic Shared Powder').kind,null,'No positive evidence from a folded match without a revision');
const pending=structuredClone(distinct);
pending.items[0].lootSourceNpcs.pop();
pending.items[0].lootSourceCount=5;
assert.equal(classifyCachedLoot(pending,'Synthetic Shared Powder',['A SENTINEL']).kind,null,'Ambiguous proposed sources are never confirmed by the count index');
const oneRichCard=structuredClone(distinct);
oneRichCard.npcs.pop();
assert.equal(classifyCachedLoot(oneRichCard,'Synthetic Shared Powder').recordedCount,6,'A flat spelling cannot override a canonical NPC with a verified revision');
oneRichCard.items[0].lootSourceNpcs.splice(4,1);
oneRichCard.items[0].lootSourceCount=5;
const conflict=classifyCachedLoot(oneRichCard,'Synthetic Shared Powder',['A sentinel']);
assert.equal(conflict.count,5,'A display match must not add a sixth source for a repeated canonical name');
assert.equal(conflict.kind,null,'Conflicting proposed identities remain subject to review');
assert.match(conflict.reason,/similar names/i);
for(const name of ['A SENTINEL','A_sentinel']){
    const repeatedName=classifyCachedLoot(oneRichCard,'Synthetic Shared Powder',[name]);
    assert.equal(repeatedName.count,5,'Changing case or whitespace cannot turn one recorded NPC into two');
    assert.equal(repeatedName.kind,null,'A competing page found only by display spelling needs review');
}
assert.equal(classifyCachedLoot(oneRichCard,'Synthetic Shared Powder',['A Sentinel']).kind,'common','The exact other page has both a typed match and a public revision');
const newProposals=classifyCachedLoot(pack(4),'Synthetic Shared Powder',['A New Arrival','A NEW ARRIVAL']);
assert.equal(newProposals.count,5,'Repeated new names must not inflate the proposed count');
assert.equal(newProposals.kind,null);
for(const mutate of [
    value=>delete value.meta.lootSourceCountsVersion,
    value=>{value.lootSourceCounts={};},
    value=>{value.lootSourceCounts['Synthetic Shared Powder'].lootSourceCount=4;},
    value=>{value.lootSourceCounts['Synthetic Shared Powder'].lootSourceCountComplete='true';},
    value=>{value.lootSourceCounts['Synthetic Shared Powder'].lootSourceNpcs[4]=npcNames[0];},
    value=>{value.items[0].lootSourceCountComplete=false;},
    value=>{delete value.items[0].lootSourceNpcs;},
    value=>{value.lootSourceCounts['File:Not a public item']=value.lootSourceCounts['Statless Shared Material'];}
]){const invalid=structuredClone(gated);mutate(invalid);assert.throws(()=>assertGlobalLootCountContract(invalid),/global loot|Global loot|Production bootstrap|rich item/,'The release catalog gate rejects stale or inconsistent producer metadata');}
const pet=pack(5);pet.items[0].lootSourceNpcs.push('Synthetic Guardian pet');pet.items[0].lootSourceCount=6;proof=classifyCachedLoot(pet,'Synthetic Shared Powder');assert.equal(proof.kind,null);assert.equal(proof.count,5,'Pets cannot increase the source count');
for(const label of ['Ground Spawn','Ground Spawns',' ground__SPAWNS ']){
    const ground=pack(5);ground.items[0].lootSourceNpcs.push(label);ground.items[0].lootSourceCount=6;
    proof=classifyCachedLoot(ground,'Synthetic Shared Powder');
    assert.equal(proof.count,5);assert.equal(proof.kind,null,'Ground-spawn labels cannot turn five real monsters into Common loot');assert.equal(proof.complete,false,'A legacy count containing a ground-spawn label cannot prove Unique either');
}
const groundAlias=pack(5);groundAlias.npcs.push({name:'Ground Spawns',wikiTitle:'Ground Spawns',aliases:['Synthetic Ground Alias']});groundAlias.items[0].lootSourceNpcs.push('Synthetic Ground Alias');groundAlias.items[0].lootSourceCount=6;
proof=classifyCachedLoot(groundAlias,'Synthetic Shared Powder');assert.equal(proof.count,5);assert.equal(proof.kind,null);assert.equal(proof.complete,false,'Aliases resolving to ground-spawn labels are excluded');
proof=classifyCachedLoot(pack(5),'Synthetic Shared Powder',['Ground Spawn']);assert.equal(proof.count,5);assert.equal(proof.kind,null,'A proposed ground-spawn label cannot become a sixth monster');
const keeper=pack(5);keeper.items[0].lootSourceNpcs.push('Ground Spawn Keeper');keeper.items[0].lootSourceCount=6;
proof=classifyCachedLoot(keeper,'Synthetic Shared Powder');assert.equal(proof.count,6);assert.equal(proof.kind,'common');assert.equal(proof.complete,true,'Other monster names remain literal');
proof=classifyCachedLoot(pack(5),'Synthetic Shared Powder');assert.equal(proof.kind,'unique');assert.equal(proof.complete,true,'Modern clean five-monster metadata retains complete Unique proof');

let networkCalls=0;
const client=new WikiClient({getItemCatalog:async()=>pack(5),fetchImpl:async()=>{networkCalls++;throw Error('No classification network access permitted');}});
proof=await client.classifyGlobalLoot({title:'Synthetic Shared Powder',pageId:9,revision:30},[{title:'Synthetic Guardian 5',pageId:6}]);
assert.equal(proof.kind,'common');assert.equal(proof.count,6);assert.equal(proof.source,'cached-wiki-dataset');assert.equal(networkCalls,0,'Native classification makes no live wiki request');
const noCatalog=new WikiClient({fetchImpl:async()=>{networkCalls++;throw Error('No network permitted');}});assert.equal((await noCatalog.classifyGlobalLoot({title:'Synthetic Shared Powder',pageId:9,revision:30})).kind,null);assert.equal(networkCalls,0);

// The native retry path rechecks all saved edits, including pages that have
// already been written. Preserve the source and item titles until classified.
const savedPage=(title,item,status='pending')=>({
    id:title,title,role:'primary',operation:'update',status,
    beforeText:'{{Namedmobpage|name='+title+'|common_loot=?}}',
    afterText:'{{Namedmobpage|name='+title+'|common_loot={{:'+item+'}}}}'
});
async function recheck(catalog,pages){
    const initialStates=new Map(pages.map(page=>[page.id,{title:page.title,namespace:0,missing:false,content:page.beforeText,revision:1}]));
    const retry=new WikiClient({getItemCatalog:async()=>catalog,fetchImpl:async()=>{throw Error('Unexpected request during local recheck');}});
    return retry.revalidatePendingContribution({matchesReviewed:true,pages},{initialStates});
}
await recheck(oneRichCard,[savedPage('A Sentinel','Synthetic Shared Powder')]);
await assert.rejects(recheck(oneRichCard,[savedPage('A SENTINEL','Synthetic Shared Powder')]),error=>error.code==='loot-review','A retry must not turn a folded spelling into an exact sixth source');
const split=pack(4);
split.lootSourceCounts=Object.fromEntries(['Synthetic shared Powder','Synthetic Shared Powder'].map(title=>[title,{
    lootSourceCount:4,lootSourceCountComplete:true,lootSourceNpcs:npcNames.slice(0,4)
}]));
await assert.rejects(recheck(split,[savedPage(npcNames[4],'Synthetic shared Powder','applied'),savedPage(npcNames[5],'Synthetic Shared Powder')]),error=>error.code==='loot-review','One pending monster per distinct item cannot justify Common for both');
await recheck(split,[savedPage(npcNames[4],'Synthetic Shared Powder','applied'),savedPage(npcNames[5],'Synthetic Shared Powder')]);

const blueprints=extractContributionBlueprints('=== NPC Page Blueprint ===\n<pre>{{Namedmobpage|name=}}</pre>');
const unclassified={kind:'npc',name:'Synthetic Guardian 5',zone:'First Vale',instance:'normal',fields:{location:{value:'1, 2, 3',confirmed:true},knownLoot:{value:['Synthetic Shared Powder'],confirmed:true}}};
const draft=buildContributionDraft(unclassified,blueprints);assert(draft.blockers.some(message=>/classification/.test(message)));assert.doesNotMatch(draft.text,/\{\{:Synthetic Shared Powder\}\}/,'A pure draft cannot silently default unknown loot to Unique');
assert.throws(()=>patchContributionRelationship('{{Namedmobpage|known_loot=?|common_loot=?}}',{role:'npc-loot',itemTitle:'Synthetic Shared Powder',instance:'normal'}),/classification/);
const authored='{{Namedmobpage|known_loot=?|common_loot=<ul><li>{{:Synthetic Shared Powder}} (Authored common)</li></ul>|description=Keep prose.}}';
assert.equal(patchContributionRelationship(authored,{role:'npc-loot',itemTitle:'Synthetic Shared Powder',instance:'normal',lootKind:'unique',preserveExisting:true}).text,authored,'An incidental update preserves authored classification byte for byte');
const markup=contributionLootMarkup(unclassified,{pack:pack(5)});assert.match(markup,/Common Loot · 6 distinct monsters/);assert.doesNotMatch(markup,/data-loot-kind=/,'Automatic global classification replaces misleading manual defaults');
assert.match(contributionLootMarkup(unclassified),/Classification needs complete cached wiki data/);

for(const candidate of [
    {kind:'npc',name:'Synthetic Guardian pet',fields:{}},
    {kind:'npc',name:'Ordinary Guardian',title:'Synthetic Guardian pet',fields:{}},
    {kind:'item',name:'Synthetic Shared Powder',sources:[{npc:'Synthetic Guardian pet',zone:'First Vale',confirmed:true}],fields:{}},
    {kind:'zone',name:'First Vale',fields:{knownNPCs:{value:['Synthetic Guardian pet'],confirmed:true}}},
    {kind:'zone',name:'First Vale',fields:{},relations:[{type:'drop-source',name:'Synthetic Guardian pet',item:'Synthetic Shared Powder'}]}
]){
    await assert.rejects(client.preparePlan({candidate,matchesReviewed:true}),/pets cannot be contributed/);
}
assert.equal(networkCalls,0,'Preserved or manually forced pet drafts are rejected before publication lookups');
assert.throws(()=>patchContributionPrimary('{{Namedmobpage|known_loot=?}}',{kind:'npc',name:'Synthetic Guardian pet',intent:'update',fields:{}}),/pets cannot be contributed/);
console.log('Loot classification: offline native-owned global counts, five/six boundary, pending sources, cross-zone/instance and alias dedup, exact ground-spawn exclusions, incomplete/sample guards, authored classification preservation, neutral drafts and pet publication guards passed.');
