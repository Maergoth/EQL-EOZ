import { itemKey, equippedBaseline, compareGear } from './gear-comparison.js';

export const PLAN_KEY='eql-eye-of-zomm-plans-v1';
const normalize=s=>String(s||'').normalize('NFKC').trim().toLowerCase();
export function identity(name,server) {
    return normalize(name)&&normalize(server) ? JSON.stringify([normalize(name),normalize(server)]) : '';
}
export function logIdentity(name,path) {
    const match=String(path||'').split(/[\\/]/).pop().match(/^eqlog_([^_]+)_(.+)\.txt$/i);
    return match && (!name || normalize(name)===normalize(match[1])) ? identity(match[1],match[2]):'';
}
export function toggle(list,key) {
    const i=list.indexOf(key);
    if(i===-1)list.push(key); else list.splice(i,1);
}
function blank() {
    return {stars:[],keep:[],sets:[],locks:[],goals:[],prices:[],raids:[],spells:[],respawns:[]};
}
export const locationLabels={equipment:'Worn',inventory:'Bags',held:'Held',bank:'Bank','shared-bank':'Shared bank','personal-depot':'Depot'};
export function addCopy(index,card,slot) {
    const origin=card.inventoryOrigin, group=slot?'equipment':origin?.group;
    // Skip loose what-if cards, sockets, empty rows and unrecognized locations.
    if (!Object.hasOwn(locationLabels,group) || (!slot && group==='equipment') || card.itemRole==='exaltation')return;
    const key=itemKey(origin?.baseName||card.name);
    if (!key)return;
    if (!index.has(key))index.set(key,{total:0,places:{},copies:[],count:0});
    const entry=index.get(key), count=origin?.count||1;
    entry.total+=count;
    entry.places[group]=(entry.places[group]||0)+count;
    entry.count++;
    if (entry.copies.length<48)entry.copies.push({id:card.id,location:origin?.location||slot,group,count,tier:card.tier,at:origin?.importedAt});
}

export function createPlayerPlans({storage,lookup,change,warn}) {
    let saved={};
    try {saved=JSON.parse(storage.getItem(PLAN_KEY)||'{}')||{};} catch {warn('Saved plans could not be read.');}
    let controller,active='',signature='',revision=0,scopeRevision=0,cache=new WeakMap();
    const empty=blank();
    const data={profile:'',snapshot:null,owned:new Map(),baseline:new Map(),complete:false};
    function get(id=active) {
        if (!id)return empty;
        if (!Object.hasOwn(saved,id))saved[id]=blank();
        const plan=saved[id];
        for (const k of Object.keys(empty))if (!Array.isArray(plan[k]))plan[k]=[];
        return plan;
    }
    function invalidate() {revision++;cache=new WeakMap();}
    function edit(fn,id=active) {
        if (!id)return false;
        const current=get(id),next=structuredClone(current);
        fn(next);
        const updated={...saved,[id]:next},text=JSON.stringify(updated);
        try {
            if(text.length>5*1024*1024)throw Error();
            storage.setItem(PLAN_KEY,text);
        } catch {warn('Unable to save this plan. Your previous plan was kept.');return false;}
        saved=updated;invalidate();change();return true;
    }
    async function project(input) {
        const {snapshot,client,activeId}=input||{};
        const {name,server}=snapshot?.metadata||{};
        const profile=activeId && (!client || (client.ready && !client.status.loading && !client.status.error)) ? identity(name,server):'';
        const key=JSON.stringify([profile,client?.contextKey(),snapshot?.updatedAt,snapshot?.inventoryExport?.importedAt,client?.status.pending]);
        if(signature===key)return;
        signature=key;
        controller?.abort();
        controller=new AbortController();
        const signal=controller.signal,owned=new Map();
        Object.assign(data,{profile,snapshot:profile?snapshot:null,owned,baseline:new Map(),complete:false});
        if(profile) {
            data.baseline=equippedBaseline(snapshot,lookup);
            const slots=new Map(Object.entries(snapshot.equipment).map(([slot,id])=>[id,slot]));
            for(const card of snapshot.candidates)if(!client||slots.has(card.id))addCopy(owned,card,slots.get(card.id));
        }
        invalidate();change();
        if(!profile||client?.status.pending)return;
        const scan=new Map();
        for(const [k,v] of owned)scan.set(k,structuredClone(v));
        try {
            if(client && !await client.visitInventory(card=>addCopy(scan,card),signal))return;
            if(signal.aborted)return;
            data.owned=scan;data.complete=Boolean(snapshot.inventoryExport?.importedAt);
            invalidate();change();
        } catch {
            if(!signal.aborted){signature='';warn('Bag and bank counts are unavailable. Reopen Character to retry.');}
        }
    }
    return {
        data,project,edit,get,invalidate,dispose:()=>controller?.abort(),
        select({name,path,enabled}) {
            const log=logIdentity(name,path);
            const id=enabled ? log || (!path && (!name || normalize(data.snapshot?.metadata?.name)===normalize(name)) ? data.profile : '') : '';
            if(id!==active){active=id;scopeRevision++;invalidate();}
        },
        get scopeRevision(){return scopeRevision;},
        get id(){return active;},get revision(){return revision;},
        get matched(){return Boolean(active && active===data.profile);},
        get complete(){return this.matched&&data.complete;},
        get classes(){return this.matched ? data.snapshot.metadata.classes||[]:[];},
        owned(key){return this.matched?data.owned.get(key):null;},
        compare(item,tier,amplified,slot='') {
            if(!this.matched)return [];
            const key=tier+'|'+amplified+'|'+slot;
            const found=cache.get(item);
            if(found?.key===key)return found.result;
            const result=compareGear(item,data.baseline,{tier,amplified,classes:this.classes,locks:get().locks,slot});
            cache.set(item,{key,result});
            return result;
        }
    };
}
