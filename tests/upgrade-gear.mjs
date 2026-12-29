import assert from 'node:assert/strict';
import { upgradeGear } from '../app/upgrade-gear.js';

const ring=(name,hp,extra={})=>({name,wikiTitle:name,classes:['WAR'],slots:['FINGER'],stats:{HP:hp},era:'Classic',...extra});
const weapon=(name,twoHanded=false,extra={})=>ring(name,1,{
    slots:['PRIMARY','SECONDARY'],classes:['ALL'],displayLines:['Skill: '+(twoHanded?'2H':'1H')+' Blunt Atk Delay: 30'],
    stats:{DMG:twoHanded?20:10,HP:2},...extra
});
const pack={meta:{currentEra:'Kunark'},items:[
    ring('One',10,{aliases:["Keeper's Ring"]}),ring('Two',14,{displayLines:['Lore Equipped, No Trade']}),
    ring('Three',7,{era:'Kunark',classes:['CLR']}),ring('Too late',25,{era:'Velious'}),ring('Unknown era',25,{era:'Unknown'}),
    ring('Restricted',32,{classes:['ROG']}),ring('Unlisted',24,{classes:[]}),ring('Unusable',33,{classes:['NONE']}),
    ring('Exception',40,{classes:['ALL','WAR','CLR'],displayLines:['Class: ALL EXCEPT WAR CLR']}),
    ring('Elf',2,{displayLines:['Race: DEF HEF']}),ring('Human',5,{races:['HUM']}),
    ring('Excluded elf',18,{displayLines:['Race: ALL except DEF']}),
    ring('Restricted level',5,{displayLines:['Required level of 46.']}),
    ring('High level effect',5,{displayLines:['Click Effect: Fade Required Level: 60']}),
    ring('GM prize',50,{notes:'Obtained during a GM event.'}),ring('Unavailable',55,{available:false}),
    ring('Snack',20,{displayLines:['This is a snack size food.']}),ring('Socket (Exaltation)',75),ring('Inaccurate +9',88),ring('Arrow',15,{slots:['AMMO']}),
    ring('Thrown',15,{slots:['AMMO','RANGE'],skill:'Throwingv2'}),
    ring('Three',7,{classes:['CLR'],era:'Kunark'}),ring('Lost',3,{stats:{HP:null,WT:0.1}}),
    weapon('Club'),weapon('Pole',true),weapon('Pike',true),weapon('Sword'),weapon('Quest weapon'),weapon('Quest weapon (final)'),
    weapon('No delay',false,{displayLines:['Skill: 1H Blunt']}),
    ring('Shield',3,{slots:['SECONDARY']}),ring('Earring',3,{slots:['EAR']})
]};
const metadata={classes:['Warrior','CLR','war'],race:'Dark Elf',level:45};
const card=(name,id=name)=>({name,id,tier:11,observedStats:{HP:999},amplified:true,augments:[{stats:{HP:100}}]});
const snapshot={metadata,candidates:[card('Keeper’s Ring +11','r1'),card('Two','r2'),card('Club'),card('Shield')],
    equipment:{finger1:'r1',finger2:'r2',primary:'Club',secondary:'Shield'}};
const before=structuredClone({pack,snapshot});
const load=(updates={},settings={})=>upgradeGear({pack,snapshot:{...snapshot,...updates},...settings});
const at=(gear,id)=>gear.slots.find(slot=>slot.id===id);
const names=(gear,id)=>at(gear,id).options.map(option=>option.name).sort();
const option=(gear,id,name)=>at(gear,id).options.find(option=>option.name===name);

const gear=load();
assert.deepEqual(gear.classes,['WAR','CLR']);
assert.equal(at(gear,'finger1').current.stats.HP,10);
assert.equal(at(gear,'finger2').current.stats.HP,14);
assert.deepEqual(names(gear,'finger1'),['Elf','High level effect','Three']);
assert.deepEqual(names(gear,'finger2'),['Elf','High level effect','One','Three']);
assert(!at(gear,'ear1').empty&&!at(gear,'ear1').equipped);
assert(!at(gear,'ammo'));
assert.deepEqual(names(gear,'ear1'),['Earring']);
assert.deepEqual(names(gear,'ear2'),['Earring']);
assert.equal(option(gear,'primary','Pole').stats.DELAY,30);
assert.deepEqual(option(gear,'primary','Pole').displacedSlots,['secondary']);
assert.equal(option(gear,'primary','Pole').displaced[0],at(gear,'secondary').current);
assert(!option(gear,'secondary','Pole'));
for(const id of ['any1','any2']){
    assert.equal(option(gear,id,'Pole').twoHanded,true);
    assert(!option(gear,id,'Pole').displaced);
    assert(!option(gear,id,'Two')&&!option(gear,id,'Arrow')&&!option(gear,id,'Thrown'));
}
assert.deepEqual({pack,snapshot},before);
assert(!option(load({},{era:'Classic'}),'finger1','Three'));
const later=load({},{era:'Velious',level:46,race:'Human'});
assert(option(later,'finger1','Too late')&&option(later,'finger1','Human')&&option(later,'finger1','Restricted level'));
assert(!option(later,'finger1','Elf'));
assert(!load({},{classes:[]}).slots.some(slot=>slot.options.length));

const imported={importedAt:10,emptyEquipmentCount:22};
const twoHanded=load({equipment:{primary:'Pole'},candidates:[card('Pole')],inventoryExport:imported});
assert(at(twoHanded,'secondary').empty);
assert.deepEqual(option(twoHanded,'secondary','Shield').displacedSlots,['primary']);
assert(option(twoHanded,'primary','Pike')&&!option(twoHanded,'primary','Pike').displaced);
assert(at(twoHanded,'any1').empty&&!at(twoHanded,'charm').empty);
const missing=load({equipment:{primary:'Club',secondary:'missing'},inventoryExport:imported});
assert(at(missing,'secondary').unresolved&&!at(missing,'secondary').empty);
assert(!option(missing,'primary','Pole')&&option(missing,'primary','Sword'));
assert(!at(missing,'finger1').empty,'Incomplete equipment import cannot establish empty slots');
const ambiguous=load({equipment:{primary:'q'},candidates:[card('Quest weapon +11','q')]});
assert(at(ambiguous,'primary').unresolved&&!at(ambiguous,'secondary').options.length);
const copies=load({equipment:{finger1:'a',finger2:'b'},candidates:[card('One','a'),card('One','b')]});
assert.notEqual(at(copies,'finger1').current,at(copies,'finger2').current);
const cards=[{...card('Unlisted base','a'),baseStats:{HP:5},baseStatsComplete:true},card('Untrusted +11','b')];
const saved=load({equipment:{finger1:'a',finger2:'b'},candidates:cards});
assert.equal(at(saved,'finger1').current.stats.HP,5);
assert(at(saved,'finger2').unresolved);
const exactBase={id:'a',name:'Base plate',tier:0,observedStats:{AC:12},observedStatsComplete:true,augmentStatus:'none'};
const mixed=load({equipment:{chest:'a',head:'b'},candidates:[exactBase,{...exactBase,id:'b',name:'Base cap +11'}]});
assert.equal(at(mixed,'chest').current.stats.AC,12);
assert(at(mixed,'head').unresolved,'A tier marker conflicts with a tier-zero reading');
console.log('Upgrade gear passed for +0 normalization, aliases, class/race/level/era, paired and Any slots, lore, displaced hands, partial imports and uncertain bases.');
