import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {groupSpellLoot,intelLootResponse,isSpellScroll} from '../app/spell-loot.js';
import {intelNpcKey,renderIntel} from '../app/overlay.js';

import index from '../app/spell-loot-levels.json' with {type:'json'};

assert(Object.keys(index).length > 1400);
for (const [name, entry] of Object.entries(index)) {
    assert(isSpellScroll(name), name);
    assert.deepEqual(Object.keys(entry).sort(), ['max','min','wikiTitle']);
    assert(Number.isSafeInteger(entry.min) && Number.isSafeInteger(entry.max));
    assert(entry.min >= 1 && entry.min <= entry.max && entry.max <= 65, name);
    assert(entry.wikiTitle.length > 0 && !/[<>[\]{}|#]/.test(entry.wikiTitle), name);
}
assert.deepEqual(index['Spell: Torpor'], {min:60,max:60,wikiTitle:'Torpor'});
assert.equal(index['Spell: Tears of Prexus'].wikiTitle, 'Spell:Tears of Prexus');
assert.equal(index['Spell: Vocarate: Air'].min, 53);
assert.deepEqual(index["Spell: Nature Walker's Behest"], index['Spell: Nature Walkers Behest']);
assert.equal(index['Spell: Improved Superior Camo'], undefined, 'Unresolved class levels are not guessed');

const normal={name:'Synthetic Scholar',zone:'Quiet Library',spellLoot:['Spell: Lens','Spell: Lull','Spell: Lull','Spell: Unknown','Fire','Spells']};
const raid={name:normal.name,zone:normal.zone,instanceType:'raid'};
const levels={
    'Spell: Lens':{min:51,max:58,wikiTitle:'Lens'},
    'Spell: Lull':{min:60,max:60,wikiTitle:'Lull'},
    'Spell: Unknown':{min:70,max:12},
    'Spell: Ice':{min:40,max:40,wikiTitle:'Ice'}
};
const rich={name:'Spell: Lens',wikiTitle:'Spell: Lens',iconId:3,advice:{trackable:true}};
const gear={name:'Scroll of Fire',effect:'Spell: Ice',notes:'Spell: Ice',stats:{HP:20}};
const reports=(instance,zone,...names)=>({instance,zone,items:names.map(item=>({item,reports:1}))});
const observations={
    [normal.name]:[
        reports('normal',normal.zone,'Spell: Lens','Spell: Lull','Spell: Echo','Spell: Echo','Spell: <script>'),
        reports('normal','Quiet Library East','Spell: Ice'),
        reports('unknown',normal.zone,'Spell: Fire'),
        reports('raid',normal.zone,'Spell: Ice'),
        {instance:'normal',zone:normal.zone,items:[{item:'Spell: Absent',reports:0}]}
    ],
    'Synthetic scholar':[reports('normal',normal.zone,'Spell: Wrong case')]
};
const input=JSON.stringify({normal,rich,gear,observations});
const group=groupSpellLoot(normal,[rich,gear],observations,levels);
assert.deepEqual(group.items,[gear]);
assert.equal(group.label,'Level 51-60 Spells');
assert.deepEqual(group.spells.map(s=>s.name),['Spell: Lens','Spell: Lull','Spell: Echo','Spell: Unknown']);
assert.equal(group.spells[0].item,rich);
assert.equal(group.spells[1].wikiTitle,'Lull');
assert.deepEqual(group.spells.map(s=>s.observed),[false,false,true,false]);
assert.equal(JSON.stringify({normal,rich,gear,observations}),input,'Grouping cannot promote reports into item or authored source evidence');
assert.equal(groupSpellLoot(raid,[],observations,levels).label,'Level 40 Spells');
assert.equal(groupSpellLoot({...raid,instanceType:'unknown'},[],observations,levels).label,'');
assert.equal(groupSpellLoot(raid,[rich],null,levels).label,'Level 51-58 Spells','Legacy rich scrolls still group');
assert.equal(groupSpellLoot({...raid,spellLoot:['Spell: Unknown']},[]).label,'Spells');
assert.equal(groupSpellLoot(raid,[gear],null,levels).label,'','An effect alone is not loot');
const alias="Spell: Al'Kabor", reported='Spell: Al`Kabor', card={name:'Spell: Al’Kabor'};
const sameArticle=Object.fromEntries([alias,reported,card.name].map(name=>[name,{min:58,max:58,wikiTitle:"Al'Kabor"}]));
const aliasGroup=(items,index)=>groupSpellLoot({...normal,spellLoot:[alias]},items,
    {[normal.name]:[reports('normal',normal.zone,reported)]},index).spells;
assert.deepEqual(aliasGroup([],sameArticle).map(row=>[row.name,row.observed]),[[alias,false]],'Authored spell beats a reported alias');
assert.deepEqual(aliasGroup([card],sameArticle).map(row=>row.item),[card],'A rich scroll card beats both aliases');
assert.equal(aliasGroup([],{}).length,2,'Punctuation alone cannot prove spell identity');
for(const text of ['Spell: ','Casts Spell: Ice','Scroll of Fire','Spell: [[Ice]]','Spell: Ice\n','Spells',null])assert(!isSpellScroll(text));

const response=intelLootResponse(group.items,group.spells,item=>({...item}));
const source={id:'n',name:normal.name,spellLabel:group.label,dropCount:1,drops:[gear]};
const intel={zone:normal.zone,npcs:[source]},key=intelNpcKey(source,intel);
const html=options=>JSDOM.fragment(renderIntel(intel,options));
const initial=html();
assert.equal(initial.querySelector('.spell-loot summary').textContent,group.label);
assert(!initial.querySelector('.spell-loot').open);
assert(!initial.querySelector('[data-spell]'),'Initial snapshot only needs the heading');
const opened=new Set([initial.querySelector('.spell-loot').dataset.spellSource]);
const loaded=html({openSpells:opened,expanded:new Set([key]),dropCache:new Map([[key,response]])});
assert(loaded.querySelector('.spell-loot').open);
assert.equal(loaded.querySelectorAll('.npc-drop-list .item-card').length,1);
assert.equal(loaded.querySelectorAll('.spell-loot .item-card').length,1,'The rich card remains available once, inside the group');
assert.equal(loaded.querySelector('.spell-loot .item-meta').textContent,'Level 51-58');
const target=loaded.querySelector('.spell-loot [data-item-hover]');
assert.equal(response.items[Number(target.dataset.itemIndex)].name,rich.name);
assert(loaded.querySelector('.spell-loot .plan-star'));
assert.equal(loaded.querySelectorAll('.spell-row small').length,1);
assert.equal(loaded.querySelector('[data-spell="Spell: Lull"]').textContent,'Lull');
assert(!loaded.querySelector('.show-more-drops'));
assert(!JSDOM.fragment(renderIntel({...intel,npcs:[{...source,raidInstance:true}]},{openSpells:opened})).querySelector('.spell-loot').open);
assert(!JSDOM.fragment(renderIntel({...intel,crawlEnabled:true,npcs:[{...source,defeated:true}]})).querySelector('.spell-loot'));
console.log('NPC spell loot preserves scoped sources, levels, rich cards, lazy Intel indices and observation boundaries.');
