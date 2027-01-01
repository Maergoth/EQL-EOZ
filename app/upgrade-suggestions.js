import {characterStatLabel} from './character-model.js';
import {parseCharacterClasses} from './character-class-picker.js';
import {itemKey} from './gear-comparison.js';
import {esc,starMarkup} from './plan-markup.js';
import {locationLabels} from './player-plans.js';
import {upgradeGear} from './upgrade-gear.js';
import {UPGRADE_EVIDENCE,UPGRADE_PRIORITIES} from './upgrade-priorities.js';
import {rankUpgrades,upgradeChanges,UPGRADE_BANDS,validateStatWeights} from './upgrade-scores.js';
import {createUpgradeSources} from './upgrade-sources.js';

const labels=Object.fromEntries(UPGRADE_BANDS.map(([key,label])=>[key,label]));
const number=(n,digits=1)=>n.toLocaleString(undefined,{maximumFractionDigits:digits});
const signed=(n,digits=1)=>(n>0?'+':'')+number(n,digits);
const statLabel=key=>({HAND_RATING:'Combined rating',EFFECT:'Effect bonus',RATIO:'Damage / delay',HASTE:'Haste',BACKSTAB_DMG:'Backstab',ATK:'Attack'}[key]||characterStatLabel(key));
const statValue=(n,key,sign=false)=>(sign?signed:number)(n,key==='RATIO'||key==='HAND_RATING'?4:2)+(key==='HASTE'?'%':'');
const PAGE_SIZE=30;
const link=(url,name)=>`<a target="_blank" rel="noopener" href="${esc(url)}">${esc(name)}</a>`;
const percentLabel=row=>row.percent===null?`${signed(row.gain)} pts`:row.percent!==0&&Math.abs(row.percent)<0.1?(row.percent<0?'−<0.1%':'<0.1%'):`${signed(row.percent)}%`;
const sourceKind=source=>source.raid?'Raid':source.kind==='related'&&source.name!=='Related quests'?'Related quest':({vendor:'Vendor',quest:'Quest',craft:'Craft',reported:'Reported'}[source.kind]||'');
const emptyFilters=()=>({query:'',slot:'',band:'',sort:'points',owned:false});
function scoredHelp(classes,weights,active){
    const {profiles,date,url}=UPGRADE_EVIDENCE;
    const columns=classes.map(code=>`<th scope="col">${esc(code)}</th>`).join('');
    const stats=Object.keys(weights).map(key=>`<tr><th scope="row">${esc(statLabel(key))}</th>
        ${classes.map(code=>`<td>${number(active.weights[code][key],6)}</td>`).join('')}
        <td><strong>${number(weights[key],6)}</strong></td></tr>`).join('');
    return `<details class="up-help"><summary>How scoring works</summary>
        <div class="up-help-body"><div>
        <h3>Estimated slot gain</h3>
        <p>Both sides use +0 stats without augments. For each stat, the highest class weight contributes 75%, the next 15% and the third 10%. Equal weights give 75%, 90% or 100%.</p>
        <p>Mana averages the two highest weights. Missing weights count as zero. Mana regeneration follows the usual 75/90/100 rule.</p>
        <p>Gain is the difference divided by the score of the gear being replaced. A 100-point item replacing an 80-point item scores +25%. Empty slots and scores at or below zero show points instead.</p>
        <p>Both hands count together. A two-hander replaces both weapons. The ${link('https://eqlwiki.com/Skill_Dual_Wield','Dual Wield calculator')} model uses your level (50 if missing), capped skills and no optional AA bonuses. Melee builds give weapon stats other than rating a quarter of their normal weight. Caster builds give rating a quarter weight.</p>
        <p>Weapon rating counts in Primary and Secondary. In Range, damage divided by delay counts only if your classes include Ranger. A weapon worn as jewelry or in an Any slot keeps its passive stats.</p>
        <p>Each item with an effect gets one 5% bonus on its positive score. Only the strongest worn haste counts.</p>
        <h3>Color key</h3>
        ${UPGRADE_BANDS.slice(0,5).map(([key,label,range])=>`<div data-band="${key}"><strong>${label}</strong> · ${range}</div>`).join('')}
        <p>Orange includes every piece within 5% of the best score for that slot, even if your current gear scores slightly higher. Small differences are estimates. Choose between close options by effects, resists and how easy they are to get.</p>
        <p>By default each item appears once, prioritizing gains over worn gear. Choose All placements to see every slot it can improve.</p>
        <h3>Stat weights</h3>
        <p>${link('https://eqlwiki.com/Stat_weights','EQLWiki stat weights')} · ${active.revisionId?'Revision '+active.revisionId:'Bundled estimates'}</p>
        ${active.revisionId?'':`<p>The bundled estimates blend class roles with +0 gear from ${esc(profiles)} public ${link(url,'Player List')} profiles sampled ${esc(date)}. Gear reflects availability and class combinations as well as preferences.</p>`}
        <p>Your gear stays local. New weights take effect when you apply them or reopen suggestions.</p>
        </div><div class="up-table"><table><caption>Points per unit</caption><thead><tr><th>Stat</th>${columns}<th>Blend</th></tr></thead>
        <tbody>${stats}</tbody></table></div></div></details>`;
}

