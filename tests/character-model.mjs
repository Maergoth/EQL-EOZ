import assert from 'node:assert/strict';
import './character-totals.mjs';
import './character-inventory-import.mjs';
import './character-achievement-import.mjs';
import { CHARACTER_SLOTS, CHARACTER_LIMITS, CHARACTER_STORAGE_KEY, createCharacterModel, characterAutoAssignment, characterBaseItemName, characterEquipmentEligibility, characterLooseCandidates, characterItemStats, characterObservationInput, characterShareSummary, characterSlotCompatibility, characterStatLabel, normalizeCharacterStats, safeCharacterIcon } from '../app/character-model.js';
import {characterCatalogCard,resolveCharacterCatalog} from '../app/character-catalog.js';
import { CHARACTER_SHARE_LIMITS, characterShareLayout } from '../app/character-share.js';
import {parseScreenRead} from '../app/screen-read-parser.js';

const memory=()=>{const data=new Map();return {getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};};
const storage=memory(),model=createCharacterModel({storage,now:()=>12345});
// Existing equipment/math fixtures deliberately select a synthetic catalog
// identity. Unknown manual/OCR cards are tested separately below.
const item=(name='Synthetic Ring',extra={})=>({id:`observation-${name}`,sessionId:'synthetic-session',source:'synthetic-examine',at:12300,text:'PRIVATE_SYNTHETIC_EVIDENCE',item:{name,wikiTitle:name,catalogIdentity:characterCatalogCard({name}).catalogIdentity,slots:['FINGER'],tier:0,stats:{HP:10,STR:2},statsComplete:true,augmentStatus:'none',...extra}});
assert.equal(CHARACTER_SLOTS.length,24);
assert.equal(new Set(CHARACTER_SLOTS.map(slot=>slot.id)).size,24);
assert.deepEqual(CHARACTER_SLOTS.filter(slot=>slot.universal).map(slot=>slot.id),['any1','any2']);
for(const kind of ['EAR','WRIST','FINGER']) assert.equal(CHARACTER_SLOTS.filter(slot=>slot.kind===kind).length,2);
const retiredPowerStorage=memory(),retiredPower={...characterCatalogCard({name:'Synthetic retired power source',slots:['Power Source'],stats:{HP:100}}),id:'retired-power',slots:['POWER SOURCE'],tier:6,fraction:18,observedStats:{HP:23},observedStatsComplete:true,rawStatBlock:'Power Source\nTier 6 18/64\nHP 23',evidence:[{observationId:'old-power-reading',sessionId:'old-power-session',text:'Power Source Tier 6 18/64 HP 23'}]};
retiredPowerStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[retiredPower,{...retiredPower,id:'retired-pending-power'}],equipment:{power:retiredPower.id},pendingEquipment:{power:'retired-pending-power'}}));
const retiredPowerModel=createCharacterModel({storage:retiredPowerStorage});assert(!CHARACTER_SLOTS.some(slot=>slot.id==='power'));assert.deepEqual(retiredPowerModel.snapshot().equipment,{});assert.deepEqual(retiredPowerModel.snapshot().pendingEquipment,{});
assert.deepEqual(characterLooseCandidates(retiredPowerModel.snapshot()).map(card=>card.id),['retired-power','retired-pending-power'],'Retired equipped and pending Power Source cards return to loose inventory without merging');
const retainedPower=retiredPowerModel.snapshot().candidates[0];assert.equal(retainedPower.fraction,18,'Old progress metadata is preserved, not recaptured');assert.equal(retainedPower.rawStatBlock,retiredPower.rawStatBlock);assert.equal(retainedPower.evidence[0].text,retiredPower.evidence[0].text);assert.equal(characterItemStats(retainedPower).stats.HP,23,'Removing the slot never rescales original captured values');
assert.equal(retiredPowerModel.assign(retainedPower.id,'power',{allowIncompatible:true}).ok,false);assert.equal(retiredPowerModel.assign(retainedPower.id,'head',{allowIncompatible:true}).ok,false);assert.equal(retiredPowerModel.assign(retainedPower.id,'any1').ok,true,'Known retired-slot gear remains available for explicit universal placement');
retiredPowerModel.unassign('any1');assert.equal(createCharacterModel({storage:retiredPowerStorage}).snapshot().candidates.length,2);
assert.deepEqual(normalizeCharacterStats({HP:'100',MP:'unknown',STR:Infinity,AC:null,constructor:5}),{HP:100,MP:null,STR:null,AC:null,CONSTRUCTOR:5});
assert.equal(safeCharacterIcon('https://invalid.test/tracker.png'),'');
assert.equal(safeCharacterIcon('data:image/svg+xml;base64,PHN2Zz4='),'');
for(const name of ['Synthetic Needle +5','Synthetic Needle +5 +5','Synthetic Needle+5+5'])assert.equal(characterBaseItemName(name),'Synthetic Needle');
assert.equal(characterBaseItemName('Synthetic +15'),'Synthetic +15','Only supported trailing tier decorations are removed');
assert.equal(characterBaseItemName('Synthetic +5 Needle'),'Synthetic +5 Needle','Interior text is not a tier decoration');
const identityStorage=memory(),identityModel=createCharacterModel({storage:identityStorage,now:()=>12345});
const unknownReading={id:'unknown-reading',sessionId:'synthetic-identity',source:'ocr',text:'Synthetic raw pane +5',item:{name:'Synthetic Unknown +5 +5',wikiTitle:'Typed title',wikiMatch:'confirmed',slots:['ANY'],tier:5,stats:{HP:37,DMG:null},rawStatBlock:'Synthetic raw pane +5',augmentStatus:'none'}};
const unknownIdentity=identityModel.intake(unknownReading,{autoAssign:true});
assert.equal(unknownIdentity.candidate.name,'Synthetic Unknown');assert.equal(unknownIdentity.candidate.observedName,'Synthetic Unknown +5 +5');
assert.equal(unknownIdentity.assignment.reason,'unknown-catalog');assert.equal(characterEquipmentEligibility(unknownIdentity.candidate).known,false);
assert.equal(identityModel.assign(unknownIdentity.candidate.id,'head',{replace:true,allowIncompatible:true}).ok,false,'No manual slot override bypasses unknown catalog identity');
assert.deepEqual(identityModel.snapshot().equipment,{});assert.equal(identityModel.totals().assignedCount,0);
identityModel.updateCandidate(unknownIdentity.candidate.id,{wikiMatch:'confirmed',wikiTitle:'Synthetic Selected Needle',catalogIdentity:{name:'Synthetic Unknown',wikiTitle:'Synthetic Selected Needle'}});
assert.equal(identityModel.assign(unknownIdentity.candidate.id,'head').ok,false,'Typed wiki titles/checkboxes cannot forge a catalog selection');
const identityCatalog={name:'Synthetic Selected Needle',wikiTitle:'Item:Synthetic Selected Needle',slots:['PRIMARY'],stats:{HP:999,STR:222}};
const beforeIdentity=identityModel.snapshot().candidates[0],resolvedIdentity=identityModel.resolveCatalog(unknownIdentity.candidate.id,identityCatalog,{match:'manual'}).candidate;
assert.equal(resolvedIdentity.name,identityCatalog.name);assert.equal(resolvedIdentity.observedName,unknownReading.item.name);assert.equal(resolvedIdentity.tier,5);
for(const key of ['observedStats','rawStatBlock','evidence'])assert.deepEqual(resolvedIdentity[key],beforeIdentity[key],`Catalog identity preserves ${key}`);
assert.equal(resolvedIdentity.observedStats.HP,37);assert.equal(resolvedIdentity.observedStats.STR,undefined);assert.equal(resolvedIdentity.baseStats.STR,222);
assert.equal(identityModel.assign(resolvedIdentity.id,'head').ok,true,'Known ANY items still require an explicit placement');
const physicalCopy=identityModel.duplicateCandidate(resolvedIdentity.id).candidate;
assert.deepEqual(characterLooseCandidates(identityModel.snapshot()).map(card=>card.id),[physicalCopy.id],'Only the equipped physical ID leaves loose inventory');
identityModel.unassign('head');assert.equal(characterLooseCandidates(identityModel.snapshot()).length,2,'Unequipping restores the same copy');
identityModel.assign(resolvedIdentity.id,'head');identityModel.updateCandidate(resolvedIdentity.id,{name:'Synthetic deliberate correction'});
assert.equal(characterEquipmentEligibility(identityModel.snapshot().candidates[0]).known,false);assert.deepEqual(identityModel.snapshot().equipment,{},'Changing known identity moves the copy back to loose inventory');
const manualCorrection=identityModel.mergeObservation(resolvedIdentity.id,{...unknownReading,id:'later-original-reading'},{wikiItem:identityCatalog}).candidate;
assert.equal(manualCorrection.name,'Synthetic deliberate correction','Later OCR cannot replace a deliberate identity correction');assert.equal(manualCorrection.catalogIdentity,null);
identityModel.resolveCatalog(resolvedIdentity.id,identityCatalog,{match:'manual'});identityModel.assign(resolvedIdentity.id,'head');identityModel.invalidateCatalog(resolvedIdentity.id);
assert.deepEqual(identityModel.snapshot().equipment,{});assert.equal(characterLooseCandidates(identityModel.snapshot()).length,2);
const restoredIdentity=createCharacterModel({storage:identityStorage});assert.equal(restoredIdentity.snapshot().candidates.length,2);assert.equal(restoredIdentity.snapshot().candidates[0].observedName,unknownReading.item.name);
const legacyIdentityStorage=memory(),legacyKnown={id:'legacy-known',name:'Synthetic Selected Needle +5',slots:['PRIMARY'],tier:5,observedStats:{HP:37},evidence:[{observationId:'legacy-evidence',text:'Synthetic private evidence'}]},legacyFuzzy={id:'legacy-fuzzy',name:'Synthetic Selected Needlf +5',slots:['PRIMARY'],wikiTitle:'Typed title',wikiMatch:'confirmed'};
legacyIdentityStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[legacyKnown,legacyFuzzy,{...legacyKnown,id:'legacy-copy'}],equipment:{primary:'legacy-known',head:'legacy-fuzzy',any1:'legacy-copy'}}));
const legacyIdentityModel=createCharacterModel({storage:legacyIdentityStorage});assert.deepEqual(legacyIdentityModel.snapshot().equipment,{});
const identityPack={items:[identityCatalog],meta:{wikiEntitiesComplete:true}};
legacyIdentityModel.reconcileCatalog(card=>resolveCharacterCatalog(identityPack,card.name));
assert.deepEqual(legacyIdentityModel.snapshot().equipment,{primary:'legacy-known',any1:'legacy-copy'},'Only exact compatible legacy matches recover prior placements, without merging physical copies');
assert.equal(legacyIdentityModel.snapshot().candidates.length,3);assert.equal(characterEquipmentEligibility(legacyIdentityModel.snapshot().candidates.find(card=>card.id==='legacy-fuzzy')).known,false);
assert.equal(legacyIdentityModel.snapshot().candidates.find(card=>card.id==='legacy-known').observedName,legacyKnown.name);assert.deepEqual(legacyIdentityModel.snapshot().pendingEquipment,{});
assert.equal(createCharacterModel({storage:legacyIdentityStorage}).totals().assignedCount,2);
legacyIdentityModel.reconcileCatalog(()=>({status:'unmatched',item:null}));assert.equal(legacyIdentityModel.totals().assignedCount,0,'Removing a current catalog identity cannot leave stale equipped gear');assert.equal(legacyIdentityModel.snapshot().candidates.length,3);
const invalidSavedStore=memory(),invalidSaved={...characterCatalogCard(identityCatalog),id:'invalid-known-placement',slots:['PRIMARY']};invalidSavedStore.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[invalidSaved],equipment:{head:invalidSaved.id}}));
const invalidRestored=createCharacterModel({storage:invalidSavedStore});assert.deepEqual(invalidRestored.snapshot().equipment,{});invalidRestored.reconcileCatalog(card=>resolveCharacterCatalog(identityPack,card.name));assert.deepEqual(invalidRestored.snapshot().equipment,{},'Exact catalog reconciliation cannot restore an invalid normal placement');assert.equal(characterLooseCandidates(invalidRestored.snapshot())[0].id,invalidSaved.id);
const conflictingTier=identityModel.intake({id:'synthetic-conflict',item:{name:'Synthetic conflict +4 +5',tier:5}}).candidate;
assert(characterItemStats(conflictingTier).warnings.some(warning=>warning.includes('written name tier conflicts')),'Conflicting name tiers remain reviewable instead of silently concealed');
assert.equal(identityModel.intake({item:{name:'New manually typed item'}}).candidate.observedName,'','Typing a manual card never claims screen-read name evidence');

