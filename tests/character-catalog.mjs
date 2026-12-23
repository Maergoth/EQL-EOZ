import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { searchCharacterCatalog, resolveCharacterCatalog, characterCatalogCard, characterCatalogPreview, mountCharacterCatalog, CHARACTER_CATALOG_LIMITS } from '../app/character-catalog.js';
import { createCharacterModel, characterItemStats, characterShareSummary } from '../app/character-model.js';
import {scaleItemStat,scaledItemStats,catalogBaseStats} from '../app/item-scaling.js';

const ring={name:'Synthetic Émber Ring',wikiTitle:'Ring of the Ember Guardian',iconId:'Exact_Icon_007',slots:['Fingers'],requiredLevel:21,stats:{HP:100,STR:2,DEX:-2,DMG:13,DELAY:20,WT:2.3,ATK:50,SV_CORRUPTION:9}};
const weapon={name:'Synthetic Quartz Blade',wikiTitle:'Test:Quartz Blade',slots:['Primary'],stats:{HP:20,DMG:11}};
const pack={meta:{wikiEntitiesComplete:true,version:'synthetic-catalog'},items:[weapon,ring],icons:{}};
const before=JSON.stringify(pack);
{
    const dom=new JSDOM('<section></section>'),host=dom.window.document.querySelector('section');
    const bow={name:'Test Bow',slots:['RANGE'],stats:{DMG:40,DELAY:25}};
    const club={name:'Test Club',slots:['RANGE','PRIMARY'],stats:{DMG:20,DELAY:25}};
    let current={items:[]};
    const picker=mountCharacterCatalog({host,getPack:()=>current,purpose:'augment',weaponSlots:['PRIMARY']});
    const query=host.querySelector('[data-character-catalog-query]');
    query.value='Test';
    query.dispatchEvent(new dom.window.Event('input'));
    assert.match(host.textContent,/Waiting for the weapon catalog/);
    current={items:[bow,club]};
    picker.refresh();
    assert.equal(query.value,'Test');
    assert.match(host.textContent,/Test Club/);
    assert.doesNotMatch(host.textContent,/Test Bow/);
    current={items:[bow]};
    picker.refresh();
    assert.match(host.textContent,/No matching weapon for this slot/);
    assert(!host.querySelector('[data-character-catalog-add]'),'Refreshing removes a stale donor');
    assert.deepEqual(searchCharacterCatalog({items:[bow,club]},'Test',{limit:1,weaponSlots:['PRIMARY']}).items,[club]);
    picker.dispose();
    dom.window.close();
}
for(const query of ['EMBER ring','guardian ember','ring, ÉMBER','ring_of_the_ember']){
    const result=searchCharacterCatalog(pack,query);assert.deepEqual(result.items,[ring],query);assert.equal(result.incomplete,false);
}
assert.deepEqual(searchCharacterCatalog(pack,'test quartz').items,[weapon],'wiki titles participate independently of display names');
assert.equal(searchCharacterCatalog(pack,'unrelated').status,'no-match');
assert.equal(searchCharacterCatalog(pack,' ').status,'prompt');
assert.equal(searchCharacterCatalog({items:[]},'ring').status,'empty');
assert.equal(searchCharacterCatalog({items:[ring],meta:{sample:true,wikiEntitiesComplete:true}},'ring').incomplete,true);
assert.equal(searchCharacterCatalog({items:[ring]},'absent').incomplete,true,'partial catalog misses are not claims of absence');
assert.equal(searchCharacterCatalog(null,'ring').incomplete,true);
const many={...pack,items:Array.from({length:90},(_,i)=>({name:`Synthetic Ring ${String(i).padStart(3,'0')}`}))};
const bounded=searchCharacterCatalog(many,'ring');assert.equal(bounded.total,90);assert.equal(bounded.items.length,CHARACTER_CATALOG_LIMITS.results);assert.equal(searchCharacterCatalog(many,'ring',{limit:999}).items.length,CHARACTER_CATALOG_LIMITS.maximumResults);
assert.equal(JSON.stringify(pack),before,'search never edits shared pack records');