function ownership(row,plans){
    const record=plans.owned(itemKey(row.option.name));
    return Object.keys(record?.places||{}).filter(k=>k!=='equipment').map(k=>locationLabels[k]).filter(Boolean);
}
function rowSummary(row,env){
    const {option,slot,sources,replaced,band}=row;
    const source=sources[0],key=itemKey(option.name);
    const changes=upgradeChanges(row);
    const highlights=changes.slice(0,2);
    const tradeoff=changes.find(c=>c.delta<0);
    if(tradeoff&&!highlights.includes(tradeoff))highlights.push(tradeoff);
    const owned=ownership(row,env.plans);
    const base=replaced.map(g=>g.name).join(' + ')||'Empty slot';
    return `<article class="up-row" data-band="${band}" data-index="${row.id}">
        <details><summary>
            <span class="up-piece">${env.itemIconHtml(option.item)}<span><strong>${esc(option.name)}</strong>
            <small>${esc(slot.label)} · ${esc(base)}</small></span></span>
            <span class="up-loc">${source?`${esc(source.name)}${sources.length>1?` <b>+${sources.length-1}</b>`:''}
                <small>${esc([source.zone,sourceKind(source),source.kind==='reported'&&source.raid?'Reported':''].filter(Boolean).join(' · '))}</small>`:'<small>Source unknown</small>'}
                ${owned.length?`<small class="up-owned">Owned · ${esc(owned.join(', '))}</small>`:''}</span>
            <span class="up-highlights">${highlights.map(c=>`<span class="${c.delta>0?'up-plus':'up-minus'}">${statValue(c.delta,c.key,true)} ${esc(statLabel(c.key))}</span>`).join('')||'Same scored stats'}</span>
            <span class="up-estimate"><strong>${esc(percentLabel(row))}</strong><small>${labels[band]}</small></span>
            <span class="up-caret" aria-hidden="true">›</span>
        </summary><div class="up-detail"></div></details>
        ${starMarkup(key,option.name,env.plans.get().stars.includes(key))}
        </article>`;
}