// Automatic reads describe an item type; physical extras require explicit UI
// actions. These timestamps/names/values are synthetic, not player records.
const automaticStorage=memory(),automaticModel=createCharacterModel({storage:automaticStorage,now:()=>10000}),automaticCatalog={name:'Synthetic Persistent Blade',wikiTitle:'Item:Synthetic Persistent Blade',slots:['PRIMARY'],stats:{HP:100,DMG:10,SV_CORRUPTION:4}};
const automaticRead=(id,sessionId,at,tier,fraction,values={})=>({id,sequence:at,kind:'ocr',owner:'character',sessionId,capturedAt:new Date(at).toISOString(),subject:{kind:'item',name:`Synthetic Persistent Blade +${tier}`},parser:{name:'item-examine',version:1},fields:Object.entries({name:`Synthetic Persistent Blade +${tier}`,slots:['Primary'],tier,fraction,hp:80,damage:12,haste:9,rawStatBlock:`Synthetic original tier ${tier}`,...values}).map(([key,value])=>({key,value}))});
const firstAutomatic=automaticModel.intake(automaticRead('automatic-first','session-a',1000,2,1),{wikiItem:automaticCatalog}).candidate;
assert.equal(firstAutomatic.origin,'automatic');automaticModel.assign(firstAutomatic.id,'primary');
const automaticRestart=createCharacterModel({storage:automaticStorage,now:()=>10000});assert.equal(automaticRestart.snapshot().equipment.primary,firstAutomatic.id,'Ordinary restart preserves known assignments and inventory');
const recaptured=automaticRestart.intake(automaticRead('automatic-next','session-b',2000,4,0,{hp:90}),{wikiItem:automaticCatalog});
assert.equal(recaptured.candidate.id,firstAutomatic.id);assert.equal(recaptured.merged,true);assert.equal(recaptured.candidate.tier,4);assert.equal(recaptured.candidate.observedStats.HP,90);assert.equal(recaptured.candidate.observedName,'Synthetic Persistent Blade +2');assert.equal(recaptured.candidate.evidence.length,2);assert.equal(automaticRestart.snapshot().equipment.primary,firstAutomatic.id);
automaticRestart.updateCandidate(firstAutomatic.id,{observedStats:{HP:123,DMG:12},rawStatBlock:'Deliberate synthetic text correction'});
const editedRead=automaticRestart.intake(automaticRead('automatic-edited','session-c',3000,5,0,{hp:999,attackSpeed:18}),{wikiItem:automaticCatalog});
assert.equal(editedRead.candidate.observedStats.HP,123);assert.equal(editedRead.candidate.observedStats.HASTE,undefined,'A deliberately removed stat remains removed');assert.equal(editedRead.candidate.observedStats.ATTACK_SPEED,18);assert.equal(editedRead.candidate.rawStatBlock,'Deliberate synthetic text correction');
const staleRead=automaticRestart.intake(automaticRead('automatic-old-journal','session-old',1500,0,0,{hp:1,attackSpeed:2}),{wikiItem:automaticCatalog});
assert.equal(staleRead.stale,true);assert.equal(staleRead.candidate.tier,5);assert.equal(staleRead.candidate.observedTier,5);assert.equal(staleRead.candidate.observedStats.ATTACK_SPEED,18);assert.equal(staleRead.candidate.lastObservedAt,3000,'Old replay evidence cannot roll the latest capture watermark backward');
const explicitCopy=automaticRestart.duplicateCandidate(firstAutomatic.id).candidate;assert.equal(explicitCopy.origin,'manual');assert.equal(automaticRestart.assign(explicitCopy.id,'any1').ok,true);
const explicitAdd=automaticRestart.intake({item:characterCatalogCard(automaticCatalog,{tier:1})}).candidate;assert.notEqual(explicitAdd.id,firstAutomatic.id);
const ambiguousRead=automaticRead('automatic-ambiguous','session-d',4000,6,0),ambiguousLookup=automaticRestart.lookupObservation(ambiguousRead,{wikiItem:automaticCatalog}),ambiguousIntake=automaticRestart.intake(ambiguousRead,{wikiItem:automaticCatalog});
assert.equal(ambiguousLookup.status,'ambiguous');assert.equal(ambiguousLookup.candidateId,null);assert.equal(ambiguousIntake.ambiguous,true);assert.equal(ambiguousIntake.candidate,null);assert.equal(ambiguousIntake.choices.length,3);assert.equal(automaticRestart.snapshot().candidates.length,3,'Multiple explicit copies cannot create a guessed fourth card');
const selectedRead=automaticRestart.mergeObservation(explicitAdd.id,ambiguousRead,{wikiItem:automaticCatalog});assert.equal(selectedRead.ok,true);assert.equal(selectedRead.candidate.observedStats.HP,80,'An explicitly selected manual catalog copy can receive genuine captured values');
automaticRestart.removeCandidate(firstAutomatic.id);assert.equal(automaticRestart.intake(automaticRead('automatic-first','session-a',1000,2,1),{wikiItem:automaticCatalog}).ignored,true,'Exact removed evidence is checked before item-name reuse');
const preservedCopies=automaticRestart.snapshot().candidates,preservedLayout=automaticRestart.snapshot().equipment;automaticRestart.beginSnapshot({name:'Synthetic next walkthrough'});assert.deepEqual(automaticRestart.snapshot().candidates,preservedCopies);assert.deepEqual(automaticRestart.snapshot().equipment,preservedLayout);assert.equal(createCharacterModel({storage:automaticStorage}).snapshot().candidates.length,2,'New walkthroughs never delete stored manual/automatic cards');automaticRestart.unassign('any1');
const unknownSlot=automaticRestart.intake({item:{name:'Synthetic Known Slotless'}},{wikiItem:{name:'Synthetic Known Slotless'}}).candidate;
assert.equal(automaticRestart.assign(unknownSlot.id,'head',{allowIncompatible:true}).ok,false);assert.equal(automaticRestart.assign(unknownSlot.id,'any1').ok,true,'A universal slot accepts a known item with unknown normal-slot metadata');
assert.equal(automaticRestart.autoAssign(unknownSlot.id).reason,'already-assigned');automaticRestart.unassign('any1');assert.equal(automaticRestart.autoAssign(unknownSlot.id).reason,'unknown-slots');
const crossPage=automaticRestart.intake(automaticRead('other-page','session-e',5000,2,0),{wikiItem:{...automaticCatalog,wikiTitle:'Item:Different Synthetic Page'}});assert.equal(crossPage.deduplicated,false,'Different known wiki identities never merge merely because display names agree');

const previewStorage=memory(),previewModel=createCharacterModel({storage:previewStorage}),previewCard=previewModel.intake(automaticRead('preview-original','preview-session',1000,2,1),{wikiItem:automaticCatalog}).candidate;
previewModel.assign(previewCard.id,'any1');const originalPreviewStats=structuredClone(previewCard.observedStats),originalPreviewEvidence=structuredClone(previewCard.evidence);
const catalogPreview=previewModel.setTierPreview(previewCard.id,{tier:3,fraction:0}).candidate,previewStats=characterItemStats(catalogPreview);
assert.equal(previewStats.basis,'catalog-tier-preview');assert.equal(previewStats.stats.HP,130);assert.equal(previewStats.stats.HASTE,null,'An observed-only stat has no fabricated catalog preview');assert.equal(previewStats.stats.SV_CORRUPTION,7,'Positive catalog Void gains the preview tier without changing its stored base');assert.deepEqual(catalogPreview.observedStats,originalPreviewStats);assert.deepEqual(catalogPreview.evidence,originalPreviewEvidence);assert.equal(catalogPreview.observedTier,2);assert.equal(catalogPreview.observedFraction,null,'Character no longer collects fractional progress from OCR');
assert.equal(previewModel.setTierPreview(previewCard.id,{tier:2,fraction:1}).candidate.statBasis,'observed','Returning to reliable original tier restores captured values');assert.equal(characterItemStats(previewModel.snapshot().candidates[0]).stats.HP,80);
previewModel.setTierPreview(previewCard.id,{tier:6,fraction:0});
const previewFresh=previewModel.intake(automaticRead('preview-new','new-preview-session',2000,4,2,{hp:89}),{wikiItem:automaticCatalog}).candidate;
assert.equal(previewFresh.tier,6);assert.equal(previewFresh.fraction,0);assert.equal(previewFresh.observedTier,4);assert.equal(previewFresh.observedFraction,null);assert.equal(previewFresh.observedStats.HP,89);assert.equal(previewFresh.statBasis,'catalog-tier-preview','Fresh OCR refreshes captured context without overriding manual preview selection');
const previewRestored=createCharacterModel({storage:previewStorage});assert.equal(previewRestored.snapshot().candidates[0].statBasis,'catalog-tier-preview');assert.equal(characterShareSummary(previewRestored.snapshot()).equipment.find(entry=>entry.slot==='any1').item.basis,'catalog-tier-preview');
const useCaptured=previewRestored.setObservedBasis(previewCard.id).candidate;assert.equal(useCaptured.tier,4);assert.equal(useCaptured.fraction,null);assert.equal(characterItemStats(useCaptured).stats.HP,89);assert.equal(previewRestored.setTierPreview(previewCard.id,{tier:10,fraction:1}).candidate.fraction,0);assert.equal(previewRestored.setTierPreview(previewCard.id,{tier:11}).ok,true);assert.equal(previewRestored.setTierPreview(previewCard.id,{tier:12}).ok,false);
const unknownPreview=previewRestored.intake({item:{name:'Synthetic unmatched preview',observedStats:{HP:37}}}).candidate,unavailable=previewRestored.setTierPreview(unknownPreview.id,{tier:8,fraction:0}).candidate;assert.equal(unavailable.statBasis,'observed');assert.match(unavailable.previewWarning,/unavailable/);assert.equal(characterItemStats(unavailable).stats.HP,37);
const legacyPreviewStorage=memory();legacyPreviewStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[{id:'legacy-edited-tier',name:'Synthetic legacy edited tier',tier:8,fraction:0,editedFields:['tier'],observedStats:{HP:25},evidence:[{observationId:'legacy-observed',parserVersion:'1',at:1000}]}]}));
const legacyPreview=createCharacterModel({storage:legacyPreviewStorage});assert.equal(legacyPreview.snapshot().candidates[0].observedTier,null,'Migration never guesses the captured tier after old manual edits');assert.equal(legacyPreview.setObservedBasis('legacy-edited-tier').candidate.tier,null);
const adapted=characterObservationInput({subject:{name:'Observed Charm'},fields:[{key:'slots',value:['CHARM']},{key:'tier',value:10},{key:'hp',value:999},{key:'manaMaximum',value:650},{key:'augmentNames',value:['Synthetic Ruby']},{key:'effects',value:'unmeasured'}]});
assert.deepEqual(adapted.stats,{HP:999,MP_MAXIMUM:650});
assert.equal(adapted.augments,undefined,'Legacy augmentNames from intrinsic Exaltation text are not imported as sockets');
assert.equal(adapted.augmentStatus,'unknown');