const thorn={name:'Thornstinger',wikiTitle:'Thornstinger'},talisman={name:'Talisman of Kejaar Kerrath',wikiTitle:'Talisman of Kejaar Kerrath'},trail={name:'Synthetic Trail Boots',wikiTitle:'Synthetic Trail Boots'};
const matchPack={meta:{wikiEntitiesComplete:true},items:[thorn,talisman,trail,ring]};
for(const name of ['Thornstinger +5','THORNSTINGER +5 +5','thornstinger']){const result=resolveCharacterCatalog(matchPack,name);assert.equal(result.status,'exact');assert.equal(result.item,thorn);assert.equal(result.candidates[0].distance,0);}
for(const [name,expected,reason]of [['Thomstinger +5',thorn,'ocr-glyph'],['Talisman of Kejaar Kemrath +5',talisman,'one-edit'],['Synthetic Tral Boots +2',trail,'one-edit'],['Synthetic Trail Bootss',trail,'one-edit']]){
    const result=resolveCharacterCatalog(matchPack,name);assert.equal(result.status,'fuzzy',name);assert.equal(result.item,expected);assert.equal(result.autoResolved,true);assert.equal(result.candidates[0].reason,reason);assert.equal(result.candidates[0].distance,1);
}
assert.equal(resolveCharacterCatalog(matchPack,'Talisman').status,'unmatched','A fragment does not resolve a full catalog identity');
assert.equal(resolveCharacterCatalog(matchPack,'Thamstonger').status,'unmatched','Two edits are outside the automatic match bound');
assert.equal(resolveCharacterCatalog({items:[{name:'Ring'}]},'Rlng').status,'unmatched','Short OCR names require exact identity');
const tied=resolveCharacterCatalog({items:[{name:'Synthetic Trail Boots'},{name:'Synthetic Trill Boots'}]},'Synthetic Trall Boots');
assert.equal(tied.status,'ambiguous');assert.equal(tied.item,null);assert.equal(tied.autoResolved,false);assert.equal(tied.total,2);
assert.equal(resolveCharacterCatalog({items:[{name:'Synthetic Trall Boots'},...tied.candidates.map(candidate=>candidate.item)]},'Synthetic Trall Boots').status,'exact','An exact identity wins over all fuzzy proposals');
const sameName=resolveCharacterCatalog({items:[{name:'Synthetic Shared Ring',wikiTitle:'Page:First Ring'},{name:'Synthetic Shared Ring',wikiTitle:'Page:Second Ring'}]},'Synthetic Shared Ring');
assert.equal(sameName.status,'ambiguous','Two distinct catalog pages with the same display name require a choice');
const duplicateTitle=resolveCharacterCatalog({items:[thorn,{...thorn}]},'Thornstinger');assert.equal(duplicateTitle.total,1,'Repeated copies of one catalog page do not create false ambiguity');
assert.equal(resolveCharacterCatalog({items:[]},'Thornstinger').incomplete,true);assert.equal(resolveCharacterCatalog(null,'Thornstinger').status,'unmatched');
const limited=resolveCharacterCatalog({items:Array.from({length:20},(_,index)=>({name:'Synthetic Shared Ring',wikiTitle:`Page:${index}`}))},'Synthetic Shared Ring',{limit:100});assert.equal(limited.candidates.length,CHARACTER_CATALOG_LIMITS.matches);assert.equal(limited.total,20);assert.equal(limited.item,null,'Truncated suggestions cannot hide an ambiguity');
assert.equal(resolveCharacterCatalog(pack,'Ring of the Ember Guardian').item,ring,'Wiki-title aliases remain exact identities');
const replaced={meta:{version:1},items:[{name:'Synthetic Cached Ring'}]};assert.equal(resolveCharacterCatalog(replaced,'Synthetic Cached Ring').status,'exact');replaced.items[0]={name:'Synthetic Changed Ring'};replaced.meta.version=2;assert.equal(resolveCharacterCatalog(replaced,'Synthetic Changed Ring').status,'exact','An explicit catalog version replacement rebuilds the bounded name index');

