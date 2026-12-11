import assert from 'node:assert/strict';
import {openProfilePreferences} from '../app/profile-preferences.js';

const prefs='eql-eye-of-zomm-prefs-v1', timers='eql-eye-of-zomm-timers-v1';
const first='{"lastView":"items"}', latest='{"lastView":"timers"}';
const timerValue='{"schemaVersion":1,"definitions":[]}';
const turn=()=>new Promise(resolve=>setImmediate(resolve));

function browser(initial={}) {
    const values=new Map(Object.entries(initial));
    return {
        getItem:key=>values.get(key)??null,
        setItem:(key,value)=>values.set(key,value),
        removeItem:key=>values.delete(key)
    };
}

async function fixture() {
    const writes=[], warnings=[], browserStorage=browser({[prefs]:first});
    const api={
        read:async()=>({values:{[timers]:timerValue}}),
        update(patch) {
            const pending=Promise.withResolvers();
            writes.push({patch,...pending});
            return pending.promise;
        }
    };
    const result=await openProfilePreferences({api,browserStorage,onWarning:text=>warnings.push(text)});
    return {...result,writes,warnings,browserStorage};
}

{
    const {storage,flush,writes,warnings,browserStorage}=await fixture();
    assert.equal(storage.getItem(prefs),null,'The native snapshot owns missing keys after migration');
    assert.equal(storage.getItem(timers),timerValue);
    storage.setItem(prefs,first);
    await turn();
    storage.setItem(prefs,latest);
    storage.removeItem(timers);
    const drained=flush();
    assert.equal(storage.getItem(prefs),latest);
    assert.equal(storage.getItem(timers),null);
    assert.deepEqual(writes.map(write=>write.patch),[{[prefs]:first}]);
    writes[0].resolve({ok:true});
    await turn();
    assert.deepEqual(writes.map(write=>write.patch),[{[prefs]:first},{[prefs]:latest,[timers]:null}]);
    writes[1].resolve({ok:true});
    assert.equal(await drained,true);
    assert.equal(await flush(),true);
    assert.equal(writes.length,2);
    assert.equal(browserStorage.getItem(prefs),first,'Desktop updates do not overwrite the legacy copy');
    assert.deepEqual(warnings,[]);
}

{
    const {storage,flush,writes}=await fixture();
    storage.setItem(prefs,first);
    await turn();
    // Another renderer reaction can edit a setting on the same event-loop turn
    // as the IPC acknowledgement, just as the previous save finishes draining.
    let nextFlush;
    writes[0].promise.then(()=>{
        storage.setItem(prefs,latest);
        nextFlush=flush();
    });
    writes[0].resolve({ok:true});
    await turn();
    assert.equal(writes.length,2,'An edit made as the previous save settles starts its own write');
    assert.deepEqual(writes[1].patch,{[prefs]:latest});
    let flushed=false;
    nextFlush.then(()=>{flushed=true;});
    await turn();
    assert.equal(flushed,false,'A close request waits for the latest accepted edit');
    writes[1].resolve({ok:true});
    assert.equal(await nextFlush,true);
}

{
    const {storage,flush,writes,warnings}=await fixture();
    storage.setItem(prefs,first);
    await turn();
    storage.setItem(prefs,latest);
    let drain=flush();
    writes[0].reject(Error('Synthetic disk failure'));
    assert.equal(await drain,false);
    assert.equal(storage.getItem(prefs),latest);
    assert.equal(warnings.length,1);
    drain=flush();
    await turn();
    assert.deepEqual(writes[1].patch,{[prefs]:latest},'Retry uses the latest value');
    writes[1].resolve({ok:false});
    assert.equal(await drain,false,'An unconfirmed update cannot acknowledge shutdown');
    assert.equal(warnings.length,1,'Repeated errors should show one outstanding warning');
    storage.removeItem(timers);
    drain=flush();
    await turn();
    assert.deepEqual(writes[2].patch,{[prefs]:latest,[timers]:null});
    writes[2].resolve({ok:true});
    assert.equal(await drain,true);
}

{
    const browserStorage=browser({[prefs]:first,[timers]:timerValue}), warnings=[];
    let attemptedWrites=0;
    const bridge=await openProfilePreferences({
        api:{async read(){throw Error('Unreadable storage');},async update(){attemptedWrites++;return {ok:true};}},
        browserStorage,onWarning:message=>warnings.push(message)
    });
    assert.equal(bridge.storage.getItem(prefs),first);
    bridge.storage.setItem(prefs,latest);
    bridge.storage.removeItem(timers);
    assert.equal(bridge.storage.getItem(prefs),latest);
    assert.equal(bridge.storage.getItem(timers),null);
    await bridge.flush();
    assert.equal(browserStorage.getItem(prefs),first);
    assert.equal(browserStorage.getItem(timers),timerValue);
    assert.equal(attemptedWrites,0,'Unreadable native state cannot be replaced by browser fallback data');
    assert.equal(warnings.length,1);
}

{
    const browserStorage=browser({[prefs]:first});
    const bridge=await openProfilePreferences({browserStorage});
    bridge.storage.setItem(prefs,latest);
    assert.equal(browserStorage.getItem(prefs),latest);
    bridge.storage.removeItem(prefs);
    assert.equal(browserStorage.getItem(prefs),null);
    assert.equal(await bridge.flush(),true);
}

console.log('Renderer preferences passed overlapping saves, acknowledgement, retry and browser fallback checks.');
