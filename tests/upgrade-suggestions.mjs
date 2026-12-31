import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {upgradeGear} from '../app/upgrade-gear.js';
import {UPGRADE_PRIORITIES,UPGRADE_EVIDENCE} from '../app/upgrade-priorities.js';
import {combatModel,handRating,blendedWeights,upgradeBand,rankUpgrades,upgradeChanges} from '../app/upgrade-scores.js';
import {mountUpgradeSuggestions,filterUpgrades} from '../app/upgrade-suggestions.js';

const close=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
assert.equal(Object.keys(UPGRADE_PRIORITIES).length,16);
assert(UPGRADE_EVIDENCE.items>0&&UPGRADE_EVIDENCE.profiles>0);
for(const [c,stats] of Object.entries(UPGRADE_PRIORITIES)){
    assert.equal(stats.HP,1,c);assert(stats.AC>0&&stats.RATIO>0);
    assert(Object.values(stats).every(Number.isFinite));
}
const combo=blendedWeights(['CLR','WAR','WAR']);
close(combo.AC,UPGRADE_PRIORITIES.WAR.AC*0.75+UPGRADE_PRIORITIES.CLR.AC*0.15);
const sample={
    WAR:{HP:1,STR:4,WIS:0,INT:0,MP:0,MANA_REGEN:0,HASTE:10,ATTACK_SPEED:10},
    ROG:{HP:1,STR:4,WIS:0,INT:0,MP:0,MANA_REGEN:0,HASTE:1,ATTACK_SPEED:1},
    CLR:{HP:1,STR:0,WIS:4,INT:0,MP:2,MANA_REGEN:20,HASTE:2,ATTACK_SPEED:2},
    WIZ:{HP:1,STR:0,WIS:0,INT:4,MP:3,MANA_REGEN:30,HASTE:0,ATTACK_SPEED:0},
    MAG:{HP:1,STR:0,WIS:0,INT:4,MP:1,MANA_REGEN:10,HASTE:0,ATTACK_SPEED:0}
};
const three=blendedWeights(['CLR','WAR','ROG'],sample);
assert.deepEqual(three,{HP:1,STR:3.6,WIS:3,INT:0,MP:1,MANA_REGEN:15,HASTE:7.9});
assert.deepEqual(three,blendedWeights(['?','ROG','CLR','ROG','WAR'],sample));
assert.equal(blendedWeights(['CLR'],sample).WIS,3);
assert.equal(blendedWeights(['WAR','ROG'],sample).MP,0);
assert.equal(blendedWeights(['CLR','WIZ','MAG'],sample).MP,2.5);
assert.equal(blendedWeights(['CLR','WIZ','MAG'],sample).MANA_REGEN,26.5);
assert.deepEqual(blendedWeights([],sample),{});
assert.deepEqual(combo,blendedWeights(['WAR','CLR']));
assert(UPGRADE_PRIORITIES.CLR.WIS>UPGRADE_PRIORITIES.WAR.WIS);
assert(UPGRADE_PRIORITIES.WIZ.MP>UPGRADE_PRIORITIES.WAR.MP);
assert.deepEqual([-5.01,-5,0,5,5.01,14.99,15,34.99,35].map(p=>upgradeBand(p)),['downgrade','sidegrade','sidegrade','sidegrade','upgrade','upgrade','significant','significant','extraordinary']);
for(const percent of [0,1,3,15,34,35,null])assert.equal(upgradeBand(percent,true),'best');