const preview=characterCatalogPreview(ring,{tier:3,fraction:2}),rows=Object.fromEntries(preview.rows.map(row=>[row.key,row]));
assert.equal(preview.card.fraction,0,'Character catalog ignores obsolete progress options');assert.equal(rows.HP.value,130);assert.equal(rows.STR.value,5);assert.equal(rows.DEX.value,0);assert.equal(rows.DMG.value,16);assert.equal(rows.WT.value,1.7);
for(const key of ['HP','STR','DEX','DMG','WT'])assert.equal(rows[key].modified,true,key);
for(const key of ['ATK','DELAY']){assert.equal(rows[key].value,ring.stats[key]);assert.equal(rows[key].modified,false,key);}
assert.equal(rows.SV_CORRUPTION.base,9);assert.equal(rows.SV_CORRUPTION.value,12);assert.equal(rows.SV_CORRUPTION.unsupported,false);assert.equal(rows.SV_CORRUPTION.modified,true,'Authored Void follows the shared ordinary resist rules');
assert.equal(characterCatalogPreview(ring,{tier:0}).rows.find(row=>row.key==='SV_CORRUPTION').value,9,'known base Void resist remains usable at tier zero');
for(const tier of [-1,12,null,3.5])assert.throws(()=>characterCatalogCard(ring,{tier}),/Choose tier/);
for(const fraction of [8,.5,null,'',1023])assert.equal(characterCatalogCard(ring,{tier:3,fraction}).fraction,0,'Removed progress input is not collected or solicited');
assert.equal(characterCatalogCard(ring,{tier:10,fraction:1023}).fraction,0);assert.equal(characterCatalogCard(ring,{tier:9,fraction:511}).fraction,0);
assert.throws(()=>characterCatalogCard(null),/Choose a cached item/);
const card=characterCatalogCard(ring,{tier:3,fraction:2,icon:'https://example.invalid/private.png'});
assert.deepEqual(card.baseStats,ring.stats);assert.deepEqual(card.observedStats,{});assert.equal(card.observedStatsComplete,false);assert.equal(card.wikiTitle,ring.wikiTitle);assert.equal(card.wikiMatch,'confirmed');assert.equal(card.iconId,'Exact_Icon_007');assert.equal(card.icon,'');assert.equal(card.level,21);assert.deepEqual(card.slots,['FINGER']);assert.equal(card.augmentStatus,'unknown');assert.deepEqual(card.augments,[]);
assert.equal(characterCatalogCard({...ring,augmentStatus:'none'}).augmentStatus,'none','only explicit catalog state establishes no augments');
assert.equal(characterCatalogCard({name:'Empty metadata',stats:{}}).baseStatsComplete,false);
assert.equal(characterCatalogCard({...ring,statsComplete:false}).baseStatsComplete,false);