function rowDetails(row,env){
    const wiki=(title,text)=>link(env.wikiUrl(title),text);
    const gearLink=g=>wiki(g.wikiTitle||g.name,g.name);
    const {before,after,option,replaced,sources}=row;
    const changes=upgradeChanges(row);
    const rows=changes.map(c=>`<tr><th scope="row">${esc(statLabel(c.key))}</th><td>${statValue(c.from,c.key)}</td>
        <td>${statValue(c.to,c.key)}</td><td class="${c.delta>0?'up-plus':'up-minus'}">${statValue(c.delta,c.key,true)}</td>
        <td>${signed(c.points,2)}</td></tr>`).join('');
    const sourcesHtml=sources.map(s=>{
        const badge=[sourceKind(s),s.kind==='reported'?(s.raid?'Reported':s.instance==='normal'?'Normal':'Instance unknown'):'',s.reports?number(s.reports)+(s.reports===1?' report':' reports'):''].filter(Boolean);
        return `<li>${wiki(s.wikiTitle||option.wikiTitle,s.name)}${s.zone?' · '+wiki(s.zoneTitle||s.zone,s.zone):''}
            ${badge.length?`<small>${esc(badge.join(' · '))}</small>`:''}</li>`;
    }).join('');
    const effects=before.stats.EFFECT||after.stats.EFFECT;
    return `<div class="up-table"><h3>${replaced.map(gearLink).join(' + ')||'Empty slot'} → ${gearLink(option)}</h3>
        <table><thead><tr><th>Base stat</th><th>Worn</th><th>New</th><th>Change</th><th>Points</th></tr></thead>
        <tbody>${rows||'<tr><td colspan="5">Same scored stats at +0</td></tr>'}</tbody>
        <tfoot><tr><th>Score</th><td>${number(before.score)}</td><td>${number(after.score)}</td><td></td><td>${signed(row.gain)}</td></tr></tfoot></table>
        ${row.retained>0&&[option,...replaced].some(g=>g.stats.HASTE||g.stats.ATTACK_SPEED)?`<p>Only haste above the ${number(row.retained)}% you keep adds points.</p>`:''}
        ${effects?'<p>Each item with an effect earns 5% once. Check the item page for what the effect does.</p>':''}</div>
        <div class="up-sources">${row.best&&row.wornBest?'<p>Your current gear is also within 5% of the best score. Compare effects and resists before swapping.</p>':''}<h3>Where to find it</h3>
        ${env.track?'<button type="button" class="secondary-button" data-up-track>+ Add to to-do list</button>':''}
        ${sourcesHtml?`<ul>${sourcesHtml}</ul>`:`<p>No confirmed source in this catalog. ${wiki(option.wikiTitle,'Check the item page')}.</p>`}
        ${sources.some(s=>s.kind==='related')?'<p>Related quests can also list turn-ins. Check the reward before starting.</p>':''}
        </div>`;
}

// Rank first, then filter. A search for one monster cannot turn its best
// drop orange. Prefer a worn comparison before an open slot.
export function filterUpgrades(rows,filters,owned){
    const terms=filters.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const all=rows.filter(row=>(!filters.slot||filters.slot===row.slot.id)
        &&(!filters.owned||owned(row))&&terms.every(t=>row.search.includes(t)));
    if(filters.sort==='percent')all.sort((a,b)=>(b.percent??-Infinity)-(a.percent??-Infinity));
    // Keep populated slots first so an empty Any slot cannot hide every
    // percentage. Prefer a vacant slot to a small loss on a worn piece.
    else if(filters.sort==='points')all.sort((a,b)=>Number(a.gain<0)-Number(b.gain<0));
    const key=row=>filters.sort==='slots'?row.slot.id:row.option.key||row.option.name;
    const seen=new Set(),counts=new Map(),matches=[];
    for(const row of all){
        if(filters.sort!=='each'&&seen.has(key(row)))continue;
        seen.add(key(row));
        counts.set(row.band,(counts.get(row.band)||0)+1);
        if(!filters.band||row.band===filters.band)matches.push(row);
    }
    return {matches,counts};
}

