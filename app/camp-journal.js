import {itemKey} from './gear-comparison.js';
import {trackedNeeds} from './item-planning.js';
import {esc,button} from './plan-markup.js';
import {stripLogLinks} from './parser.js';

const fold=s=>String(s||'').trim().toLowerCase();
const money=value=>{
    if(value==='absolutely nothing')return 0;
    const units={platinum:1,gold:0.1,silver:0.01,copper:0.001,pp:1};
    if(!/^(?:[\d,]+(?:\.\d+)?\s*(?:platinum|gold|silver|copper|pp)\s*)+$/i.test(value))return null;
    return [...value.matchAll(/([\d,.]+)\s*(platinum|gold|silver|copper|pp)/gi)]
        .reduce((total,[,amount,denom])=>total+Number(amount.replaceAll(',',''))*units[fold(denom)],0);
};

export function priceRecord(line,at) {
    const body=stripLogLinks(String(line||'').slice(0,2000).replace(/^\[[^\]]+\]\s*/,'')).trim();
    let type,amount,quantity=1,name;
    const offer=body.match(/^[\p{L}][\p{L} '\x60-]{0,85} told you, 'I'll give you (.{1,90}?) (?:per |for the )(.{1,240}?)\.?'$/iu);
    const sale=body.match(/^Your Auction House listing of (.{1,240}) x([\d,]+) sold for (.{1,90}?)\.(?: After commission, .+)?$/i);
    const asking=body.match(/^(?:\S+ (?:auctions|tells (?:auction|trade)(?::\d+)?)|You auction), 'WTS\s+(.{1,240}?)\s+(?:[-=]\s*)?([\d,.]+\s*(?:pp|platinum))(?: each| ea)?'$/i);
    if(offer){type='Vendor';amount=money(offer[1]);name=offer[2];}
    else if(sale){type='Sold';amount=money(sale[3]);name=sale[1];quantity=Number(sale[2].replaceAll(',',''));}
    else if(asking){type='Asking';name=asking[1];amount=money(asking[2]);}
    if(!type||!Number.isFinite(amount)||!Number.isSafeInteger(quantity)||quantity<1||!Number.isFinite(at))return null;
    return {type,key:itemKey(name),tier:Number(name.match(/\+(1[01]|[0-9])$/)?.[1]||0),pp:Math.round(amount*1000)/1000/quantity,quantity,at};
}

