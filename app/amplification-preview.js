import {catalogBaseStats, rankAmplificationDonors, scaledItemStats} from './item-scaling.js';
import {itemMatchesClasses} from './item-browse.js';
import {CONTRIBUTION_CLASSES} from './contribution-choice-picker.js';
import {esc} from './plan-markup.js';

const title=item=>item.wikiTitle||item.name;
const identity=name=>name.replace(/[_\s]+/g,' ').trim().toLowerCase();
const fold=text=>String(text||'').replace(/[\x60’‘]/g,"'").replace(/_/g,' ').trim().toLowerCase();
const classNames=new Map(CONTRIBUTION_CLASSES.map(({value,label})=>[value,label]));
const attributes=new Set(['STR','DEX','STA','INT','WIS','AGI','CHA']);
const bonusLabel=key=>attributes.has(key)?'Heroic '+key:key==='SV_CORRUPTION'?'SV Void':
    key.startsWith('SV_')?'SV '+key[3]+key.slice(4).toLowerCase():key==='BACKSTAB'?'Backstab DMG':key;
const signed=n=>(n>0?'+':'')+n;
const tone=n=>n>0?'plan-gain':n<0?'plan-loss':'plan-neutral';
const weapon=item=>item?.stats?.DMG>0&&item.slots?.some(slot=>['PRIMARY','SECONDARY','RANGE'].includes(slot));
const pageSize=3;

function eligibleClasses(item,classes) {
    // The general item browser permits missing metadata. Recommendations
    // require evidence on both cards, including legacy ALL EXCEPT lines.
    if(!item.classes?.some(c=>c==='ALL'||classes.includes(c)))return [];
    return classes.filter(code=>itemMatchesClasses(item,[code]));
}

function comparisonRow(key,label,icon,damage,own,delay,selected) {
    const delta=damage-own;
    const attr=key==='donor'?`data-amp-pick="${esc(label)}"`:'';
    return `<tr class="${selected?'amp-selected':''}">
        <th scope="row"><button type="button" data-amp-row="${key}" ${attr} aria-pressed="${selected}">
            ${icon?`<img src="${esc(icon)}" alt="">`:''}<span>${esc(label)}</span>
            ${selected?'<span class="amp-tick" aria-hidden="true">✓</span>':''}
        </button></th>
        <td>${damage}</td><td class="amp-ratio">${(damage/delay).toFixed(3)}</td>
        <td class="${tone(delta)}">${key==='own'?'—':delta?signed(delta):'Tie'}</td>
    </tr>`;
}

function summary(result) {
    const {best,ties}=result;
    if(!best)return ties?`Own ties for best · ${ties} matching donor${ties===1?'':'s'}`:'Own is best · No damage upgrade';
    const label=ties>1?`${ties} donors tied for best`:best.item.title;
    return `<strong>${esc(label)}</strong> <b class="plan-gain">${signed(best.delta)} DMG</b> vs own`;
}

function detail(host,result,selection) {
    const empty=selection==='empty', donor=selection?.item;
    const label=donor?.title||(empty?'Empty slot':'Own amplification');
    const damage=selection?.damage??(empty?result.empty:result.own);
    const shared=donor?host.classes.filter(c=>donor.classes.includes(c)):[];
    const changes=Object.entries(selection?.changes??result.ownBonuses)
        .filter(([key,n])=>key!=='DMG'&&n!==0)
        .map(([key,n])=>[key,empty?-n:n])
        .sort((a,b)=>Math.sign(b[1])-Math.sign(a[1]));
    const stats=changes.map(([key,n])=>`<span class="${tone(n)}">${esc(signed(n))} ${esc(bonusLabel(key))}</span>`).join('');
    return `<b>${esc(label)}</b><span>${(damage/host.stats.DELAY).toFixed(3)} ratio</span>
        ${shared.length&&shared.length<host.classes.length?`<span class="amp-restriction">${esc(shared.join(' / '))} only</span>`:''}
        ${stats?`<span>${selection==='own'?'Bonuses':'Other changes vs own'}</span>${stats}`:donor?'No other stat changes':''}`;
}