const store=new Map(),storage={getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)},model=createCharacterModel({storage});
const first=model.intake({item:card}),second=model.intake({item:card});assert.equal(first.ok,true);assert.equal(second.ok,true);assert.notEqual(first.candidate.id,second.candidate.id,'every Add creates a distinct physical copy');
assert.equal(first.deduplicated,false);assert.equal(second.deduplicated,false);assert.equal(first.candidate.fraction,0);assert.deepEqual(first.candidate.observedStats,{});assert.deepEqual(first.candidate.baseStats,ring.stats);assert(!/progress/i.test(card.notes));
assert.equal(characterItemStats(first.candidate).stats.HP,130,'catalog stats scale exactly once at the selected whole tier');assert.equal(characterItemStats(first.candidate).stats.SV_CORRUPTION,12);
for(const [candidate,slot]of [[first.candidate,'finger1'],[second.candidate,'finger2']]){model.updateCandidate(candidate.id,{augmentStatus:'none'});assert.equal(model.assign(candidate.id,slot).ok,true);}
model.setStatSnapshot('base',{stats:{HP_MAXIMUM:450},confirmed:true});model.setStatSnapshot('equipped',{stats:{HP_MAXIMUM:812},confirmed:true});
assert.equal(model.totals().computed.HP_MAXIMUM,undefined,'Legacy snapshots and catalog gear do not create a current maximum-resource total');
model.setStatSnapshot('current',{stats:{HP_CURRENT:53,HP_MAXIMUM:997,SV_CORRUPTION:null},confirmed:true});
const restored=createCharacterModel({storage}),total=restored.totals();assert.deepEqual(total.derived,{});assert.equal(total.current.stats.HP_MAXIMUM,997);assert.equal(total.computed.HP_MAXIMUM.value,997);assert.equal(total.computed.SV_CORRUPTION.value,null);assert.deepEqual(restored.snapshot().candidates[0].unscaledStatKeys,[]);assert.equal(restored.snapshot().statSnapshots.base.stats.HP_MAXIMUM,450);assert.equal(restored.snapshot().statSnapshots.equipped.stats.HP_MAXIMUM,812);
const observedTotals=structuredClone(total.computed);
assert.equal(restored.setTierPreview(first.candidate.id,{tier:6}).ok,true);assert.equal(characterItemStats(restored.snapshot().candidates.find(candidate=>candidate.id===first.candidate.id)).stats.HP,160,'Per-item wiki tier preview remains available');
assert.equal(restored.setAugmentSlots(first.candidate.id,1).ok,true);assert.equal(restored.setAugment(first.candidate.id,0,characterCatalogCard(weapon,{tier:2})).ok,true);assert.equal(characterItemStats(restored.snapshot().candidates.find(candidate=>candidate.id===first.candidate.id)).stats.HP,184,'The item tooltip can preview its chosen augment independently');
assert.deepEqual(restored.totals().computed,observedTotals,'Tier and augment previews never rescale or add to observed character totals');
restored.removeAugment(first.candidate.id,0);restored.unassign('finger1');assert.deepEqual(restored.totals().computed,observedTotals,'Removing a modeled augment or equipped item never subtracts from observed totals');assert(restored.assign(first.candidate.id,'finger1').ok);
assert.deepEqual(createCharacterModel({storage}).totals().computed,observedTotals,'Observed totals retain their exact values through persistence and layout edits');
const summary=characterShareSummary(restored.snapshot());assert.equal(summary.equipment.find(slot=>slot.slot==='finger1').item.stats.SV_CORRUPTION,15);assert.equal(summary.equipment.find(slot=>slot.slot==='finger1').item.baseStats.SV_CORRUPTION,9);
const observed={...first.candidate,observedStats:{SV_CORRUPTION:19,HP:150},observedStatsComplete:true,augmentStatus:'included'};assert.equal(characterItemStats(observed).stats.SV_CORRUPTION,19,'actual observed stats override unsupported catalog adjustment without scaling');
assert.equal(JSON.stringify(pack),before,'preview and Add never edit the catalog');
console.log('Character catalog: flexible local search, bounded/incomplete results, whole-tier preview, modified stats, exact identity and distinct cards passed.');
console.log('Catalog provenance: per-item values stay separate; observed character totals survive tier, augment and equipment edits without arithmetic; authored Void bases stay separate from rank bonuses.');

const {resolveInventoryCatalog}=await import('../app/character-catalog.js');
const presenceOnly={meta:{wikiEntitiesComplete:true},items:[],wikiEntities:{items:['Synthetic Known Crown'],titles:[{title:'Synthetic Known Rune (Exaltation)'}]}};
assert.equal(resolveInventoryCatalog(presenceOnly,'Synthetic Known Crown +4').item.wikiTitle,'Synthetic Known Crown');
assert.equal(resolveInventoryCatalog(presenceOnly,'Synthetic Known Rune (Exaltation)').item.wikiTitle,'Synthetic Known Rune (Exaltation)');
assert.deepEqual(resolveInventoryCatalog(presenceOnly,'Synthetic Krown'),{},'Presence lookup never autochooses fuzzy name');
assert.deepEqual(resolveInventoryCatalog(presenceOnly,'Unknown'),{});

