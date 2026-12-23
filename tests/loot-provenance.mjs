import assert from 'node:assert/strict';
import { EQLogParser } from '../app/parser.js';
import { createContributionQueue } from '../app/contribution-queue.js';
import { collectDropObservation } from '../app/drop-observations.js';
import { logContributionObservation } from '../app/contribution-evidence.js';
const parser=new EQLogParser();parser.character='Synthetic';
parser.parse('[Thu Oct 22 17:00:00 2026] You have entered Synthetic Zone.');
parser.parse('[Thu Oct 22 17:00:01 2026] You have slain a synthetic rat!');
const explicit=parser.parse('[Thu Oct 22 17:00:02 2026] You have looted a Synthetic Blade from the corpse of a synthetic bat.');
assert.equal(explicit.source,'a synthetic bat');assert.equal(explicit.sourceEvidence.kind,'explicit-corpse');assert.equal(explicit.sourceConfidence,1);
const inferred=parser.parse('[Thu Oct 22 17:00:03 2026] You have looted a Synthetic Ring.');
assert.equal(inferred.source,'a synthetic rat');assert.equal(inferred.sourceEvidence.kind,'recent-kill');assert.equal(inferred.sourceEvidence.timeGapMs,2000);assert.equal(inferred.sourceConfidence,.25);
parser.startNewSession();
const unknown=parser.parse('[Thu Oct 22 17:10:00 2026] You have looted a Synthetic Cloth.');
assert.equal(unknown.source,'Unknown');assert.equal(unknown.sourceEvidence.kind,'unknown');assert.equal(unknown.sourceConfidence,0);
assert.equal(parser.totalLoot,1,'provenance does not change existing manual-session totals');
const given=parser.parse('[Thu Oct 22 17:10:01 2026] You have received a Synthetic Token from a wandering merchant.');assert.equal(given.source,'a wandering merchant');assert.equal(given.sourceEvidence.kind,'explicit-source');assert.equal(given.sourceConfidence,.5,'An explicit named provider is not proof of a corpse');
parser.parse('[Thu Oct 22 17:10:02 2026] You have slain a synthetic rat!');parser.parse('[Thu Oct 22 17:10:03 2026] You have entered Other Synthetic Zone.');
const crossed=parser.parse('[Thu Oct 22 17:10:04 2026] You have looted a Synthetic Cloak.');assert.equal(crossed.source,'Unknown');assert.equal(crossed.sourceEvidence.kind,'unknown','A recent kill/encounter in another zone is not a drop source');
const possessive=parser.parse("[Thu Oct 22 17:10:05 2026] You have looted a Synthetic Blade from a synthetic bat's corpse.");assert.equal(possessive.source,'a synthetic bat');assert.equal(possessive.sourceEvidence.kind,'explicit-corpse');
console.log('Loot provenance: explicit corpse versus inferred recent kill and unknown, with existing totals preserved.');

{
    const p=new EQLogParser();
    p.parse('[Wed Oct 21 12:00:01 2026] You have entered Synthetic Source Zone.');
    p.parse('[Wed Oct 21 12:00:02 2026] You slash Synthetic Source Keeper for 12 points of damage.');
    p.parse('[Wed Oct 21 12:00:03 2026] You have slain Synthetic Source Keeper!');
    p.resetSourceContext();assert.equal(p.zone,'');assert.equal(p.zoneShortName,'');assert.equal(p.lastKill,null);
    const beforeZone=p.parse('[Wed Oct 21 12:00:04 2026] You have looted a Synthetic New Token.');
    assert.equal(beforeZone.source,'Unknown');
    p.parse('[Wed Oct 21 12:00:05 2026] You have entered Synthetic Source Zone.');
    p.setEncounterGapSeconds(30);
    const afterZone=p.parse('[Wed Oct 21 12:00:06 2026] You have looted a Synthetic New Token.');assert.equal(afterZone.source,'Unknown','Even returning to the same zone cannot inherit another log encounter');
    p.parse('[Wed Oct 21 12:00:07 2026] You slash Synthetic Current Keeper for 12 points of damage.');
    const afterCombat=p.parse('[Wed Oct 21 12:00:08 2026] You have looted a Synthetic Current Token.');assert.equal(afterCombat.source,'Synthetic Current Keeper');
}

