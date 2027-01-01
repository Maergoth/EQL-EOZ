import {gearGain} from './todo-model.js';

// The main window owns the list. A hidden overlay holds no rows and never polls.
export function mountTodoOverlay(root,bridge,setInterval,clearInterval){
    const doc=root.ownerDocument;
    let active=false,timer,epoch=0,revision=-1,busy=false;
    root.innerHTML='<div class="todo-overlay-bar"><button data-open-view="todo">Open list</button><span role="status"></span><button data-sync>Refresh</button></div><div class="todo-overlay-rows"></div>';
    const status=root.querySelector('span'),rows=root.lastElementChild;
    function draw(result){
        const open=result.items.filter(item=>item.progress!==100).length;
        status.textContent=(result.linked?'Wiki':'Local')+' · '+open+' open';
        if(revision===result.revision)return;
        revision=result.revision;
        rows.replaceChildren();
        if(!open){rows.textContent=result.items.length?'All done':'Add a reminder or track a quest in To-do list.';return;}
        result.items.forEach(({title,progress,sectionTitle,gear},index)=>{
            if(progress===100)return;
            const row=doc.createElement('label'),check=doc.createElement('input');
            check.type='checkbox';
            check.addEventListener('change',()=>{
                check.checked=false;
                void load({command:'complete',revision,index,done:true});
            });
            const text=doc.createElement('span');
            text.textContent=title+(sectionTitle?' › '+sectionTitle:'');
            row.append(check,text);
            if(gear){
                const source=doc.createElement('small'),value=doc.createElement('b');
                source.textContent=[gear.slot,gear.source].filter(Boolean).join(' · ');
                text.append(source);
                value.textContent=gearGain(gear);
                if(gear.best)value.className='best';
                row.append(value);
            }else if(progress){
                const pct=doc.createElement('b');pct.textContent=progress+'%';row.append(pct);
            }
            rows.append(row);
        });
    }
    async function load(payload={command:'list'}){
        if(!active||busy)return;
        const request=epoch;
        busy=true;
        if(payload.command!=='list'){rows.inert=true;status.textContent=payload.command==='complete'?'Saving…':'Refreshing…';}
        try{
            const result=await bridge.action('session:todo',payload);
            if(active&&epoch===request)draw(result);
        }catch{
            if(epoch===request){rows.replaceChildren();revision=-1;status.textContent='Refresh list';}
        }finally{
            if(epoch===request){busy=false;rows.inert=false;}
        }
    }
    root.querySelector('[data-sync]').addEventListener('click',()=>void load({command:'refresh'}));
    function setActive(next){
        if(active===next)return;
        active=next;epoch++;busy=false;
        if(timer)clearInterval(timer);
        if(!next){revision=-1;rows.replaceChildren();status.textContent='';return;}
        rows.inert=false;
        void load();timer=setInterval(()=>void load(),3500);
    }
    return {setActive,dispose:()=>setActive(false)};
}
