import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountAmplificationPreview} from '../app/amplification-preview.js';
import {makeItemView} from '../app/plan-markup.js';
import {amplificationBonuses,scaledItemStats} from '../app/item-scaling.js';

const {window}=new JSDOM('<div id="item-list"></div>');
const root=window.document.getElementById('item-list');
const classes=['WAR','RNG','SHD','MNK','BRD','ROG','SHM','NEC','ENC','BER'];
const weapon=(name,stats,allowed=classes)=>({name,wikiTitle:name,stats,classes:allowed,slots:['PRIMARY'],era:'Classic'});
const sword=weapon('Test sword (final)',{DMG:15,DELAY:40,SV_DISEASE:25},['WAR','RNG','SHD']);
const blade=weapon('Test blade',{DMG:12,DELAY:21,HP:50,STR:8,WIS:8,HASTE:20},['RNG']);
const hammer=weapon('Heavy hammer',{DMG:4,DELAY:60},['WAR','SHD','MNK','SHM','NEC']);
const missing=weapon('Missing delay',{DMG:12}),unknown=weapon('Unknown delay',{DMG:12,DELAY:null});
const ammo={...weapon('Arrow',{DMG:10,DELAY:8}),slots:['AMMO']};
const intro=weapon('Test sword',{DMG:6,DELAY:28});
const other=weapon('Test <b>Blade</b>',{DMG:12,DELAY:21},['MNK']);
const later={...weapon('Future weapon',{DMG:17,DELAY:21}),era:'Later'};
const dagger=weapon('Fine dagger',{DMG:11,DELAY:30,AC:5,MP:50,END:20,BACKSTAB_DMG:11});
const unknownClasses=weapon('Unknown classes',{DMG:120,DELAY:12},[]);
let items=[sword,blade,hammer,missing,unknown,ammo,intro,other,later,dagger,unknownClasses];
const original=structuredClone(items);
const settings={era:'Classic',itemTier:3,itemAmplified:false};
const plans={get:()=>({stars:[],goals:[]}),compare:()=>[],owned:()=>null};
const amplificationPreview=mountAmplificationPreview(root,{getItems:()=>items,classes,eraAllowed:era=>era===settings.era});
const view=makeItemView({plans,settings,catalog:{uses:new Map()},itemIconHtml:()=>'',itemHoverAttrs:()=>'',wikiUrl:()=>'#',amplificationPreview});
const row=(item,open,preferred)=>view.row(item,{},settings.itemTier,'',open,1,{stats:'',classes:preferred});
const select=selector=>root.querySelector(selector);
const open=async(item,preferred)=>{
    root.innerHTML=row(item,true,preferred);
    const panel=select('.amp-preview');
    assert(panel&&!panel.open);
    panel.open=true;
    await new Promise(resolve=>window.setTimeout(resolve,5));
};
function input(selector,value,type='input'){
    const element=select(selector);
    element.value=value;
    element.dispatchEvent(new window.Event(type,{bubbles:true}));
}
const search=text=>input('[data-amp-search]',text);
const activeClasses=()=>select('.amp-classes').textContent;
const fields=()=>Array.from(root.querySelectorAll('tbody tr'),tr=>[...tr.cells].map(td=>td.textContent.trim()));
const picks=()=>Array.from(root.querySelectorAll('button[data-amp-pick]'),b=>b.dataset.ampPick);
const restrictions=()=>Array.from(root.querySelectorAll('button[data-amp-pick]'),b=>b.querySelector('.amp-restriction')?.textContent??'');
const selected=()=>select('.amp-preview button[aria-pressed=true]');
const extras=()=>select('.amp-extras').textContent;
for(const bad of [missing,unknown,ammo,unknownClasses,later,weapon('Statless',{})])assert(!row(bad,true).includes('data-amp-host'));
assert(!row(sword,false).includes('data-amp-host'));
assert.equal(amplificationBonuses(sword.stats,missing.stats),null);
await open(sword,['MNK','RNG']);
assert.equal(select('.amp-preview select'),null);
assert.equal(activeClasses(),'MNK / RNG');
assert.deepEqual(fields().map(cols=>cols.slice(1)),[['31','0.775','-3'],['34','0.850','—'],['36','0.900','+2']]);
assert.deepEqual(picks(),['Test blade']);
assert.match(root.textContent,/\+2 DMG vs own/);
assert.deepEqual(restrictions(),['RNG only']);
for(const change of ['+1 Heroic STR','+1 Heroic WIS','+10 HP','-5 SV Disease'])assert(extras().includes(change),change);
assert.doesNotMatch(extras(),/HASTE|SV Void/,'Haste does not transfer and the Void bonus is unchanged');
assert.equal(scaledItemStats(sword,11,{amplified:true,amplificationDonor:blade.stats}).DMG,36);
search('blade');
assert.deepEqual(picks(),['Test blade'],'Search must enforce the selected class');
for(const query of ['future','missing','heavy','unknown','arrow']){
    search(query);
    assert.deepEqual(picks(),[]);
}
await open(sword,['WAR']);
assert.equal(select('[data-amp-search]').value,'');
assert.equal(selected().dataset.ampRow,'own','Keep own when another donor only ties');
assert.match(root.textContent,/Own ties for best/);
search('heavy');
assert.deepEqual(fields().at(-1).slice(1),['32','0.800','-2']);
search('fine dagger');
assert.deepEqual(picks(),['Fine dagger']);
assert.doesNotMatch(extras(),/AC |MP |END |Backstab/);
select('[data-amp-reset]').click();
assert.equal(selected().dataset.ampRow,'own');
await open(hammer);
assert.equal(fields()[1][1],'9');
search('test sword');
assert.deepEqual(picks(),['Test sword','Test sword (final)'],'Keep same-name variants distinguishable');
select('[data-amp-pick="Test sword (final)"]').click();
assert.equal(selected().dataset.ampPick,'Test sword (final)');
assert.equal(window.document.activeElement,selected());
assert.equal(fields().at(-1)[1],'12','Exact halves round down');
await open(hammer);
assert.equal(selected().dataset.ampPick,'Test sword (final)','Preserve selection on renderer refresh');
assert.equal(select('[data-amp-search]').value,'test sword');
await open(hammer,['MNK']);
search('blade');
assert.deepEqual(picks(),[other.name]);
assert.equal(root.querySelector('tbody th b'),null,'Donor name is inert text');
await open(blade);
assert.equal(select('[data-amp-class]'),null);
assert.equal(activeClasses(),'Any shared class');
search('test sword (final)');
assert.deepEqual(fields().at(-1).slice(1),['27','1.286','Tie']);
assert.match(extras(),/\+5 SV Disease/);
await open(dagger);
select('[data-amp-row="own"]').click();
for(const gain of ['+1 AC','+10 MP','+4 END','+2 Backstab DMG'])assert(extras().includes(gain),gain);
assert.deepEqual(settings,{era:'Classic',itemTier:3,itemAmplified:false});
assert.deepEqual(items,original);