// Synthetic default_modern producer/consumer contract, never live player data.
const proposal=(id,kind,values)=>({id,owner:'character',sessionId:'synthetic-modern',subject:{kind,name:kind==='item'?'Synthetic Modern piece +6':''},fields:Object.entries(values).map(([key,value])=>({key,value,raw:String(value)}))});
const modernStorage=memory(),modernModel=createCharacterModel({storage:modernStorage});
for(const [index,slot,label]of [[0,'feet','Feet'],[1,'primary','Primary'],[2,'finger1','Fingers']]){
    const observed=proposal(`modern-${index}`,'item',{name:`Synthetic Modern ${label} +6`,tier:6,fraction:18,fractionMaximum:64,slots:[label],requiredLevel:20,hp:23,damage:9,damageBonus:4,delay:24,attack:77,attackSpeed:12}),originalFields=structuredClone(observed.fields);
    const input=characterObservationInput(observed);assert.equal(input.fraction,undefined);assert.equal(input.fractionMaximum,undefined);assert.equal(input.stats.ATK,77);assert.equal(input.stats.ATTACK_SPEED,12);assert.equal(input.stats.HASTE,undefined,'Observed Attack Speed is not inferred to be Haste');
    const card=modernModel.intake(observed,{wikiItem:{name:`Synthetic Modern ${label}`,slots:[label],stats:{HP:100}}}).candidate;
    assert.equal(card.fraction,null);assert.equal(card.observedStats.HP,23,'Known catalog values do not rescale observed examine stats');
    assert.equal(card.observedStats.DMG_BONUS,4);assert.equal(card.observedStats.DMG,9,'Damage Bonus is not added to observed damage or rescaled');assert.equal(card.observedStats.DELAY,24);
    assert.deepEqual(observed.fields,originalFields,'Adapter intake never rewrites original observed fields');
    assert.equal(modernModel.assign(card.id,slot).ok,true,`${label} observations fit the named slot`);
    assert.equal(modernModel.updateCandidate(card.id,{augmentStatus:'none',observedStatsComplete:true}).ok,true);
}
const modernStatValues={hpCurrent:20,hpMaximum:100,manaCurrent:12,manaMaximum:40,enduranceCurrent:3,enduranceMaximum:50,str:9,sta:10,agi:11,dex:12,wis:13,int:14,cha:15,resistMagic:16,resistPoison:17,resistDisease:18,resistFire:19,resistCold:21,resistCorruption:22,attack:77};
const modernStats=characterObservationInput(proposal('modern-stats','character',modernStatValues)).stats;
assert.deepEqual(modernStats,{STR:9,STA:10,AGI:11,DEX:12,WIS:13,INT:14,CHA:15,SV_POISON:17,SV_MAGIC:16,SV_DISEASE:18,SV_FIRE:19,SV_COLD:21,SV_CORRUPTION:22,HP_CURRENT:20,HP_MAXIMUM:100,MP_CURRENT:12,MP_MAXIMUM:40,END_CURRENT:3,END_MAXIMUM:50,ATK:77});
assert.equal(modernStats.HP,undefined,'Resource maximum does not replace an independently observed HP total');
modernModel.setStatSnapshot('base',{stats:modernStats,confirmed:true});
modernModel.setStatSnapshot('equipped',{stats:{...modernStats,HP_MAXIMUM:250},confirmed:true});
modernModel.setStatSnapshot('current',{stats:{...modernStats,HP_MAXIMUM:333,MP_MAXIMUM:144,END_MAXIMUM:255},confirmed:true});
const modernRestored=createCharacterModel({storage:modernStorage}),modernSummary=characterShareSummary(modernRestored.snapshot());
assert.equal(modernSummary.stats.current.stats.HP_MAXIMUM,333);assert.equal(modernSummary.stats.computed.HP_MAXIMUM.value,333);
assert.equal(modernSummary.stats.base,undefined);assert.equal(modernSummary.stats.equipped,undefined);assert.equal(modernSummary.stats.derived,undefined,'Legacy baselines and item sums are not public character totals');
for(const slot of ['feet','primary','finger1']){const entry=modernSummary.equipment.find(entry=>entry.slot===slot);assert.equal(entry.item.fraction,null);assert.equal(entry.item.stats.ATK,77);assert.equal(entry.item.stats.ATTACK_SPEED,12);assert.equal(entry.item.stats.DMG_BONUS,4);assert.equal(entry.item.stats.DMG,9);assert.equal(entry.item.stats.DELAY,24);assert.equal(entry.item.stats.HP,23);}
assert(characterShareLayout(modernRestored.snapshot()).height<=CHARACTER_SHARE_LIMITS.maxHeight,'Modern keys remain within the complete share layout');
assert.equal(characterObservationInput(proposal('legacy-tier','item',{tier:10})).fraction,undefined,'A tier alone never invents fractional progress');
const [fractionEvidence]=parseScreenRead({text:'Item: Synthetic Written Progress +6\nClass: ALL\nSlot: Feet\nTier 6 18/64\nHP 23',owner:'contribution',sessionId:'synthetic-fraction'}),untouchedFractionEvidence=structuredClone(fractionEvidence);
assert.equal(fractionEvidence.fields.find(field=>field.key==='fraction').value,18,'Shared parser retains original written evidence for independent consumers');
const fractionEvidenceCard=modernModel.intake(fractionEvidence).candidate;assert.equal(fractionEvidenceCard.fraction,null);assert.equal(fractionEvidenceCard.observedFraction,null);assert.equal(fractionEvidenceCard.observedStats.HP,23);assert.match(fractionEvidenceCard.rawStatBlock,/18\/64/);assert.deepEqual(fractionEvidence,untouchedFractionEvidence);
assert.equal(characterObservationInput({kind:'ocr',item:{name:'Synthetic direct OCR',tier:6,fraction:18,fractionMaximum:64,stats:{HP:23}}}).fraction,undefined,'Older direct OCR envelope cannot restore removed Character progress capture');

// Real hover geometry goes through the producer, adapter and public summary.
// Weapon damage and backstab damage are independent observed quantities.
const hoverWord=(text,x,y,width=80)=>({text,confidence:96,bbox:{x0:x,y0:y,x1:x+width,y1:y+20}});
const hoverDamage=parseScreenRead({owner:'contribution',sessionId:'synthetic-hover-damage',text:'Synthetic compact hover',words:[
    hoverWord('Needlefern +3',100,10,300),hoverWord('Lore Equipped, No Trade',100,35,300),hoverWord('Class:',100,60,55),hoverWord('ROG',165,60),hoverWord('Race:',100,85,55),hoverWord('ALL',165,85),hoverWord('Primary',100,110),hoverWord('Secondary',190,110,100),hoverWord('Size:',20,160,50),hoverWord('SMALL',130,160,75),hoverWord('HP:',250,160,40),hoverWord('73',350,160,30),hoverWord('Weight',20,185,70),hoverWord('1.4',150,185,30),hoverWord('Base Dmg:',250,185,100),hoverWord('18',380,185,30),hoverWord('Backstab Dmg:',250,210,130),hoverWord('15',400,210,30),hoverWord('Hold RMB or ALT+LMB to inspect or upgrade item',20,420,520)
]})[0];
assert(hoverDamage);assert.equal(hoverDamage.fields.find(field=>field.key==='damage').value,18);assert.equal(hoverDamage.fields.find(field=>field.key==='backstabDamage').value,15);
const hoverStorage=memory(),hoverModel=createCharacterModel({storage:hoverStorage}),hoverCard=hoverModel.intake({...hoverDamage,id:'hover-damage-a'},{wikiItem:{name:'Needlefern',slots:['PRIMARY','SECONDARY']}}).candidate;
assert.equal(hoverCard.observedStats.DMG,18);assert.equal(hoverCard.observedStats.BACKSTAB_DMG,15);assert.equal(characterStatLabel('BACKSTAB_DMG'),'Backstab dmg');
hoverModel.assign(hoverCard.id,'primary');hoverModel.setStatSnapshot('base',{stats:{DMG:2,BACKSTAB_DMG:1},confirmed:true});
const hoverSummary=characterShareSummary(hoverModel.snapshot()),hoverShared=hoverSummary.equipment.find(entry=>entry.slot==='primary').item;
assert.equal(hoverShared.stats.DMG,18);assert.equal(hoverShared.stats.BACKSTAB_DMG,15,'Backstab damage is not folded into base weapon damage');
assert.equal(hoverSummary.stats.computed.BACKSTAB_DMG,undefined,'An item backstab value never becomes a character-total formula');
hoverModel.updateCandidate(hoverCard.id,{observedStats:{...hoverCard.observedStats,BACKSTAB_DMG:17}});
const hoverRestored=createCharacterModel({storage:hoverStorage});assert.equal(hoverRestored.snapshot().candidates[0].observedStats.BACKSTAB_DMG,17);
hoverRestored.mergeObservation(hoverCard.id,{...hoverDamage,id:'hover-damage-b'});
const correctedHover=characterShareSummary(hoverRestored.snapshot()).equipment.find(entry=>entry.slot==='primary').item;
assert.equal(correctedHover.stats.DMG,18);assert.equal(correctedHover.stats.BACKSTAB_DMG,17,'A persisted deliberate backstab correction survives a later OCR read');

// Current Character totals use only one reviewed equipped observation.
// These numbers and strings are entirely synthetic.
const guidedStorage=memory(),guided=createCharacterModel({storage:guidedStorage,now:()=>12345});
guided.setMetadata({name:'Synthetic Guide',server:'Synthetic Server',classes:['WAR','CLR','WAR'],level:47,aaCount:123});
assert.deepEqual(guided.snapshot().metadata.classes,['WAR','CLR']);assert.equal(guided.snapshot().metadata.aaCount,123);
guided.setMetadata({aaCount:''});assert.equal(guided.snapshot().metadata.aaCount,null,'Blank AA count stays unknown');
for(const invalid of [-1,2.5,Infinity]){guided.setMetadata({aaCount:invalid});assert.equal(guided.snapshot().metadata.aaCount,null);}
guided.setMetadata({aaCount:0});assert.equal(guided.snapshot().metadata.aaCount,0,'An explicit zero AA count survives');
const componentValues={acMitigation:82,acMitigationSoftcap:141,acEvasion:116,attackOffense:73,attackAccuracy:99,haste:0,
    hpCurrent:115,hpMaximum:235,manaCurrent:35,manaMaximum:110,enduranceCurrent:67,enduranceMaximum:180,str:61,agi:65,resistFire:11};
const componentInput=characterObservationInput(proposal('synthetic-components','character',componentValues));
assert.equal(componentInput.stats.AC,undefined);assert.equal(componentInput.stats.ATK,undefined,'Distinct components do not invent a generic total');
assert.deepEqual(Object.fromEntries(['AC_MITIGATION','AC_MITIGATION_SOFTCAP','AC_EVASION','ATK_OFFENSE','ATK_ACCURACY','HASTE'].map(key=>[key,componentInput.stats[key]])),
    {AC_MITIGATION:82,AC_MITIGATION_SOFTCAP:141,AC_EVASION:116,ATK_OFFENSE:73,ATK_ACCURACY:99,HASTE:0});
