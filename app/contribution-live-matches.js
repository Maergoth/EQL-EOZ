import {normalizeWikiIdentity} from './wiki-identity.js';

// Suggestions are separate from the native proof required for admission and
// publication. A cached suggestion never authorizes creating or editing a page.
export function createContributionMatchLookup({lookup,now=Date.now,maxEntries=200}={}){
    const cache=new Map(),pending=new Map();let disposed=false;
    return {
        check({name,kind}){
            if(disposed||typeof lookup!=='function')return Promise.reject(Error('Live matching unavailable.'));
            name=String(name||'').trim().slice(0,230);
            if(!name||!['item','npc','zone','spell'].includes(kind))return Promise.reject(Error('Enter a destination page.'));
            const key=kind+':'+normalizeWikiIdentity(name),saved=cache.get(key);
            if(saved&&saved.until>now())return saved.error?Promise.reject(saved.error):Promise.resolve(saved.result);
            if(pending.has(key))return pending.get(key);
            if(pending.size>=4)return Promise.reject(Error('Live matching is busy.'));
            const task=Promise.resolve().then(()=>lookup({name,kind})).then(result=>{
                if(!result||!Array.isArray(result.matches))throw Error('Live matching returned no result.');
                if(!disposed)cache.set(key,{result,until:now()+300000});
                return result;
            }).catch(error=>{
                if(!disposed)cache.set(key,{error,until:now()+15000});
                throw error;
            }).finally(()=>{
                pending.delete(key);
                while(cache.size>maxEntries)cache.delete(cache.keys().next().value);
            });
            pending.set(key,task);return task;
        },
        dispose(){disposed=true;cache.clear();pending.clear();}
    };
}

export function mountContributionLiveMatches({form,candidate,lookup,isActive=()=>true,onResult=()=>{}}={}){
    let disposed=false,version=0;
    const button=form.querySelector('[data-check-matches]'),status=form.querySelector('[data-live-matches-status]');
    const query=()=>({kind:candidate.kind,name:String(form.elements.title?.value??form.elements.name?.value??'').trim()});
    const current=(request,epoch)=>!disposed&&form.isConnected&&isActive()&&epoch===version&&normalizeWikiIdentity(query().name)===normalizeWikiIdentity(request.name);
    async function check(){
        if(disposed||!isActive())return;
        const request=query(),epoch=++version;
        if(!request.name){status.textContent='Enter a destination page to search.';return;}
        button.disabled=true;status.textContent='Searching the live wiki…';
        try{
            const result=await lookup.check(request);
            if(current(request,epoch)){onResult(result,request);status.textContent='Live wiki checked. Preview verifies the destination before publication.';}
        }catch{
            if(current(request,epoch))status.textContent='Live wiki search is unavailable. Your draft is saved.';
        }finally{
            if(!disposed&&version===epoch){
                button.disabled=false;
                if(!current(request,epoch))status.textContent='';
            }
        }
    }
    function changed(event){
        if(!['name','title'].includes(event.target.name))return;
        ++version;button.disabled=false;status.textContent='';
    }
    button.addEventListener('click',check);form.addEventListener('input',changed);
    return {dispose(){disposed=true;++version;button.removeEventListener('click',check);form.removeEventListener('input',changed);}};
}