// A fresh catalog must invalidate any earlier choices, top results and draft searches.
items=[hammer,blade];
await open(hammer);
assert.deepEqual(picks(),[]);
assert.match(root.textContent,/Own is best/);
const ranked=[
    weapon('Maul',{DMG:51,DELAY:53},['WAR','SHD']),
    weapon('Spade',{DMG:39,DELAY:43},['ALL']),
    weapon('Bo Staff',{DMG:42,DELAY:35},['MNK']),
    weapon('Rod',{DMG:60,DELAY:40,SV_MAGIC:10},['NEC']),
    {...weapon('Event bow',{DMG:175,DELAY:20}),notes:'Obtained during a GM event.'},
    {...weapon('Artifact',{DMG:90,DELAY:12}),displayLines:['MAGIC ITEM, ARTIFACT, No Trade']},
    {...weapon('Excluded',{DMG:90,DELAY:12},['ALL','NEC','SHM','WAR','SHD','MNK']),displayLines:['Class: ALL EXCEPT WAR NEC SHD MNK SHM']},
    weapon('Duplicate',{DMG:100,DELAY:10}), weapon('Duplicate',{DMG:125,DELAY:10})
];
items=[hammer,...ranked];
await open(hammer,['NEC']);
assert.deepEqual(fields()[2].slice(1),['26','0.433','+17']);
assert.equal(selected().dataset.ampPick,'Rod');
assert.match(extras(),/\+2 SV Magic/);
for(const [code,damage] of [['WAR','20'],['MNK','22'],['SHM','19'],['NEC','26']]){
    await open(hammer,[code]);
    assert.equal(fields()[2][1],damage,code);
}
await open(hammer,['RNG']);
assert.match(root.textContent,/unavailable to your classes/);
assert.equal(activeClasses(),'RNG');
assert.equal(select('[data-amp-search]'),null);
assert.deepEqual(picks(),[]);
await open(hammer);
assert.equal(activeClasses(),'Any shared class');
assert.deepEqual(picks(),['Rod','Bo Staff','Maul'],'Without a profile, include every class shared by the host and donor');
await open(hammer,['WAR','MNK']);
assert.deepEqual(picks(),['Bo Staff','Maul','Spade']);
assert.equal(selected().dataset.ampPick,'Bo Staff');
assert.deepEqual(restrictions(),['MNK only','WAR / SHD',''],'Show the full resulting restrictions, including classes outside the build, only when narrowed');
search('Rod');
assert.deepEqual(picks(),[]);
await open(hammer,['WAR','NEC']);
assert.equal(select('[data-amp-search]').value,'','Changing only the second class refreshes the search');
assert.deepEqual(picks(),['Rod','Maul','Spade']);
plans.classes=['Warrior','Monk','Necromancer'];
await open(hammer,['WAR']);
assert.equal(activeClasses(),'WAR / MNK / NEC','Matched character classes take priority over narrower item filters');
assert.deepEqual(picks(),['Rod','Bo Staff','Maul']);
search('spade');
assert.deepEqual(picks(),['Spade']);
plans.scopeRevision=1;
await open(hammer,['WAR']);
assert.equal(select('[data-amp-search]').value,'','A different profile with the same classes starts fresh');
assert.deepEqual(picks(),['Rod','Bo Staff','Maul']);
plans.classes=['unknown'];
await open(hammer,['WAR']);
assert.deepEqual(picks(),[],'Unknown saved classes must never broaden the comparison');
assert.match(root.textContent,/Review your saved classes/);
plans.classes=[];
await open(hammer,['SHM','RNG']);
assert.deepEqual(picks(),['Spade'],'RNG can use the ALL EXCEPT donor but not this host and SHM cannot use that donor');
assert.deepEqual(restrictions(),[''],'An unrestricted donor retains every class on the weapon');

