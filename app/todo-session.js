import {changeList,visibleItems,ordered} from './todo-model.js';

const KEY='eql-eye-of-zomm-todo-v1';
const changed=()=>Error('The list changed. Refresh before trying again.');
const same=(a,b)=>a?.id===b?.id&&a?.name===b?.name;

export function createTodoSession({storage,wiki,canSync=()=>true,now=Date.now,onChange=()=>{}}) {
    let user=null,known=false,localOnly=false,model=null,serial=0,epoch=0,updated=0,pending=null;
    let problem='',retryAfter=0,statusRetry=0;
    const linked=()=>Boolean(user&&!localOnly&&canSync()&&wiki?.todo);
    const state=()=>({user:canSync()?user:null,linked:linked(),serial,items:model?.items||[],ready:!!model,problem});
    function clear(){
        epoch++;serial++;model=null;pending=null;problem='';updated=0;retryAfter=0;onChange(state());
    }
    function account(status) {
        const next=status?.authenticated&&status.user?.id>0?{id:status.user.id,name:status.user.name}:null;
        known=true;
        if(!same(user,next)){user=next;localOnly=false;clear();}
    }
    const unsubscribe=wiki?.onStatus?.(account);
    function save(current,data){
        if(epoch!==current)throw changed();
        if(!data||!Array.isArray(data.items)||typeof data.version!=='string')throw changed();
        if(model?.version!==data.version)serial++;
        model=data;updated=now();problem='';retryAfter=0;onChange(state());
        return state();
    }
    function local(change){
        const raw=storage.getItem(KEY)??'';
        if(change&&model?.version!==raw)throw changed();
        const value=change?changeList(raw,change):raw;
        if(raw!==value)storage.setItem(KEY,value);
        return {version:value,items:visibleItems(value)};
    }
    async function run(change) {
        const current=epoch,remote=linked();
        try{
            if(change&&!model)throw changed();
            const next=remote?await wiki.todo({user,version:model?.version,change}):local(change);
            if(remote!==linked())throw changed();
            return save(current,next);
        }catch(error){
            if(current===epoch){
                problem=remote?'Wiki sync unavailable or the list changed. Refresh and try again.':
                    error?.message||'Unable to save on this device.';
                updated=0;retryAfter=now()+30000;onChange(state());
            }
            throw Error(problem||changed().message);
        }
    }
    async function refresh(force=false) {
        if(!canSync()&&user){user=null;known=false;clear();}
        if(!known&&(force||now()>=statusRetry)&&canSync()&&wiki?.status&&wiki?.todo){
            const start=epoch;
            try{const who=await wiki.status();if(start===epoch)account(who);}
            catch{statusRetry=now()+30000;}
        }
        if(pending)return pending;
        if(!force&&retryAfter>now())throw changed();
        if(!force&&model&&now()-updated<30000)return state();
        const request=run();
        pending=request;
        try{return await request;}finally{if(pending===request)pending=null;}
    }
    async function edit(command,expected=serial) {
        if(!model)await refresh();
        if(pending)await pending;
        if(serial!==expected||!model)throw changed();
        const request=run(command);
        pending=request;
        try{return await request;}finally{if(pending===request)pending=null;}
    }
    async function add(change) {
        const accountEpoch=epoch,wasReady=!!model;
        await refresh();
        if(wasReady&&accountEpoch!==epoch)throw changed();
        return edit({...change,action:'add'});
    }
    async function overlay(payload){
        const {command,revision,index,done}=payload;
        if(command==='complete'){
            const item=ordered(state().items)[index];
            if(!item||revision!==serial||typeof done!=='boolean')throw changed();
            await edit({action:'complete',id:item.id,done},revision);
        }else if(command==='list'||command==='refresh')await refresh(command==='refresh');
        else throw changed();
        // Send only display fields in a directed reply, never the shared log snapshot.
        return {revision:serial,linked:linked(),items:ordered(state().items).map(({title,sectionTitle,progress,gear})=>({
            title,sectionTitle,progress,gear:gear&&{slot:gear.slot,percent:gear.percent,points:gear.points,
                equipped:gear.equipped,best:gear.best,source:gear.drops[0]||gear.source}
        }))};
    }
    return {refresh,edit,add,state,overlay,
        switchList:()=>{localOnly=!localOnly;clear();return refresh(true);},
        invalidate:()=>{known=false;clear();},dispose:()=>{unsubscribe?.();clear();}};
}