const rogue={name:'Synthetic Rank Dagger',slots:['PRIMARY','SECONDARY'],classes:['ROG'],stats:{HP:100,STR:5,DEX:5,DMG:12},displayLines:['Skill: Piercing Atk Delay: 19']};
const rogueCard=characterCatalogCard(rogue,{tier:5}),roguePreview=characterCatalogPreview(rogue,{tier:5});
assert.equal(characterItemStats(rogueCard).stats.BACKSTAB_DMG,15);assert.equal(characterItemStats(rogueCard).stats.ACCURACY,12.5);assert.equal(characterItemStats(rogueCard).stats.SV_CORRUPTION,5);
for(const key of ['BACKSTAB_DMG','ACCURACY','SV_CORRUPTION'])assert.equal(roguePreview.rows.find(row=>row.key===key)?.value,characterItemStats(rogueCard).stats[key],`${key}: Character search and equipped previews share whole-card context`);
const captured={...rogueCard,observedStats:{DMG:18,BACKSTAB_DMG:15,ACCURACY:12.9,SV_CORRUPTION:5,HP:777},observedStatsComplete:true,augmentStatus:'included'};
const recorded={...captured.observedStats},totalsBefore=structuredClone(restored.totals().computed);
assert.equal(characterItemStats({...rogueCard,tier:8}).stats.HP,180,'Character previews use the fixed bundled formula at another tier');
assert.deepEqual(characterItemStats({...captured,tier:8}).stats,recorded,'Observed examine values remain immutable when selecting another tier');
assert.deepEqual(restored.totals().computed,totalsBefore,'Item formula previews never alter recorded character-sheet totals');