assert.deepEqual(['AC_MITIGATION','AC_MITIGATION_SOFTCAP','AC_EVASION','ATK_OFFENSE','ATK_ACCURACY'].map(characterStatLabel),['Mitigation AC','AC softcap','Evasion AC','Offense','Accuracy']);
guided.setStatSnapshot('base',{stats:componentInput.stats,confirmed:true});
assert.equal(guided.totals().computed.AC_MITIGATION.value,null,'A legacy baseline cannot become current equipped statistics');
guided.setStatSnapshot('current',{stats:componentInput.stats,confirmed:true});
assert.equal(guided.totals().computed.AC_MITIGATION.value,82);
const syntheticRaw='Description\nSynthetic Guide Ring\nClass: ALL\nFingers\nHP 17\nUnknown effect: synthetic only';
const guidedObservation=proposal('guided-ring-a','item',{slots:['Fingers'],hp:17,mana:6,endurance:8,str:3,agi:2,resistFire:4,ac:9,attack:5,haste:12,rawStatBlock:syntheticRaw});
const guidedCatalog={name:'Synthetic Modern piece',slots:['FINGER']};
const guidedA=guided.intake(guidedObservation,{autoAssign:true,wikiItem:guidedCatalog});
assert.equal(guidedA.assignment.slot,'finger1');assert.equal(guidedA.candidate.rawStatBlock,syntheticRaw);
assert.equal(guidedA.candidate.observedStatsComplete,false,'Auto placement does not certify OCR stats');
guided.updateCandidate(guidedA.candidate.id,{observedStatsComplete:true,augmentStatus:'included'});
assert.equal(guided.intake({...guidedObservation,id:'guided-ring-reread'},{wikiItem:guidedCatalog}).candidate.id,guidedA.candidate.id,'Repeated OCR reuses the first item card');
const guidedB=guided.duplicateCandidate(guidedA.candidate.id);assert.equal(guided.autoAssign(guidedB.candidate.id).slot,'finger2','An explicit second physical copy takes the free paired slot');
assert.notEqual(guidedA.candidate.id,guidedB.candidate.id);
guided.updateCandidate(guidedB.candidate.id,{observedStatsComplete:true,augmentStatus:'none'});
const ambiguousRing=guided.intake({...guidedObservation,id:'guided-ring-ambiguous'},{autoAssign:true,wikiItem:guidedCatalog});assert.equal(ambiguousRing.ambiguous,true);assert.equal(ambiguousRing.candidate,null,'Another OCR read cannot guess between explicit copies');
const guidedC=guided.duplicateCandidate(guidedA.candidate.id),thirdAssignment=guided.autoAssign(guidedC.candidate.id);
assert.equal(thirdAssignment.assigned,false);assert.equal(thirdAssignment.reason,'occupied','Auto placement never replaces either paired copy or fills universal slots');
assert.equal(guided.autoAssign(guidedA.candidate.id).reason,'already-assigned');
for(const [slots,reason]of [[['PRIMARY','SECONDARY'],'multiple-slot-kinds'],[['ANY'],'any-slot'],[['ANY','HEAD'],'any-slot'],[[],'unknown-slots']]){
    const card=guided.intake(item(`Deferred ${reason} ${slots.join('-')}`,{slots}),{autoAssign:true});
    assert.equal(card.assignment.assigned,false);assert.equal(card.assignment.reason,reason);
}
const any=guided.snapshot().candidates.find(card=>card.slots.includes('ANY'));
assert.equal(characterSlotCompatibility(any,'head').compatible,true,'ANY remains available for explicit manual review');
assert.equal(characterAutoAssignment(guided.snapshot(),'missing').ok,false);
const guidedTotals=guided.totals();
assert.equal(guidedTotals.current.stats.HP_MAXIMUM,235);
assert.equal(guidedTotals.computed.HP_MAXIMUM.value,235);assert.equal(guidedTotals.computed.HP_MAXIMUM.method,'observed-equipped');
assert.equal(guidedTotals.computed.MP_MAXIMUM.value,110);assert.equal(guidedTotals.computed.END_MAXIMUM.value,180);
assert.equal(guidedTotals.computed.STR.value,61);assert.equal(guidedTotals.computed.SV_FIRE.value,11);assert.equal(guidedTotals.computed.STR.complete,true);
assert.equal(guidedTotals.computed.HP_CURRENT.value,115,'Current and maximum values retain their separate observed meanings');
for(const key of ['AC_MITIGATION','AC_MITIGATION_SOFTCAP','AC_EVASION','ATK_OFFENSE','ATK_ACCURACY','HASTE']){
    assert.equal(guidedTotals.computed[key].value,componentInput.stats[key],`${key} is the observed component, without item conversions`);assert.equal(guidedTotals.computed[key].method,'observed-equipped');
}
assert.deepEqual(guidedTotals.derived,{});assert.equal(guidedTotals.computed.HP_MAXIMUM.baseValue,undefined);
guided.updateCandidate(guidedB.candidate.id,{augmentStatus:'unknown'});
assert.equal(guided.totals().computed.HP_MAXIMUM.complete,true);assert.equal(guided.totals().computed.HP_MAXIMUM.value,235,'Unknown item stats never alter a reviewed character observation');
guided.removeCandidate(guidedB.candidate.id);assert.equal(guided.totals().computed.HP_MAXIMUM.value,235,'Removing a modeled item never recalculates observed totals');
guided.unassign('finger1');assert.equal(guided.totals().computed.HP_MAXIMUM.value,235);assert.equal(guided.totals().computed.ATK_OFFENSE.value,73);
guided.autoAssign(guidedA.candidate.id);
guided.setStatSnapshot('equipped',{stats:{HP_MAXIMUM:999},confirmed:true});
const guidedRestored=createCharacterModel({storage:guidedStorage}),guidedSummary=characterShareSummary(guidedRestored.snapshot());
assert.equal(guidedSummary.stats.computed.HP_MAXIMUM.value,235);assert.equal(guidedSummary.stats.equipped,undefined,'Legacy equipped evidence is not promoted');
assert.equal(guidedRestored.snapshot().candidates.find(card=>card.id===guidedA.candidate.id).rawStatBlock,syntheticRaw,'Complete scoped text survives persistence');
assert.equal(JSON.stringify(guidedSummary).includes('Unknown effect: synthetic only'),false,'Private raw OCR block is not included in share JSON');
const oversizedRaw=Array.from({length:100},(_,index)=>`${index} ${'x'.repeat(200)}`).join('\n');
guided.updateCandidate(guidedA.candidate.id,{rawStatBlock:oversizedRaw});
const boundedRaw=guided.snapshot().candidates.find(card=>card.id===guidedA.candidate.id).rawStatBlock;
assert(boundedRaw.length<=8192&&boundedRaw.split('\n').length<=60,'Editable raw text has independent line and character bounds');
const beforeBegin=guided.snapshot(),begin=guided.beginSnapshot({name:'Synthetic next guide'}),afterBegin=guided.snapshot();
assert.equal(begin.ok,true);assert.deepEqual(afterBegin.equipment,beforeBegin.equipment);assert.deepEqual(afterBegin.statSnapshots.base,beforeBegin.statSnapshots.base);assert.equal(afterBegin.statSnapshots.current,null);
assert.deepEqual(afterBegin.candidates,beforeBegin.candidates,'Starting a fresh guided snapshot keeps the inventory and edited raw text');
assert.deepEqual(afterBegin.removedObservations,beforeBegin.removedObservations);assert.deepEqual(afterBegin.statSnapshots.equipped,beforeBegin.statSnapshots.equipped);
assert.equal(afterBegin.metadata.name,'Synthetic next guide');assert.equal(afterBegin.metadata.aaCount,0);

const mergeStorage=memory(),mergeModel=createCharacterModel({storage:mergeStorage,now:()=>12345});
const captured=(id,values)=>({...proposal(id,'item',values),kind:'ocr',parser:{name:'item-examine',version:1},capturedAt:'2026-10-23T12:00:00.000Z'});
const originalMerge=captured('merge-original',{name:'Synthetic editable item',slots:['HEAD'],tier:2,fraction:1,hp:31,mana:14,wis:3,rawStatBlock:'Original synthetic pane'});
const mergedCard=mergeModel.intake(originalMerge,{autoAssign:true,wikiItem:{name:'Synthetic editable item'}}).candidate;
assert.equal(mergeModel.snapshot().equipment.head,mergedCard.id);
const improved=captured('merge-improved',{name:'Untrusted changed title',slots:['FEET'],tier:3,hp:35,mana:null,haste:9,rawStatBlock:'Improved complete synthetic pane\nUnknown label still retained'}),immutableImproved=structuredClone(improved);
const improvedResult=mergeModel.mergeObservation(mergedCard.id,improved,{wikiItem:{name:'Synthetic editable item',stats:{HP:999,STR:222},iconId:'Exact_Synthetic'}});
assert.equal(improvedResult.ok,true);assert.equal(improvedResult.candidate.id,mergedCard.id);assert.equal(improvedResult.candidate.name,'Synthetic editable item');
assert.equal(improvedResult.candidate.observedStats.HP,35);assert.equal(improvedResult.candidate.observedStats.MP,null,'An explicitly conflicted observed value clears the stale number');
assert.equal(improvedResult.candidate.observedStats.HASTE,9);assert.equal(improvedResult.candidate.observedStats.WIS,3,'An absent new field does not erase a prior read');
assert.equal(improvedResult.candidate.observedStats.STR,undefined,'Catalog base fields never become observed examine values');assert.equal(improvedResult.candidate.baseStats.STR,222);
assert.equal(improvedResult.candidate.tier,3);assert.equal(improvedResult.candidate.fraction,null,'A changed tier cannot reuse a numerator with the old denominator');
assert.equal(improvedResult.candidate.rawStatBlock,'Improved complete synthetic pane\nUnknown label still retained');assert.deepEqual(improvedResult.candidate.slots,['HEAD']);assert.match(improvedResult.candidate.slotReadWarning,/conflicts/,'An automated conflicting slot read cannot silently invalidate the established placement');
assert.equal(mergeModel.snapshot().equipment.head,mergedCard.id,'Recapture preserves the exact slot even when new compatibility differs');
assert.equal(mergeModel.autoAssign(mergedCard.id).reason,'already-assigned');assert.deepEqual(improved,immutableImproved,'Recapture does not mutate the parser proposal');
const evidenceLength=improvedResult.candidate.evidence.length;mergeModel.mergeObservation(mergedCard.id,improved);assert.equal(mergeModel.snapshot().candidates[0].evidence.length,evidenceLength,'Repeated proposal evidence is idempotent');
mergeModel.updateCandidate(mergedCard.id,{observedStats:{HP:123,HASTE:9},slots:['HEAD'],tier:4,fraction:2,rawStatBlock:'Manually corrected synthetic block',notes:'Keep manual notes',wikiTitle:'Manual identity',wikiMatch:'confirmed'});
const afterEdit=mergeModel.mergeObservation(mergedCard.id,captured('merge-after-edit',{hp:777,mana:88,wis:7,haste:99,resistFire:15,slots:['FEET'],tier:6,fraction:18,rawStatBlock:'A later automated block'}));
assert.equal(afterEdit.candidate.observedStats.HP,123);assert.equal(afterEdit.candidate.observedStats.HASTE,9);
assert.equal(afterEdit.candidate.observedStats.MP,undefined);assert.equal(afterEdit.candidate.observedStats.WIS,undefined,'Deliberate stat removals remain removed');
assert.equal(afterEdit.candidate.observedStats.SV_FIRE,15,'A newly observed, previously unedited key still fills a gap');
assert.deepEqual(afterEdit.candidate.slots,['HEAD']);assert.equal(afterEdit.candidate.tier,4);assert.equal(afterEdit.candidate.fraction,2);
assert.equal(afterEdit.candidate.rawStatBlock,'Manually corrected synthetic block');assert.equal(afterEdit.candidate.notes,'Keep manual notes');assert.equal(afterEdit.candidate.wikiTitle,'Manual identity');assert.equal(afterEdit.candidate.wikiMatch,'confirmed');
assert(afterEdit.preservedStatKeys.includes('HP'));assert(afterEdit.mergedStatKeys.includes('SV_FIRE'));
const mergeRestart=createCharacterModel({storage:mergeStorage,now:()=>12346});
const afterRestart=mergeRestart.mergeObservation(mergedCard.id,captured('merge-restarted',{hp:555,mana:55,attackSpeed:18}));
assert.equal(afterRestart.candidate.observedStats.HP,123);assert.equal(afterRestart.candidate.observedStats.MP,undefined);assert.equal(afterRestart.candidate.observedStats.ATTACK_SPEED,18,'Edit protection and new-key merging persist after restart');
assert.equal(afterRestart.candidate.evidence.at(-1).at,Date.parse('2026-10-23T12:00:00.000Z'));
for(let index=0;index<10;index++)mergeRestart.mergeObservation(mergedCard.id,captured(`merge-bound-${index}`,{attackSpeed:18+index}));
assert.equal(mergeRestart.snapshot().candidates[0].evidence.length,CHARACTER_LIMITS.evidence);
assert.equal(mergeRestart.mergeObservation('missing',improved).ok,false);
const legacyManualStorage=memory();legacyManualStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[{id:'legacy-manual',name:'Synthetic old manual',observedStats:{HP:11},evidence:[]}]}));
const legacyManual=createCharacterModel({storage:legacyManualStorage});
assert.equal(legacyManual.mergeObservation('legacy-manual',captured('legacy-new',{hp:99,haste:5})).candidate.observedStats.HP,11,'Old manual values without capture evidence are conservatively retained');
assert.equal(legacyManual.mergeObservation('legacy-manual',captured('legacy-newer',{hp:100})).candidate.observedStats.HP,11,'Legacy protection remains after the first captured evidence is appended');
assert.equal(legacyManual.snapshot().candidates[0].observedStats.HASTE,5);
assert.equal(JSON.stringify(characterShareSummary(mergeRestart.snapshot())).includes('editedStatKeys'),false,'Local edit tracking is not public share metadata');

// Exact observation identities outlive the six text evidence records. Real
// journal sequences also prevent resurrection when bounded references expire.
const replayStorage=memory(),replayModel=createCharacterModel({storage:replayStorage,now:()=>12345});
const journalItem=(id,sequence,sessionId='synthetic-reference-session')=>({...captured(id,{name:'Synthetic replay item',slots:['HEAD'],hp:19}),sessionId,sequence});
const replayFirst=journalItem('reference-first',1),replayCard=replayModel.intake(replayFirst).candidate;
for(let index=0;index<12;index++)replayModel.mergeObservation(replayCard.id,journalItem(`reference-later-${index}`,index+2));
assert.equal(replayModel.snapshot().candidates[0].evidence.length,6);assert.equal(replayModel.snapshot().observationRefs.length,13);
const replayRestart=createCharacterModel({storage:replayStorage});
assert.equal(replayRestart.intake(replayFirst).candidate.id,replayCard.id,'An original ID still deduplicates after its evidence text expired');
assert.equal(replayRestart.snapshot().candidates.length,1);
const unrelated=replayRestart.duplicateCandidate(replayCard.id).candidate;
assert.notEqual(unrelated.id,replayCard.id,'An explicit manual action creates another physical copy');
assert.equal(replayRestart.mergeObservation(unrelated.id,replayFirst).ok,false,'Explicit recapture cannot reassign another card\'s observation identity');
replayRestart.removeCandidate(replayCard.id);
const removedReplay=createCharacterModel({storage:replayStorage});
assert.equal(removedReplay.intake(replayFirst).ignored,true,'X removal suppresses old exact IDs beyond six evidence records after restart');
assert.equal(removedReplay.mergeObservation(unrelated.id,replayFirst).ignored,true,'A discarded old read cannot be merged into another physical copy');
assert.equal(removedReplay.intake(journalItem('fresh-after-remove',15)).candidate.id,unrelated.id,'A new capture can reuse the surviving explicit card');
assert.equal(removedReplay.intake(journalItem('reference-first',16,'another-synthetic-session')).candidate.id,unrelated.id,'A different session reuses the same unique item identity');
assert.equal(JSON.stringify(characterShareSummary(removedReplay.snapshot())).includes('observationRefs'),false,'Private identity references never enter share JSON');

