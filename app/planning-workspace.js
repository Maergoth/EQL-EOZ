import {makeItemView,button,editPlan,budgetMarkup,copyControls,esc} from './plan-markup.js';
import {createPlayerPlans} from './player-plans.js';
import {planningCatalog,trackedNeeds} from './item-planning.js';
import {itemKey} from './gear-comparison.js';

const $=selector=>document.querySelector(selector);
const setMarkup=(host,markup)=>{if(host && host._planMarkup!==markup){host.innerHTML=markup;host._planMarkup=markup;}};
const newBudget=()=>({stock:Object.create(null),from:0,progress:0});

export function mountPlanningWorkspace(env) {
    let pack,catalog,view,context,viewKey='',revision=-1,scheduled=false,session='',budget=newBudget();
    const plans=createPlayerPlans({storage:env.storage,lookup:env.lookup,warn:env.warn,change:request});
    const sources=new Map(), filters={onlyOwned:false,saved:false,expanded:new Set()};
    const {featureEnabled}=env;
    function request() {
        if(scheduled)return;
        scheduled=true;
        queueMicrotask(()=>{scheduled=false;sync();env.refresh();});
    }
    function updateCharacter(){
        context=featureEnabled('character')?env.getCharacter():null;
        void plans.project(context);
        characterControls();
    }
    function sync(){
        const next=env.getPack();
        if(next!==pack){
            pack=next;catalog=planningCatalog(pack);sources.clear();
            for(const npc of pack.npcs||[])if(npc.zone)sources.set(env.sourceId(npc),npc);
            plans.invalidate();
        }
        plans.select(env.identity());
        const key=plans.id;
        if(key!==session) {
            filters.onlyOwned=false;filters.saved=false;filters.expanded.clear();
            session=key;budget=newBudget();
            const host=$('#item-budget');
            if(host){host.replaceChildren();delete host._planMarkup;}
        }
        if(!plans.matched)filters.onlyOwned=false;
        if(viewKey!==key||revision!==plans.revision){
            viewKey=key;revision=plans.revision;
            view=makeItemView({...env,plans,pack,catalog,lookupSource:source=>sources.get(env.sourceId(source))});
            characterControls();
        }
        return view;
    }
    function characterControls() {
        const root=$('#character-workspace');
        if(!root)return;
        let host=root.querySelector('[data-plan-sets]');
        if(!host){
            const anchor=root.querySelector('[data-character-identity]');
            if(!anchor)return;
            host=document.createElement('div');host.dataset.planSets='';anchor.after(host);
            const upgrades=document.createElement('button');
            upgrades.type='button';upgrades.className='secondary-button character-upgrades';
            upgrades.dataset.upgradeOpen='';upgrades.dataset.featureUi='items';upgrades.dataset.featureUiHidden='';
            upgrades.textContent='Upgrade Suggestions ↗';host.before(upgrades);
        }
        if(!context || !plans.data.profile || !featureEnabled('character')){host.replaceChildren();delete host._planMarkup;return;}
        const {snapshot,selectedCard}=context;
        const plan=plans.get(plans.data.profile);
        const cards=new Map(snapshot.candidates.map(c=>[c.id,c]));
        const equipped=Object.values(snapshot.equipment);
        const selected=cards.get(selectedCard);
        const sets=plan.sets.map(set=>`<div class="plan-line"><b>${esc(set.name)}</b>
            <span>${set.items.map(esc).join(' · ')}</span>${button('delete-set','Remove',set.name)}</div>`).join('');
        const markup=`<details class="plan-sets"><summary>Equipment sets${plan.sets.length?' · '+plan.sets.length:''}</summary>
            ${sets}${equipped.length?`<form data-gear-set class="plan-line"><input aria-label="New set name" name="label" required maxlength="48" placeholder="Set name"><button class="text-button">Save worn</button></form>`:'<small>Equip an item to save a set.</small>'}</details>`;
        const old=host.firstElementChild,open=old?.open,value=host.dataset.identity===plans.data.profile?host.querySelector('input')?.value:'';
        if(!host.contains(document.activeElement)||host.dataset.identity!==plans.data.profile) {
            if(host.dataset.identity!==plans.data.profile)delete host._planMarkup;
            host.dataset.identity=plans.data.profile;
            setMarkup(host,markup);
            if(open)host.firstElementChild.open=true;
            if(value && host.querySelector('input'))host.querySelector('input').value=value;
        }
        const editor=root.querySelector('[data-character-editor]');
        if(editor && selected){
            let controls=editor.querySelector('[data-plan-copy]');
            if(!controls){controls=document.createElement('div');controls.dataset.planCopy='';controls.className='plan-line';editor.prepend(controls);}
            setMarkup(controls,copyControls(plan,selected.id));
        }
    }
    function renderBudget() {
        const host=$('#item-budget'),open=host.querySelector('details')?.open,more=host.querySelector('[data-more-grades]')?.open;
        if(!host.contains(document.activeElement)) {
            setMarkup(host,featureEnabled('items')?budgetMarkup(catalog,plans,Number(env.settings.itemTier)||0,budget):'');
            if(open&&host.firstElementChild)host.firstElementChild.open=true;
            if(more&&host.querySelector('[data-more-grades]'))host.querySelector('[data-more-grades]').open=true;
        }
    }
    function toolbar({zone,classes,slot,sort,any,era,tier,hasBaseline,currentZone}) {
        const advanced=$('#item-filters'),control=$('#item-plans');
        const chip=(key,label)=>button('clear',label+' ×',key,'aria-label="Remove '+esc(label)+' filter"');
        const maxEra=$('#era-select').options;
        const canWiden=era!==maxEra[maxEra.length-1]?.value;
        const filtersHtml=[
            currentZone&&zone?chip('zone',zone):'<span>All zones</span>',
            any?chip('auto','Any class'):classes.length?chip('any',classes.join(' / ')):'',
            slot?chip('slot',slot):'',canWiden?chip('era','Through '+era):'',
            sort==='name'?chip('sort','Name'):'',tier?chip('tier','+'+tier):'',
            filters.onlyOwned?chip('owned','Owned only'):'',
            plans.id?button('saved','★ Saved'+(plans.get().stars.length?' ('+plans.get().stars.length+')':''),'','aria-pressed="'+filters.saved+'"'):'',
            !hasBaseline&&featureEnabled('character')?button('character',plans.data.profile&&!plans.matched?'Switch character':'Compare gear'):''
        ].join('');
        setMarkup(control,filtersHtml);
        $('#item-filter-toggle').setAttribute('aria-expanded',String(!advanced.hidden));
        renderBudget();
    }
    function refresh(){sync();env.refresh();}
    function clear(key) {
        if(key==='auto'||key==='any')return $('#class-chips [data-class-'+key+']').click();
        if(key==='owned'){filters.onlyOwned=false;return refresh();}
        if(key==='saved'){filters.saved=false;return refresh();}
        const field=$('#'+({zone:'item-current-zone',slot:'item-slot',era:'era-select',sort:'item-sort',tier:'item-tier'})[key]);
        if(key==='zone')field.checked=false;
        else field.value=key==='era'?field.options[field.options.length-1].value:key==='sort'?'recommended':key==='tier'?'0':'';
        field.dispatchEvent(new Event(key==='tier'?'input':'change',{bubbles:true}));
    }
    $('#item-filter-toggle').onclick=event=>{
        const panel=$('#item-filters');
        panel.hidden=!panel.hidden;
        event.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));
    };
    $('#reset-item-filters').addEventListener('click',()=>{filters.onlyOwned=false;filters.saved=false;});
    document.addEventListener('keydown',event=>{
        if(event.target.matches?.('h3[data-plan]') && ['Enter',' '].includes(event.key)){
            event.preventDefault();event.target.click();
        }
    });
    document.addEventListener('click',event=>{
        const el=event.target.closest?.('[data-plan]');
        if(!el)return;
        const {plan:action,value}=el.dataset;
        const card=el.closest('[data-key]'),key=card?.dataset.key;
        const inCharacter=Boolean(el.closest('#character-workspace'));
        const id=inCharacter?plans.data.profile:plans.id;
        if(action==='details'||action==='ownership'){
            if(action==='details'&&filters.expanded.has(key))filters.expanded.delete(key);
            else filters.expanded.add(key);
            env.hideTooltip();refresh();
            if(action==='ownership'){
                const row=[...document.querySelectorAll('#item-list [data-key]')].find(n=>n.dataset.key===key);
                row?.querySelector('[data-plan="keep"]')?.focus();
            }
        } else if(action==='clear')clear(value);
        else if(action==='saved'){filters.saved=!filters.saved;refresh();}
        else if(action==='owned'){filters.onlyOwned=!filters.onlyOwned;refresh();}
        else if(action==='character'&&featureEnabled('character'))env.openCharacter();
        else if(action==='route')env.route(value,el.dataset.raid==='true');
        else if(action==='reset-budget'){budget=newBudget();el.blur();renderBudget();}
        else if(action==='delete-set'){el.blur();plans.edit(p=>p.sets=p.sets.filter(set=>set.name!==value),id);}
        else if(action==='price-clear')plans.edit(p=>p.prices=p.prices.filter(r=>!(r.key===value&&r.tier===Number(el.form.dataset.tier)&&r.type==='Manual')));
        else editPlan(plans,action,value,id);
    });
    document.addEventListener('submit',event=>{
        const form=event.target;
        if(form.matches('[data-gear-set]')){
            event.preventDefault();
            const label=form.elements.label.value.trim();
            if(!label||!context)return;
            const ids=Object.values(context.snapshot.equipment);
            const items=ids.map(id=>context.snapshot.candidates.find(c=>c.id===id)?.name||'Unknown');
            if(plans.get(plans.data.profile).sets.some(set=>set.name===label)){env.warn('Choose a different set name.');return;}
            document.activeElement.blur();
            if(plans.edit(p=>p.sets.push({name:label,ids,items}),plans.data.profile))form.reset();
        } else if(form.matches('[data-price]')){
            event.preventDefault();
            const pp=form.elements.price.valueAsNumber;
            if(Number.isFinite(pp))savePrice({pp,type:'Manual',key:form.dataset.price,tier:Number(form.dataset.tier),at:Date.now()});
        }
    });
    function savePrice(record){
        plans.edit(plan=>{
            plan.prices=plan.prices.filter(row=>row.key!==record.key||row.tier!==record.tier||row.type!==record.type);
            plan.prices.unshift(record);plan.prices.length=Math.min(plan.prices.length,4000);
        });
    }
    $('#item-budget').addEventListener('change',event=>{
        const {budget:key}=event.target.dataset;
        if(!key)return;
        const n=Math.min(Number(event.target.max),Math.max(0,Math.floor(event.target.valueAsNumber||0)));
        if(key==='from'||key==='progress')budget[key]=n;else budget.stock[key]=n;
        event.target.blur();renderBudget();
        [...document.querySelectorAll('[data-budget]')].find(el=>el.dataset.budget===key)?.focus({preventScroll:true});
    });
    $('#character-workspace').addEventListener('eoz-equipment-change',()=>queueMicrotask(updateCharacter));
    function hasNpc(zone,name,instance) {
        const normal=sources.has(env.sourceId({name,zone,raidInstance:false})),raid=sources.has(env.sourceId({name,zone,raidInstance:true}));
        return instance==='raid'?raid:instance==='normal'?normal:normal||raid;
    }
    function needed(item){return plans.get().goals.length>0&&trackedNeeds(catalog,itemKey(item.name),plans).length>0;}
    return {plans,filters,sync,updateCharacter,toolbar,savePrice,hasNpc,needed,get catalog(){return catalog;},get view(){return view;}};
}
