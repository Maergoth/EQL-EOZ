import assert from 'node:assert/strict';
import './inventory-parent-classification.mjs';
import './character-storage-capacity.mjs';
import {parseInventoryExport} from '../app/inventory-export.js';
import {createCharacterModel,characterEquipmentEligibility,characterItemStats,characterSlotCompatibility,CHARACTER_STORAGE_KEY,CHARACTER_SLOTS} from '../app/character-model.js';
import {resolveInventoryCatalog,characterCatalogCard} from '../app/character-catalog.js';
import {characterItemStatBodyMarkup} from '../app/character-inventory-view.js';
import {mergeImportedInventoryRow} from '../app/inventory-import-record.js';

const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};};
const labels=['Any Slot','Ear','Head','Face','Ear','Neck','Shoulders','Arms','Back','Wrist','Wrist','Range','Hands','Primary','Secondary','Fingers','Fingers','Chest','Legs','Feet','Waist','Ammo','Any Slot'];
function fixture({headSockets=[],head='Synthetic Export Cap +3',headId=101,primary,primarySockets=[],extra=[]}={}){
    const worn=labels.map((location,index)=>{
        let name='Empty',id=0;if(index===2){name=head;id=headId;}if(index===1||index===4){name='Synthetic Equal Ear +4';id=202;}
        if(index===13&&primary){name=primary;id=301;}
        const lines=[[location,name,id,id?1:0,11].join('\t')];
        if(index===13)lines.push(...primarySockets);
        if(index===2)lines.push(...headSockets);
        if(index===1)lines.push('Ear-Slot2\tSynthetic Edge (Exaltation) +2\t702\t1\t0','Ear-Slot7\tEmpty\t0\t0\t0','Ear-Slot10\tSynthetic Spark (Exaltation)\t703\t1\t0');
        if(index===4)lines.push('Ear-Slot1\tSynthetic Other (Exaltation)\t704\t1\t0');return lines.join('\n');
    });
    return parseInventoryExport(['Location\tName\tID\tCount\tSlots',...worn,'General 1\tSynthetic Stored Cap +3\t101\t1\t0','General 2\tSynthetic Equal Ear +4\t202\t1\t0','Bank1\tSynthetic Stored Cap +3\t101\t1\t0','Held\tSynthetic Held Edge\t305\t1\t0',...extra,'','KeyRing\tName\tID','Equipment\tSynthetic Ring Stored +2\t880','Equipment\tSynthetic Ring Stored +2\t880'].join('\n'));
}
const storage=memory();let clock=1000;const model=createCharacterModel({storage,now:()=>clock});
const catalog={name:'Synthetic Export Cap',wikiTitle:'Synthetic Export Cap',slots:['HEAD'],iconId:'42',stats:{HP:700}};
const manual=model.intake({name:'Synthetic Preserved Manual',slots:['WAIST'],tier:1,stats:{HP:11}},{wikiItem:{name:'Synthetic Preserved Manual',slots:['WAIST']}}).candidate;
assert(model.assign(manual.id,'waist').ok);model.setStatSnapshot('base',{stats:{HP:900},confirmed:true});model.setStatSnapshot('equipped',{stats:{HP:1900},confirmed:true});
const parsed=fixture(),immutable=structuredClone(parsed),file={name:'C:\\private\\Synthetic_Realm-inventory.txt',bytes:5000,modifiedAt:900,sha256:'a'.repeat(64)};
const presentNames=new Set(['Synthetic Equal Ear','Synthetic Stored Cap','Synthetic Edge (Exaltation)','Synthetic Other (Exaltation)']);
const resolveItem=entry=>entry.baseName===catalog.name?{item:catalog}:presentNames.has(entry.baseName)?{item:{name:entry.baseName,wikiTitle:entry.baseName}}:null;
for(const [slot,expected] of [[10,false],[11,true]]){
    const test=createCharacterModel({storage:memory()});
    const parsedTop=fixture({head:'Synthetic Export Cap +11',headSockets:['Head-Slot'+slot+'\tSynthetic Edge (Exaltation)\t702\t1\t0']});
    assert(test.applyInventoryExport(parsedTop,{resolveItem,file}).ok);
    const state=test.snapshot(),top=state.candidates.find(card=>card.id===state.equipment.head);
    assert.equal(top.tier,11);assert.equal(top.amplified,expected,'Slot '+slot+' on an imported +11');
}
{
    const host={name:'Synthetic Sword',slots:['PRIMARY'],stats:{DMG:15,DELAY:40,SV_DISEASE:25}};
    const donor={name:'Synthetic Knife',slots:['PRIMARY'],stats:{DMG:12,DELAY:21,STR:8,WIS:8,HP:50}};
    const hammer={name:'Synthetic Hammer',slots:['PRIMARY'],stats:{DMG:4,DELAY:60}};
    const primarySockets=['Primary-Slot10\tSynthetic Hammer (Exaltation)\t310\t1\t0','Primary-Slot11\tSynthetic Knife (Exaltation) +3\t311\t1\t0'];
    const pack={items:[host,hammer,donor]},weapon=fixture({primary:host.name+' +11',primarySockets});
    const resolver=source=>row=>resolveInventoryCatalog(source,row.baseName,{socket:row.group==='augment'});
    const test=createCharacterModel({storage:memory()});
    assert(test.applyInventoryExport(weapon,{resolveItem:resolver(pack),file}).ok);
    const state=test.snapshot(),card=state.candidates.find(card=>card.id===state.equipment.primary);
    const entry={...weapon.equipment.find(row=>row.slot==='primary'),group:'equipment'};
    const native=(items=pack.items,options={})=>mergeImportedInventoryRow({entry,id:card.id,now:card.createdAt,resolveItem:resolver({items}),...options}).card;
    assert.deepEqual(native(),card,'Native and legacy sparse socket imports agree');
    const read=characterItemStats(card);
    assert.deepEqual(read.stats,{DMG:36,DELAY:40,ACCURACY:27.5,SV_DISEASE:52,SV_CORRUPTION:2,HP:10,STR:1,WIS:1});
    assert.match(characterItemStatBodyMarkup(card),/Estimated with the equipped Amplification/);
    assert.match(characterItemStatBodyMarkup(card),/\+1 heroic STR, \+1 heroic WIS/);
    assert.equal(characterItemStats({...card,amplified:false,amplificationSlot:undefined}).stats.DMG,36,'Old native exports retain their physical slot');
    assert.equal(characterItemStats({...card,tier:10}).stats.DMG,30);
    assert.equal(characterItemStats({...card,statBasis:'catalog-tier-preview',amplified:false}).stats.DMG,31);
    const enchanted={...host,wikiTitle:'Synthetic_Sword',stats:{DMG:15,DELAY:40,AC:15,MP:25,END:30,BACKSTAB_DMG:15}};
    const twin={...donor,stats:{...enchanted.stats}},twins=[enchanted,hammer,twin];
    const ownEntry=structuredClone(entry);
    Object.assign(ownEntry.augments[1],{name:host.name+' (Exaltation) +3',baseName:host.name+' (Exaltation)'});
    const own=native(twins,{entry:ownEntry});
    assert.deepEqual(characterItemStats(own).stats,{DMG:34,DELAY:40,AC:34,MP:57,END:69,BACKSTAB_DMG:26,ACCURACY:27.5,SV_CORRUPTION:13},'An exact self donor keeps the weapon’s own amplification bonuses');
    assert.deepEqual(characterItemStats(native(twins)).stats,{DMG:34,DELAY:40,AC:31,MP:52,END:63,BACKSTAB_DMG:23,ACCURACY:27.5,SV_CORRUPTION:13},'An identical stat block on a different article remains a swap');
    assert.equal(characterItemStats(native([...twins,{...enchanted,name:host.name+' (final)',wikiTitle:host.name+' (final)'}],{entry:ownEntry})).uncertainAll,true,'A shared ambiguous export name cannot prove self amplification');
    const procOnly=native(pack.items,{entry:{...entry,augmentSlots:1,augments:entry.augments.slice(0,1)}});
    assert.equal(characterItemStats(procOnly).stats.DMG,31,'Proc slot is never an Amplification donor');
    const bare={...entry};delete bare.augmentSlots;delete bare.augments;
    assert.equal(characterItemStats(native(pack.items,{entry:bare,previousCard:card})).stats.DMG,31,'Stale socket history cannot enable Amplification');
    for(const unknown of [
        native([host,hammer]),native([host,hammer,{...donor,stats:{DMG:12}}]),native([host,hammer,{...donor,slots:['AMMO']}]),
        native([host,hammer,{...donor,slots:['RANGE']}]),native([host,hammer,{...donor,slots:[]}]),
        native([...pack.items,{...donor,name:donor.name+' (final)',stats:{DMG:5,DELAY:28}}]),
        native([...pack.items,{...host,name:host.name+' (final)',stats:{DMG:6,DELAY:28}}]),
        {...card,augments:card.augments.map(a=>({...a,catalogIdentity:{...a.catalogIdentity,match:'fuzzy'}}))}
    ]){
        const result=characterItemStats(unknown);
        assert.equal(result.stats.DMG,31,'An unresolved weapon swap cannot fall back to self-amplification');
        assert.equal(result.uncertainAll,true);assert.match(characterItemStatBodyMarkup(unknown),/Showing unamplified values/);
    }
    const ranged=characterCatalogCard({...donor,slots:['RANGE']});
    const conflict=native([host,hammer,{...donor,slots:['RANGE']}]);
    assert(!characterSlotCompatibility(conflict,'primary').compatible,'A contradictory import cannot justify a new placement');
    assert.deepEqual(characterItemStats({...conflict,observedStats:{DMG:42}}).stats,{DMG:42});
    const beforeSlots=test.snapshot();
    assert.equal(test.setAugment(card.id,1,ranged).ok,false);
    assert.deepEqual(test.snapshot(),beforeSlots,'An invalid swap must leave the existing donor and item intact');
    const mixed={...card,slots:['PRIMARY','RANGE'],details:[{label:'Slot',value:'PRIMARY RANGE'}]};
    assert(characterSlotCompatibility(mixed,'primary').compatible);
    assert(!characterSlotCompatibility(mixed,'range').compatible,'Equipped Primary donor removes Range');
    assert(characterSlotCompatibility({...mixed,augments:[],amplified:false},'range').compatible);
    assert.equal(characterItemStats(native([host,hammer,{...donor,slots:['RANGE','PRIMARY']}])).stats.DMG,36);
    const observedStats={DMG:42,HP:17};
    const reimport=native(pack.items,{previousCard:{...card,observedStats}});
    assert.deepEqual(characterItemStats(reimport).stats,observedStats,'Captured values survive a new socket import');
    assert.equal(characterItemStats({...reimport,statBasis:'catalog-tier-preview'}).stats.DMG,36);
    const newPack={items:[...pack.items,{...donor,name:donor.name+' (final)',stats:{DMG:5,DELAY:28}}]};
    test.reconcileCatalog((item,options={})=>({status:'exact',...resolveInventoryCatalog(newPack,item.name,options)}));
    assert.equal(characterItemStats(test.snapshot().candidates.find(row=>row.id===card.id)).stats.DMG,31,'Catalog refresh recognizes newly ambiguous weapon names');
    assert.equal(characterItemStats(test.setAugment(card.id,1,characterCatalogCard(hammer)).candidate).stats.DMG,32,'Replacing the donor uses its ratio once');
    assert.equal(characterItemStats(test.removeAugment(card.id,1).candidate).stats.DMG,31);
    assert.equal(characterItemStats(test.setAugment(card.id,1,characterCatalogCard(donor)).candidate).stats.DMG,36,'Removing and replacing retains the physical slot');
    assert.equal(test.totals().current,null,'Preview never supplies equipped totals');
}
let imported=model.applyInventoryExport(parsed,{resolveItem,file});
assert(imported.ok);assert(imported.saved);assert.equal(imported.equippedCount,3);assert.equal(imported.importedCount,6);assert.equal(imported.keyringCount,2);assert.equal(imported.rejectedCount,4);assert.deepEqual(parsed,immutable,'Import never mutates the parser result');
let snapshot=model.snapshot(),head=snapshot.candidates.find(card=>card.id===snapshot.equipment.head),earA=snapshot.candidates.find(card=>card.id===snapshot.equipment.ear1),earB=snapshot.candidates.find(card=>card.id===snapshot.equipment.ear2);
assert.equal(snapshot.equipment.waist,undefined);assert(snapshot.candidates.some(card=>card.id===manual.id),'Import preserves existing manual/legacy physical cards');
assert.equal(head.catalogIdentity.name,catalog.name);assert.equal(head.tier,3);assert.deepEqual(head.observedStats,{});assert.equal(head.inventoryOrigin.location,'Head');assert.equal(head.inventoryOrigin.itemId,101);
assert.notEqual(earA.id,earB.id,'Identical paired export items remain separate physical copies');
assert.equal(characterEquipmentEligibility(earA).known,true);assert.equal(characterEquipmentEligibility(earA).canEquip,true,'Exact known presence needs no invented rich item statistics');assert.deepEqual(earA.baseStats,{});
assert.deepEqual(earA.augments.map(augment=>[augment.index,augment.sourceSlot,augment.name,augment.tier]),[[0,2,'Synthetic Edge (Exaltation)',2]]);
assert.equal(earA.augmentSlots,3);assert.equal(earA.emptyAugmentSlots,2,'A missing wiki augment leaves its socket empty');assert.equal(earB.augmentSlots,1);assert.equal(earB.augments[0].name,'Synthetic Other (Exaltation)');
assert(earA.augments.every(augment=>Object.keys(augment.stats).length===0),'Exported socket names never invent numeric augment values');
assert(!snapshot.candidates.some(card=>card.name.includes('(Exaltation)')),'Attached augments do not create duplicate loose cards');
assert.equal(snapshot.candidates.filter(card=>card.name==='Synthetic Stored Cap').length,2,'Bank and General copies stay distinct');
assert.equal(snapshot.inventoryExport.keyring.length,2);assert(snapshot.inventoryExport.keyring.every(entry=>entry.slot===null));assert(!snapshot.candidates.some(card=>card.name==='Synthetic Ring Stored'),'Keyring stays separate from cards');
assert(!snapshot.candidates.some(card=>card.name==='Synthetic Held Edge'),'Unmatched loose export entries never create cards');
assert(snapshot.inventoryExport.rejectedItems.some(entry=>entry.name==='Synthetic Held Edge'&&entry.location==='Held'&&entry.reason==='wiki-item-missing'));assert(snapshot.inventoryExport.rejectedItems.some(entry=>entry.name==='Synthetic Spark (Exaltation)'&&entry.location==='Ear-Slot10'&&entry.slot==='ear1'));
assert.equal(snapshot.inventoryExport.file.name,'Synthetic_Realm-inventory.txt');assert(!JSON.stringify(snapshot.inventoryExport).includes('private'));
assert.equal(model.totals().current,null);assert.equal(model.totals().computed.HP.value,null,'Import cannot promote legacy observations');
model.setStatSnapshot('current',{stats:{HP_MAXIMUM:2345,AC_MITIGATION:47},confirmed:true});model.setTierPreview(head.id,{tier:7});
assert.equal(model.totals().computed.HP_MAXIMUM.value,2345,'Tier preview never changes observed final totals');model.setTierPreview(head.id,{tier:3});
model.updateCandidate(head.id,{observedStats:{HP:77},rawStatBlock:'Synthetic retained raw text'});
clock=2000;imported=model.applyInventoryExport(parsed,{resolveItem,file});assert(imported.ok);assert.equal(model.snapshot().equipment.head,head.id);assert.equal(model.snapshot().candidates.length,snapshot.candidates.length);assert.equal(model.snapshot().candidates.find(card=>card.id===head.id).observedStats.HP,77);assert.equal(model.totals().current,null,'A new inventory import requires a new equipped stat read');
const restart=createCharacterModel({storage,now:()=>clock});assert.deepEqual(restart.snapshot(),model.snapshot());assert.deepEqual(restart.snapshot().inventoryExport.rejectedItems,snapshot.inventoryExport.rejectedItems,'Rejection notices survive remount');
const migrationStore=memory(),unknownLegacy=structuredClone(restart.snapshot()),legacyEar=unknownLegacy.candidates.find(card=>card.id===earA.id);legacyEar.catalogIdentity=null;legacyEar.wikiTitle='';migrationStore.setItem(CHARACTER_STORAGE_KEY,JSON.stringify(unknownLegacy));const migratedUnknown=createCharacterModel({storage:migrationStore});assert.equal(migratedUnknown.snapshot().equipment.ear1,undefined);assert.equal(migratedUnknown.snapshot().pendingEquipment.ear1,undefined);assert(migratedUnknown.snapshot().candidates.some(card=>card.id===earA.id),'Former authoritative unknown assignments migrate to loose cards without deletion');assert.equal(migratedUnknown.assign(earA.id,'ear1').ok,false);
const beforeFailed=restart.snapshot(),diskBefore=storage.getItem(CHARACTER_STORAGE_KEY);
for(const invalid of [{...parsed,equipment:parsed.equipment.slice(1)},{...parsed,equipment:[parsed.equipment[0],...parsed.equipment.slice(0,22)]},{...parsed,equipmentSlotCount:24},{...parsed,inventory:[...parsed.inventory,{...parsed.inventory[0]}]}]){
    assert.equal(restart.applyInventoryExport(invalid,{resolveItem}).ok,false);assert.deepEqual(restart.snapshot(),beforeFailed);assert.equal(storage.getItem(CHARACTER_STORAGE_KEY),diskBefore);
}
assert.equal(restart.applyInventoryExport(parsed,{resolveItem:()=>{throw Error('Synthetic missing pack');}}).ok,false);assert.deepEqual(restart.snapshot(),beforeFailed);
assert.equal(restart.applyInventoryExport(parsed,{resolveItem:()=>({item:{name:'Synthetic ExporT Cqp',slots:['HEAD']}})}).ok,true);assert.equal(restart.snapshot().candidates.find(card=>card.id===head.id).catalogIdentity,null,'Fuzzy or different resolver results are never exact identities');
assert.deepEqual(restart.snapshot().equipment,{},'No wiki matches leave every exported slot empty');assert.equal(restart.snapshot().inventoryExport.candidateIds.length,0);assert.equal(restart.snapshot().candidates.length,beforeFailed.candidates.length,'Rejected reimports preserve prior cards loosely');assert(restart.applyInventoryExport(parsed,{resolveItem}).ok);
const unknownParent=structuredClone(parsed),unknownHead=unknownParent.equipment.find(entry=>entry.slot==='head');Object.assign(unknownHead,{name:'Synthetic Unknown Parent +3',baseName:'Synthetic Unknown Parent',itemId:999,augmentSlots:1,augments:[{index:0,sourceSlot:10,location:'Head-Slot10',name:'Synthetic Edge (Exaltation)',baseName:'Synthetic Edge (Exaltation)',tier:0,itemId:702,count:1,empty:false}]});
assert(restart.applyInventoryExport(unknownParent,{resolveItem}).ok);assert.equal(restart.snapshot().equipment.head,undefined);assert(!restart.snapshot().candidates.some(card=>card.name==='Synthetic Unknown Parent'));assert(restart.snapshot().inventoryExport.rejectedItems.some(entry=>entry.name==='Synthetic Unknown Parent +3'&&entry.slot==='head'));assert(restart.snapshot().inventoryExport.rejectedItems.some(entry=>entry.name==='Synthetic Edge (Exaltation)'&&entry.reason==='parent-item-missing'&&entry.slot==='head'),'A missing parent rejects even a known child with it');assert(restart.applyInventoryExport(parsed,{resolveItem}).ok);
const tooManySockets=structuredClone(parsed),socketParent=tooManySockets.equipment.find(entry=>entry.slot==='ear1');socketParent.augments=Array.from({length:9},(_,index)=>({index,sourceSlot:index+1,location:'Ear-Slot'+(index+1),name:'Synthetic nine',baseName:'Synthetic nine',tier:0,itemId:701,count:1,empty:false}));socketParent.augmentSlots=9;
const beforeSockets=restart.snapshot();assert.equal(restart.applyInventoryExport(tooManySockets,{resolveItem}).ok,false);assert.deepEqual(restart.snapshot(),beforeSockets,'Unsupported socket capacity rejects atomically');
const beforeEmpty=restart.snapshot();clock=3000;assert(restart.applyInventoryExport(fixture({head:'Empty',headId:0}),{resolveItem}).ok);assert.equal(restart.snapshot().equipment.head,undefined);assert(restart.snapshot().candidates.some(card=>card.id===head.id),'Explicit empty slots make old gear loose, never deleted');
assert.equal(restart.snapshot().candidates.length,beforeEmpty.candidates.length);assert(!restart.snapshot().inventoryExport.candidateIds.includes(head.id));
const quotaStorage=memory();let reject=false;const quotaModel=createCharacterModel({storage:{getItem:key=>quotaStorage.getItem(key),setItem:(key,value)=>{if(reject)throw Error('Synthetic quota');quotaStorage.setItem(key,value);}},now:()=>4000});
quotaModel.setMetadata({name:'Synthetic Durable',server:'Realm'});const quotaBefore=quotaModel.snapshot(),quotaDisk=quotaStorage.getItem(CHARACTER_STORAGE_KEY);reject=true;assert.equal(quotaModel.applyInventoryExport(parsed,{resolveItem}).ok,false);assert.deepEqual(quotaModel.snapshot(),quotaBefore);assert.equal(quotaStorage.getItem(CHARACTER_STORAGE_KEY),quotaDisk);
const oversized=fixture({extra:Array.from({length:998},(_,index)=>['General '+(index+10),'Synthetic Oversized '+index,index+1000,1,0].join('\t'))});const beforeCapacity=restart.snapshot();assert.equal(restart.applyInventoryExport(oversized,{resolveItem}).ok,false);assert.deepEqual(restart.snapshot(),beforeCapacity);
const tooLargeBytes=fixture({extra:Array.from({length:400},(_,index)=>['General '+(index+10),catalog.name,index+2000,1,0].join('\t'))}),diskBeforeBytes=storage.getItem(CHARACTER_STORAGE_KEY);
assert.equal(restart.applyInventoryExport(tooLargeBytes,{resolveItem:entry=>entry.baseName===catalog.name?{item:catalog,icon:'data:image/png;base64,'+'A'.repeat(23968)}:null}).ok,false);assert.deepEqual(restart.snapshot(),beforeCapacity);assert.equal(storage.getItem(CHARACTER_STORAGE_KEY),diskBeforeBytes,'A sub-1000-card oversized export rolls back without evicting previous gear or changing disk');
const deletedRead={kind:'ocr',id:'synthetic-old-card',sessionId:'old-session',sequence:11,capturedAt:new Date(10).toISOString(),subject:{kind:'item',name:'Synthetic Clear Guard'},fields:[{key:'name',value:'Synthetic Clear Guard'}]};restart.intake(deletedRead);const beforeClear=restart.snapshot();restart.setStatSnapshot('current',{stats:{HP:99},confirmed:true});
assert(restart.clearInventory().ok);snapshot=restart.snapshot();assert.deepEqual(snapshot.candidates,[]);assert.deepEqual(snapshot.equipment,{});assert.equal(snapshot.inventoryExport,null);assert.equal(snapshot.statSnapshots.current,null);assert.deepEqual(snapshot.metadata,beforeClear.metadata);assert.equal(snapshot.sequence,beforeClear.sequence);assert.equal(restart.intake(deletedRead).ignored,true,'Clear keeps exact old-observation replay protection');assert.deepEqual(snapshot.statSnapshots.base,beforeClear.statSnapshots.base);
assert.equal(CHARACTER_SLOTS.length,24);
const depotStorage=memory(),depotModel=createCharacterModel({storage:depotStorage,now:()=>5000});
const depotParsed=fixture({extra:['Personal-Depot1\tSynthetic Stored Cap +3\t101\t7\t11','Personal-Depot47\tSynthetic Stored Cap +3\t101\t2\t11','Personal-Depot48\tSynthetic Edge (Exaltation)\t702\t1\t11']});
const depotImport=depotModel.applyInventoryExport(depotParsed,{resolveItem});assert(depotImport.ok);assert.equal(depotImport.equippedCount,3);assert.equal(depotImport.importedCount,9);
const depotSnapshot=depotModel.snapshot(),depotCards=depotSnapshot.candidates.filter(card=>card.inventoryOrigin?.group==='personal-depot');
assert.equal(depotCards.length,2);assert.deepEqual(depotCards.map(card=>[card.inventoryOrigin.location,card.inventoryOrigin.count,card.tier]),[['Personal-Depot1',7,3],['Personal-Depot47',2,3]]);
assert(depotCards.every(card=>!Object.values(depotSnapshot.equipment).includes(card.id)),'Depot copies stay loose, even when their item is also worn');
const depotRestart=createCharacterModel({storage:depotStorage,now:()=>6000});assert.deepEqual(depotRestart.snapshot(),depotSnapshot,'Depot provenance survives restart');
assert(depotRestart.applyInventoryExport(depotParsed,{resolveItem}).ok);assert.deepEqual(depotRestart.snapshot().candidates.map(card=>card.id),depotSnapshot.candidates.map(card=>card.id),'Depot reimports reuse physical copies');
const legacyDepot=depotRestart.snapshot(),depotExaltation=legacyDepot.candidates.find(card=>card.inventoryOrigin?.location==='Personal-Depot48');
depotExaltation.itemRole='';depotExaltation.inventoryOrigin.group='personal-depot';depotExaltation.inventoryOrigin.key=JSON.stringify(['personal-depot','Personal-Depot48',702,0,0]);
assert.equal(characterEquipmentEligibility(depotExaltation).canEquip,false,'Depot Exaltation provenance forbids equipment placement');
depotStorage.setItem(CHARACTER_STORAGE_KEY,JSON.stringify(legacyDepot));const roleRestart=createCharacterModel({storage:depotStorage,now:()=>7000});assert(roleRestart.applyInventoryExport(depotParsed,{resolveItem}).ok);
assert.equal(roleRestart.snapshot().candidates.find(card=>card.inventoryOrigin?.location==='Personal-Depot48').id,depotExaltation.id,'A depot storage binding keeps its physical copy when reclassified as a loose Exaltation');assert.equal(roleRestart.snapshot().candidates.length,legacyDepot.candidates.length);
const invalidDepot=structuredClone(depotParsed);invalidDepot.inventory.find(entry=>entry.group==='personal-depot').group='unknown-depot';
const beforeInvalidDepot=depotRestart.snapshot();assert.equal(depotRestart.applyInventoryExport(invalidDepot,{resolveItem}).ok,false);assert.deepEqual(depotRestart.snapshot(),beforeInvalidDepot,'Unsupported storage groups leave saved inventory intact');
console.log('Inventory model import: atomic known-only exports, exact presence, stable copies, rejected item notices, empty unknown sockets, private keyring, rollback and explicit clear passed.');
