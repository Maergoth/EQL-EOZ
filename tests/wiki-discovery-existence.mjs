import assert from 'node:assert/strict';
import {createWikiDiscovery} from '../app/wiki-discovery.js';

const now = Date.now(), live = {live:true,logId:'fixture'};
const pack = {meta:{wikiEntitiesComplete:true},wikiEntities:{items:[],npcs:[],titles:[]}};
const events = [
    {type:'loot', item:'Test Relic'},
    {type:'item-links', items:['Test Relic +5']},
    {type:'item-links', items:['Test Relic +5'], itemLinkFormat:'plain-tiered-chat'},
    {type:'kill',victim:'A synthetic keeper'}
];
for (const event of events) {
    let dataset = {}, suppressed = false;
    const prompts = [];
    const discovery = createWikiDiscovery({storage:null, now:()=>now, getPack:()=>dataset,
        getSuppression:()=>({suppressed}), onMissing:entry=>prompts.push(entry)});
    const consume = () => discovery.consume({...event,at:now}, live);
    for (const partial of [{},{...pack,meta:{wikiEntitiesComplete:true,sample:true}},{...pack,wikiEntities:{}}]) {
        dataset=partial; assert.equal(consume(),null); assert.equal(prompts.length,0);
    }
    dataset=pack;suppressed=true;assert.equal(consume(),null);
    suppressed=false;assert.ok(consume());assert.equal(prompts.length,1);
    assert.equal(prompts[0].expiresAt-prompts[0].createdAt,10000);
    assert.equal(consume(),null);assert.equal(prompts.length,1);
    discovery.dispose();
}
let deliveries=0;
const retry=createWikiDiscovery({storage:null,getPack:()=>pack,now:()=>now,onMissing:async()=>{
    deliveries++;return {ok:true,suppressed:true,deferred:true};
}});
for(let i=0;i<2;i++){
    retry.consume({...events[0],at:now},live);await new Promise(done=>setImmediate(done));
    assert.equal(retry.snapshot().pending.length,0);
}
assert.equal(deliveries,2,'Deferred admission can retry when the current catalog becomes available');
console.log('Renderer item and NPC notices respect local completeness, freshness, suppression and duplicate encounters.');
