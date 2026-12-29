import assert from 'node:assert/strict';
import {createUpgradeSources} from '../app/upgrade-sources.js';

const pack={
    zones:[{name:'Synthetic Vale',wikiTitle:'The Vale',aliases:['vale']},{name:'Other Vale'}],
    npcs:[
        {name:'Keeper',wikiTitle:'The Keeper',zone:'Synthetic Vale',aliases:['Guardian']},
        {name:'Keeper',wikiTitle:'Keeper (Elsewhere)',zone:'Other Vale'},
        {name:'Keeper',wikiTitle:'Keeper (Raid)',zone:'Synthetic Vale',instanceType:'raid'}
    ],
    observedDrops:{
        Keeper:[
            {zone:'vale',instance:'normal',items:[{item:'Second Gem',reports:2},{item:'Flawed Gem',reports:-1}]},
            {zone:'Synthetic Vale',instance:'normal',items:[{item:'Second Gem',reports:3},{item:'Flawed Gem',reports:0}]},
            {zone:'vale',instance:'unknown',items:[{item:'Second Gem',reports:1}]},
            {zone:'vale',instance:'raid',items:[{item:'Second Gem',reports:7}]}
        ]
    },
    items:[
        {name:'First Gem',dropSources:[
            {name:'Keeper',zone:'vale'},
            {name:'GUARDIAN',zone:'The Vale'},
            {name:'keeper',zone:'Other Vale'},
            {name:'Keeper',zone:'Synthetic Vale',raidInstance:true},
            {name:'Another display name',zone:'vale',instanceType:'raid',lootSources:[{field:'known_loot',wikiTitle:'Keeper (Raid)'}]}
        ]},
        {name:'Second Gem',acquisitionSources:[{kind:'related',name:'Turn-in quest',wikiTitle:'Turn-in quest'}]},
        {name:'Flawed Gem'},
    ]
};
const before=structuredClone(pack);
const sourcesFor=createUpgradeSources(pack);
const first=sourcesFor(pack.items[0]);
assert.deepEqual(first.map(s=>[s.zone,s.zoneTitle,s.wikiTitle,s.raid]),[
    ['Synthetic Vale','The Vale','The Keeper',false],
    ['Other Vale','Other Vale','Keeper (Elsewhere)',false],
    ['Synthetic Vale','The Vale','Keeper (Raid)',true]
]);
assert.equal(first,sourcesFor(pack.items[0]),'Cached for this catalog item');
assert.deepEqual(sourcesFor(pack.items[1]).map(s=>[s.kind,s.instance,s.reports]),[
    ['reported','normal',5],['reported','unknown',1],['reported','raid',7],['related','normal',undefined]
]);
assert.deepEqual(sourcesFor(pack.items[2]),[]);
assert.deepEqual(pack,before,'Source projection leaves the snapshot unchanged');

const find=item=>sourcesFor({name:'Sample Sword',wikiTitle:'Sword page',...item});
assert.deepEqual(find({dropSources:[{name:'Unknown'},{name:'Keeper Pet'},{name:'Which mobs?'},{name:'No longer drops.'}]}),[]);
assert.equal(find({dropSources:[{name:'Keeper'}]})[0].wikiTitle,'Sword page','Ambiguous NPC names cannot choose a page');
assert.equal(find({dropSources:[{name:'Ground Spawn',zone:'vale'}]})[0].kind,'other');
assert.deepEqual(find({dropSources:[
    {name:'Same name',wikiTitle:'First One'},{name:'Same name',wikiTitle:'First one'}
]}).map(s=>s.wikiTitle),['First One','First one']);
const acquired=find({acquisitionSources:[
    {kind:'vendor',zone:'vale',name:'Smith',wikiTitle:'Town Smith'},
    {kind:'vendor',zone:'The Vale',name:'A smith',wikiTitle:'Town Smith'},
    {kind:'quest',name:'New reward',wikiTitle:'A quest'},
    {kind:'related',name:'Quest link',wikiTitle:'A quest'},
    {kind:'craft',name:'Smithing',wikiTitle:'Smithing'},
    {kind:'related',name:'Another quest',wikiTitle:'Another quest'},
    {kind:'ingredient',name:'Unrelated use'}
]});
assert.deepEqual(acquired.map(s=>s.kind),['vendor','quest','craft','related']);
assert.equal(acquired[0].zoneTitle,'The Vale');

assert.equal(find({contributionCard:{questContext:true}})[0].kind,'related');
assert.equal(find({notes:'{{Item Lore|Old blade}} Made with gnome cultural tinkering.'})[0].kind,'craft');
assert.equal(find({notes:'Purchased from an armorer.'})[0].kind,'vendor');
assert.equal(find({notes:'This is a quest reward from Joint Effort.'})[0].kind,'quest');
assert.equal(find({notes:'Given by a merchant in the village.'})[0].name,'Given by a merchant in the village.');
assert.deepEqual(find({notes:'Not to be confused with another blade that drops from a guard.',uses:[{kind:'quest',confirmed:true}]}),[]);
assert.deepEqual(find({notes:'{{Item Lore|Crafted by the gods}}'}),[]);
assert.deepEqual(find({notes:'Obtained from a goblin?'}),[]);
assert.deepEqual(createUpgradeSources()({name:'Second Gem'}),[],'No source data is shared across snapshots');
console.log('Upgrade sources passed. NPC and zone aliases, separate raid scopes, vendor and quest references, fallback notes, and reported drops verified.');