const growing={name:'Synthetic ring',slots:['FINGER'],stats:{HP:-25,AC:20,STR:5},amplifyNegatives:true};
assert.equal(characterCatalogPreview(growing,{tier:5}).rows.find(row=>row.key==='HP').value,-37);
const maxCard=characterCatalogCard(growing,{tier:11,amplified:true});
assert.deepEqual(characterItemStats(maxCard).stats,{HP:-57,AC:46,STR:17,SV_CORRUPTION:13});
assert.equal(characterItemStats({...maxCard,observedStats:{HP:-25},observedStatsComplete:true}).stats.HP,-25);
{
    const {window}=new JSDOM('<main></main>');
    const host=window.document.querySelector('main'),find=sel=>host.querySelector(sel);
    const added=[];
    const catalog=mountCharacterCatalog({host,getPack:()=>({items:[growing]}),onAdd:({item})=>added.push(item)});
    const input=(element,value)=>{element.value=value;element.dispatchEvent(new window.Event('input'));};
    input(find('[data-character-catalog-query]'),'Synthetic');
    const tier=find('[data-character-catalog-tier]'),amp=find('[data-character-amp]');
    const add=()=>find('[data-character-catalog-add]').click();
    assert(amp.parentNode.hidden);
    input(tier,'11');
    assert(!amp.parentNode.hidden&&!amp.checked);
    add();
    amp.click();
    add();
    input(tier,'10');
    assert(amp.parentNode.hidden);
    add();
    assert.deepEqual(added.map(item=>characterItemStats(item).stats.HP),[-52,-57,-50]);
    assert.deepEqual(added.map(item=>item.amplified===true),[false,true,false]);
    catalog.dispose();
    window.close();
}
const explicitWeapon={name:'Synthetic Explicit Dagger',wikiTitle:'Synthetic Explicit Dagger',classes:['ROG'],slots:['PRIMARY','SECONDARY'],stats:{DMG:10,WT:2.5,STR:10,STA:5,DEX:10},displayLines:['Skill: 1H Piercing Atk Delay: 22','BACKSTAB: 15','Dmg Bon: 10']};
const explicitCard=characterCatalogCard(explicitWeapon,{tier:8}),explicitRead=characterItemStats(explicitCard);
assert.equal(explicitCard.baseStats.BACKSTAB_DMG,15);assert.equal(explicitCard.baseStats.DELAY,22);assert.equal(explicitCard.baseStats.DMG_BONUS,10);
assert.equal(explicitRead.stats.BACKSTAB_DMG,21);assert.equal(explicitRead.stats.DELAY,22);assert.equal(explicitRead.stats.DMG_BONUS,10);assert.equal(characterCatalogPreview(explicitWeapon,{tier:10}).rows.find(row=>row.key==='BACKSTAB_DMG').value,22);
const explicitModel=createCharacterModel({storage:null}),resolved=explicitModel.intake({item:{name:explicitWeapon.name,tier:8,augmentStatus:'none'}},{wikiItem:explicitWeapon}).candidate;
assert.equal(resolved.baseStats.BACKSTAB_DMG,15,'Inventory/catalog identity adaptation keeps the explicit baseline before displayLines are discarded');assert.equal(characterItemStats(resolved).stats.BACKSTAB_DMG,21);
const later=explicitModel.resolveCatalog(resolved.id,{...explicitWeapon,stats:{...explicitWeapon.stats,BACKSTAB_DMG:null,DELAY:0,DMG_BONUS:0}}).candidate;
assert.equal(later.baseStats.BACKSTAB_DMG,null);assert.equal(later.baseStats.DELAY,0);assert.equal(later.baseStats.DMG_BONUS,0);
const measured={...explicitCard,observedStats:{BACKSTAB_DMG:47,DMG:91,DELAY:19},observedStatsComplete:true,augmentStatus:'included'};
assert.deepEqual(characterItemStats(measured).stats,measured.observedStats,'Catalog hydration never rewrites actual examine values');
const legacyModel=createCharacterModel({storage:null}),legacy=legacyModel.intake({item:{...explicitCard,baseStats:{...explicitWeapon.stats},observedStats:{DMG:91,BACKSTAB_DMG:47},observedStatsComplete:true,augmentStatus:'included'}}).candidate;
legacyModel.setStatSnapshot('current',{stats:{HP_MAXIMUM:5432},confirmed:true});const legacyObserved=structuredClone(legacyModel.totals().computed);
assert(legacyModel.reconcileCatalog(()=>({status:'exact',item:explicitWeapon})).ok);const rehydrated=legacyModel.snapshot().candidates.find(card=>card.id===legacy.id);
assert.equal(rehydrated.baseStats.BACKSTAB_DMG,15,'An existing card recovers missing catalog facts when its exact catalog identity is reconciled');assert.equal(rehydrated.baseStats.DELAY,22);assert.equal(rehydrated.baseStats.DMG_BONUS,10);
assert.deepEqual(characterItemStats(rehydrated).stats,legacy.observedStats);assert.deepEqual(legacyModel.totals().computed,legacyObserved,'Reconciliation leaves observed item and Character totals unchanged');

// Positive authored Void gains one per rank without needing two other fields. Missing
// Void still uses whole-card eligibility, and an unknown value stays unknown.
for(const base of [9,25,0,-2,-25,null]){
    const expected=base>0?base+5:base;
    for(const qualifiers of [{},{HP:12,STR:2}]){
        const item={name:'Synthetic Authored Void',wikiTitle:'Synthetic Authored Void',slots:['FINGER'],stats:{...qualifiers,SV_CORRUPTION:base}};
        const saved=structuredClone(item),card=characterCatalogCard(item,{tier:5}),rows=characterCatalogPreview(item,{tier:5}).rows;
        assert.equal(card.baseStats.SV_CORRUPTION,base);assert.equal(characterItemStats(card).stats.SV_CORRUPTION,expected);
        assert.equal(rows.find(row=>row.key==='SV_CORRUPTION').value,expected);assert.deepEqual(item,saved);
        assert.equal(characterItemStats({...card,tier:0}).stats.SV_CORRUPTION,base);
        assert.equal(characterItemStats({...card,tier:10}).stats.SV_CORRUPTION,base>0?base+10:base);
        assert.equal(characterItemStats({...card,observedStats:{SV_CORRUPTION:31},observedStatsComplete:true,augmentStatus:'included'}).stats.SV_CORRUPTION,31,'Recorded examine Void is never rescaled');
    }
}
for(const [stats,generated]of [[{HP:12},false],[{HP:12,STR:2},true]]){
    const read=characterItemStats(characterCatalogCard({name:'Synthetic Missing Void',stats},{tier:5}));
    assert.equal(Object.hasOwn(read.stats,'SV_CORRUPTION'),generated);if(generated)assert.equal(read.stats.SV_CORRUPTION,5);
}