const item=(name,stats,extra={})=>({name,wikiTitle:name,era:'Classic',classes:['WAR'],slots:['FINGER'],stats,...extra});
const pack={meta:{version:'sample',currentEra:'Kunark'},npcs:[],zones:[],items:[
    item('Legacy resists',{HP:103},{displayLines:['SV.Cold: +7 SV. Disease: +5','Effect: SV.Fire: +90']}),
    item('Plain',{HP:100}),item('Better',{HP:103}),item('Equal',{HP:100}),item('Weaker',{HP:80}),
    item('Strong',{HP:115}),item('Excellent',{HP:135}),item('Leading',{HP:150}),item('Best',{HP:140},{classes:['CLR']}),
    item('Also best',{HP:140}),item('Out of era',{HP:300},{era:'Velious'}),item('Bad class',{HP:301},{classes:['NEC']}),
    item('Text',{HP:15},{displayLines:['Attack: +30 Haste: 40%','Accuracy: +2.5%','Effect: Lightning Attack: +60']}),
    item('Haste',{HP:50,HASTE:40},{slots:['HEAD']}),item('Faster',{HP:54,HASTE:41},{slots:['HEAD']}),
    item('Other haste',{HASTE:35},{slots:['NECK']}),item('Any sword',{DMG:44,DELAY:20,HP:101},{slots:['PRIMARY']}),
    item('Sword',{DMG:20,DELAY:25},{slots:['PRIMARY']}),item('Shield',{AC:30},{slots:['SECONDARY']}),
    item('Maul',{DMG:21,DELAY:25},{slots:['PRIMARY'],twoHanded:true}),
    item('Great Maul',{DMG:50,DELAY:25},{slots:['PRIMARY'],twoHanded:true}),
    item('A <band>',{HP:105},{dropSources:[{name:'Keeper <svg>',zone:'Test Zone',raidInstance:true}]})
]};
const equipment={finger1:'Plain',head:'Haste',neck:'Other haste',primary:'Sword',secondary:'Shield',any1:'Plain'};
const snapshot={metadata:{classes:['WAR','CLR'],level:50,name:'Tester'},equipment,
    candidates:[...new Set(Object.values(equipment))].map(id=>({id,name:id+' +11',tier:11,observedStats:{HP:9999},augments:[{}]}))};
const gear=upgradeGear({pack,snapshot}),ranking=rankUpgrades(gear);
const table=rankUpgrades(gear,{includeDowngrades:true});
const legacy=table.rows.find(row=>row.option.name==='Legacy resists');
assert.equal(legacy.option.stats.SV_COLD,7);
assert.equal(legacy.option.stats.SV_DISEASE,5);
assert.equal(legacy.option.stats.SV_FIRE,undefined);
const loss=table.rows.find(row=>row.slot.id==='finger1'&&row.option.name==='Weaker');
assert.equal(loss.percent,-20);assert.equal(loss.band,'downgrade');assert.equal(loss.best,false);
assert.deepEqual(table.rows.filter(row=>row.best).map(row=>row.option.name),ranking.rows.filter(row=>row.best).map(row=>row.option.name));
const find=(name,slot='finger1')=>ranking.rows.find(r=>r.option.name===name&&r.slot.id===slot);
for(const [name,band] of Object.entries({Better:'sidegrade',Equal:'sidegrade',Strong:'significant',Excellent:'extraordinary',Best:'extraordinary','Also best':'extraordinary',Leading:'best'})){
    const row=find(name);assert.equal(row.band,band,name);assert.equal(row.before.score,100*combo.HP);
    close(row.percent,100*(row.after.score/row.before.score-1));
}
for(const name of ['Weaker','Bad class','Plain','Out of era'])assert(!find(name));
const changed=upgradeChanges(find('Better'));
assert.deepEqual(changed.map(c=>[c.key,c.delta]),[['HP',3]]);
close(changed[0].points,3*combo.HP);
close(find('Faster','head').gain,4*combo.HP+combo.HASTE);
close(find('Any sword','any1').gain,combo.HP);
assert(table.rows.find(r=>r.slot.id==='primary'&&r.option.name==='Maul').after.stats.HAND_RATING>0);
const two=find('Great Maul','primary');
assert.equal(two.replaced.length,2);const model=combatModel(['WAR','CLR'],50);
close(two.before.score,combo.RATIO*(40+12.5)/25*model.primary+30*combo.AC);
close(two.after.score,combo.RATIO*(100+17.1875)/25*model.primary);
const melee=combatModel(['BER','MNK','ROG'],50),rounds=1+0.6+0.6/9;
close(melee.primary,rounds);close(melee.secondary,1.6*252/400);
const club={twoHanded:true,stats:{DMG:45,DELAY:52}};
close(handRating(melee,club,'primary'),(90+34.375)/52*rounds);
close(handRating(melee,club,'secondary'),90/52*melee.secondary);
close(handRating(combatModel(['BER'],50),club,'secondary'),0);
close(handRating(combatModel(['WIZ'],27),club,'primary'),90/52);