const bareCorpse=parser.parse('[Thu Oct 22 17:10:06 2026] You have looted a Synthetic Shield from corpse of a synthetic bat.');assert.equal(bareCorpse.source,'a synthetic bat');assert.equal(bareCorpse.sourceEvidence.kind,'explicit-corpse','Optional article must not become part of the NPC identity');
for(const source of ['A loathling lich pet',"a synthetic lich's pet"]){
    const petLoot=parser.parse(`[Thu Oct 22 17:10:07 2026] You have looted a Synthetic Pet Token from ${source}'s corpse.`);
    assert.equal(petLoot.source,source);assert.equal(petLoot.sourceIsPet,true,'Explicit pet loot sources carry their pet identity into contribution filtering');
}

{
    const at=Date.UTC(2026,11,7,12),p=new EQLogParser(),pack={meta:{wikiEntitiesComplete:true},wikiEntities:{items:[],npcs:[],titles:[]}},q=createContributionQueue({storage:null,getPack:()=>pack,now:()=>at});
    let cursor=0;
    const feed=body=>p.parse(`[${new Date(at).toISOString()}] ${body}`);
    feed('You have entered Synthetic Coin Vale.');
    for(const item of ['Silver Synthetic Pendant +4','Gold Synthetic Cloak','Copper Synthetic Band +4','Silver-Plated Synthetic Leggings +2','Platinum Synthetic Token','Silver','Gold','Platinum','Gold Piece of Eight','Platinum Coin','Coin of the Realm']){
        const event=feed(`You looted a ${item} from a synthetic keeper's corpse.`);
        assert.equal(event?.type,'loot',`${item} is an item, not a currency expression`);
        assert.equal(event.item,item);assert.equal(event.quantity,1);assert.equal(event.source,'a synthetic keeper');assert.equal(event.sourceEvidence.kind,'explicit-corpse');
        const context={live:true,at,cursor:++cursor,logId:'synthetic-coins',zone:p.zone};
        assert(q.consumeLog(event,context).candidate,'Metal-named items reach the contribution queue');
        assert(q.snapshot().some(candidate=>candidate.kind==='item'&&candidate.name===item.replace(/ \+4$| \+2$/,'')));
        assert.equal(collectDropObservation(event,context,{now:at}).item,item.replace(/ \+4$| \+2$/,''),'Metal-named items reach the observation outbox under the base name');
    }
    const stacked=feed('You looted 2 Silver Synthetic Pendants from a synthetic keeper\'s corpse.');
    assert.equal(stacked.item,'Silver Synthetic Pendants');assert.equal(stacked.quantity,2);
    const before=p.totalLoot,drafts=q.snapshot();let payouts=0;
    for(const money of ['4 platinum 2 gold 5 silver 2 copper','1 platinum, 2 gold 5 silver and 2 copper','2 platinum 3 silver','7 copper','2 silver','3 gold','1 platinum','4 platinum, 1 gold, 2 silver and 2 copper','7 gold, 1 silver and 6 copper','5 silver and 1 copper','4 platinum, 8 silver and 8 copper','1 platinum, 2 gold and 8 copper','7 gold and 7 copper','5 platinum, 8 gold and 6 silver','1 gold and 8 silver','6 platinum and 4 copper','4 platinum and 8 silver','4 platinum and 2 gold','1,234 platinum, 12 gold, and 3 copper','1 silver piece','2 gold pieces and 3 copper pieces','a platinum piece']){
        const event=feed(`You receive ${money} from a synthetic keeper's corpse.`);
        assert.equal(event.item,'Coin');assert.equal(event.baseItem,'Coin');assert.equal(event.quantity,1);
        assert.equal(event.currency,true);assert.equal(event.source,'a synthetic keeper');
        const context={live:true,at,cursor:++cursor,logId:'synthetic-coins',zone:p.zone};
        assert.equal(logContributionObservation(event,context,{now:at}),null);
        assert.equal(q.consumeLog(event,context).candidate,null);
        const report=collectDropObservation(event,{...context,pack:{...pack,items:[{name:'Coin',wikiTitle:'Coin'}]}},{now:at});
        assert.equal(report.item,'Coin');assert.equal(report.quantity,1);assert.equal(report.npc,'a synthetic keeper');
        assert.equal(report.itemTitle,undefined);assert.equal(report.tier,undefined);
        assert.doesNotMatch(JSON.stringify(report),/platinum|gold|silver|copper/i);
        payouts++;
    }
    assert.deepEqual(q.snapshot(),drafts,'Coins create no item, NPC or zone review work');
    assert.equal(p.snapshot().lootLog[0].dropsObserved,payouts,'Each payout counts once under one name');
    const noHistory=p.parse(`[${new Date(at).toISOString()}] You loot 5 platinum 2 silver from a synthetic keeper's corpse.`,{recordDrops:false});
    assert.equal(noHistory.currency,true);assert.equal(noHistory.quantity,1);
    assert.equal(p.snapshot().lootLog[0].dropsObserved,payouts);
    assert.equal(collectDropObservation({...noHistory,source:'Unknown'},{live:true,at,cursor:++cursor},{now:at}),null);
    for(const quantity of [1,999]){
        const row={...noHistory,item:'platinum 2 gold 5 silver 2 copper',currency:undefined,quantity};
        const context={live:true,at,cursor:++cursor,zone:p.zone};
        assert.equal(q.consumeLog(row,context).candidate,null);
        assert.equal(collectDropObservation(row,context,{now:at}).item,'Coin');
        assert.equal(collectDropObservation(row,context,{now:at}).quantity,1);
    }
    assert.equal(p.totalLoot,before,'Currency does not inflate item totals');
}

