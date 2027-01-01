import {ordered,gearGain,questIndex} from './todo-model.js';
import {createTodoSession} from './todo-session.js';
import {createUpgradeSources} from './upgrade-sources.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
const PAGE_SIZE=30;

export function equipmentTarget(item,sources,{slot,percent=null,points=null,best=false,character=''}={}){
    const drops=[...new Set(sources.filter(s=>s.kind==='drop'&&s.wikiTitle&&s.wikiTitle!==(item.wikiTitle||item.name)).map(s=>clean(s.wikiTitle)))];
    const first=sources[0];
    const label=first?.kind==='related'?'Related quest · ':first?.kind==='reported'?'Reported · ':'';
    const placement=slot||(item.slots||[]).join(' / ')||'Any';
    return {title:item.wikiTitle||item.name,iconId:item.iconId,gear:{
        slot:clean(placement).slice(0,128),character:clean(character),percent,points,best,equipped:false,
        drops:drops.slice(0,8),more:drops.length>8,icon:'',source:(label+clean(first?.name)).slice(0,180)
    }};
}

export function mountTodo(root,env){
    const {wikiUrl,getPack,lookup,icon,notify,canSync,wiki}=env;
    const doc=root.ownerDocument;
    let mode='list',page=0,cache,quests,sourceFor,entries=[],busy=false,shown=false,filter='';
    let profiles=null,owner='',profileIndex=0,profileRequest=0;
    const session=createTodoSession({storage:env.storage,wiki,canSync,onChange:state=>{
        if(!shown)return;
        render();
        if(!state.ready&&!busy&&!state.problem)queueMicrotask(()=>session.refresh().catch(()=>{}));
    }});
    root.innerHTML=`<div class="todo-heading"><div><span class="eyebrow">Personal</span><h1>To-do list</h1></div>
        <div class="todo-actions"><button class="secondary-button" data-list-switch></button>
        <button class="secondary-button" data-list-refresh>Refresh</button>
        <button class="primary-button" data-list-overlay>Show overlay</button></div></div>
        <div class="todo-sync" role="status" data-list-status></div>
        <div class="todo-body panel">
        <div class="todo-tabs" role="group" aria-label="Browse"><button data-list-mode="list">My list</button>
        <button data-list-mode="quests">Quests</button><button data-list-mode="gear">Equipment</button>
        <button data-list-mode="characters" hidden>Wiki characters</button></div>
        <form class="todo-add"><input aria-label="New reminder" type="text" maxlength="255" placeholder="Add a reminder…" required>
        <button class="primary-button" type="submit">Add</button></form>
        <input type="search" class="todo-find" maxlength="140" hidden>
        <div class="todo-description"></div>
        <div class="todo-rows"></div>
        <div class="todo-pagination"><button class="secondary-button" data-page-move="-1">Previous</button>
        <span></span><button class="secondary-button" data-page-move="1">Next</button></div></div>`;
    const find=sel=>root.querySelector(sel);
    const profileLink=(label,query={})=>`<a class="todo-edit" target="_blank" rel="noopener" href="https://eqlwiki.com/User:${escape(encodeURIComponent(owner.replace(/ /g,'_')))}#eql-character?${escape(new URLSearchParams(query))}">${escape(label)}</a>`;
    const link=(name,label=name,anchor='')=>`<a href="${escape(wikiUrl(name)+(anchor?'#'+encodeURIComponent(anchor):''))}" target="_blank" rel="noopener">${escape(label)}</a>`;
    const art=item=>{
        const src=item&&icon(item);
        return src?`<img alt="" width="38" height="38" src="${escape(src)}">`:'<span class="todo-art" aria-hidden="true">◇</span>';
    };
    function catalog(){
        if(cache!==getPack()){cache=getPack();quests=null;sourceFor=null;}
        return cache;
    }
    function savedRow(item,i){
        const {gear,title,progress,section,sectionTitle}=item,done=progress===100;
        const label=sectionTitle?title+' › '+sectionTitle:title;
        const sub=gear?[gear.slot,gear.character].filter(Boolean).join(' · '):progress>0&&!done?progress+'% complete':'';
        const sources=gear?.drops.map(t=>link(t))||[];
        let from=sources[0]||escape(gear?.source||'');
        if(sources.length>1)from+=`<details><summary>+${sources.length-1} more</summary>${sources.slice(1).join(' · ')}${gear.more?' · '+link(title,'All drops','Drops_From'):''}</details>`;
        const band=gear?.best?'best':gear?.percent>=35?'purple':gear?.percent>=15?'blue':
            gear?.percent>5||gear?.points>0?'green':gear?.percent< -5||gear?.points<0?'loss':'';
        return `<div class="todo-line ${done?'is-complete':''}">
            <input aria-label="Complete ${escape(label)}" type="checkbox" data-list-done="${i}" ${done?'checked':''}>
            ${gear?art(lookup(title)||{iconId:gear.icon.match(/Item_(\d+)/)?.[1]}):''}
            <div class="todo-copy"><strong>${item.task?escape(title):link(title,label,section)}</strong>
            ${sub?' <small>'+escape(sub)+'</small>':''}${from?'<div class="todo-from">'+from+'</div>':''}</div>
            ${gear?`<b class="todo-delta ${band}" title="Upgrade when saved">${gearGain(gear)}</b>`:''}
            ${gear&&owner?profileLink('Equip…',{item:title,slot:gear.slot,name:gear.character}):''}
            ${item.hasNotes?'<span class="todo-noted" title="Manage notes on the wiki">Notes</span>':
                `<button class="text-button" data-list-remove="${i}" aria-label="Remove ${escape(label)}">Remove</button>`}
        </div>`;
    }
    async function loadProfiles(){
        const user=session.state().user,token=++profileRequest;
        if(!user||!owner)return;
        profiles=null;render();
        try{
            const data=await wiki.todo({user,characters:true});
            if(profileRequest!==token||owner!==user.name)return;
            profiles=data;profileIndex=0;
        }catch{if(profileRequest!==token)return;profiles=false;}
        if(shown)render();
    }
    function renderProfiles(){
        find('.todo-find').hidden=true;
        find('.todo-description').hidden=true;
        find('.todo-pagination').hidden=true;
        const row=profiles?.[profileIndex];
        let contents=`<div class="todo-empty">${profiles===false?'Could not load your wiki characters. Refresh to retry.':
            profiles===null?'Reading your wiki characters…':profileLink('Set up your first character')}</div>`;
        if(row){
            const picker=profiles.map((p,i)=>`<option value="${i}" ${profileIndex===i?'selected':''}>${escape(p.name)} · ${escape(p.server)}</option>`).join('');
            const target={name:row.name,server:row.server};
            contents=`<div class="todo-line"><select data-wiki-profile aria-label="Wiki character">${picker}</select>
                <div class="todo-copy">${escape(row.classes.join(' / '))} · Level ${escape(row.level||'?')}</div>
                ${profileLink('Edit on wiki',target)} ${profileLink('Add character',{new:'1'})}</div>
                <div class="todo-description">Public equipment · Your imported inventory stays separate.</div>
                <div class="todo-loadout">${row.equipment.map(({slot,title})=>`<div class="todo-line">
                ${art(lookup(title))}<div class="todo-copy"><small>${escape(slot)}</small><strong>${title?link(title):'Empty'}</strong></div>
                ${profileLink('Change…',{...target,slot})}</div>`).join('')}</div>`;
        }
        find('.todo-rows').innerHTML=contents;
        find('.todo-body').inert=busy;
    }
    function render(){
        const state=session.state(),active=mode==='list',gear=mode==='gear',search=find('.todo-find');
        const who=state.linked?state.user.name:'';
        if(owner!==who){
            owner=who;profiles=null;profileRequest++;
            if(mode==='characters'){mode='list';return render();}
        }
        find('[data-list-mode="characters"]').hidden=!owner;
        const account=state.user?.name;
        find('[data-list-switch]').hidden=!account&&!canSync();
        find('[data-list-switch]').textContent=account?(state.linked?'Use local list':'Use wiki list'):'Sign in';
        find('[data-list-overlay]').hidden=!env.canOverlay();
        find('[data-list-status]').textContent=state.problem||(state.ready?
            (state.linked?'Synced with '+account:'Saved on this device')+' · '+state.items.filter(e=>e.progress===100).length+' / '+state.items.length+' complete':'Loading list…');
        for(const b of root.querySelectorAll('[data-list-mode]'))b.setAttribute('aria-pressed',String(b.dataset.listMode===mode));
        find('.todo-add').hidden=!active;search.hidden=active;
        if(mode==='characters'){renderProfiles();return;}
        search.placeholder=gear?'Find an item…':'Find a quest or related item…';search.setAttribute('aria-label',search.placeholder);
        const query=filter.toLowerCase().trim();
        let results;
        if(active)results=ordered(state.items);
        else{
            const pack=catalog();
            const data=gear?pack.items:(quests??=questIndex(pack.items));
            results=(data||[]).filter(e=>!query||(e.title||e.name).toLowerCase().includes(query)||
                (!gear&&e.items.some(name=>name.toLowerCase().includes(query))));
            if(!gear&&query)results.sort((a,b)=>Number(b.title.toLowerCase().includes(query))-Number(a.title.toLowerCase().includes(query)));
        }
        const size=active?100:PAGE_SIZE,total=results.length;
        page=Math.min(page,Math.max(0,Math.ceil(total/size)-1));
        entries=results.slice(page*size,(page+1)*size);
        const heading=find('.todo-description');
        heading.textContent=active?'':gear?total.toLocaleString()+' items':total.toLocaleString()+' quests · Related items may be turn-ins or rewards.';
        heading.hidden=active;
        const markup=entries.map((item,i)=>{
            if(active)return savedRow(item,i);
            const title=item.title||item.wikiTitle||item.name;
            const tracked=state.items.some(it=>it.title===title&&!it.task&&!it.section&&
                (gear?it.gear&&!it.gear.character:!it.gear));
            const related=gear?escape((item.slots||[]).join(' / ')):item.items.slice(0,4).map(t=>link(t)).join(' · ');
            const rest=!gear&&item.items.length>4?`<details><summary>+${item.items.length-4} related items</summary>${item.items.slice(4).map(t=>link(t)).join(' · ')}</details>`:'';
            return `<div class="todo-line">${gear?art(item):''}<div class="todo-copy"><strong>${link(title)}</strong><div class="todo-from">${related}${rest}</div></div>
                <button class="secondary-button" data-list-add="${i}" aria-label="Track ${escape(title)}" ${tracked?'disabled':''}>${tracked?'✓ Tracked':'+ Track'}</button></div>`;
        }).join('');
        find('.todo-rows').innerHTML=markup||`<div class="todo-empty">${active?'Add a reminder or track a quest or piece of equipment.':'No matches in the local catalog.'}</div>`;
        const pager=find('.todo-pagination');
        pager.hidden=total<=size;
        pager.firstElementChild.disabled=!page;
        pager.lastElementChild.disabled=(page+1)*size>=total;
        pager.querySelector('span').textContent=`${page+1} / ${Math.ceil(total/size)}`;
        find('.todo-body').inert=busy||!state.ready;
    }
    async function perform(operation){
        if(busy)return false;
        busy=true;
        find('.todo-body').inert=true;
        try{await operation();return true;}
        catch(error){notify(error.message||'Could not save this change.',{tone:'warning'});return false;}
        finally{busy=false;if(shown)render();}
    }
    function browse(view){
        mode=view;filter='';page=0;find('.todo-find').value='';render();
        if(mode==='characters'){void loadProfiles();return;}
        if(mode!=='list')find('.todo-find').focus();
    }
    root.addEventListener('submit',async event=>{
        event.preventDefault();
        const input=find('.todo-add input'),title=input.value.trim();
        if(title&&await perform(()=>session.add({title,task:true}))){input.value='';input.focus();}
    });
    find('.todo-find').addEventListener('input',event=>{filter=event.target.value;page=0;render();});
    root.addEventListener('change',event=>{
        if(event.target.matches('[data-wiki-profile]')){profileIndex=Number(event.target.value);renderProfiles();return;}
        const {listDone}=event.target.dataset;
        if(listDone!==undefined){
            const item=entries[Number(listDone)],done=event.target.checked;
            void perform(()=>session.edit({action:'complete',id:item.id,done}));
        }
    });
    root.addEventListener('click',event=>{
        const button=event.target.closest('button');
        if(!button||busy)return;
        const d=button.dataset;
        if(d.listMode)browse(d.listMode);
        if('listRefresh' in d)void perform(async()=>{await session.refresh(true);if(mode==='characters')await loadProfiles();});
        if('listSwitch' in d)void perform(()=>session.state().user?session.switchList():wiki.login());
        if('listOverlay' in d)void perform(()=>env.showOverlay());
        if(d.pageMove){page+=Number(d.pageMove);render();find('.todo-find').scrollIntoView?.({block:'nearest'});}
        if(d.listRemove!==undefined){
            const item=entries[Number(d.listRemove)];
            if(env.confirm('Remove “'+item.title+'” from your list?'))void perform(()=>session.edit({action:'remove',id:item.id}));
        }
        if(d.listAdd!==undefined){
            const item=entries[Number(d.listAdd)];
            const change=mode==='gear'?equipmentTarget(item,(sourceFor??=createUpgradeSources(catalog()))(item)):{title:item.title};
            void perform(()=>session.add(change));
        }
    });
    return {
        show(active){
            shown=active;
            if(active){render();void perform(async()=>{await session.refresh(true);if(mode==='characters')await loadProfiles();});}
        },
        refresh(){if(shown&&!busy)void session.refresh().catch(()=>{});},
        catalogChanged(){if(shown&&mode!=='list'&&cache!==getPack())render();},
        overlay:session.overlay,
        async trackUpgrade(row,name){
            const target=equipmentTarget(row.option.item,row.sources,{slot:row.slot.label,character:name,percent:row.percent,
                points:row.percent===null?row.gain:null,best:row.best});
            const ok=await perform(()=>session.add(target));
            if(ok)notify('On your to-do list · '+target.title,{tone:'success'});
            return ok;
        },
        invalidate:session.invalidate,dispose:session.dispose
    };
}