const host=weapon('Bard weapon',{DMG:4,DELAY:60},['BRD','ROG','ENC']);
const restricted=weapon('Rogue donor',{DMG:60,DELAY:40},['SHM','ROG','BER']);
const compatible=weapon('Bard donor',{DMG:42,DELAY:35},['BRD','ENC','WAR']);
items=[host,restricted,compatible];
for(const combo of [['BRD','WAR','ENC'],['BRD','SHM','ENC']]){
    plans.classes=combo;
    await open(host,['ROG']);
    assert.deepEqual(picks(),['Bard donor'],'Using the two weapons separately does not make the amplified result usable');
    assert.deepEqual(restrictions(),['BRD / ENC']);
    assert.doesNotMatch(root.textContent,/Rogue donor/);
    search('Rogue donor');
    assert.deepEqual(picks(),[],'Manual search must apply the same restriction');
    assert.match(root.textContent,/No eligible donor matches/);
}
plans.classes=['BRD','SHM','ROG'];
await open(host,['BRD']);
assert.equal(selected().dataset.ampPick,'Rogue donor');
assert.deepEqual(restrictions(),['ROG only','BRD / ENC']);
assert.match(selected().textContent,/After amplification, usable by ROG only/);
search('Rogue donor');
assert.deepEqual(picks(),['Rogue donor']);
assert.deepEqual(restrictions(),['ROG only']);
plans.classes=[];
await open(host);
assert.deepEqual(restrictions(),['ROG only','BRD / ENC'],'When browsing without a build, the resulting restrictions are still visible');

// A weapon may lose slots, but can never inherit additional slots from a donor.
const mixed={...sword,slots:['PRIMARY','RANGE']};
const bow={...weapon('Bow',{DMG:50,DELAY:20},['WAR']),slots:['RANGE']};
const secondary={...weapon('Offhand',{DMG:100,DELAY:10}),slots:['SECONDARY']};
const unlisted={...secondary,name:'Unlisted',wikiTitle:'Unlisted',slots:undefined};
const primary=weapon('Mace',{DMG:30,DELAY:20},sword.classes);
items=[mixed,bow,secondary,primary,unlisted];
await open(mixed,['WAR']);
assert.deepEqual(picks(),['Bow','Mace']);
assert.deepEqual(restrictions(),['WAR only · Ranged only','Primary only']);
search('Offhand');
assert.deepEqual(picks(),[]);
assert.equal(selected().dataset.ampRow,'own');
search('Mace');
assert.deepEqual(restrictions(),['Primary only']);
await open(primary,['WAR']);
search('Bow');
assert.deepEqual(picks(),[],'Ranged-only donors must not appear in primary searches');
search(sword.name);
assert.deepEqual(restrictions(),[''],'A broader donor cannot give a primary weapon Range');
assert.deepEqual(primary.slots,['PRIMARY']);
await open(bow,['WAR']);
search(sword.name);
assert.deepEqual(picks(),[sword.name]);
assert.deepEqual(restrictions(),['']);
await open(mixed,['RNG']);
assert.deepEqual(picks(),['Mace'],'Class compatibility still applies after checking slots');

items=[sword,...[0,1,2,3,4].map(i=>weapon('Rival '+i,{DMG:20,DELAY:20,HP:i*10}))];
await open(sword);
assert.deepEqual(picks(),['Rival 4','Rival 3','Rival 2']);
assert.match(root.textContent,/5 donors tied for best/);
select('[data-amp-step="1"]').click();
assert.deepEqual(picks(),['Rival 1','Rival 0']);
assert.equal(selected().dataset.ampPick,'Rival 1');
select('[data-amp-reset]').click();
assert.equal(selected().dataset.ampPick,'Rival 4');
select('[data-amp-row="empty"]').click();
assert.match(extras(),/-2 SV Void/);
settings.era='Later';
assert(!row(sword,true).includes('data-amp-host'));
window.close();
console.log('Amplification recommendations: class, era, event, ranking, pagination, stat tradeoffs, search, tie and refresh checks passed.');