// A late first sighting overestimates a respawn. Require a short, repeatable
// cluster and label it an estimate. Never learn from a kill-to-kill gap.
export function estimate(samples){
    const sorted=samples.filter(seconds=>seconds>=10&&seconds<=86400).sort((a,b)=>a-b);
    for(const gap of sorted){
        const cluster=sorted.filter(value=>value>=gap&&value-gap<=Math.max(4,gap*.08));
        if(cluster.length>=3)return {seconds:cluster[Math.floor(cluster.length/2)],count:cluster.length};
    }
    return null;
}
export const raidStatus=(row,now=Date.now())=>!row?.until?'Lockout unknown':row.until<=now?'Available':
    'Locked until '+new Date(row.until).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function localDateTime(at){
    if(!at)return '';
    const d=new Date(at);
    return new Date(at-60000*d.getTimezoneOffset()).toISOString().slice(0,16);
}
export function createCampJournal({planning,zoneKey,lookup,featureEnabled,named,notify,startTimer,sourceId,raidVariant}) {
    let visit='',lastZone='',lastPlan='',warned=new Set(),deaths=new Map(),samples=new Map();
    const plans=planning.plans;
    const host=document.querySelector('#camp-planner');
    const lastSeen=new Map();
    const scope=(zone,name,instance,instanceId)=>JSON.stringify([zoneKey(zone),fold(name),instance,instanceId]);
    function reset(){
        deaths.clear();samples.clear();warned.clear();lastSeen.clear();visit='';
    }
    function consume(event,line,context) {
        const {zone,instance,instanceId,at}=context;
        if(!context.live)return;
        const interest=event && ['kill','consider','damage','taken','zone','profile'].includes(event.type);
        const trade=featureEnabled('items') && /I'll give you|Your Auction House listing of|\bWTS\b/i.test(line);
        if(!interest&&!trade)return;
        planning.sync();
        const key=JSON.stringify([plans.id,context.source,context.session,context.visit,zoneKey(zone),instance,instanceId]);
        if(visit!==key){reset();visit=key;}
        if(!plans.id)return;
        if(trade) {
            const record=priceRecord(line,at);
            if(record && lookup(record.key)){
                planning.savePrice(record);
                if(record.type==='Vendor')for(const use of trackedNeeds(planning.catalog,record.key,plans)){
                    const have=plans.owned(record.key)?.total||0;
                    const warningId=use.id+'|'+have;
                    if(warned.has(warningId))continue;
                    warned.add(warningId);
                    const name=lookup(record.key).name;
                    const target=fold(use.title).includes(fold(name))?use.title:name+' · '+use.title;
                    notify('Keep '+target+' · '+(plans.complete?Math.max(0,use.count-have)+' more needed':'Need '+use.count+' · inventory unknown'));
                }
            }
        }
        if(!interest||!featureEnabled('npcIntel')||!zone||event.isPet||event.victimIsPlayer)return;
        const name=event.type==='consider'?event.target?.name:event.type==='taken'?event.attacker:event.victim;
        if(!name||!named(name)||context.playerNames?.has(fold(name)))return;
        const id=scope(zone,name,instance,instanceId);
        if(event.type==='kill'){
            if(!planning.hasNpc(zone,name,instance))return;
            if(instance==='raid'){
                const key=sourceId({zone,name,raidInstance:true});
                plans.edit(p=>{
                    const row=p.raids.find(r=>r.key===key);
                    if(row)row.lastKill=at;else p.raids.push({key,lastKill:at});
                });
            }
            if(featureEnabled('triggers')){deaths.set(id,{at,name,zone,instance,instanceId});lastSeen.delete(id);}
        }else if(featureEnabled('triggers')&&deaths.has(id)&&!lastSeen.has(id)){
            const killed=deaths.get(id),seconds=Math.round((at-killed.at)/1000);
            if(seconds<1)return;
            lastSeen.set(id,at);
            const times=samples.get(id)||[];
            times.push(seconds);samples.set(id,times.slice(-18));
        }
    }
    function draw(s,sources){
        const zone=zoneKey(s.zone);
        if(zone!==lastZone||lastPlan!==plans.id){host.replaceChildren();host._markup='';lastZone=zone;lastPlan=plans.id;}
        if(!plans.id||!featureEnabled('npcIntel'))return;
        const raids=sources.filter(raidVariant).map(source=>{
            const key=sourceId(source),record=plans.get().raids.find(row=>row.key===key);
            const wanted=source.allItems.filter(i=>plans.get().stars.includes(itemKey(i.name))).map(i=>i.name);
            const goals=[...new Set(source.allItems.flatMap(i=>trackedNeeds(planning.catalog,itemKey(i.name),plans).map(g=>g.title)))];
            const status=raidStatus(record);
            return {important:wanted.length+goals.length,html: `<details data-boss="${esc(key)}"><summary>${esc(source.name)} · ${esc(status)}
                ${wanted.length?'<span> ★ '+esc(wanted.join(', '))+'</span>':''}${goals.length?'<span> · '+esc(goals.join(', '))+'</span>':''}</summary>
                <small>Last kill · ${record?.lastKill?esc(new Date(record.lastKill).toLocaleString()):'Unknown'}</small>
                <form class="plan-line"><label>Locked until <input type="datetime-local" name="until" value="${localDateTime(record?.until)}"></label>
                <input name="note" aria-label="Boss notes" placeholder="Notes" maxlength="500" value="${esc(record?.note)}">
                <button class="text-button">Save</button></form></details>`};
        }).sort((a,b)=>b.important-a.important);
        const timers=[];
        if(featureEnabled('triggers'))for(const [id,record] of deaths){
            const e=estimate(samples.get(id)||[]);
            if(!e||zoneKey(record.zone)!==zone)continue;
            const remaining=Math.ceil((record.at+1000*e.seconds-Date.now())/1000);
            timers.push(`<div class="plan-line"><b>${esc(record.name)}</b>
                <small>Estimated ${Math.floor(e.seconds/60)}m ${e.seconds%60}s · ${e.count} samples</small>
                ${!lastSeen.has(id)&&remaining>0?button('estimate','Start timer',id):''}</div>`);
        }
        const markup=timers.join('')+(raids.length?`<details class="camp-board"><summary>Raid targets · ${raids.length}</summary>${raids.map(row=>row.html).join('')}</details>`:'');
        if(host._markup===markup||host.contains(document.activeElement))return;
        const open=[...host.querySelectorAll('details[open]')].map(el=>el.dataset.boss);
        host.innerHTML=markup;host._markup=markup;
        for(const row of host.querySelectorAll('details'))row.open=open.includes(row.dataset.boss);
    }
    host.onsubmit=e=>{
        const form=e.target,boss=form.closest('[data-boss]');
        if(!boss)return;
        e.preventDefault();document.activeElement.blur();
        plans.edit(p=>{
            const key=boss.dataset.boss;
            let row=p.raids.find(r=>r.key===key);
            if(!row){row={key};p.raids.push(row);}
            row.note=form.elements.note.value.trim();
            row.until=Date.parse(form.elements.until.value)||null;
        });
    };
    host.onclick=async event=>{
        const target=event.target.closest('[data-plan="estimate"]');
        if(!target||!featureEnabled('triggers'))return;
        const id=target.dataset.value,row=deaths.get(id),e=estimate(samples.get(id)||[]);
        if(!row||!e||lastSeen.has(id))return;
        const durationSeconds=Math.ceil((row.at+1000*e.seconds-Date.now())/1000);
        if(durationSeconds<=0){notify('Estimate elapsed.');return;}
        target.disabled=true;
        try{await startTimer({label:row.name+' · estimate',durationSeconds,repeat:false});target.textContent='Started';}
        catch(error){target.disabled=false;notify(error.message);}
    };
    return {consume,draw,reset};
}