for(const alias of ['SV_VOID','SVVoid','SVCorruption','Void','Corruption','ResistVoid']){
    const raw=scaledItemStats({stats:{HP:12,STR:2,[alias]:null}},5);assert.equal(raw.SV_CORRUPTION,null,`${alias}: an authored unknown alias suppresses generated Void`);
    assert.equal(Object.hasOwn(raw,alias),false,'Supported catalog aliases are normalized to the canonical field');
    const read=characterItemStats(characterCatalogCard({name:'Synthetic Unknown Void Alias',stats:{HP:12,STR:2,[alias]:null}},{tier:5}));
    assert.equal(read.stats.SV_CORRUPTION,null);assert.equal(Object.hasOwn(read.stats,alias.toUpperCase()),false,'The catalog base adapter canonicalizes a supported alias exactly once');
}
const unknownQualifier=characterItemStats(characterCatalogCard({name:'Synthetic Unknown Qualifier',stats:{HP:null,STR:2}},{tier:5}));
assert.equal(unknownQualifier.stats.HP,null);assert.equal(Object.hasOwn(unknownQualifier.stats,'SV_CORRUPTION'),false,'Unknown ordinary stats do not earn a qualifier');

assert.equal(characterItemStats(characterCatalogCard({name:'Synthetic Large Native Void',stats:{SV_CORRUPTION:25}},{tier:5})).stats.SV_CORRUPTION,30,'A large intrinsic Void baseline gains one per rank');