function searchRows(ranked,query) {
    const priority=item=>fold(item.title)===query?0:item.search.startsWith(query)?1:2;
    return ranked.filter(row=>row.item.search.includes(query))
        .sort((a,b)=>priority(a.item)-priority(b.item));
}

/** A preview never edits equipped gear, filters, recorded examines or item tiers. */
export function mountAmplificationPreview(root,{getItems,classes,eraAllowed,itemIconSource=()=>''}) {
    let catalog,era,records,version=0;
    const drafts=new Map(),rankings=new Map();
    const field='input[data-amp-search]';
    function index() {
        if(records)return records;
        records=new Map();
        for(const item of catalog){
            if(!weapon(item)||!title(item)||!eraAllowed(item.era))continue;
            const stats=catalogBaseStats(item);
            if(!(stats.DELAY>0))continue;
            const name=title(item),key=identity(name);
            // Never select between two different rows with the same title.
            records.set(key,records.has(key)?null:{
                title:name,stats,classes:eligibleClasses(item,classes),slots:item.slots,source:item,
                event:/\bGM event\b/i.test(item.notes||'')||item.displayLines?.some(line=>/\bARTIFACT\b/i.test(line))===true,
                search:fold(name+' '+item.name)
            });
        }
        return records;
    }
    function ranking(host,code) {
        const key=code+':'+host.title;
        if(!rankings.has(key)){
            // At tier zero this also recovers implied rogue Backstab from
            // the same catalog adapter used by the Items card.
            const base={...host,stats:scaledItemStats(host.source,0),amplifyNegatives:host.source.amplifyNegatives===true};
            const donors=[...records.values()].filter(item=>item&&item.classes.includes(code)&&!item.event);
            rankings.set(key,rankAmplificationDonors(base,donors,code));
            if(rankings.size>8)rankings.delete(rankings.keys().next().value);
        }
        return rankings.get(key);
    }
    function render(panel,draft) {
        const key=panel.dataset.ampHost,host=index().get(identity(key));
        const output=panel.querySelector('[data-amp-results]');
        const result=host&&ranking(host,draft.code);
        if(!result){
            output.textContent='This weapon needs verified damage, delay and classes.';
            return;
        }
        const {empty,own,ranked,upgrades,ties,best}=result;
        const query=fold(draft.text);
        const visible=query?searchRows(ranked,query):ranked.slice(0,upgrades||ties);
        const noun=query?'match':upgrades?'upgrade':'tie';
        const count=visible.length;
        const last=Math.max(0,Math.ceil(count/pageSize)-1);
        draft.page=Math.min(last,Math.max(0,draft.page));
        const start=draft.page*pageSize;
        const options=visible.slice(start,start+pageSize);
        let selection=draft.mode;
        if(selection==='auto')selection=(query?options[0]:best)||'own';
        if(selection==='donor')selection=options.find(r=>r.item.title===draft.pick)||options[0]||'own';
        const rows=[
            comparisonRow('empty','Empty slot','',empty,own,host.stats.DELAY,selection==='empty'),
            comparisonRow('own','Own','',own,own,host.stats.DELAY,selection==='own'),
            ...options.map(row=>comparisonRow('donor',row.item.title,itemIconSource(row.item.source),row.damage,own,host.stats.DELAY,selection===row))
        ].join('');
        const canReset=query||draft.page||selection!==(best||'own');
        const status=count?`${last?`${start+1}–${start+options.length} of `:''}${count} ${noun}${count===1?'':query?'es':'s'}`:
            query?`No matching ${esc(classNames.get(draft.code))} donor`:'';
        output.innerHTML=`<div class="amp-highlights">
            <span>${summary(result)}</span>
            ${canReset?`<button class="text-button" type="button" data-amp-reset>${best?'Best donor':'Use own'}</button>`:''}
        </div>
        <table><thead><tr><th scope="col">Amplification</th><th scope="col">DMG</th><th scope="col" class="amp-ratio">Ratio</th><th scope="col">vs own</th></tr></thead>
            <tbody>${rows}</tbody></table>
        ${status?`<div class="amp-pages"><span>${status}</span>
            ${last?`<button type="button" data-amp-step="-1" aria-label="Previous donors" ${!draft.page?'disabled':''}>‹</button>
            <button type="button" data-amp-step="1" aria-label="Next donors" ${draft.page>=last?'disabled':''}>›</button>`:''}</div>`:''}
        <div class="amp-extras" role="status">${detail(host,result,selection)}</div>`;
        drafts.delete(key);
        drafts.set(key,draft);
        if(drafts.size>32)drafts.delete(drafts.keys().next().value);
    }
    function reset(panel,code,text='') {
        panel.querySelector(field).value=text;
        render(panel,{code,text,preferred:panel.dataset.preferred,page:0,mode:'auto'});
    }
    root.addEventListener('toggle',event=>{
        const panel=event.target;
        if(!panel.matches('details[data-amp-host]')||!panel.open)return;
        const draft=drafts.get(panel.dataset.ampHost);
        if(!draft||draft.preferred!==panel.dataset.preferred)return reset(panel,panel.dataset.preferred);
        const picker=panel.querySelector('[data-amp-class]');
        if(picker)picker.value=draft.code;
        panel.querySelector(field).value=draft.text;
        render(panel,draft);
    },true);
    root.addEventListener('change',event=>{
        if(event.target.matches('[data-amp-class]'))reset(event.target.closest('[data-amp-host]'),event.target.value);
    });
    root.addEventListener('input',event=>{
        if(!event.target.matches(field))return;
        const panel=event.target.closest('[data-amp-host]');
        reset(panel,panel.querySelector('[data-amp-class]')?.value||panel.dataset.preferred,event.target.value);
    });
    root.addEventListener('click',event=>{
        const panel=event.target.closest('[data-amp-host]');
        if(!panel)return;
        const button=event.target.closest('button')||event.target.closest('tr')?.querySelector('button');
        const draft=drafts.get(panel.dataset.ampHost);
        if(!button||!draft||button.disabled)return;
        const {ampRow,ampPick,ampStep}=button.dataset;
        if(ampRow){
            draft.mode=ampRow;
            draft.pick=ampPick;
        }else if(ampStep){
            draft.page+=Number(ampStep);
            draft.mode='donor';
            draft.pick=null;
        }else if(button.hasAttribute('data-amp-reset')){
            reset(panel,draft.code);
        }else return;
        if(ampRow||ampStep)render(panel,draft);
        const next=ampStep?panel.querySelector(`[data-amp-step="${ampStep}"]:enabled`):null;
        (next||panel.querySelector('button[aria-pressed=true]'))?.focus({preventScroll:true});
    });
    return (item,currentEra,preferred=[])=>{
        if(!weapon(item)||!title(item)||!(catalogBaseStats(item).DELAY>0)||!eraAllowed(item.era))return '';
        if(catalog!==getItems()||currentEra!==era){
            catalog=getItems();era=currentEra;records=null;version++;
            rankings.clear();
            drafts.clear();
        }
        const allowed=eligibleClasses(item,classes);
        if(!allowed.length)return '';
        const auto=preferred.find(c=>allowed.includes(c))||allowed[0];
        const selector=allowed.length===1?`<span class="amp-sole">${esc(classNames.get(auto))} only</span>`:
            `<select name="amp-class" data-amp-class aria-label="Amplification class">
                ${allowed.map(c=>`<option value="${c}" ${c===auto?'selected':''}>${esc(classNames.get(c))}</option>`).join('')}
            </select>`;
        return `<details class="amp-preview" data-amp-host="${esc(title(item))}" data-catalog="${version}" data-preferred="${auto}">
            <summary>Compare amplification <small>+11 estimate</small></summary>
            <div class="plan-line">${selector}
                <input data-amp-search name="amp-donor" type="search" maxlength="230" autocomplete="off" aria-label="Donor weapon" placeholder="Search donors">
            </div>
            <div data-amp-results></div>
        </details>`;
    };
}
