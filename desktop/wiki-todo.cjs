'use strict';
const {createHash}=require('node:crypto');
const OPTION='userjs-eql-todo-v1';
const stamp=(value)=>createHash('sha256').update(value).digest('hex');
const same=(left,right)=>left&&right&&left.id===right.id&&left.name===right.name;
const changed=()=>Error('The wiki list or account changed. Refresh the list and try again.');

// Limit the renderer to a current list view and one typed edit. Private notes,
// unrelated settings and tokens never cross the process boundary.
class WikiTodo {
    constructor(client){this.client=client;this.tail=Promise.resolve();}
    run(value,current){
        const next=this.tail.then(()=>this.apply(value,current));
        this.tail=next.catch(()=>{});
        return next;
    }
    async apply(value,current){
        const {changeList,visibleItems}=await import('../app/todo-model.js');
        const {user,version,change}=value||{};
        if(!Number.isSafeInteger(user?.id)||user.id<=0||typeof user.name!=='string'||!user.name||
            user.name.length>255||!current())throw changed();
        if(value.characters===true){
            const data=await this.client.request({action:'eqlplayers',mygear:'1',assert:'user',assertuser:user.name});
            const rows=data.eqlplayers?.characters;
            if(!current()||!Array.isArray(rows))throw changed();
            return rows.slice(0,50).map(({name,server,level,classes,equipment})=>({
                name,server,level,classes,equipment:equipment.map(({slot,title})=>({slot,title}))
            }));
        }
        const params={action:'query',meta:change?'userinfo|tokens':'userinfo',uiprop:'options',assert:'user',assertuser:user.name};
        if(change)params.type='csrf';
        let query;
        try{({query}=await this.client.request(params));}
        catch{throw Error('Could not load the wiki list. Check your sign-in and refresh.');}
        const info=query?.userinfo;
        if(!current()||!same(info,user)||info.anon||info.temp||typeof info.options!=='object'||!info.options||Array.isArray(info.options))throw changed();
        let raw=info.options[OPTION]??'';
        if(typeof raw!=='string')throw changed();
        if(change){
            if(stamp(raw)!==version)throw changed();
            // Match the wiki's existing hashed upload path without an image lookup.
            if(change.action==='add'&&change.gear&&/^\d{1,8}$/.test(String(change.iconId))){
                const name='Item_'+change.iconId+'.png',prefix=createHash('md5').update(name).digest('hex');
                change.gear.icon='/images/'+prefix[0]+'/'+prefix.slice(0,2)+'/'+name;
            }
            const updated=changeList(raw,change);
            if(updated!==raw){
                const token=query.tokens?.csrftoken;
                if(typeof token!=='string'||!token||token==='+\\'||!current())throw changed();
                let result;
                try{result=await this.client.request({action:'options',optionname:OPTION,optionvalue:updated,
                    assert:'user',assertuser:user.name,token},{post:true});}
                catch{throw Error('Could not confirm the save. Refresh before trying again.');}
                if(!current()||result?.options!=='success'||result.warnings||result.error)throw changed();
                raw=updated;
            }
        }
        return {version:stamp(raw),items:visibleItems(raw)};
    }
}
module.exports={WikiTodo};