const referenceStorage=memory(),referenceCandidate={id:'retained-reference-copy',name:'Synthetic retained copy',slots:['HEAD'],observedStats:{HP:4},augmentStatus:'none'};
const references=Array.from({length:CHARACTER_LIMITS.observationRefs},(_,index)=>({observationId:`journal-${index+1}`,sessionId:'synthetic-long-journal',candidateId:referenceCandidate.id,sequence:index+1}));
referenceStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[referenceCandidate],observationRefs:references}));
const manyReferences=createCharacterModel({storage:referenceStorage});
assert.equal(manyReferences.intake(journalItem('journal-1',1,'synthetic-long-journal')).candidate.id,referenceCandidate.id);
manyReferences.mergeObservation(referenceCandidate.id,journalItem('journal-overflow',CHARACTER_LIMITS.observationRefs+1,'synthetic-long-journal'));
assert.equal(manyReferences.snapshot().observationRefs.length,CHARACTER_LIMITS.observationRefs);assert.equal(manyReferences.snapshot().observationFloor,1);
const boundedReferences=createCharacterModel({storage:referenceStorage});
assert.equal(boundedReferences.intake(journalItem('journal-1',1,'synthetic-long-journal')).ignored,true,'Evicted metadata expires old journal replay instead of creating another card');
boundedReferences.removeCandidate(referenceCandidate.id);
const longRemoved=createCharacterModel({storage:referenceStorage});
assert.equal(longRemoved.intake(journalItem('journal-500',500,'synthetic-long-journal')).ignored,true,'Removal covers more than1000 exact journal IDs');
assert.equal(longRemoved.intake(journalItem(`journal-${CHARACTER_LIMITS.observationRefs}`,CHARACTER_LIMITS.observationRefs,'synthetic-long-journal')).ignored,true);
assert.equal(longRemoved.intake(journalItem('fresh-long-journal',CHARACTER_LIMITS.observationRefs+2,'synthetic-long-journal')).deduplicated,false);
longRemoved.reset();const afterReferenceReset=createCharacterModel({storage:referenceStorage});assert.equal(afterReferenceReset.intake(replayFirst).ignored,true,'Reset keeps the bounded journal floor');
assert.equal(afterReferenceReset.intake({item:{name:'Synthetic manual after reset'}}).ok,true,'The replay floor does not block a fresh manual add');

// ID metadata shares the total storage budget and yields before item cards.
const pressureStorage=memory(),pressureReferences=[];
let pressureSeed={schemaVersion:1,candidates:[referenceCandidate],observationRefs:pressureReferences};
for(let index=1;index<=4500;index++)pressureReferences.push({observationId:'r'.repeat(140)+index,sessionId:'s'.repeat(100),candidateId:referenceCandidate.id,sequence:index});
// With8MiB storage, ID references alone cannot fill the model. Add ordinary
// retained image-bearing cards so this still exercises real storage pressure.
const filler=createCharacterModel({storage:null}).intake({item:{name:'Synthetic pressure filler',icon:'data:image/png;base64,'+'A'.repeat(23970),rawStatBlock:'x'.repeat(8192)}}).candidate;
const fillerBytes=JSON.stringify(filler).length+40,fillerCount=Math.floor((CHARACTER_LIMITS.storageBytes-10000-JSON.stringify(pressureSeed).length)/fillerBytes);
for(let index=0;index<fillerCount;index++)pressureSeed.candidates.push({...filler,id:'pressure-filler-'+index});
while(JSON.stringify(pressureSeed).length>CHARACTER_LIMITS.storageBytes-10000)pressureReferences.pop();
pressureStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify(pressureSeed));
const pressureModel=createCharacterModel({storage:pressureStorage}),beforeReferencePressure=pressureModel.snapshot().observationRefs.length;
const pressureStats=Object.fromEntries(Array.from({length:48},(_,index)=>[`SYNTHETIC_STAT_${String(index).padStart(17,'0')}`,1000000000]));
pressureModel.updateCandidate(referenceCandidate.id,{rawStatBlock:'x'.repeat(8192),icon:'data:image/png;base64,'+'A'.repeat(23970),baseStats:pressureStats,augments:Array.from({length:8},()=>({name:'Synthetic bounded augment',stats:pressureStats,statsComplete:true}))});
const afterReferencePressure=pressureModel.snapshot();assert.equal(afterReferencePressure.candidates.length,pressureSeed.candidates.length,'Inventory is preserved before expiring ID-only metadata');
assert(afterReferencePressure.observationRefs.length<beforeReferencePressure);assert(afterReferencePressure.observationFloor>0);assert(pressureStorage.getItem(CHARACTER_STORAGE_KEY).length<=CHARACTER_LIMITS.storageBytes);
const pressureRestart=createCharacterModel({storage:pressureStorage});assert.equal(pressureRestart.intake(journalItem('r'.repeat(140)+'1',1,'s'.repeat(100))).ignored,true,'Storage pressure expiration remains replay-safe after reload');
const progressStorage=memory(),progressModel=createCharacterModel({storage:progressStorage});
const progressCatalog={name:'Synthetic Progress',stats:{HP:100}};
const unknownProgress=progressModel.intake({id:'unread-progress',sessionId:'synthetic',item:{name:'Synthetic Progress',instanceKey:'same-copy',tier:6,augmentStatus:'none'}},{wikiItem:progressCatalog}).candidate;
const zeroProgress=progressModel.intake({id:'explicit-zero-progress',sessionId:'synthetic',item:{name:'Synthetic Progress',instanceKey:'same-copy',tier:6,fraction:0,augmentStatus:'none'}},{wikiItem:progressCatalog}).candidate;
assert.equal(unknownProgress.fraction,null);assert.equal(zeroProgress.fraction,0);assert.notEqual(unknownProgress.id,zeroProgress.id,'Unread progress and explicit zero are distinct variants');
assert.equal(characterItemStats(unknownProgress).stats.HP,160,'Character catalog estimates use whole tier without asking for progress');assert.equal(characterItemStats(unknownProgress).complete,true);assert.equal(characterItemStats(zeroProgress).stats.HP,160);assert(!characterItemStats(unknownProgress).warnings.some(warning=>/progress/i.test(warning)));
progressModel.updateCandidate(unknownProgress.id,{observedStats:{HP:23},observedStatsComplete:true});assert.equal(characterItemStats(progressModel.snapshot().candidates[0]).stats.HP,23,'Observed stats remain usable with unread progress');
progressModel.assign(unknownProgress.id,'any1');progressModel.assign(zeroProgress.id,'any2');
const progressRestored=createCharacterModel({storage:progressStorage}),progressSummary=characterShareSummary(progressRestored.snapshot());assert.equal(progressSummary.equipment.find(entry=>entry.slot==='any1').item.fraction,null);assert.equal(progressSummary.equipment.find(entry=>entry.slot==='any2').item.fraction,0);

const first=model.intake(item());assert(first.ok);
assert.equal(model.intake(item()).deduplicated,true,'same observation replay is idempotent');
const copy=model.intake({...item(),id:'second-physical-copy'}).candidate;
assert.notEqual(copy.id,first.candidate.id,'same name/stat data never identifies a physical copy');
const otherSession=model.intake({...item(),sessionId:'another-session'});assert.equal(otherSession.deduplicated,false);
const tier0=model.intake(item('Stable Examine',{instanceKey:'selected-item'})).candidate;
const tier10=model.intake({...item('Stable Examine',{instanceKey:'selected-item',tier:10}),id:'tier-upgraded'}).candidate;
assert.notEqual(tier0.id,tier10.id,'tier variants retain separate evidence');
const augVariant=model.intake({...item('Stable Examine',{instanceKey:'selected-item',augments:[{name:'Synthetic Ruby'}]}),id:'with-augment'}).candidate;
assert.notEqual(augVariant.id,tier0.id,'augment variants retain separate evidence');

assert.equal(model.assign(first.candidate.id,'head',{allowIncompatible:true}).ok,false,'An invalid normal slot cannot be forced');
assert.deepEqual(model.snapshot().equipment,{});
assert.equal(model.assign(first.candidate.id,'finger1').ok,true);
assert.equal(model.assign(copy.id,'finger1').needsConfirmation,true);
assert.equal(model.assign(copy.id,'finger2').ok,true);
assert.equal(model.assign(first.candidate.id,'finger2',{replace:true}).replaced,copy.id);
assert.deepEqual(model.snapshot().equipment,{finger2:first.candidate.id},'one physical card can occupy only one slot');
assert.equal(model.assign(copy.id,'finger1').ok,true);
assert.equal(characterSlotCompatibility({slots:[]},'head').unknown,true);
assert.equal(characterSlotCompatibility({...characterCatalogCard({name:'Synthetic wrist',slots:['WRIST']})},'wrist2').compatible,true);
assert.equal(model.unassign('not-a-slot').ok,false);
assert.equal(model.unassign('finger1').ok,true);
assert.equal(model.removeCandidate(copy.id).ok,true);
assert.equal(model.snapshot().candidates.some(candidate=>candidate.id===copy.id),false);
const removalStorage=memory(),removals=createCharacterModel({storage:removalStorage,now:()=>200});
const oldObservation={...item('Removed OCR'),id:'removed-observation'};
const removedCard=removals.intake(oldObservation).candidate;removals.removeCandidate(removedCard.id);
const removalRestart=createCharacterModel({storage:removalStorage,now:()=>200});
assert.equal(removalRestart.intake(oldObservation).ignored,true,'Journal replay cannot resurrect a removed OCR card');
assert.equal(removalRestart.snapshot().candidates.length,0);
assert.equal(removalRestart.intake({...oldObservation,id:'fresh-observation'}).deduplicated,false,'A fresh observation of the same item remains available');
assert.equal(removalRestart.intake({...oldObservation,sessionId:'fresh-session'}).deduplicated,false);
const instanceObservation={...item('Removed instance',{instanceKey:'stable-copy'}),id:'first-instance',at:100};
const instanceCard=removalRestart.intake(instanceObservation).candidate;
for(let index=0;index<10;index++)removalRestart.intake({...instanceObservation,id:`later-${index}`,at:101+index});
removalRestart.removeCandidate(instanceCard.id);
const instanceRestart=createCharacterModel({storage:removalStorage,now:()=>202});
assert.equal(instanceRestart.intake(instanceObservation).ignored,true,'Past stable-instance captures remain removed even after evidence retention expired');
assert.equal(instanceRestart.intake({...instanceObservation,id:'fresh-instance-examine',at:201}).deduplicated,false,'A new examine after removal is allowed');

const epoch=Date.UTC(2026,9,22,12),epochStorage=memory(),epochModel=createCharacterModel({storage:epochStorage,now:()=>epoch});
const epochObservation=(id,capturedAt)=>({id,sessionId:'epoch-session',capturedAt:new Date(capturedAt).toISOString(),item:{name:'Epoch fixture',instanceKey:'epoch-copy',tier:0}});
const oldestEpochObservation=epochObservation('epoch-first',epoch-10000),epochCard=epochModel.intake(oldestEpochObservation).candidate;
assert.equal(epochCard.createdAt,epoch,'Real epoch timestamps do not use the stat-value bound');
assert.equal(epochCard.evidence[0].at,epoch-10000,'The capture parser ISO timestamp is retained');
for(let index=0;index<CHARACTER_LIMITS.evidence+2;index++)epochModel.intake(epochObservation(`epoch-later-${index}`,epoch-9000+index));
epochModel.setStatSnapshot('base',{stats:{HP:100},at:epoch-5000});
assert.equal(epochModel.snapshot().statSnapshots.base.at,epoch-5000);
epochModel.removeCandidate(epochCard.id);
const epochRestart=createCharacterModel({storage:epochStorage,now:()=>epoch+1000});
assert.equal(epochRestart.snapshot().updatedAt,epoch);
assert.equal(epochRestart.snapshot().statSnapshots.base.at,epoch-5000,'Observed stat timestamps survive reload');
assert.equal(epochRestart.snapshot().removedInstances[0].at,epoch,'Stable-instance removal cutoff survives real-date persistence');
assert.equal(epochRestart.intake(oldestEpochObservation).ignored,true,'Old journal evidence stays removed beyond the retained evidence window at real dates');
assert.equal(epochRestart.intake(epochObservation('epoch-fresh',epoch+1)).deduplicated,false,'A new real-date capture after the removal remains available');
epochRestart.setStatSnapshot('equipped',{stats:{HP:110},at:8.64e15+1});
assert.equal(epochRestart.snapshot().statSnapshots.equipped.at,null,'Invalid date-range timestamps remain unknown');