export function mountUpgradeSuggestions(root,env){
    const {plans}=env;
    const find=s=>root.querySelector(s);
    let filters=emptyFilters(),page=0,prior=null,packCache=null,sourcesFor=null,ranked,gear,handle,version=-1;
    let latest={revisionId:0,weights:UPGRADE_PRIORITIES},active=null;
    // Warm from disk only. Read the wiki once per opening, never during
    // startup or periodic profile refreshes. Late results cannot reorder rows.
    async function receiveWeights(load){
        if(!load)return;
        try{
            const next=validateStatWeights(await load());
            if(next&&next.revisionId>latest.revisionId){
                latest=next;
                offerWeights();
            }
        }catch{/* The existing revision remains available offline. */}
    }
    void receiveWeights(env.cachedWeights);
    function offerWeights(){
        const apply=find('[data-up-weights]');
        if(!apply||!active)return;
        apply.hidden=active.revisionId===latest.revisionId;
        apply.textContent='Apply weights · revision '+latest.revisionId;
    }
    function close(){
        clearTimeout(handle);prior=null;ranked=null;gear=null;version=-1;packCache=null;sourcesFor=null;
        active=null;
        root.hidden=true;root.replaceChildren();filters=emptyFilters();page=0;
    }
    function results(){
        if(!ranked||!find('.up-results'))return;
        const {matches,counts}=filterUpgrades(ranked.rows,filters,row=>ownership(row,plans).length>0);
        const total=matches.length;
        page=Math.min(page,Math.max(0,Math.ceil(total/PAGE_SIZE)-1));
        const begin=page*PAGE_SIZE,end=Math.min(begin+PAGE_SIZE,total);
        const legend=find('.up-legend');
        for(const button of legend.querySelectorAll('button')){
            const band=button.dataset.band,count=counts.get(band)||0;
            button.setAttribute('aria-pressed',String(filters.band===band));
            button.querySelector('b').textContent=number(count);
            button.hidden=band==='open'&&!count&&filters.band!==band;
        }
        find('.up-count').textContent=total?`${number(begin+1)}–${number(end)} of ${number(total)}`:'No matches';
        for(const button of root.querySelectorAll('[data-up-page]'))button.disabled=button.dataset.upPage==='prev'?page===0:end===total;
        find('.up-results').innerHTML=matches.slice(begin,end).map(r=>rowSummary(r,env)).join('')||
            `<div class="up-empty">${ranked.rows.length?'No suggestions match these filters. <button type="button" class="text-button" data-up-reset>Clear filters</button>':'No higher or equal scores found in the available slots.'}</div>`;
        find('.up-foot').hidden=total<=PAGE_SIZE;
    }
    function layout(){
        const {skipped,weights}=ranked;
        const skippedIds=new Set(skipped.map(s=>s.slot.id));
        const slots=gear.slots.filter(slot=>!skippedIds.has(slot.id));
        if(!slots.some(s=>s.id===filters.slot))filters.slot='';
        const skipHtml=skipped.length?`<details class="up-skipped"><summary>${skipped.length} ${skipped.length===1?'slot':'slots'} skipped</summary>
            ${skipped.map(({slot,reason})=>`<div>${esc(slot.label)} · ${esc(slot.unresolved||'')} ${reason}
                ${reason==='Locked'?`<button type="button" class="text-button" data-plan="lock" data-value="${esc(slot.id)}">Unlock</button>`:''}</div>`).join('')}
            <button type="button" class="text-button" data-up-character>Review equipment</button></details>`:'';
        find('.up-body').innerHTML=`${scoredHelp(gear.classes,weights,active)}
            <div class="up-tools">
            <input type="search" class="search-input" aria-label="Search upgrades" placeholder="Item, monster or zone" value="${esc(filters.query)}" data-up-search>
            <select aria-label="Equipment slot" data-up-slot><option value="">All slots</option>${slots.map(s=>`<option value="${esc(s.id)}">${esc(s.label)}${s.current?' · '+esc(s.current.name):' · Empty'}</option>`).join('')}</select>
            <select aria-label="Order and grouping" data-up-sort><option value="points">Best gain per item</option><option value="percent">Highest % gain</option><option value="slots">Best per slot</option><option value="each">All placements</option></select>
            <label><input type="checkbox" data-up-owned ${filters.owned?'checked':''}> Owned</label></div>
            <div class="up-legend" role="group" aria-label="Filter by estimated gain">${UPGRADE_BANDS.map(([band,label,hint])=>
                `<button type="button" data-band="${band}" title="${esc(hint)}"><i aria-hidden="true"></i>${label} <b></b></button>`).join('')}</div>
            <div class="up-bar"><span class="up-count" role="status"></span>${skipHtml}
            <div><button type="button" data-up-page="prev" aria-label="Previous suggestions">‹</button><button type="button" data-up-page="next" aria-label="Next suggestions">›</button></div></div>
            <div class="up-results"></div><div class="up-foot"><button class="secondary-button" data-up-page="prev" type="button">Previous</button>
            <button class="secondary-button" data-up-page="next" type="button">Next</button></div>`;
        find('[data-up-slot]').value=filters.slot;
        find('[data-up-sort]').value=filters.sort;
        offerWeights();
        results();
    }
    function score(){
        active??=latest;
        ranked=rankUpgrades(gear,{locks:plans.get().locks,priorities:active.weights});
        ranked.rows.forEach((row,id)=>{
            row.id=id;
            row.sources=sourcesFor(row.option.item);
            row.search=[row.option.name,row.slot.label,...row.replaced.map(g=>g.name),
                ...row.sources.flatMap(s=>[s.name,s.zone,s.kind,s.raid?'raid':''])].join(' ').toLowerCase();
        });
        version=plans.revision;
        layout();
    }
    function applyWeights(){
        if(!ranked||active===latest)return;
        const scroller=root.closest('.content')||root,top=scroller.scrollTop;
        const help=find('.up-help').open,skipped=find('.up-skipped')?.open;
        const identity=details=>{
            const row=ranked.rows[Number(details.closest('.up-row').dataset.index)];
            return row.slot.id+'|'+row.option.key;
        };
        const expanded=new Set([...root.querySelectorAll('.up-row details[open]')].map(identity));
        active=latest;
        score();
        find('.up-help').open=help;
        if(skipped&&find('.up-skipped'))find('.up-skipped').open=true;
        for(const details of root.querySelectorAll('.up-row details')){
            if(expanded.has(identity(details)))details.open=true;
        }
        find('.up-help summary').focus({preventScroll:true});
        scroller.scrollTop=top;
    }
    function refreshPlans(){
        if(!ranked||version===plans.revision)return;
        version=plans.revision;
        for(const el of root.querySelectorAll('.plan-star')){
            const row=ranked.rows[Number(el.closest('.up-row').dataset.index)];
            const saved=plans.get().stars.includes(el.dataset.value);
            el.textContent=saved?'★':'☆';el.setAttribute('aria-pressed',String(saved));
            el.title=(saved?'Unsave ':'Save ')+row.option.name;
            el.setAttribute('aria-label',el.title);
        }
    }
    function render({pack,profile,era}){
        root.hidden=false;
        const snapshot=plans.matched?plans.data.snapshot:null;
        const meta=snapshot?.metadata||{};
        const classes=parseCharacterClasses(profile.classes?.length?profile.classes:meta.classes).codes;
        const level=Number(profile.level)||Number(meta.level)||0;
        const locks=plans.get().locks;
        const key=JSON.stringify([plans.id,plans.data.profile,classes,level,era,locks,plans.complete,pack.meta?.version]);
        if(prior?.key===key&&prior.snapshot===snapshot&&prior.pack===pack&&prior.owned===plans.data.owned){refreshPlans();return;}
        if(prior?.snapshot!==snapshot){filters=emptyFilters();page=0;}
        clearTimeout(handle);ranked=null;gear=null;
        prior={key,snapshot,pack,owned:plans.data.owned};
        const caption=snapshot?[meta.name,classes.join(' / '),level?'Level '+level:'',era?'Through '+era:''].filter(Boolean):[];
        root.innerHTML=`<button type="button" class="text-button up-back" data-up-back>‹ Items</button>
            <div class="up-heading"><h1 tabindex="-1">Upgrade Suggestions</h1><span>Estimated gain at +0</span></div>
            <div class="up-profile">${caption.map(c=>`<span>${esc(c)}</span>`).join('')}
            ${snapshot?'<button type="button" class="text-button" data-up-classes>Change classes</button>':''}
            <button type="button" class="text-button" data-up-weights hidden></button></div>
            <div class="up-body" aria-live="off"></div>`;
        const body=find('.up-body');
        const message=(text,action='',name='')=>body.innerHTML=`<div class="up-empty">${esc(text)}
            ${action?`<button class="secondary-button" type="button" data-up-${action}>${esc(name)}</button>`:''}</div>`;
        if(!snapshot)return message(plans.data.profile?'Choose the character that matches your active log.':'Import your equipment in Character to compare upgrades.','character','Open Character');
        if(!classes.length||classes.length>3)return message('Select one to three classes for this build.','classes','Choose classes');
        if(!pack.items?.length)return message('Waiting for the local item catalog.');
        if(!Object.keys(snapshot.equipment||{}).length&&!snapshot.inventoryExport?.importedAt)return message('Import your worn gear or equip a saved item in Character.','character','Open Character');
        message('Comparing base gear…');
        if(!active)void receiveWeights(env.refreshWeights);
        // Let the panel paint first. No background scanning while browsing
        // other views, and no retained results when characters change.
        handle=setTimeout(()=>{
            try{
                if(packCache!==pack){sourcesFor=createUpgradeSources(pack);packCache=pack;}
                gear=upgradeGear({pack,snapshot,classes,level,era,eraAllowed:env.eraAllowed});
                score();
            }catch(error){
                console.error('Upgrade comparison failed',error);
                message('Unable to compare this equipment. Check the import and reopen suggestions.','character','Open Character');
            }
        },0);
    }
    root.addEventListener('toggle',event=>{
        const el=event.target,detail=el.querySelector('.up-detail');
        if(!ranked||!el.open||!detail||detail.childElementCount)return;
        detail.innerHTML=rowDetails(ranked.rows[Number(el.closest('.up-row').dataset.index)],env);
    },true);
    root.addEventListener('input',event=>{
        if(!event.target.matches('[data-up-search]'))return;
        filters.query=event.target.value;page=0;results();
    });
    root.addEventListener('change',event=>{
        const t=event.target;
        if(t.matches('[data-up-slot]'))filters.slot=t.value;
        else if(t.matches('[data-up-sort]'))filters.sort=t.value;
        else if(t.matches('[data-up-owned]'))filters.owned=t.checked;
        else return;
        page=0;results();
    });
    root.addEventListener('click',event=>{
        const button=event.target.closest('button');
        if(!button)return;
        const data=button.dataset;
        if('upTrack' in data&&env.track){
            const row=ranked.rows[Number(button.closest('.up-row').dataset.index)];
            button.disabled=true;
            void env.track(row,prior.snapshot?.metadata?.name||'').then(saved=>{
                button.disabled=!!saved;
                if(saved)button.textContent='✓ On to-do list';
            });
            return;
        }
        if('upWeights' in data)return applyWeights();
        if('upCharacter' in data)return env.openCharacter();
        if('upClasses' in data)return env.openClasses();
        if('upBack' in data)return env.openBrowser();
        if('upReset' in data){filters=emptyFilters();page=0;layout();}
        if(data.band){filters.band=filters.band===data.band?'':data.band;page=0;results();}
        if(data.upPage){
            page+=data.upPage==='next'?1:-1;results();
            find('.up-tools').scrollIntoView?.({block:'start'});
        }
    });
    return {render,close};
}