{
    const at=Date.UTC(2026,11,7,12),p=new EQLogParser();
    const feed=(message,options)=>p.parse(`[${new Date(at).toISOString()}] ${message}`,options);
    feed('You have entered Synthetic Vale.');
    for(let i=0;i<8;i++)feed('You have slain a synthetic keeper!');
    const loot=(item,source='a synthetic keeper',options)=>feed(`You have looted ${item} from the corpse of ${source}.`,options);
    loot('Synthetic Ring');
    loot('3 Synthetic Ring +1');
    loot('Synthetic Ring+4');
    loot('Synthetic Ring +10 (Exaltation)');
    const pooled=p.snapshot();
    assert.equal(pooled.totalLoot,6,'Stack sizes still contribute to the item total');
    assert.deepEqual(pooled.lootLog.map(entry=>entry.item),['Synthetic Ring +10 (Exaltation)','Synthetic Ring+4','Synthetic Ring +1','Synthetic Ring']);
    for(const entry of pooled.lootLog){
        assert.equal(entry.baseItem,'Synthetic Ring');
        assert.equal(entry.dropsObserved,4,'Each loot line counts exactly once across all ranks');
        assert.equal(entry.killsObserved,8);
        assert.equal(entry.estimatedRate,50,'All history rows show the same pooled rate');
    }
    loot('Synthetic Ring +1 Replica');
    loot('Synthetic Ring +2','a synthetic sentinel');
    feed('You have entered Synthetic Ridge.');
    loot('Synthetic Ring +2');
    const isolated=p.snapshot().lootLog;
    assert.deepEqual(isolated.slice(0,3).map(row=>row.dropsObserved),[1,1,1]);
    assert.deepEqual(isolated.slice(0,3).map(row=>row.estimatedRate),[null,null,12.5]);
    assert.equal(isolated.at(-1).dropsObserved,4,'Other names, sources and zones stay separate');
    const hidden=loot('Synthetic Band +2','a synthetic keeper',{recordDrops:false});
    assert.equal(hidden.item,'Synthetic Band +2');
    const report=collectDropObservation(hidden,{live:true,at,cursor:1,zone:p.zone},{now:at});
    assert.equal(report.item,'Synthetic Band','Upload pooling works even when the local Drops view is off');
    assert.equal(report.tier,2);
    p.startNewSession();
    loot('Synthetic Ring +4');
    assert.equal(p.snapshot().lootLog[0].dropsObserved,1,'Session reset clears pooled counts');
}