model.setStatSnapshot('base',{stats:{HP:100,MP:null},confirmed:true,evidence:{text:'PRIVATE_BASE_CAPTURE'}});
model.setStatSnapshot('equipped',{stats:{HP:450,MP:300},confirmed:true});
const totals=model.totals();
assert.equal(totals.computed.HP.value,null);assert.equal(totals.current,null);assert.deepEqual(totals.derived,{},'Neither a baseline nor legacy equipped evidence produces current totals');
model.setStatSnapshot('current',{stats:{HP_MAXIMUM:450,MP_MAXIMUM:null},confirmed:true});assert.equal(model.totals().computed.HP_MAXIMUM.value,450);assert.equal(model.totals().computed.MP_MAXIMUM.value,null,'Unknown remains unknown');
model.clearCurrentStats();assert.equal(model.totals().current,null,'Current statistics can be cleared independently of legacy evidence');
assert.equal(model.setStatSnapshot('invented',{}).ok,false);

const catalog={name:'Catalog Blade',wikiTitle:'Catalog Blade',iconId:'42',slots:['PRIMARY'],stats:{HP:100,STR:5,DMG:10,RANGE:20}};
const scaled=model.intake({id:'catalog',item:{name:'Catalog Blade',tier:2,fraction:0,augmentStatus:'none'}},{wikiItem:catalog}).candidate;
assert.deepEqual(characterItemStats(scaled).stats,{HP:120,STR:7,DMG:12,RANGE:40,ACCURACY:5,SV_CORRUPTION:2},'HP plus STR qualifies the catalog preview for shared rank-based Void');
const observed=model.intake({id:'observed',item:{name:'Catalog Blade',tier:10,stats:{HP:999},statsComplete:true,augmentStatus:'included',augments:[{name:'Ruby',stats:{HP:50},statsComplete:true}]}},{wikiItem:catalog}).candidate;
assert.equal(characterItemStats(observed).stats.HP,999,'examine stats are not rescaled or augmented twice');
const excluded={...observed,observedStats:{HP:100},augmentStatus:'excluded'};
assert.equal(characterItemStats(excluded).stats.HP,150,'only explicitly excluded augment stats are added');
assert.equal(characterItemStats({...excluded,augmentStatus:'unknown'}).uncertainAll,true);

// Actual numbered sockets accept any known catalog identity independently of
// the ingredient's equipment kind. Displayed item totals remain immutable.
const socketStorage=memory(),socketModel=createCharacterModel({storage:socketStorage,now:()=>5000});
const [emptySocketRead]=parseScreenRead({text:'Item: Synthetic Socket Boots +2\nClass: ALL\nSlot: Feet\nTier 2\nHP 100\nSTR 10\n2 empty slots\nFocus Exaltation: Synthetic Intrinsic Effect',owner:'contribution',sessionId:'socket-session',capturedAt:new Date(1000).toISOString()});emptySocketRead.id='socket-original';
const socketOriginal=structuredClone(emptySocketRead),socketCard=socketModel.intake(emptySocketRead,{wikiItem:{name:'Synthetic Socket Boots',slots:['Feet'],stats:{HP:100,STR:10}}}).candidate;
assert.equal(socketCard.augmentSlots,2);assert.equal(socketCard.emptyAugmentSlots,2);assert.deepEqual(socketCard.augments,[]);assert.equal(socketCard.augmentStatus,'none');socketModel.updateCandidate(socketCard.id,{observedStatsComplete:true});
const weaponAugment=characterCatalogCard({name:'Synthetic Weapon Ingredient',wikiTitle:'Item:Synthetic Weapon Ingredient',slots:['Primary'],stats:{HP:20,STR:2}},{tier:3}),handAugment=characterCatalogCard({name:'Synthetic Hand Ingredient',slots:['Hands'],stats:{HP:10,STR:1}},{tier:2}),replacementAugment=characterCatalogCard({name:'Synthetic Charm Ingredient',slots:['Charm'],stats:{HP:40}},{tier:0});
assert.equal(characterSlotCompatibility(weaponAugment,'feet').compatible,false);assert.equal(socketModel.setAugment(socketCard.id,0,weaponAugment).ok,true,'A weapon is allowed inside the boots augment slot');
let socketEffective=socketModel.snapshot().candidates[0];assert.equal(socketEffective.augments[0].index,0);assert.equal(socketEffective.augments[0].wikiTitle,weaponAugment.wikiTitle);assert.equal(socketEffective.augments[0].tier,3);assert.deepEqual(socketEffective.augments[0].stats,{HP:26,STR:5,SV_CORRUPTION:3});assert.equal(Object.hasOwn(socketEffective.augments[0],'fraction'),false);assert.equal(characterItemStats(socketEffective).stats.HP,126);assert.equal(characterItemStats(socketEffective).stats.STR,15);
const afterSocketSelection=socketModel.mergeObservation(socketCard.id,{...emptySocketRead,id:'socket-layout-protected',capturedAt:new Date(1500).toISOString(),fields:emptySocketRead.fields.filter(field=>!['hp','str'].includes(field.key)).map(field=>field.key==='augmentSlotCount'?{...field,value:0}:field)}).candidate;assert.equal(afterSocketSelection.augmentSlots,2,'Manual socket placement protects its established capacity from a later metadata-only conflicting OCR proposal');assert.equal(afterSocketSelection.augments[0].wikiTitle,weaponAugment.wikiTitle);
socketModel.setAugment(socketCard.id,0,weaponAugment);assert.equal(characterItemStats(socketModel.snapshot().candidates[0]).stats.HP,126,'Selecting an ingredient again never adds it twice');socketModel.setAugment(socketCard.id,1,handAugment);assert.equal(characterItemStats(socketModel.snapshot().candidates[0]).stats.HP,138);
socketModel.setAugment(socketCard.id,0,replacementAugment);socketEffective=socketModel.snapshot().candidates[0];assert.equal(characterItemStats(socketEffective).stats.HP,152);assert.equal(characterItemStats(socketEffective).stats.STR,13);assert.deepEqual(socketEffective.observedStats,{HP:100,STR:10});assert.deepEqual(emptySocketRead,socketOriginal);assert.equal(socketEffective.rawStatBlock,socketCard.rawStatBlock);assert.deepEqual(socketEffective.evidence[0],socketCard.evidence[0]);
assert.equal(socketModel.setAugmentSlots(socketCard.id,1).ok,false,'Capacity edits never delete occupied physical augments');assert.equal(socketModel.setAugment(socketCard.id,2,weaponAugment).ok,false);assert.equal(socketModel.setAugment(socketCard.id,0,{name:'Typed unknown',wikiTitle:'Typed unknown',wikiMatch:'confirmed',stats:{HP:999}}).ok,false);
socketModel.removeAugment(socketCard.id,1);assert.equal(characterItemStats(socketModel.snapshot().candidates[0]).stats.HP,140);assert.equal(socketModel.setAugmentSlots(socketCard.id,1).ok,true);
socketModel.setTierPreview(socketCard.id,{tier:3});assert.equal(characterItemStats(socketModel.snapshot().candidates[0]).stats.HP,170,'A parent catalog preview adds current socket stats exactly once');socketModel.setObservedBasis(socketCard.id);assert.equal(characterItemStats(socketModel.snapshot().candidates[0]).stats.HP,140);
const socketRestart=createCharacterModel({storage:socketStorage});assert.equal(characterItemStats(socketRestart.snapshot().candidates[0]).stats.HP,140);assert.deepEqual(socketRestart.snapshot().candidates[0].augments,socketModel.snapshot().candidates[0].augments);socketRestart.assign(socketCard.id,'feet');const publicSocket=characterShareSummary(socketRestart.snapshot()).equipment.find(entry=>entry.slot==='feet').item;assert.equal(publicSocket.augmentSlots,1);assert.equal(publicSocket.augments[0].index,0);assert.equal(Object.hasOwn(publicSocket,'augmentBaseline'),false,'Public summary omits internal observed-contribution anchor');
socketRestart.removeAugment(socketCard.id,0);assert.equal(characterItemStats(socketRestart.snapshot().candidates[0]).stats.HP,100,'Removing the virtual ingredient returns to exact original displayed stats');assert.equal(socketRestart.setAugmentSlots(socketCard.id,0).ok,true);assert.equal(socketRestart.setAugment(socketCard.id,0,weaponAugment).ok,false);
const unknownSockets=socketModel.intake({item:{name:'Synthetic Unknown Sockets',observedStats:{HP:100},observedStatsComplete:true,augmentStatus:'unknown'}}).candidate;assert.equal(unknownSockets.augmentSlots,5);assert.equal(socketModel.setAugment(unknownSockets.id,0,weaponAugment).ok,true);assert.equal(socketModel.setAugmentSlots(unknownSockets.id,2).ok,true);assert.equal(socketModel.setAugmentSlots(unknownSockets.id,9).ok,false);socketModel.setAugment(unknownSockets.id,0,weaponAugment);assert.equal(characterItemStats(socketModel.snapshot().candidates.find(card=>card.id===unknownSockets.id)).stats.HP,null,'Unknown original socket inclusion cannot be blindly counted again');socketModel.removeAugment(unknownSockets.id,0);assert.equal(characterItemStats(socketModel.snapshot().candidates.find(card=>card.id===unknownSockets.id)).stats.HP,100);
const installedIngredient={...weaponAugment,index:0,stats:{HP:20,STR:2},statsComplete:true},includedSocket=socketModel.intake({item:{name:'Synthetic Already Socketed',observedStats:{HP:100,STR:10},observedStatsComplete:true,augmentStatus:'included',augmentSlots:2,emptyAugmentSlots:1,augments:[installedIngredient]}}).candidate;
socketModel.setAugment(includedSocket.id,0,replacementAugment);assert.equal(characterItemStats(socketModel.snapshot().candidates.find(card=>card.id===includedSocket.id)).stats.HP,120,'Replacing an included ingredient subtracts its old value before adding the replacement');assert.equal(characterItemStats(socketModel.snapshot().candidates.find(card=>card.id===includedSocket.id)).stats.STR,8);socketModel.removeAugment(includedSocket.id,0);assert.equal(characterItemStats(socketModel.snapshot().candidates.find(card=>card.id===includedSocket.id)).stats.HP,80);
const socketRecapture=socketModel.mergeObservation(socketCard.id,{...emptySocketRead,id:'socket-new-read',capturedAt:new Date(2000).toISOString(),fields:emptySocketRead.fields.map(field=>field.key==='augmentSlotCount'?{...field,value:0}:field)}).candidate;assert.equal(socketRecapture.augmentSlots,1,'Fresh OCR cannot overwrite deliberately edited socket capacity');assert.equal(socketRecapture.augments[0].wikiTitle,replacementAugment.wikiTitle);
const legacySocketStorage=memory();legacySocketStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[{id:'legacy-sockets',name:'Synthetic Legacy Sockets',rawStatBlock:'4 empty slots\nRune Exaltation: Synthetic Old Effect',observedStats:{HP:77},augmentStatus:'included',augments:[{name:'Legacy first +5',stats:{HP:1},statsComplete:true},{name:'Legacy second',stats:{STR:2}}]}]}));
const legacySocketModel=createCharacterModel({storage:legacySocketStorage}),legacySocket=legacySocketModel.snapshot().candidates[0];assert.equal(legacySocket.augmentSlots,4);assert.deepEqual(legacySocket.augments.map(augment=>augment.index),[0,1]);assert.deepEqual(legacySocket.augments.map(augment=>augment.name),['Legacy first +5','Legacy second']);assert.equal(characterItemStats(legacySocket).stats.HP,77,'Legacy included values are not counted twice');assert.equal(legacySocket.rawStatBlock,'4 empty slots\nRune Exaltation: Synthetic Old Effect');

