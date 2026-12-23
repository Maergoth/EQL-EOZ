import { itemKey,highlights,signed } from './gear-comparison.js';
import { locationLabels, toggle } from './player-plans.js';
import { reportCounts, trackedNeeds, upgradeBudget } from './item-planning.js';
import { characterStatLabel } from './character-model.js';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const shortDate=at=>at?new Date(at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'';
const attr=esc;
const names=(plan,id)=>plan.sets.filter(s=>s.ids.includes(id)).map(s=>s.name);
export const button=(action,label,value='',extra='')=>`<button class="text-button" type="button" data-plan="${action}" data-value="${attr(value)}" ${extra}>${esc(label)}</button>`;
const wiki=(href,label)=>`<a class="text-button" href="${attr(href)}" target="_blank" rel="noopener">${esc(label)}</a>`;

export function starMarkup(key,name,saved,epoch='') {
    const label=(saved?'Unsave ':'Save ')+name;
    return `<button type="button" class="plan-star" data-plan="star" data-value="${attr(key)}" data-epoch="${attr(epoch)}" aria-pressed="${!!saved}" aria-label="${attr(label)}" title="${attr(label)}">${saved?'★':'☆'}</button>`;
}
export const deltas=changes=>changes.map(x=>`<span class="plan-${x.kind==='gain'?'gain':x.kind==='loss'?'loss':'neutral'}">${esc(x.text)}</span>`).join(' ');
export function ownershipText(entry) {
    return Object.entries(entry?.places||{}).map(([group,n])=>locationLabels[group]+(n>1?' ×'+n:'')).join(' · ');
}

function comparisonTable(result,plan){
    const {slot,items,rows}=result;
    const worn=items.map(w=>w.empty?'Empty':w.name+(w.tier?' +'+w.tier:'')+(w.card?.amplified?' · Amplified':'')).join(' + ');
    return `<section class="gear-comparison"><div class="plan-line"><b>${esc(slot.label)}</b> <span>${esc(worn)}</span>
        ${button('lock',plan.locks.includes(slot.id)?'Unlock':'Lock',slot.id,'aria-pressed="'+plan.locks.includes(slot.id)+'"')}</div>
        <table><thead><tr><th>Stat</th><th>Worn</th><th>Preview</th><th>Change</th></tr></thead><tbody>
        ${rows.map(r=>`<tr class="${r.direction?'':'unchanged'}"><th scope="row">${esc(characterStatLabel(r.key))}</th>
        <td>${esc(r.before===null?'?':+r.before.toFixed(4))}</td><td>${esc(r.after===null?'?':+r.after.toFixed(4))}</td>
        <td class="${r.direction>0?'plan-gain':r.direction<0?'plan-loss':''}">${signed(r.change,r.key)}</td></tr>`).join('')}</tbody></table>
        ${result.review?'<small>Check effects or unverified values before swapping.</small>':''}</section>`;
}

export function budgetMarkup(catalog,plans,tier,budget) {
    if(!tier || !catalog.grades.length)return '';
    const from=Math.min(tier-1,budget.from||0);
    const stock=key=>budget.stock[key]??plans.owned(key)?.total??0;
    const cost=upgradeBudget(catalog.grades,from,tier,stock,budget.progress);
    const target=Math.min(10,tier),gradeList=catalog.grades;
    const equivalent=gradeList.filter(g=>g.max===target).map(g=>{
        const n=Math.ceil(cost.missing/g.points);
        const short=g.name.replace(/^(Mote|Fragment) of (.+) Potential$/,'$2 $1');
        return short===g.name?n+' × '+g.name:n+' '+short+(n===1?'':'s');
    });
    const missing=[cost.missing?(equivalent.join(' or ')||cost.missing+' XP'):'',cost.potential?'1 Void-Touched Potential':'',cost.fragment?'1 Void Fragment of the Beyond':''].filter(Boolean);
    const input=(key,label,value,max)=>`<label>${esc(label)} <input type="number" min="0" max="${max}" step="1" value="${attr(value)}" data-budget="${attr(key)}"></label>`;
    function grade(g) {
        const need=cost.used.find(row=>row.name===g.name);
        const next=gradeList.find(other=>other.family===g.family&&other.max===g.max+1);
        return `<div>${input(g.key,g.name,stock(g.key),1e9)}
            <small>${g.points?g.points+' XP · through +'+g.max:''}${need?' · Use '+need.quantity:''}</small>
            ${next&&stock(g.key)>=2&&g.max<8?`<small>2 → 1 ${esc(next.name)}</small>`:''}</div>`;
    }
    const main=g=>g.max===target || stock(g.key)>0;
    const shown=gradeList.filter(main),others=gradeList.filter(g=>!main(g));
    if(tier===11)shown.push({key:'void-touched potential',name:'Void-Touched Potential'},{key:'void fragment of the beyond',name:'Void Fragment of the Beyond'});
    return `<details class="plan-budget"><summary>+${from} → +${tier} · ${missing.length?(plans.complete?'Need ':'Budget short ')+esc(missing.join(' · ')):'Covered'} </summary>
        <div class="plan-line">${input('from','Start tier',from,tier-1)}${input('progress','Current XP',Math.min(budget.progress||0,2**from-1),2**from-1)}
        ${button('reset-budget',plans.complete?'Use inventory':'Reset budget')}</div>
        <small>${cost.cost} XP · ${plans.complete?'Last import plus edits':'Manual budget'}</small>
        <div class="grade-table">${shown.map(grade).join('')}</div>
        <details data-more-grades><summary>Other grades</summary><div class="grade-table">${others.map(grade).join('')}</div></details></details>`;
}

export function makeItemView({plans,settings,catalog,pack,zoneKey,raidVariant,wikiUrl,itemIconHtml,itemHoverAttrs,featureEnabled,lookupSource,amplificationPreview}) {
    const plan=plans.get();
    const owned=key=>plans.owned(key);
    const watched=key=>plan.stars.includes(key);
    function summary(item,tier,slot=''){
        const key=itemKey(item.name), best=plans.compare(item,tier,settings.itemAmplified===true,slot)[0];
        return {saved:watched(key),trackable:!!plans.id,changes:highlights(best),owned:ownershipText(owned(key)),needed:trackedNeeds(catalog,key,plans).length>0};
    }
    function markers(item,tier) {
        const info=summary(item,tier);
        return `<div class="plan-line">${info.trackable?starMarkup(itemKey(item.name),item.name,info.saved):''}
            ${deltas(info.changes)} ${esc(info.owned)}${info.needed?' · Needed':''}</div>`;
    }
    function useDetails(key,item) {
        const uses=catalog.uses.get(key)||[];
        if(!uses.length)return item.contributionCard?.questContext?'<small>Quest item · Requirements unknown</small>':'';
        return `<div class="plan-uses">${uses.map(u=>{
            const count=plans.complete?owned(key)?.total||0:'?';
            const selected=plan.goals.includes(u.id);
            return `<div class="plan-line"><small>${u.kind==='quest'?'Quest':'Recipe'}</small>
            ${wiki(wikiUrl(u.title),u.title)} <b>${count} of ${u.count}</b>
            ${plans.id?button('goal',selected?'Untrack':'Track',u.id,'aria-pressed="'+selected+'"'):''}</div>`;
        }).join('')}</div>`;
    }
    function inventory(entry){
        if(!entry)return '';
        return entry.copies.map(copy=>`<div class="plan-line"><b>${esc(locationLabels[copy.group])} ×${copy.count}</b>
            ${esc(copy.location)} <small>${copy.at?esc(new Date(copy.at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})):''}</small>
            ${copyControls(plan,copy.id)}</div>`).join('')+(entry.count>entry.copies.length?button('character','All copies in Character'):'');
    }
    function price(key,tier){
        if(!plans.id)return '';
        const records=plan.prices.filter(r=>r.key===key && r.tier===tier);
        return `<details class="plan-prices"><summary>Prices${tier?' · +'+tier:''}</summary>
            ${records.map(r=>`<div class="plan-line">${esc(r.type)} <b>${esc(+r.pp.toFixed(4))} pp</b> <small>${esc(shortDate(r.at))}${r.quantity>1?' · each, lot of '+r.quantity:''}</small></div>`).join('')}
            <form class="plan-line" data-price="${attr(key)}" data-tier="${tier}"><label>Manual · pp <input type="number" name="price" min="0" max="1000000000" step="any" value="${attr(records.find(r=>r.type==='Manual')?.pp)}"></label>
            <button class="text-button">Save</button>${button('price-clear','Clear',key)}</form></details>`;
    }
    function route(source,s) {
        if(!s.zone||zoneKey(source.zone)!==zoneKey(s.zone))return '';
        const npc=lookupSource(source);
        if(!npc?.loc || npc.loc.length<2)return '';
        return button('route',!featureEnabled('map')?'Copy /waypoint':s.location?'Route':'Route · /loc',source.name,'data-raid="'+raidVariant(source)+'"');
    }
    function sourceRows(item,s) {
        const rows=(item.dropSources||[]).slice().sort((a,b)=>
            Number(zoneKey(b.zone)===zoneKey(s.zone))-Number(zoneKey(a.zone)===zoneKey(s.zone)) ||
            Number(raidVariant(a))-Number(raidVariant(b)) || String(a.zone||'').localeCompare(String(b.zone||'')));
        const line=source=>`<div class="plan-line"><small>${!source.zone?'Listed':raidVariant(source)?'Raid':'Normal'}</small> ${esc(source.zone)}
            ${wiki(wikiUrl(source.name),source.name)}
            <small>${esc(reportCounts(pack,source,item,zoneKey).join(' · '))}</small>${rows.length>1?route(source,s):''}</div>`;
        const here=rows.filter(source=>s.zone&&zoneKey(source.zone)===zoneKey(s.zone)).length;
        const limit=Math.min(5,here||3);
        return rows.slice(0,limit).map(line).join('')+(rows.length>limit?
            `<details class="source-more"><summary>${rows.length-limit} more sources</summary>${rows.slice(limit).map(line).join('')}</details>`:'');
    }
    function row(item,s,tier,slot,open,ordinal,base) {
        const key=itemKey(item.name),sources=item.dropSources||[],info=summary(item,tier,slot);
        const here=sources.filter(x=>s.zone&&zoneKey(x.zone)===zoneKey(s.zone));
        const first=here[0]||sources[0];
        const choices=sources.length>1;
        const label=[item.slots?.map(slot=>slot[0]+slot.slice(1).toLowerCase()).join(' / '),first&&[raidVariant(first)?'Raid':'',first.name,!here.length?first.zone:''].filter(Boolean).join(' · '),
            info.needed?'Needed':''].filter(Boolean).join(' · ');
        const heading=itemHoverAttrs(item);
        return `<article class="data-card plan-item${open?' is-open':''}" data-key="${attr(key)}" data-item-tooltip-source="item:${attr(item.wikiTitle||item.name)}">
        <div class="plan-row">
            ${plans.id?starMarkup(key,item.name,info.saved):''}${itemIconHtml(item)}
            <div class="plan-name"><h3 ${heading} role="button" data-plan="details" aria-expanded="${open}" aria-controls="gear-${ordinal}">${esc(item.name)}</h3>
                <div class="sub">${esc(label)}</div></div>
            <div class="plan-changes">${deltas(info.changes)}${info.owned?button('ownership',info.owned):''}</div>
            ${choices?button('details','Sources ('+sources.length+')') : first?route(first,s):''}
        </div>
        <div class="plan-detail" id="gear-${ordinal}" ${open?'':'hidden'}>
        ${open?`<div class="plan-line">${wiki(wikiUrl(item.wikiTitle||item.name),'Item wiki')} ${esc(item.era)} · ${esc(item.classes?.join(' '))}
           ${plans.matched?button('owned','Owned only','','aria-pressed="'+base.onlyOwned+'"'):''}</div>
            ${amplificationPreview?.(item,settings.era,plans.classes?.length?plans.classes:base.classes,plans.scopeRevision)||''}
            <div class="plan-columns">${plans.compare(item,tier,settings.itemAmplified===true,slot).map(result=>comparisonTable(result,plan)).join('')}</div>
            ${inventory(owned(key))}${useDetails(key,item)}
            ${sourceRows(item,s)}
            ${item.notes?`<details class="item-notes"><summary>Notes</summary><p>${esc(item.notes)}</p></details>`:''}${price(key,tier)}`:''}
            ${base.stats}
        </div></article>`;
    }
    return {row,summary,markers,inventory,useDetails};
}

export function copyControls(plan,id) {
    const kept=plan.keep.includes(id),used=names(plan,id);
    return `${button('keep',kept?'Kept':'Keep',id,'aria-pressed="'+kept+'"')}
        ${used.length?`<small>In ${esc(used.join(', '))}</small>`:''}`;
}
export function editPlan(plans,action,value,id=plans.id) {
    const list={star:'stars',goal:'goals',keep:'keep',lock:'locks',spell:'spells'}[action];
    if(list)plans.edit(plan=>toggle(plan[list],value),id);
}
