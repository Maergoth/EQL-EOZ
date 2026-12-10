import assert from 'node:assert/strict';
import {DiscoveryCatalog} from '../desktop/wiki-item-existence.cjs';

const pack = {
    meta:{wikiEntitiesComplete:true},
    wikiEntities:{items:['Synthetic Relic'], npcs:['Synthetic Keeper'], titles:['Synthetic Redirect']},
    items:[
        {name:'Synthetic Relic', aliases:['Relic Alias']},
        {name:'Synthetic Amber (Exaltation)'},
        {name:'Synthetic First', aliases:['Shared Alias']}, {name:'Synthetic Second', aliases:['Shared Alias']}
    ],
    npcs:[{name:'Synthetic Keeper', aliases:['Keeper Alias']}]
};
let current = pack;
const catalog = new DiscoveryCatalog({getPack:async () => current});
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = () => {requests++;throw Error('A discovery lookup must be offline');};
try {
    for (const [kind, name] of [
        ['item','Relic Alias +4'], ['item','Synthetic Redirect'], ['item','Synthetic Relic*'],
        ['item','Synthetic Amber (Exaltation) +4'], ['item','Shared Alias'],
        ['npc','Keeper Alias'], ['npc','Synthetic Redirect']
    ]) assert.equal((await catalog.check({kind,name})).status, 'present', name);

    for (const kind of ['item','npc']) {
        const match = await catalog.check({kind,name:'Fresh Candidate'});
        assert.deepEqual(match, {status:'candidate', source:'dataset', title:'Fresh Candidate'});
    }
    assert.equal((await catalog.check(null)).status, 'unknown');
    for (const bad of ['', 'Item|Other', 'https://example.invalid/', 'Special:Login', 'x'.repeat(241)]) {
        assert.equal((await catalog.check({name:bad})).status, 'unknown');
    }
    for (const meta of [{}, {wikiEntitiesComplete:false}, {wikiEntitiesComplete:true,sample:true}]) {
        current = {...pack, meta};
        for (const kind of ['item','npc']) assert.equal((await catalog.check({kind,name:'Fresh Candidate'})).status,'unknown');
        assert.equal((await catalog.check({kind:'npc',name:'Keeper Alias'})).status,'present');
    }
    current = {...pack, wikiEntities:{items:[],npcs:[]}};
    assert.equal((await catalog.check({name:'Fresh Candidate'})).status,'unknown');
    current = {...pack, wikiEntities:{...pack.wikiEntities, titles:['Fresh Candidate']}};
    assert.equal((await catalog.check({name:'Fresh Candidate'})).status,'present');
    for (const action of ['clear','dispose']) {
        let resolve;
        const delayed = new DiscoveryCatalog({getPack:() => new Promise(done => {resolve=done;})});
        const pending = delayed.check({kind:'npc',name:'Fresh Candidate'});
        delayed[action](); resolve(pack);
        assert.equal((await pending).status,'unknown');
    }
    const unavailable = new DiscoveryCatalog({getPack:() => {throw Error('unavailable');}});
    assert.equal((await unavailable.check({name:'Fresh Candidate'})).status,'unknown');
    assert.equal(requests,0);
} finally {catalog.dispose();globalThis.fetch=originalFetch;}
console.log('Native discovery uses complete downloaded catalogs, aliases, freshness guards and zero wiki requests.');