// Older dataset versions retain authored Void in display text, not typed stats.
// Only bounded standalone catalog fields supply a missing base; notes and
// actual observed examine values cannot become an authored catalog statistic.
const displayVoid={name:'Synthetic Native Void Relic',wikiTitle:'Synthetic Native Void Relic',slots:['FINGER'],stats:{HP:12,STR:2},displayLines:['SV Void: +30']};
assert.equal(catalogBaseStats(displayVoid).SV_CORRUPTION,30);
assert.equal(characterCatalogPreview(displayVoid,{tier:5}).rows.find(row=>row.key==='SV_CORRUPTION').value,35);
assert.equal(characterItemStats(characterCatalogCard({...displayVoid,displayLines:['SV. Void: +1']},{tier:5})).stats.SV_CORRUPTION,6);
for(const label of ['SV Void','SV. Void','SV_VOID','SVVoid','SV Corruption','SVCorruption','Void','Corruption','ResistVoid']){
    assert.equal(catalogBaseStats({...displayVoid,displayLines:[`${label}: +30`]}).SV_CORRUPTION,30,label);
    assert.equal(catalogBaseStats({...displayVoid,displayLines:[],details:[{label,value:'+30'}]}).SV_CORRUPTION,30,label);
}
for(const explicit of [0,null,7]){
    assert.equal(catalogBaseStats({...displayVoid,stats:{...displayVoid.stats,SV_CORRUPTION:explicit}}).SV_CORRUPTION,explicit,'Structured authored values outrank display fallback, including zero and unknown');
    assert.equal(catalogBaseStats(displayVoid,{HP:12,SV_CORRUPTION:explicit}).SV_CORRUPTION,explicit,'Saved authored Void is not overwritten by a new fallback');
}
for(const lines of [['SV Void: +30','SV Corruption: +31'],['SV Void: ?'],['SV Void: +30 (uncertain)']]){
    const item={...displayVoid,displayLines:lines};assert.equal(catalogBaseStats(item).SV_CORRUPTION,null);
    assert.equal(characterItemStats(characterCatalogCard(item,{tier:5})).stats.SV_CORRUPTION,null,'Conflicting/unknown authored text suppresses generated Void');
}
assert.equal(catalogBaseStats({...displayVoid,details:[{label:'SV Void',value:'+31'}]}).SV_CORRUPTION,null,'Typed catalog detail and display-line conflicts stay unknown');
assert.equal(catalogBaseStats({...displayVoid,details:[{label:'SV Void',value:'+30'}]}).SV_CORRUPTION,30,'Consistent repeated authored metadata is not ambiguous');
const noAuthoredVoid={...displayVoid,displayLines:['Notes: SV Void: +30'],details:[{label:'Notes',value:'SV Void: +30'}],observedStats:{SV_CORRUPTION:99}};
assert.equal(Object.hasOwn(catalogBaseStats(noAuthoredVoid),'SV_CORRUPTION'),false,'Prose and observations are not base fields');
assert.equal(characterItemStats(characterCatalogCard(noAuthoredVoid,{tier:5})).stats.SV_CORRUPTION,5,'A truly missing native field retains conditional generation');
assert.equal(catalogBaseStats(displayVoid,{HP:12}).SV_CORRUPTION,30,'Only a missing saved base is filled from authored catalog text');
const savedVoidModel=createCharacterModel({storage:null}),savedVoid=savedVoidModel.intake({item:{...characterCatalogCard({...displayVoid,displayLines:[]},{tier:5}),observedStats:{SV_CORRUPTION:77,HP:99},observedStatsComplete:true,augmentStatus:'included'}}).candidate;
savedVoidModel.setStatSnapshot('current',{stats:{SV_CORRUPTION:123},confirmed:true});const savedVoidTotals=structuredClone(savedVoidModel.totals().computed);
assert(savedVoidModel.reconcileCatalog(()=>({status:'exact',item:displayVoid})).ok);
const hydratedVoid=savedVoidModel.snapshot().candidates.find(card=>card.id===savedVoid.id);assert.equal(hydratedVoid.baseStats.SV_CORRUPTION,30);
assert.deepEqual(hydratedVoid.observedStats,savedVoid.observedStats);assert.equal(hydratedVoid.tier,5);assert.deepEqual(savedVoidModel.totals().computed,savedVoidTotals);

const groupedVoid={...displayVoid,displayLines:['SV MAGIC: +15 SV FIRE: +15 SV COLD: +15 SV DISEASE: +15 SV POISON: +15 SV VOID: +30']};
assert.equal(catalogBaseStats(groupedVoid).SV_CORRUPTION,30);assert.equal(characterCatalogPreview(groupedVoid,{tier:5}).rows.find(row=>row.key==='SV_CORRUPTION').value,35);
assert.equal(catalogBaseStats({...displayVoid,displayLines:['SV COLD: +7 SV. Void: +2']}).SV_CORRUPTION,2);
for(const grouped of ['SV COLD: +7 SV VOID: ?','SV MAGIC: +3 SV VOID: unknown','SV VOID: +30 SV CORRUPTION: +31'])assert.equal(catalogBaseStats({...displayVoid,displayLines:[grouped]}).SV_CORRUPTION,null);
for(const prose of ['Notes: SV COLD: +7 SV VOID: +30','SV COLD: +7 and a note about SV VOID: +30','Effect: SV VOID: +30'])assert.equal(Object.hasOwn(catalogBaseStats({...displayVoid,displayLines:[prose]}),'SV_CORRUPTION'),false,'A grouped-stat fallback cannot mine a value from prose');

for(const line of ['SV VOID: +30 SV FIRE: +15','SV FIRE: +15 SV VOID: +30 SV COLD: +15','SV VOID: +30 SV Corruption: +30'])assert.equal(catalogBaseStats({...displayVoid,displayLines:[line]}).SV_CORRUPTION,30,'Valid grouped fields do not become unknown because Void appears first or repeats consistently');