// The same base item can be an earring, a hand weapon or a ranged weapon.
// Its damage must follow the chosen placement on both sides of a swap.
const multiSlot={slots:['EAR','PRIMARY','SECONDARY','RANGE'],classes:['ALL']};
const placements={items:[
    item('Current',{DMG:5,DELAY:25,BACKSTAB_DMG:5,HP:100},multiSlot),
    item('Fang',{DMG:10,DELAY:26,BACKSTAB_DMG:10,HP:90},multiSlot),
    item('Plain',{HP:120},multiSlot)
]};
function swaps(classes,id){
    const equipped={equipment:{[id]:'worn'},candidates:[{id:'worn',name:'Current'}]};
    const choices=upgradeGear({pack:placements,snapshot:equipped,classes});
    return rankUpgrades(choices,{includeDowngrades:true}).rows.filter(r=>r.slot.id===id);
}
for(const classes of [['BER','MNK','ROG'],['WAR','RNG','ROG'],['RNG']]){
    for(const id of ['ear1','ear2','any1','range','primary','secondary']){
        const options=swaps(classes,id),fang=options.find(row=>row.option.name==='Fang');
        assert(fang,id);
        if(id==='primary'||id==='secondary'){
            assert(fang.before.stats.HAND_RATING>0&&fang.after.stats.HAND_RATING>0);
            if(classes.includes('ROG'))assert.equal(fang.after.stats.BACKSTAB_DMG,10);
        }else if(id==='range'&&classes.includes('RNG')){
            close(fang.before.stats.RATIO,5/25);
            close(fang.after.stats.RATIO,10/26);
            close(fang.gain,(10/26-5/25)*fang.weights.RATIO-10*fang.weights.HP);
        }else{
            close(fang.percent,-10);
            assert.deepEqual(upgradeChanges(fang).map(change=>change.key),['HP']);
            assert.equal(options.find(row=>row.best).option.name,'Plain');
            assert.equal(fang.best,false);
        }
    }
}
const pair=upgradeGear({pack:{items:[
    item('Main',{DMG:12,DELAY:19},{slots:['PRIMARY']}),
    item('Off',{DMG:13,DELAY:27},{slots:['SECONDARY']}),
    item('Alternative',{DMG:14,DELAY:19},{slots:['PRIMARY']}),
    item('Two hands',club.stats,{slots:['PRIMARY'],twoHanded:true,displayLines:['Combat Effect: Strike','Effect: Lift']}),
    item('Plain hands',club.stats,{slots:['PRIMARY'],twoHanded:true})
]},snapshot:{metadata:{classes:['WAR','MNK','ROG'],level:50},equipment:{primary:'a',secondary:'b'},
    candidates:[{id:'a',name:'Main'},{id:'b',name:'Off'}]}});
const weapons=rankUpgrades(pair,{includeDowngrades:true}).rows.filter(r=>r.slot.id==='primary');
const effect=weapons.find(r=>r.option.name==='Two hands'),plain=weapons.find(r=>r.option.name==='Plain hands');
close(effect.before.stats.HAND_RATING,(24+9.5)/19*rounds+26/27*melee.secondary);
close(weapons.find(r=>r.option.name==='Alternative').after.stats.HAND_RATING,(28+9.5)/19*rounds+26/27*melee.secondary);
close(effect.after.score,plain.after.score*1.05);
close(effect.gain,upgradeChanges(effect).reduce((sum,r)=>sum+r.points,0));
assert.equal(effect.replaced.length,2);
assert(Math.abs(effect.after.stats.HAND_RATING-plain.after.stats.HAND_RATING)<1e-6);
assert(!rankUpgrades(gear,{locks:['secondary']}).rows.some(r=>r.slot.id==='primary'&&r.option.twoHanded));
const text=gear.slots.find(s=>s.id==='finger1').options.find(o=>o.name==='Text');
assert.equal(text.stats.ATK,30);assert.equal(text.stats.ACCURACY,2.5);assert.equal(text.stats.HASTE,40);
const scored=(hp)=>item(String(hp),{HP:hp});
const [inactive]=rankUpgrades({classes:['ROG'],slots:[{id:'range',
    current:item('Bow',{DMG:10,DELAY:30}),options:[item('Other bow',{DMG:25,DELAY:30})]
}]},{includeDowngrades:true}).rows;
assert.equal(inactive.gain,0);
assert.equal(inactive.percent,null);
assert.equal(inactive.band,'sidegrade');
const rankedSlot=(hp,options)=>rankUpgrades({classes:['WAR'],slots:[{
    id:'x',current:hp===null?null:scored(hp),empty:hp===null,options:options.map(scored)
}]}).rows.map(r=>[r.percent,r.band]);
assert.deepEqual(rankedSlot(100,[99,100,100]),[[0,'best'],[0,'best'],[-1,'best']],'Tied best options can match worn gear');
assert.deepEqual(rankedSlot(100,[100,101,102]),[[2,'best'],[1,'best'],[0,'best']]);
assert.deepEqual(rankedSlot(100,[94,95,99]),[[-1,'best'],[-5,'best']],'Compare to worn gear when it leads');
assert.deepEqual(rankedSlot(100,[94,95,105,106,189,190,200]),[[100,'best'],[90,'best'],[89,'extraordinary'],[6,'upgrade'],[5,'sidegrade'],[-5,'sidegrade']]);
assert.deepEqual(rankedSlot(180,[190,200]).map(row=>row[1]),['best','best'],'Use final score, not gain, for the 5% range');
const hand=rankUpgrades({classes:['WAR'],slots:[{id:'primary',current:scored(100),options:[
    scored(110),scored(109),{...scored(200),displaced:[scored(80)]}
]}]});
assert.deepEqual(hand.rows.map(row=>row.best),[true,true,false],'A retained offhand counts in the final comparison');
assert.deepEqual(rankedSlot(null,[99,100]),[[null,'best'],[null,'best']],'The same range applies to empty slots');
const zero=rankUpgrades({classes:['WAR'],slots:[{id:'x',current:{stats:{HP:-2}},options:[text]}]}).rows[0];
assert.equal(zero.percent,null);assert.equal(zero.band,'best');assert(Number.isFinite(zero.gain));