// A new measured block may already contain the manually configured augment.
// Each retained number must keep the socket basis in which it was measured.
const rebaseStore=memory(),rebaseModel=createCharacterModel({storage:rebaseStore,now:()=>5000});
const rebaseCatalog={name:'Synthetic Rebase Boots',slots:['Feet'],stats:{HP:100,STR:10}},rebaseIngredient=characterCatalogCard({name:'Synthetic Rebase Blade',slots:['Primary'],stats:{HP:20,STR:2}},{tier:0});
const rebaseRead=(id,at,values={},socket={})=>({id,kind:'ocr',owner:'character',sessionId:'synthetic-rebase',capturedAt:new Date(at).toISOString(),subject:{kind:'item',name:rebaseCatalog.name},fields:Object.entries({name:rebaseCatalog.name,tier:0,slots:['Feet'],...values,...socket}).map(([key,value])=>({key,value}))});
const emptyRebase={augmentSlotCount:2,emptyAugmentSlots:2,augments:[]},matchedRebase={augmentSlotCount:2,emptyAugmentSlots:1,augments:[{index:0,name:rebaseIngredient.name}]};
const rebaseCard=rebaseModel.intake(rebaseRead('rebase-empty',1000,{hp:100,str:10},emptyRebase),{wikiItem:rebaseCatalog}).candidate;rebaseModel.setAugment(rebaseCard.id,0,rebaseIngredient);assert.equal(characterItemStats(rebaseModel.snapshot().candidates[0]).stats.HP,120);
const matchedRebaseCard=rebaseModel.mergeObservation(rebaseCard.id,rebaseRead('rebase-already-included',2000,{hp:120,str:12},matchedRebase)).candidate;
assert.deepEqual(matchedRebaseCard.observedStats,{HP:120,STR:12});assert.equal(characterItemStats(matchedRebaseCard).stats.HP,120,'Measured120 already containing the configured20 augment never becomes140');assert.equal(matchedRebaseCard.augmentBaseline.augments[0].stats.HP,20);
let rebaseRestart=createCharacterModel({storage:rebaseStore,now:()=>5000});assert.equal(characterItemStats(rebaseRestart.snapshot().candidates[0]).stats.HP,120,'The rebased measured socket context survives restart');
rebaseRestart.setTierPreview(rebaseCard.id,{tier:3});assert.equal(characterItemStats(rebaseRestart.snapshot().candidates[0]).stats.HP,150,'Catalog tier preview adds the selected augment once after rebase');rebaseRestart.setObservedBasis(rebaseCard.id);assert.equal(characterItemStats(rebaseRestart.snapshot().candidates[0]).stats.HP,120);
rebaseRestart.setAugment(rebaseCard.id,0,replacementAugment);assert.equal(characterItemStats(rebaseRestart.snapshot().candidates[0]).stats.HP,140,'A later replacement subtracts the newly measured old contribution');rebaseRestart.removeAugment(rebaseCard.id,0);assert.equal(characterItemStats(rebaseRestart.snapshot().candidates[0]).stats.HP,100);
const unknownRebaseModel=createCharacterModel({storage:null,now:()=>5000}),unknownRebase=unknownRebaseModel.intake(rebaseRead('uncertain-empty',1000,{hp:100},emptyRebase),{wikiItem:rebaseCatalog}).candidate;unknownRebaseModel.setAugment(unknownRebase.id,0,rebaseIngredient);
const stillEmptyProjection=unknownRebaseModel.mergeObservation(unknownRebase.id,rebaseRead('projection-still-empty',1500,{hp:102},emptyRebase)).candidate;assert.equal(characterItemStats(stillEmptyProjection).stats.HP,122,'A fresh102 reading matching the original empty layout retains the offline20 augment projection');
let uncertainRebase=unknownRebaseModel.mergeObservation(unknownRebase.id,rebaseRead('uncertain-socket',2000,{hp:140},{...matchedRebase,augments:[{index:0,name:'Synthetic Unrecognized Socket'}]})).candidate;assert.equal(uncertainRebase.observedStats.HP,140);assert.equal(uncertainRebase.augments[0].name,rebaseIngredient.name);assert.equal(characterItemStats(uncertainRebase).stats.HP,null,'An unknown actual socket cannot reuse the old empty-socket delta');
uncertainRebase=unknownRebaseModel.mergeObservation(unknownRebase.id,rebaseRead('uncertain-no-socket-evidence',2500,{hp:120})).candidate;assert.equal(characterItemStats(uncertainRebase).stats.HP,null,'Fresh values without a verified socket basis remain unknown');
uncertainRebase=unknownRebaseModel.mergeObservation(unknownRebase.id,rebaseRead('uncertain-now-matched',3000,{hp:120},matchedRebase)).candidate;assert.equal(characterItemStats(uncertainRebase).stats.HP,120,'A later verified measured layout can recover the exact total');
const mixedRebaseModel=createCharacterModel({storage:null,now:()=>5000}),mixedRebase=mixedRebaseModel.intake(rebaseRead('mixed-empty',1000,{hp:100,str:10},emptyRebase),{wikiItem:rebaseCatalog}).candidate;mixedRebaseModel.setAugment(mixedRebase.id,0,rebaseIngredient);
let mixed=mixedRebaseModel.mergeObservation(mixedRebase.id,rebaseRead('mixed-hp-only',2000,{hp:120},matchedRebase)).candidate;assert.equal(characterItemStats(mixed).stats.HP,120);assert.equal(characterItemStats(mixed).stats.STR,12,'A not-reread STR10 retains its earlier empty-socket basis');
mixed=mixedRebaseModel.mergeObservation(mixedRebase.id,rebaseRead('mixed-str-only',3000,{str:12},matchedRebase)).candidate;assert.equal(characterItemStats(mixed).stats.HP,120);assert.equal(characterItemStats(mixed).stats.STR,12,'Each newly measured field independently adopts the verified current basis');
const protectedRebaseStore=memory(),protectedRebaseModel=createCharacterModel({storage:protectedRebaseStore,now:()=>5000}),protectedRebase=protectedRebaseModel.intake(rebaseRead('protected-empty',1000,{hp:100,str:10},emptyRebase),{wikiItem:rebaseCatalog}).candidate;protectedRebaseModel.setAugment(protectedRebase.id,0,rebaseIngredient);protectedRebaseModel.updateCandidate(protectedRebase.id,{observedStats:{HP:110,STR:10}});
const protectedFresh=protectedRebaseModel.mergeObservation(protectedRebase.id,rebaseRead('protected-matched',2000,{hp:120,str:12,mana:5},matchedRebase)).candidate;assert.equal(protectedFresh.observedStats.HP,110,'A fresh included reading cannot overwrite a manual HP correction');assert.equal(characterItemStats(protectedFresh).stats.HP,130,'The protected manual correction retains its original empty-socket inclusion basis');assert.equal(characterItemStats(protectedFresh).stats.MP,5,'A newly observed unedited field uses the new measured basis');assert.equal(protectedFresh.augmentBaseline.overrides.HP,0);assert.equal(characterItemStats(createCharacterModel({storage:protectedRebaseStore}).snapshot().candidates[0]).stats.HP,130,'Mixed manual/measured bases survive restart without double counting');
assert.equal(characterItemStats({...scaled,tier:null}).stats.HP,null,'unknown tier cannot silently become base/tier zero');
const incomplete=model.intake(item('Incomplete',{slots:['HEAD'],stats:{HP:5},statsComplete:false,augmentStatus:'unknown'})).candidate;
model.assign(incomplete.id,'head');
assert.deepEqual(model.totals().derived,{});assert.equal(model.totals().computed.HP.value,null,'Item and augment values never supply missing character totals');

const snapshot=model.snapshot();snapshot.candidates[0].name='mutated external copy';
assert.notEqual(model.snapshot().candidates[0].name,snapshot.candidates[0].name);
const restored=createCharacterModel({storage,now:()=>12345});assert.deepEqual(restored.snapshot(),model.snapshot());
const summary=characterShareSummary(model.snapshot()),serialized=JSON.stringify(summary);
assert(!serialized.includes('PRIVATE_SYNTHETIC_EVIDENCE'));assert(!serialized.includes('PRIVATE_BASE_CAPTURE'));
assert(!serialized.includes('synthetic-session'));assert(!serialized.includes('Catalog Blade'),'unassigned inventory stays private');
assert.equal(summary.equipment.length,24);
assert.equal(characterShareLayout(model.snapshot()).width,1800);
const tierSummary=characterShareSummary({...model.snapshot(),candidates:model.snapshot().candidates.map(card=>({...card,name:card.name+' +0 +0'}))});
assert(tierSummary.equipment.filter(entry=>entry.item).every(entry=>!entry.item.name.includes('+0')),'Share summary carries the base name and independent tier exactly once');
assert.deepEqual(characterShareLayout(model.snapshot()),characterShareLayout(model.snapshot()),'same inputs have deterministic geometry');
assert(characterShareLayout(model.snapshot()).height<=8192);

const boundedStorage=memory(),bounded=createCharacterModel({storage:boundedStorage,now:()=>1});
const protectedCard=bounded.intake(item('Keep equipped')).candidate;bounded.assign(protectedCard.id,'finger1');
let rejectedCards=0;for(let index=0;index<CHARACTER_LIMITS.candidates+10;index++)if(!bounded.intake(item(`Card ${index}`)).ok)rejectedCards++;
assert.equal(bounded.snapshot().candidates.length,CHARACTER_LIMITS.candidates);
assert.equal(bounded.snapshot().equipment.finger1,protectedCard.id);
assert(bounded.snapshot().candidates.some(candidate=>candidate.id===protectedCard.id));
assert(bounded.snapshot().candidates.some(candidate=>candidate.name==='Card 0'),'Reaching capacity never evicts an existing loose/manual card');assert.equal(rejectedCards,11);
const atCapacity=bounded.snapshot();assert.equal(bounded.duplicateCandidate(protectedCard.id).ok,false);assert.deepEqual(bounded.snapshot(),atCapacity,'Rejected copies do not mutate inventory, assignments or sequence');
assert(boundedStorage.getItem(CHARACTER_STORAGE_KEY).length<=CHARACTER_LIMITS.storageBytes);
const protectedStorage=memory(),protectedOnly=createCharacterModel({storage:protectedStorage,now:()=>1});
const largeStats=Object.fromEntries(Array.from({length:48},(_,index)=>[`STAT_${String(index).padStart(27,'0')}`,1000000000]));
for(const slot of CHARACTER_SLOTS){const longName=`${slot.id} `+'N'.repeat(220),card=protectedOnly.intake(item(longName,{slots:[slot.kind]})).candidate;protectedOnly.assign(card.id,slot.id);
    protectedOnly.updateCandidate(card.id,{icon:'data:image/png;base64,'+'A'.repeat(23970),notes:'X'.repeat(600),baseStats:largeStats,observedStats:largeStats,augments:Array.from({length:8},()=>({name:'A'.repeat(240),stats:largeStats,statsComplete:true}))});}
assert.equal(Object.keys(protectedOnly.snapshot().equipment).length,24);
assert(protectedStorage.getItem(CHARACTER_STORAGE_KEY).length<=CHARACTER_LIMITS.storageBytes,'Protected equipment cannot defeat the serialized state bound');
const denseStorage=memory(),denseWarnings=[],denseAugments=count=>Array.from({length:count},()=>({name:'Synthetic dense augment',stats:largeStats,statsComplete:true}));
const denseTemplate=createCharacterModel({storage:null,now:()=>1}).intake(item('Dense template',{observedStats:largeStats,baseStats:largeStats,rawStatBlock:'x'.repeat(8192),augments:denseAugments(4)})).candidate;
const denseCount=Math.floor((CHARACTER_LIMITS.storageBytes-2000)/(JSON.stringify(denseTemplate).length+20));
denseStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,sequence:denseCount,candidates:Array.from({length:denseCount},(_,index)=>({...denseTemplate,id:'dense-existing-'+index}))}));
const dense=createCharacterModel({storage:denseStorage,now:()=>1,onWarning:message=>denseWarnings.push(message)});
let denseRejected=false;for(let index=0;index<3;index++){
    const before=dense.snapshot(),diskBefore=denseStorage.getItem(CHARACTER_STORAGE_KEY),outcome=dense.intake(item(`Dense synthetic ${index}`,{observedStats:largeStats,baseStats:largeStats,rawStatBlock:'x'.repeat(8192),augments:denseAugments(4)}));
    if(!outcome.ok){assert.deepEqual(dense.snapshot(),before,'An oversized new addition rolls back only that addition');assert.equal(denseStorage.getItem(CHARACTER_STORAGE_KEY),diskBefore);assert.match(outcome.error,/storage/);denseRejected=true;break;}
}
assert(denseRejected&&dense.snapshot().candidates.length<CHARACTER_LIMITS.candidates,'Serialized byte capacity is independently enforced before card count');
const denseIds=dense.snapshot().candidates.map(card=>card.id);let denseEditFailed=false;
for(const id of denseIds){const diskBefore=denseStorage.getItem(CHARACTER_STORAGE_KEY),outcome=dense.updateCandidate(id,{augments:denseAugments(8)});if(!outcome.saved){assert.equal(denseStorage.getItem(CHARACTER_STORAGE_KEY),diskBefore,'Oversized edits preserve the last complete on-disk inventory');assert.deepEqual(dense.snapshot().candidates.map(card=>card.id),denseIds,'In-memory review retains every card when an edit cannot persist');denseEditFailed=true;break;}}
assert(denseEditFailed);assert(denseWarnings.length>0,'An unsavable oversized state is visible instead of silently deleting cards');
const warnings=[],failed=createCharacterModel({storage:{getItem(){throw Error('synthetic read failure');},setItem(){throw Error('synthetic full disk');}},onWarning:value=>warnings.push(value)});
assert.equal(failed.intake(item()).saved,false);failed.setMetadata({name:'Still usable'});assert.equal(warnings.length,2);
assert.equal(failed.snapshot().metadata.name,'Still usable');
const hostile=memory();hostile.setItem(CHARACTER_STORAGE_KEY,JSON.stringify({schemaVersion:1,candidates:[{id:'dupe',name:'First'},{id:'dupe',name:'Second'}],equipment:{head:'dupe',face:'dupe',injected:'dupe'}}));
assert.deepEqual(createCharacterModel({storage:hostile}).snapshot().equipment,{},'Unknown legacy equipment is not treated as known gear');
assert.deepEqual(createCharacterModel({storage:hostile}).snapshot().pendingEquipment,{head:'dupe'},'Legacy placement references remain bounded and recoverable until exact catalog reconciliation');

