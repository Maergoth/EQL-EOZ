import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {playerHighlights} from '../scripts/release-assets.mjs';
import {readFileSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {equippedBaseline,compareGear,highlights,itemKey} from '../app/gear-comparison.js';
import {addCopy,identity,logIdentity,createPlayerPlans} from '../app/player-plans.js';
import {planningCatalog,reportCounts,upgradeBudget} from '../app/item-planning.js';
import {createCampJournal,priceRecord,estimate,raidStatus} from '../app/camp-journal.js';
import {deathRecaps,reviewCombatants} from '../app/combat-review.js';
import {zoneJourney} from '../app/travel-planner.js';
import {zoneLinks} from '../app/zone-links.js';
import {EQLogParser} from '../app/parser.js';
import {itemMatchesClasses} from '../app/item-browse.js';
import {scaledItemStats} from '../app/item-scaling.js';

const candidate=(name,stats,slot='PRIMARY')=>({name,stats,slots:[slot],classes:['WAR'],contributionCard:{complete:true}});
const gear=(name,stats,slot='PRIMARY')=>({name,slots:[slot],id:name,observedStats:stats,tier:0,observedStatsComplete:true,augmentStatus:'none'});
const snapshot={metadata:{name:'Sample',server:'Blue',classes:['WAR','CLR','SHM']},equipment:{primary:'Sword',secondary:'Shield',finger1:'Ring',finger2:'Band'},
    candidates:[gear('Sword',{DMG:4,DELAY:60}),gear('Shield',{AC:12},'SECONDARY'),gear('Ring',{AC:6,HP:10},'FINGER'),gear('Band',{HP:6,AC:4},'FINGER')]};
const baseline=equippedBaseline(snapshot,()=>null);
const compare=(item,extra={})=>compareGear(item,baseline,{classes:snapshot.metadata.classes,...extra});
const blade=candidate('Z blade',{DMG:26,DELAY:40});
assert.equal(compare(blade)[0].rank,3);
assert.equal(compare(blade)[0].ratio,.65);
assert(compare(blade)[0].rank>compare(candidate('A blade',{DMG:4,DELAY:60}))[0].rank);
assert.equal(compare(candidate('equal',{DMG:2,DELAY:30}))[0].rank,0);
assert.equal(compare({...blade,displayLines:['Skill: 2H Slashing Atk Delay: 40']})[0].loss.change,-12);
assert(compare(blade,{locks:['primary']})[0].rank<0);
assert.equal(compareGear(blade,null,{classes:['WAR']}).length,0);
assert.equal(compareGear(blade,baseline,{classes:['CLR']}).length,0);
const ring=candidate('Example',{HP:30,AC:4},'FINGER'), rings=compare(ring);
assert.equal(rings.length,2);assert.equal(rings[0].slot.id,'finger2');
assert.deepEqual(highlights(rings[1]).map(x=>x.text),['+20 HP','−2 AC']);
assert.equal(compare(ring,{tier:3})[1].rows.find(x=>x.key==='HP').before,10);
assert.equal(compare({...ring,stats:{HP:null,AC:5}})[0].review,true);
assert.equal(compareGear(ring,equippedBaseline({...snapshot,candidates:[]},()=>null),{classes:['WAR']}).length,0);
const empty=equippedBaseline({...snapshot,equipment:{},inventoryExport:{importedAt:1,emptyEquipmentCount:23}},()=>null);
assert.equal(compareGear(ring,empty,{classes:['WAR']})[0].items[0].empty,true);
for(const haste of [41,21]) {
    const item=candidate('Haste fixture',{HASTE:haste},'FINGER');
    assert.equal(scaledItemStats(item,11,{amplified:false}).HASTE,haste+11);
    assert.equal(scaledItemStats(item,11,{amplified:true}).HASTE,haste+11);
    assert.equal(compare(item,{tier:11,amplified:true})[0].review,true);
    assert.equal(compare(item,{tier:11,amplified:true})[0].rows.find(row=>row.key==='HASTE').change,null);
    assert.notEqual(compare(item,{tier:11,amplified:true})[0].gain?.key,'HASTE');
}
const hasteCard={...gear('Test Belt',{HASTE:57},'WAIST'),amplified:true,tier:11};
const hasteBaseline=card=>equippedBaseline({equipment:{waist:card.id},candidates:[card]},()=>null).get('waist');
assert.equal(hasteBaseline(hasteCard).stats.HASTE,57,'A recorded observation takes precedence over a formula');
assert.equal(hasteBaseline({...hasteCard,observedStats:{},baseStats:{HASTE:41},baseStatsComplete:true}).stats.HASTE,null);

const index=new Map();
for(const group of ['bank','inventory','shared-bank','personal-depot','keyring','augment'])
    addCopy(index,{id:group,name:'Bone Chips',inventoryOrigin:{group,baseName:'Bone Chips',count:2,location:group}});
assert.equal(index.get('bone chips').total,8);
assert.equal(index.get('bone chips').copies[2].location,'shared-bank');
const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
const plans=createPlayerPlans({storage,lookup:()=>null,change(){},warn(msg){throw Error(msg);}});
assert.equal(logIdentity('Sample','eqlog_Alternate_Blue.txt'),'');
await plans.project({snapshot,activeId:'test'});
for(const server of ['Blue','Red','Blue']){
    plans.select({name:'Sample',path:'C:/Test/eqlog_Sample_'+server+'.txt',enabled:true});
    assert.equal(plans.matched,server==='Blue');
    const scopeRevision=plans.scopeRevision;
    if(server==='Blue'&&!saved.size)plans.edit(p=>p.stars.push('ring'));
    assert.equal(plans.scopeRevision,scopeRevision,'An edit must retain the same overlay scope');
    assert.equal(plans.get().stars.includes('ring'),server==='Blue');
}
assert.equal(plans.id,identity('Sample','Blue'));
plans.select({enabled:false});assert.deepEqual(plans.get().stars,[]);
assert.equal(plans.owned('ring'),null);
const catalog=planningCatalog({items:[],itemUses:[{confirmed:true,title:'Test',kind:'quest',item:'Example',count:2}]});
assert.equal(catalog.uses.get('example')[0].count,2);assert.equal(catalog.uses.get('bone chips')[0].count,4);
assert.equal(catalog.uses.get('spider silk')[0].kind,'recipe');
assert.equal(catalog.uses.has('unknown'),false);
const counts=reportCounts({observedDrops:{Keeper:[{zone:'A',instance:'raid',difficulty:'Group',items:[{item:'Example',reports:3}]},
    {zone:'A',instance:'normal',items:[{item:'Example',reports:9}]}]}},{zone:'A',name:'Keeper',raidInstance:true},ring,x=>x);
assert.deepEqual(counts,['Group · 3 reports']);
const grades=[{key:'small',max:3,points:2},{key:'large',max:8,points:8}];
assert.equal(upgradeBudget(grades,0,4,key=>key==='small'?100:0).missing,7);
assert.equal(upgradeBudget(grades,4,5,()=>0,3).missing,13);
assert.equal(upgradeBudget(grades,10,11,()=>0,512).potential,0);
assert.equal(upgradeBudget(grades,10,11,()=>0,512).fragment,1);
assert.equal(upgradeBudget(grades,10,11,()=>1).fragment,0);
assert.equal(priceRecord("Shop Keeper told you, 'I'll give you 12 gold 5 silver per Bone Chips'",1).pp,1.25);
assert.equal(priceRecord("Shop Keeper told you, 'I'll give you 2 platinum for the Band +4.'",1).tier,4);
assert.equal(priceRecord("Player auctions, 'WTS Band 120pp'",1).pp,120);
assert.equal(priceRecord('Your Auction House listing of Band x4 sold for 1,000 platinum. After commission, 950 platinum has been sent to your parcels.',1).pp,250);
assert.equal(priceRecord("Player tells General:1, 'Your Auction House listing of Band x4 sold for 100 platinum.'",1),null);
assert.deepEqual(estimate([120,301,119,121]),{seconds:120,count:3});assert.equal(estimate([90,110,140]),null);
assert.equal(raidStatus({until:100},101),'Available');assert.equal(raidStatus(), 'Lockout unknown');

const parser=new EQLogParser();parser.character='Sample';
for(const [i,message] of ['A guard hits YOU for 8 points of damage.','You have been slain by A guard!'].entries())
    parser.parse('[Sun Dec 20 10:40:0'+i+' 2026] '+message);
const fight=parser.snapshot().encounters[0],recap=deathRecaps(fight.events)[0];
assert.equal(recap.death.killer,'A guard');assert.equal(recap.killing.amount,-8);assert.equal(recap.gap,true);
const rows=[{name:'Owner',damage:70,dps:7,firstDamage:2000,lastDamage:5000},{name:'Pet',damage:30,dps:3,firstDamage:1000,lastDamage:6000}];
assert.equal(reviewCombatants(rows)[0].damage,70);
assert.equal(reviewCombatants(rows,{active:true})[0].dps,70/3);
const joined=reviewCombatants(rows,{active:true,owners:new Map([['Pet','Owner']])});
assert.equal(joined.length,1);assert.equal(joined[0].damage,100);assert.equal(joined[0].dps,20);assert.equal(rows[0].damage,70);
assert.equal(zoneLinks.length,157);
const wizard={classes:['WIZ'],level:60};
assert.equal(zoneJourney('Old Sebilis','Greater Faydark / Kelethin',wizard,['Fay Gate'])[0].spell,'Fay Gate');
assert.equal(zoneJourney('Old Sebilis','Greater Faydark / Kelethin',wizard)[0].spell,undefined);
assert.equal(zoneJourney('Lower Guk','Upper Guk',wizard,['Abscond'])[0].evac,'Abscond');
assert.equal(zoneJourney('Lower Guk','Upper Guk',{...wizard,level:20},['Abscond'])[0].evac,null);
assert.equal(zoneJourney('Old Sebilis','Trakanon\'s Teeth').length,1);
assert.equal(zoneJourney('Old Sebilis','Unknown'),null);
const notes=playerHighlights('1.2.0',[
    '## 1.2.1 - Newer','- Unrelated','## 1.2.0 - Update','- One','- Two','- Three','- Four',
    '**Known limits** Offline only','## 1.1.9 - Older','- Older change','**Known limits** Old'
].join('\n'));
assert.deepEqual(notes.filter(line=>line.startsWith('- ')),['- One','- Two','- Three']);
assert(notes.includes('**Known limits** Offline only'));
assert.equal(notes.filter(line=>line.startsWith('- ')).length,3);
assert(notes.some(line=>line.startsWith('**Known limits**')));

const dom=new JSDOM('<div id="camp-planner"></div>');
globalThis.document=dom.window.document;
try {
    plans.select({name:'Sample',path:'eqlog_Sample_Blue.txt',enabled:true});
    const notices=[],timers=[],prices=[];
    const ui=createCampJournal({planning:{plans,catalog,hasNpc:()=>true,sync(){},savePrice:row=>prices.push(row)},
        zoneKey:x=>x,lookup:key=>({name:key}),featureEnabled:()=>true,named:()=>true,sourceId:n=>n.name,
        notify:text=>notices.push(text),startTimer:settings=>timers.push(settings),raidVariant:row=>row.raidInstance});
    const goal=catalog.uses.get('bone chips')[0];
    plans.edit(plan=>plan.goals.push(goal.id));
    const ctx={zone:'Example',source:'source',session:1,visit:1,instance:'normal',instanceId:'A',live:true,at:Date.now()};
    const offer="A merchant told you, 'I'll give you 2 silver per Bone Chips'";
    ui.consume(null,offer,{...ctx,live:false});assert.equal(prices.length,0);
    ui.consume(null,offer,ctx);ui.consume(null,offer,ctx);
    assert.equal(notices.length,1);
    plans.data.complete=true;
    plans.data.owned.set('bone chips',{total:4});
    ui.consume(null,offer,ctx);assert.equal(notices.length,1);
    plans.edit(p=>p.goals=[]);plans.data.owned.clear();
    ui.consume(null,offer,ctx);assert.equal(notices.length,1);
    const kill={type:'kill',victim:'Guard'},seen={type:'consider',target:{name:'Guard'}};
    const at=Date.now()-360000;
    for(let n=0;n<3;n++){
        ui.consume(kill,'',{...ctx,at:at+120000*n});
        ui.consume(seen,'',{...ctx,at:at+120000*n+110000});
    }
    ui.consume(kill,'',ctx);ui.draw(ctx,[]);
    const start=document.querySelector('[data-plan="estimate"]');
    assert(start);assert.equal(timers.length,0);
    start.click();assert.equal(timers.length,1);assert(timers[0].durationSeconds>0);
    ui.consume(seen,'',{...ctx,instanceId:'B'});ui.draw(ctx,[]);
    assert.equal(document.querySelector('[data-plan="estimate"]'),null);
    ui.consume(kill,'',{...ctx,instance:'raid'});
    assert.equal(plans.get().raids[0].lastKill,ctx.at);
}finally{dom.window.close();delete globalThis.document;}

const file=new URL('../.local/ux-preview/kunark.json.gz',import.meta.url);
if(existsSync(file)) {
    const pack=JSON.parse(new TextDecoder().decode(gunzipSync(readFileSync(file))));
    for(const [name,base] of [['Belt of the Four Winds',41],['Belt of Contention',21]]){
        const belt=pack.items.find(i=>i.name===name);
        assert.equal(belt.stats.HASTE,base);
        assert.equal(scaledItemStats(belt,11,{amplified:false}).HASTE,base+11);
        const result=compareGear(belt,empty,{tier:11,amplified:true,classes:belt.classes});
        assert.equal(result[0].rows.find(row=>row.key==='HASTE').change,null);
    }
    const pool=pack.items.filter(i=>['Classic','Kunark'].includes(i.era)&&i.slots.includes('PRIMARY')&&itemMatchesClasses(i,snapshot.metadata.classes)
        &&i.dropSources.some(d=>d.zone==='Old Sebilis'));
    const comparisons=pool.map(i=>compare(i,{slot:'PRIMARY'})[0]);
    console.log('Old Sebilis primary',pool.length,'items,',new Set(comparisons.map(c=>JSON.stringify([c?.rank,c?.ratio]))).size,'distinct comparison keys.');
    assert(pool.length>20);assert(comparisons.some(c=>c?.ratio>0));
}
console.log('Gear comparisons, profile isolation, private inventory, quest counts, prices, timers, combat and travel checks passed.');
