import assert from 'node:assert/strict';
import {installViewerZoneCache} from '../app/viewer-zone-cache.js';

function fixture({failure}={}){
    const records=new Map([['zone:synthetic-one',{geometry:'private synthetic buffer'}],['world:synthetic',{nodes:['synthetic']}],['zone:synthetic-two',{geometry:'another synthetic buffer'}],[17,{unrelated:true}]]);
    const calls=[],deleted=[];
    const cache={
        async get(...args){assert.equal(this,cache);calls.push(['get',...args]);return records.get(args[0]);},
        async set(...args){assert.equal(this,cache);calls.push(['set',...args]);records.set(args[0],args[1]);return 'stored';},
        async clearPrefix(...args){assert.equal(this,cache);calls.push(['clearPrefix',...args]);return 'original-clear';},
        async clear(){calls.push(['clear']);records.clear();},
        async open(){
            assert.equal(this,cache);calls.push(['open']);
            if(failure==='open')throw Error('Synthetic unavailable IndexedDB');
            if(failure==='missing')return null;
            return {transaction(name,mode){
                assert.equal(name,'zones');assert.equal(mode,'readwrite');
                if(failure==='transaction')throw Error('Synthetic transaction failure');
                const keys=[...records.keys()],transaction={
                    abort(){queueMicrotask(()=>transaction.onabort?.());},
                    objectStore(name){assert.equal(name,'zones');return {
                        get(){throw Error('Cleanup must not read a value');},
                        openCursor(){throw Error('Cleanup must not open a value cursor');},
                        delete(key){deleted.push(key);records.delete(key);},
                        openKeyCursor(){
                            calls.push(['openKeyCursor']);
                            const request={};let index=0;
                            const advance=()=>queueMicrotask(()=>{
                                if(failure==='error'){transaction.onerror?.();return;}
                                if(failure==='abort'){transaction.onabort?.();return;}
                                if(index>=keys.length){request.result=null;request.onsuccess?.();transaction.oncomplete?.();return;}
                                const key=keys[index++];
                                request.result={key,primaryKey:key,get value(){throw Error('Cached GLB value was hydrated');},continue:advance};
                                request.onsuccess?.();
                            });
                            advance();return request;
                        }
                    };}
                };
                return transaction;
            }};
        }
    };
    installViewerZoneCache({cache});return {cache,records,calls,deleted};
}

{
    const {cache,calls}=fixture(),huge={get zoneBuffer(){throw Error('A skipped zone cache write cannot inspect or clone its payload');}};
    assert.equal(await cache.get('zone:synthetic-one'),null);
    assert.equal(await cache.set('zone:synthetic-new',huge),undefined);
    assert.deepEqual(calls,[],'Zone geometry get/set never open storage, fetch a buffer or clone it');
    const prior={get:cache.get,set:cache.set,clearPrefix:cache.clearPrefix};installViewerZoneCache({cache});
    assert.equal(cache.get,prior.get);assert.equal(cache.set,prior.set);assert.equal(cache.clearPrefix,prior.clearPrefix,'Repeated installation does not wrap the cache again');
}
{
    const {cache,records,calls}=fixture(),world=records.get('world:synthetic');
    assert.equal(await cache.get('world:synthetic','extra'),world);
    const next={nodes:['new synthetic']};assert.equal(await cache.set('world:new',next,'extra'),'stored');
    assert.equal(records.get('world:new'),next);
    assert.equal(await cache.clearPrefix('world:','extra'),'original-clear');
    assert.equal(await cache.get(17),records.get(17));
    assert.deepEqual(calls,[['get','world:synthetic','extra'],['set','world:new',next,'extra'],['clearPrefix','world:','extra'],['get',17]],'Non-zone operations preserve arguments, receiver and results');
}
{
    const {cache,records,calls,deleted}=fixture(),world=records.get('world:synthetic');
    await cache.clearPrefix('zone:');
    assert.deepEqual(deleted,['zone:synthetic-one','zone:synthetic-two']);
    assert.equal(records.get('world:synthetic'),world);assert(records.has(17));
    assert.deepEqual(calls,[['open'],['openKeyCursor']],'Historical GLBs are deleted with keys only');
    assert.equal(await cache.get('zone:synthetic-one'),null);
    await cache.clear();assert.equal(records.size,0,'The explicit clear-all action retains its original behavior');
}
{
    const {cache,records,deleted}=fixture();await cache.clearPrefix('zone:synthetic-one');
    assert.deepEqual(deleted,['zone:synthetic-one']);assert(records.has('zone:synthetic-two'),'A narrower zone prefix remains narrow');
}
for(const failure of ['open','missing','transaction','error','abort']){
    const {cache,records}=fixture({failure});await cache.clearPrefix('zone:');
    assert(records.has('world:synthetic'),`${failure} cannot remove another cache family`);
    assert.equal(await cache.get('zone:synthetic-one'),null,'Unavailable cleanup cannot enable decoded-zone reads again');
}
console.log('Decoded-zone cache: no geometry serialization/hydration, key-only historical cleanup, unchanged World Map/clear-all behavior, idempotence and fail-soft storage passed.');