const rows=ranking.rows.map(r=>({...r,search:r.option.name.toLowerCase()}));
const filtered=filterUpgrades(rows,{query:'excellent',slot:'finger1'},()=>true);
assert.equal(filtered.matches[0].band,'extraordinary','A filter must not change the slot winner');
const each=filterUpgrades(rows,{query:'better',sort:'each'},()=>true);
assert.deepEqual(each.matches.map(x=>x.slot.id).sort(),['any1','finger1']);

const dom=new JSDOM('<main></main>',{url:'http://localhost/'});
const root=dom.window.document.querySelector('main'),$=s=>root.querySelector(s);
const plans={matched:false,id:'one',revision:1,data:{snapshot,profile:'two'},get:()=>({locks:[],stars:[]}),owned:()=>null};
const view=mountUpgradeSuggestions(root,{plans,itemIconHtml:()=>'',wikiUrl:title=>'https://eqlwiki.com/'+encodeURIComponent(title)});
const args={pack,profile:{classes:['WAR','CLR']},era:'Classic'};
const wait=()=>new Promise(done=>setTimeout(done,15));
view.render(args);await wait();
assert(root.textContent.includes('matches your active log'));assert(!root.textContent.includes('Plain'));
plans.matched=true;plans.data.profile='one';
view.render(args);await wait();
assert($('.up-row'));assert(!root.querySelector('svg'));
assert($('.up-help').textContent.includes('75%, 90% or 100%'));
assert($('.up-help').textContent.includes('Mana averages the two highest weights'));
assert($('.up-help').textContent.includes('only if your classes include Ranger'));
const search=$('[data-up-search]');
search.value='keeper test zone';search.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
assert.equal(root.querySelectorAll('.up-row').length,1);
assert($('.up-row').textContent.includes('A <band>'));
$('.up-row summary').click();await wait();
assert($('.up-detail').textContent.includes('Keeper <svg>'));assert(!root.querySelector('svg'));
view.render(args);assert($('.up-row details').open);
$('.up-legend [data-band="best"]').click();assert(!$('.up-row'));
$('.up-legend [data-band="best"]').click();assert($('.up-row'));
view.render({...args,profile:{classes:['CLR']}});await wait();
assert(!$('.up-row'),'The class combination changed');
plans.matched=false;view.render(args);
assert(!root.textContent.includes('Tester'));assert(!root.textContent.includes('Plain'));
view.close();assert(root.hidden&&!root.children.length);dom.window.close();
console.log('Upgrade Suggestions passed. Blends, +0 bases, slot cost, haste, Any slots, bands, ties, filtering, safe markup and profile isolation verified.');
