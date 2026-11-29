// Parsed geometry is already retained by the current scene. Its structured
// clone into IndexedDB duplicates large buffers, while ordinary folder/zone
// changes clear that cache before it can be reused. Keep the World Map cache.
const installed=new WeakSet();
const zoneKey=key=>typeof key==='string'&&key.startsWith('zone:');

async function clearZoneKeys(cache,prefix){
    let database;
    try{database=await cache.open();}catch{return;}
    if(!database)return;
    await new Promise(resolve=>{
        let transaction;
        try{
            transaction=database.transaction('zones','readwrite');
            transaction.oncomplete=transaction.onerror=transaction.onabort=()=>resolve();
            const store=transaction.objectStore('zones'),request=store.openKeyCursor();
            request.onsuccess=()=>{
                const cursor=request.result;
                if(!cursor)return;
                try{
                    if(typeof cursor.key==='string'&&cursor.key.startsWith(prefix))store.delete(cursor.primaryKey);
                    cursor.continue();
                }catch{
                    try{transaction.abort();}catch{/* Cache cleanup cannot block opening a local zone. */}
                    resolve();
                }
            };
        }catch{
            try{transaction?.abort();}catch{/* A blocked cache is optional. */}
            resolve();
        }
    });
}

export function installViewerZoneCache(app){
    const cache=app?.cache;
    if(!cache||installed.has(cache))return;
    if(!['get','set','clearPrefix','open'].every(method=>typeof cache[method]==='function'))return;
    const get=cache.get,set=cache.set,clearPrefix=cache.clearPrefix;
    cache.get=function(key,...args){return zoneKey(key)?Promise.resolve(null):get.call(this,key,...args);};
    cache.set=function(key,...args){return zoneKey(key)?Promise.resolve():set.call(this,key,...args);};
    cache.clearPrefix=function(prefix,...args){return zoneKey(prefix)?clearZoneKeys(this,prefix):clearPrefix.call(this,prefix,...args);};
    installed.add(cache);
}
