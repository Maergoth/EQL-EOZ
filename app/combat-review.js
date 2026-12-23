import {compactCombatants} from './combatants.js';
import {esc} from './plan-markup.js';

// Restrict recap evidence to the selected encounter and current player.
export function deathRecaps(events){
    const result=[];
    for(let i=0;i<events.length;i++){
        const death=events[i];
        if(death.type!=='death')continue;
        const rows=[];
        let gap=false;
        for(let j=i-1;j>=0;j--){
            const e=events[j];
            if(e.at<death.at-15000||e.type==='death')break;
            const self=/^you(rself)?$/i.test(e.target)||e.target?.toLowerCase()===death.character?.toLowerCase();
            if(e.type!=='taken'&&!(self&&['combatant-heal','heal'].includes(e.type)))continue;
            if(e.at>death.at){gap=true;continue;}
            const incoming=e.type==='taken';
            rows.push({seconds:Math.round((death.at-e.at)/1000),name:incoming?e.attacker:e.actor||death.character,
                ability:e.source||e.kind||'',amount:incoming?-e.amount:e.amount});
        }
        const last=rows.find(r=>r.amount<0);
        const killing=last && death.killer && last.name?.toLowerCase()===death.killer.toLowerCase() && last.seconds<=1?last:null;
        result.push({death,rows,killing,gap:gap||!killing||events[0].at>death.at-15000});
    }
    return result;
}

export function drawRecaps(host,encounter) {
    const key=encounter?.id+'|'+(encounter?.events?.length||0);
    if(host.dataset.recap===key)return;
    host.dataset.recap=key;
    const markup=deathRecaps(encounter?.events||[]).reverse().map(({death,rows,killing,gap})=>`
        <details class="recap-card" data-death="${death.at}"><summary>Death recap · ${esc(death.killer||'Unknown killer')} · ${esc(new Date(death.at).toLocaleTimeString())}</summary>
        ${gap?'<small>Partial log · final 15 seconds</small>':''}
        ${killing?'':'<div>Killing hit unconfirmed</div>'}
        <table><thead><tr><th>Before</th><th>Source</th><th>Ability</th><th>HP</th></tr></thead><tbody>
        ${rows.map(r=>`<tr><td>${r===killing?'Final hit':r.seconds+'s'}</td><td>${esc(r.name||'Unknown')}</td><td>${esc(r.ability)}</td>
        <td class="plan-${r.amount>0?'gain':'loss'}">${r.amount>0?'+':''}${esc(r.amount)}</td></tr>`).join('')}</tbody></table></details>`).join('');
    if(host._recaps===markup)return;
    const open=new Set([...host.querySelectorAll('details[open]')].map(el=>el.dataset.death));
    host.innerHTML=markup;host._recaps=markup;
    for(const row of host.querySelectorAll('details'))row.open=open.has(row.dataset.death);
}

export function reviewCombatants(rows,{seconds,active=false,owners=new Map()}={}) {
    if(!active && !owners.size)return rows;
    const copies=compactCombatants(rows);
    const byName=new Map(copies.map(r=>[r.name,r]));
    for(const [pet,owner] of owners){
        if(!byName.has(pet)||!byName.has(owner)||owners.has(owner)||owner===pet)continue;
        const a=byName.get(owner),b=byName.get(pet);
        for(const k of ['damage','healing','taken','damageHits','healingHits','takenHits','dps','hps','dtps'])a[k]+=b[k];
        for(const k of ['damage','healing','taken'])a.breakdowns[k].push(...b.breakdowns[k].map(row=>({...row,name:pet+' · '+row.name})));
        if(Number.isFinite(b.firstDamage)){
            a.firstDamage=Math.min(a.firstDamage??Infinity,b.firstDamage);
            a.lastDamage=Math.max(a.lastDamage??0,b.lastDamage);
        }
        if(seconds>0)a.dps=a.damage/seconds;
        byName.delete(pet);
    }
    for(const a of byName.values())if(active && Number.isFinite(a.firstDamage)){
        a.activeSeconds=Math.max(1,(a.lastDamage-a.firstDamage)/1000);
        a.dps=a.damage/a.activeSeconds;
    }
    return compactCombatants([...byName.values()]).map(r=>({...r,activeSeconds:byName.get(r.name)?.activeSeconds}));
}

export function mountParseOptions(root,render) {
    const options=root.ownerDocument.createElement('section');
    options.className='parse-options';
    options.innerHTML=`<label>DPS <select aria-label="DPS clock"><option value="fight">Fight</option><option value="active">Active</option></select></label>
        <details><summary>Combine pets</summary>
        <label>Pet<select data-pet></select></label><label>Owner<select data-owner></select></label>
        <button type="button" data-pair>Combine</button><div data-pairs></div></details>`;
    root.prepend(options);
    const clock=options.querySelector('select'),pet=options.querySelector('[data-pet]'),owner=options.querySelector('[data-owner]');
    const combine=options.querySelector('[data-pair]');
    const pairs=options.querySelector('[data-pairs]'),owners=new Map();
    let identity='',key='';
    clock.onchange=render;
    function draw(){
        pairs.innerHTML=[...owners].map(([p,o])=>`<button type="button" data-remove="${esc(p)}" aria-label="Separate ${esc(p)} from ${esc(o)}">${esc(p)} → ${esc(o)} ×</button>`).join('');
        refreshPair();
    }
    function refreshPair(){
        const assigned=[...owners.values()];
        for(const option of pet.options)option.disabled=!!option.value&&(assigned.includes(option.value)||owners.has(option.value));
        for(const option of owner.options)option.disabled=!!option.value&&(owners.has(option.value)||option.value===pet.value);
        if(owner.selectedOptions[0]?.disabled)owner.value='';
        combine.disabled=!pet.value||!owner.value||pet.selectedOptions[0]?.disabled;
    }
    pet.onchange=owner.onchange=refreshPair;
    combine.onclick=()=>{
        if(combine.disabled)return;
        owners.set(pet.value,owner.value);
        pet.value='';owner.value='';
        draw();render();
    };
    pairs.onclick=e=>{if(e.target.dataset.remove){owners.delete(e.target.dataset.remove);draw();render();}};
    return (view,session)=>{
        // Explicit pairings are scoped to the selected encounter/session.
        const current=JSON.stringify([session,view.character,view.encounterId,view.scope]);
        if(identity!==current){owners.clear();pet.value='';owner.value='';draw();identity=current;key='';}
        const actors=view.combatants.map(row=>row.name).filter(name=>!/^Unknown |^Other combatants/.test(name)).sort();
        const next=JSON.stringify(actors);
        if(next!==key){
            for(const [p,o] of owners)if(!actors.includes(p)||!actors.includes(o))owners.delete(p);
            for(const selector of [pet,owner]){
                const value=selector.value;
                selector.innerHTML='<option value="">Choose…</option>'+actors.map(name=>`<option>${esc(name)}</option>`).join('');
                selector.value=actors.includes(value)?value:'';
            }
            key=next;draw();
        }
        view.activeDps=clock.value==='active';
        view.combatants=reviewCombatants(view.combatants,{active:view.activeDps,seconds:view.combatantSeconds,owners});
        const self=view.combatants.find(actor=>actor.name.toLowerCase()===view.character.toLowerCase());
        // Combined rows share the combatant clock, including a whole-session
        // player whose uncombined DPS normally uses the outgoing damage span.
        if(self&&[...owners.values()].includes(self.name))self.combined=true;
        if(self && (view.activeDps || self.combined)){
            view.metrics={...view.metrics,damage:self.damage,dps:self.dps};
        }
    };
}