export function createCharacterDemo() {
    const demo=createCharacterModel({storage:null,now:()=>Date.UTC(2026,9,22,12)});
    demo.setMetadata({name:'Synthetic Wayfarer',server:'Fixture server',level:60,race:'Human',classes:['MNK','SHM'],sessionName:'Synthetic capture preview · no player records'});
    demo.setStatSnapshot('base',{stats:{AC:180,HP:1200,MP:600,STR:95,STA:90,AGI:100,DEX:105,WIS:90,INT:80,CHA:75,SV_MAGIC:25,SV_FIRE:20,SV_COLD:20,SV_POISON:15,SV_DISEASE:15},confirmed:true});
    demo.setStatSnapshot('equipped',{stats:{AC:540,HP:2500,MP:940,END:900,ATK:780,STR:170,STA:160,AGI:160,DEX:175,WIS:135,INT:110,CHA:95,SV_MAGIC:90,SV_FIRE:85,SV_COLD:70,SV_POISON:60,SV_DISEASE:65,HASTE:30},confirmed:true});
    demo.setStatSnapshot('current',{stats:{AC:540,HP:2500,MP:940,END:900,ATK:780,STR:170,STA:160,AGI:160,DEX:175,WIS:135,INT:110,CHA:95,SV_MAGIC:90,SV_FIRE:85,SV_COLD:70,SV_POISON:60,SV_DISEASE:65,HASTE:30},confirmed:true});
    const icon='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAATklEQVR4nGNgGAWjgObg6saw//gwTQwl2zJcGjkEpLFikiwixlBi5LBaQo5riVFHtAWkBN3gtIDiIKJ5JNMlmRJj0YDkarIMHQWjgCQAAOw009RU8GzvAAAAAElFTkSuQmCC';
    for(const [index,slot] of CHARACTER_SLOTS.entries()) {
        if(index===22) continue;
        const candidate=demo.intake(item(`Synthetic ${slot.label} piece`,{slots:[slot.kind],tier:index%5,fraction:0,stats:{AC:12,HP:30,STR:2,STA:2,DEX:1,SV_MAGIC:4},statsComplete:index!==3,augmentStatus:index===3 ? 'unknown' : 'none',icon,iconId:`synthetic-${index}`,wikiTitle:`Synthetic ${slot.label} piece`,wikiMatch:'confirmed',level:45})).candidate;
        demo.assign(candidate.id,slot.id);
    }
    return demo.snapshot();
}

// Optional real Chromium canvas acceptance uses a disposable profile and a
// hidden fixture window, never the installed app or an actual game directory.
if(process.argv.includes('--render-demo')) {
    const {spawn}=await import('node:child_process'),{createRequire}=await import('node:module');
    const {mkdtemp,mkdir,writeFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join,resolve}=await import('node:path');
    const root=resolve(new URL('../',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'));
    const temporary=await mkdtemp(join(tmpdir(),'eoz-character-share-'));
    const outputIndex=process.argv.indexOf('--output'),output=outputIndex<0 ? join(temporary,'screenshots') : resolve(process.argv[outputIndex+1]);
    await mkdir(output,{recursive:true});
    const fixture=async({root,output,snapshot,modernSnapshot,progressSnapshot,guidedSnapshot,profile})=>{
        const {app,BrowserWindow}=require('electron'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
        app.setPath('userData',profile);await app.whenReady();
        const server=http.createServer(async(req,res)=>{try {const requested=new URL(req.url,'http://fixture').pathname;
            if(requested==='/') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Synthetic character renderer</title>');return;}
            if(!/^\/app\/[a-z.-]+\.(?:js|json)$/.test(requested)) {res.writeHead(404);res.end();return;}
            res.setHeader('Content-Type','text/javascript');res.end(await fs.readFile(path.join(root,requested)));}catch {res.writeHead(404);res.end();}});
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
        const window=new BrowserWindow({show:false,webPreferences:{offscreen:true,contextIsolation:true,nodeIntegration:false,sandbox:true}});
        window.webContents.session.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!details.url.startsWith(origin+'/')}));
        try {
            await window.loadURL(origin);
            for(const appearance of [{fontFamily:'theme',fontSize:10},{fontFamily:'verdana',fontSize:20}]) {
                const result=await window.webContents.executeJavaScript(`(async()=>{const {renderCharacterShare}=await import('/app/character-share.js');const snapshot=${JSON.stringify(snapshot)};const options=${JSON.stringify({appearance})};const first=await renderCharacterShare(snapshot,options);const second=await renderCharacterShare(snapshot,options);return {dataUrl:first.dataUrl,deterministic:first.dataUrl===second.dataUrl,width:first.width,height:first.height,size:first.blob.size,summary:first.summary};})()`);
                assert(result.deterministic,'Repeated rendering yields identical PNG bytes in this runtime');
                assert.equal(result.width,1800);assert(result.height<=8192&&result.size<12000000);
                const name=`character-${appearance.fontFamily}-${appearance.fontSize}`;
                await fs.writeFile(path.join(output,`${name}.png`),Buffer.from(result.dataUrl.split(',')[1],'base64'));
                await fs.writeFile(path.join(output,`${name}.json`),JSON.stringify({...result,dataUrl:undefined},null,2));
                console.log(`Rendered ${name}: ${result.width}x${result.height}, ${result.size} bytes, deterministic PNG`);
            }
            const modern=await window.webContents.executeJavaScript(`(async()=>{const {renderCharacterShare}=await import('/app/character-share.js');const draw=CanvasRenderingContext2D.prototype.fillText,text=[];CanvasRenderingContext2D.prototype.fillText=function(value,...args){text.push(String(value));return draw.call(this,value,...args);};try{const result=await renderCharacterShare(${JSON.stringify(modernSnapshot)}),firstText=text.splice(0);await renderCharacterShare(${JSON.stringify(progressSnapshot)});return {dataUrl:result.dataUrl,text:firstText,legacyProgressText:text,width:result.width,height:result.height,size:result.blob.size,summary:result.summary};}finally{CanvasRenderingContext2D.prototype.fillText=draw;}})()`);
            for(const value of ['Character vitals','Stats and resists','HP','Mana','Endurance','Void resist'])assert(modern.text.includes(value),`Compact share visibly draws ${value}`);
            for(const [label,key,value]of [['HP','HP_MAXIMUM',333],['Mana','MP_MAXIMUM',144],['Endurance','END_MAXIMUM',255]]){const record=modern.summary.stats.computed[key];assert.equal(record.value,value,'The fixture has its independent observed maximum-resource total');assert.equal(modern.text[modern.text.indexOf(label)+1],String(value),'The drawn total is the reviewed observed value');}
            assert.equal(modern.summary.equipment.length,24);assert(modern.summary.equipment.every(entry=>modern.text.includes(entry.label)),'All24 equipment slots are represented');assert(modern.height<=2048,'Synthetic compact inspect fits its fixed readable layout');
            for(const text of [modern.text,modern.legacyProgressText])assert.deepEqual(text.filter(value=>/CURRENT|MAXIMUM|No Equipment|^Gear(?:\s|$)|partial|incomplete|augment.*unknown|augment presence|fractional|progress\s*\?|Power source/i.test(value)),[],'The image has one maximum-resource totals view without calculation inputs, retired slot, progress or review notices');
            for(const itemStat of ['HP 23','DMG 9','Damage bonus 4','DELAY 24','Attack 77','Attack speed % 12'])assert(!modern.text.includes(itemStat),'Compact item icons do not repeat complete stat blocks');
            await fs.writeFile(path.join(output,'character-modern-interop.png'),Buffer.from(modern.dataUrl.split(',')[1],'base64'));
            console.log(`Rendered modern interoperability: ${modern.width}x${modern.height}, ${modern.size} bytes, maximum-resource totals and24 equipment icons`);
            const guided=await window.webContents.executeJavaScript(`(async()=>{const {renderCharacterShare}=await import('/app/character-share.js');const draw=CanvasRenderingContext2D.prototype.fillText,text=[];CanvasRenderingContext2D.prototype.fillText=function(value,...args){text.push(String(value));return draw.call(this,value,...args);};try{const result=await renderCharacterShare(${JSON.stringify(guidedSnapshot)},{appearance:{fontFamily:'verdana',fontSize:20}});return {dataUrl:result.dataUrl,text,width:result.width,height:result.height,size:result.blob.size,summary:result.summary};}finally{CanvasRenderingContext2D.prototype.fillText=draw;}})()`);
            for(const value of ['0 AAs','Mitigation AC','AC softcap','Evasion AC','Offense','Accuracy','Captured equipped statistics'])assert.ok(guided.text.some(text=>text.includes(value)),`Guided share visibly draws ${value}`);
            assert(guided.text.includes('235'),'Maximum HP comes from the equipped observation alone');
            assert.equal(guided.text[guided.text.indexOf('HP')+1],'235');assert.equal(guided.text[guided.text.indexOf('Mana')+1],'110');assert.equal(guided.text[guided.text.indexOf('Endurance')+1],'180');assert.equal(guided.summary.equipment.length,24);
            assert(!guided.text.some(value=>/CURRENT|MAXIMUM|No Equipment|^Gear(?:\s|$)|partial|incomplete|augment.*unknown|augment presence|progress/i.test(value)),'Guided PNG keeps inputs and review warnings out of the one totals block');
            assert.equal(guided.summary.stats.computed.AC_MITIGATION.value,82);assert.equal(guided.summary.stats.computed.AC_MITIGATION.baseValue,undefined);
            assert.equal(guided.summary.stats.equipped,undefined,'Legacy equipped evidence stays private');
            assert(!guided.text.includes('999'),'Legacy equipped capture does not replace the guided estimate in the PNG');
            assert.equal(guided.text.some(text=>text.includes('Unknown effect: synthetic only')),false,'Private raw pane text is not rendered');
            await fs.writeFile(path.join(output,'character-guided-estimate.png'),Buffer.from(guided.dataUrl.split(',')[1],'base64'));
            console.log(`Rendered guided estimates: ${guided.width}x${guided.height}, ${guided.size} bytes; components and unknown formulas stay separate`);
        } finally {window.destroy();server.close();app.quit();}
    };
    try {
        await writeFile(join(temporary,'main.cjs'),`(${fixture.toString()})(${JSON.stringify({root,output,snapshot:createCharacterDemo(),modernSnapshot:modernRestored.snapshot(),progressSnapshot:progressRestored.snapshot(),guidedSnapshot:guidedRestored.snapshot(),profile:join(temporary,'profile')})}).catch(error=>{console.error(error);require('electron').app.exit(1);});`);
        const electron=createRequire(import.meta.url)('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
        const status=await new Promise((resolve,reject)=>{const child=spawn(electron,[join(temporary,'main.cjs')],{env,stdio:'inherit',windowsHide:true});child.on('error',reject);child.on('exit',resolve);});
        assert.equal(status,0,'Real canvas fixture succeeds');
    } finally {if(outputIndex>=0) {assert(temporary.startsWith(resolve(tmpdir())+'\\') || temporary.startsWith(resolve(tmpdir())+'/'));await rm(temporary,{recursive:true,force:true});}}
}
console.log('Character model passed: physical copies/variants, slot operations, separate observations, partial sums, scaling/augments, bounded persistence and private share summary.');

await import('./character-item-card.mjs');
