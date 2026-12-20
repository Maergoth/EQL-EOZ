'use strict';
const crypto=require('node:crypto');

// No background reader, reconnect loop, queued retry or query on a timer.
// The native host owns the frame result, article snapshot and permitted edits.
const KEY=/^(Ctrl\+Shift|Ctrl\+Alt|Alt\+Shift)\+([A-Z0-9]|F(?:[1-9]|1[0-2]))$/;
const valid=key=>typeof key==='string'&&KEY.test(key)&&key!=='Ctrl+Shift+O';
class ItemCheck {
    constructor({shortcut,capture,client,enabled,canEdit,save,trigger,show,now=Date.now,key}){
        Object.assign(this,{shortcut,capture,client,enabled,canEdit,save,trigger,show,now});
        this.key=valid(key)?key:'';
        this.epoch=0;this.cooldown=0;this.nextKey=0;this.pages=new Map();
        this.sync();
    }
    status(){return {key:this.key,registered:Boolean(this.registered),available:this.enabled()&&!this.disposed};}
    sync(){
        const active=!this.disposed&&this.enabled();
        if(!active)this.cancel();
        const next=active?this.key:'';
        if(this.registered&&this.registered!==next){
            this.shortcut.unregister(this.registered);this.registered='';
        }
        if(next&&!this.registered){
            try{
                if(this.shortcut.register(next,()=>{
                    if(this.disposed||!this.enabled()||this.registered!==next||this.busy||this.now()<this.nextKey)return;
                    this.nextKey=this.now()+1500;
                    this.trigger();
                }))this.registered=next;
            }catch{/* The button stays usable if the OS refuses registration. */}
        }
        return this.status();
    }
    async configure(key){
        if(key!==''&&!valid(key))throw Error('Choose a supported shortcut. Ctrl+Shift+O restores overlay input.');
        if(this.saving)throw Error('Wait for the shortcut to finish saving.');
        this.saving=true;
        try{
            await this.save(key);
            if(this.key!==key)this.cancel();
            this.key=key;
            return this.sync();
        }finally{this.saving=false;}
    }
    cancel(){
        this.epoch++;this.review=null;this.controller?.abort();
        this.capture.cancelItemCheck();
    }
    invalidate(title){
        for(const [key,entry] of this.pages)if(key===title||entry.page.title===title)this.pages.delete(key);
    }
    dispose(){this.disposed=true;this.sync();this.pages.clear();}
    async handle(action,value={}){
        if(action==='check-status')return this.status();
        if(action==='check-key')return this.configure(value);
        if(action==='check-close'){this.cancel();return;}
        if(!this.enabled()||this.disposed)throw Error('Enable Screen reading first.');
        if(this.busy)throw Error('An item check is already in progress.');
        const epoch=this.epoch;
        const current=()=>!this.disposed&&epoch===this.epoch&&this.enabled();
        const guard=()=>{if(!current())throw Error('This item check was canceled.');};
        this.busy=true;
        try{
            if(action==='check-start'){
                this.review=null;
                const records=await this.capture.readOpenItems(value,current);
                const {examinedItem}=await import('../app/item-check.js');
                guard();
                const items=records.map(examinedItem).filter(Boolean).slice(0,8);
                if(!items.length)throw Error('No item was readable. Open the full examine window, keep it unobstructed and try again.');
                const id=crypto.randomUUID();
                this.review={id,items};
                if(items.length>1)return {id,choices:items.map(item=>item.name)};
                return await this.compare(this.review,0,guard);
            }
            const review=this.review;
            if(!review||value.id!==review.id)throw Error('Check this item again before continuing.');
            if(action==='check-select')return await this.compare(review,value.index,guard);
            if(action!=='check-preview'||!this.canEdit()||!review.patches||value.confirmedBase!==true)
                throw Error('Confirm the original base item and enable Wiki contributions to preview changes.');
            const {applyItemCorrections}=await import('../app/item-check.js');
            guard();
            const {page}=review,editedText=applyItemCorrections(page.content,review.patches,value.selected);
            if(editedText===page.content)throw Error('No change selected.');
            // The preview rechecks the revision. Do not resurrect a stale result
            // after a conflict or an edit, including through a redirected title.
            this.invalidate(page.title);
            const plan=await this.client.preparePlan({
                candidate:{kind:'item',manual:true,name:page.title,title:page.title,intent:'update',fields:{}},
                matchesReviewed:true,editedText
            },page);
            guard();
            return plan;
        }finally{
            this.busy=false;
            if(action==='check-start'&&current())this.show();
        }
    }
    async compare(review,index,guard){
        if(!Number.isSafeInteger(index)||!review.items[index]||review.chosen)throw Error('Check the open item again.');
        review.chosen=true;
        const item=review.items[index],{title}=item;
        const {compareExaminedItem,observedItemFlags}=await import('../app/item-check.js');
        guard();
        const now=this.now();
        const saved=this.pages.get(title),cached=saved&&now-saved.at<60000;
        let entry=saved;
        if(!cached){
            if(now<this.cooldown)throw Error('Wait '+Math.ceil((this.cooldown-now)/1000)+' seconds before checking another wiki page.');
            this.cooldown=now+5000;
            this.controller=new AbortController();
            try{
                const page=await this.client.page(title,{resolveRedirects:true,anonymous:true,signal:this.controller.signal});
                guard();
                if(page.namespace!==0||page.redirect||!page.title||!page.missing&&(!page.revision||!page.content))
                    throw Error('The wiki did not return a readable article. Check the item name and try again.');
                entry={page,at:this.now()};
                this.pages.delete(title);this.pages.set(title,entry);
                if(this.pages.size>8)this.pages.delete(this.pages.keys().next().value);
            }catch(error){
                guard();
                this.cooldown=Math.max(this.cooldown,this.now()+Math.max(15000,error.retryAfterMs||0));
                throw Error('The wiki check could not finish. Try again later. No changes were made.');
            }finally{this.controller=null;}
        }
        const {page,at}=entry;
        const result={id:review.id,name:item.name,title:page.title,revision:page.revision,checkedAt:at,cached:Boolean(cached)};
        if(page.missing){
            // A handoff is an explicit manual draft. Never invent loot evidence
            // or send a ranked/modified reading to the base-stat form.
            const draft={};
            if(!item.ranked&&!item.modified){
                for(const [key,entry] of Object.entries(item.fields)){
                    if(Number.isFinite(entry.value)||['classes','slots','races','size','effects'].includes(key))draft[key]=entry.value;
                }
                const flags=observedItemFlags(item);
                if(flags.length)draft.statLines=[flags.join(', ')];
            }
            return {...result,missing:true,draft};
        }
        let comparison;
        try{comparison=compareExaminedItem(item,page);}
        catch(error){return {...result,unsupported:error.message};}
        const {patches,...display}=comparison;
        Object.assign(review,{page,patches});
        return {...result,...display};
    }
}
module.exports={ItemCheck};
