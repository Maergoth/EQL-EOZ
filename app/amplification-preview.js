import {amplificationBonuses, catalogBaseStats, scaledItemStats} from './item-scaling.js';
import {itemMatchesClasses} from './item-browse.js';
import {esc} from './plan-markup.js';

const title=item=>item.wikiTitle||item.name;
const fold=text=>String(text||'').replace(/[\x60’‘]/g,"'").replace(/_/g,' ').trim().toLowerCase();
const attributes=new Set(['STR','DEX','STA','INT','WIS','AGI','CHA']);
const bonusLabel=key=>attributes.has(key)?'Heroic '+key:key==='SV_CORRUPTION'?'SV Void':
    key.startsWith('SV_')?'SV '+key[3]+key.slice(4).toLowerCase():key==='BACKSTAB_DMG'?'Backstab DMG':key;
const signed=n=>(n>0?'+':'')+n;
const weapon=item=>item?.stats?.DMG>0 && item.slots?.some(slot=>['PRIMARY','SECONDARY','RANGE'].includes(slot));

// Use the declared classes, including legacy ALL EXCEPT cards. A missing
// class list can't establish compatibility. This preview never changes gear.
function overlap(host,donor,classes) {
    const known=item=>item.classes?.some(c=>c==='ALL'||c==='NONE'||classes.includes(c));
    if(!known(host)||!known(donor))return 'Shared classes unknown';
    const eligible=classes.filter(c=>itemMatchesClasses(host,[c]));
    const shared=eligible.filter(c=>itemMatchesClasses(donor,[c]));
    if(!shared.length)return 'No shared class';
    return shared.length===eligible.length?'':shared.join(' / ')+' only';
}

// Own follows the item's Amplified toggle. AC, mana, endurance and backstab
// can change on that weapon even though they do not transfer in a swap.
function ownBonuses(item,empty) {
    const full=scaledItemStats(item,11,{amplified:true});
    const changes={DMG:full.DMG-empty.DMG};
    for(const key of new Set(['SV_CORRUPTION',...Object.keys(full)])){
        if(!Number.isFinite(full[key])||empty[key]===null||full[key]===empty[key])continue;
        changes[key]=full[key]-(empty[key]??0);
    }
    return changes;
}

function resultRow(label,empty,bonus,relative,restriction='') {
    const damage=empty.DMG+(bonus?.DMG||0);
    const delta=relative===undefined?'':relative===0?'Same damage as own':signed(relative)+' damage vs own';
    const extras=Object.entries(bonus||{}).filter(([key,n])=>key!=='DMG'&&n!==0)
        .map(([key,n])=>`<span>${esc(bonusLabel(key))} ${esc(signed(n))}</span>`).join('');
    return `<tr><th scope="row">${label}${restriction?`<small class="amp-caution">${esc(restriction)}</small>`:''}</th>
        <td>${damage}${bonus?` <small>(+${bonus.DMG})</small>`:''}</td>
        <td>${(damage/empty.DELAY).toFixed(3)}</td>
        <td>${delta?`<b class="${relative>0?'plan-gain':relative<0?'plan-loss':'plan-neutral'}">${delta}</b>`:''}
            <div class="amp-extras">${extras||'—'}</div></td></tr>`;
}

/** Local to the selected weapon. A +11 comparison is independent of the
 * browse slider, recorded examines, equipped gear and saved plan settings. */
export function mountAmplificationPreview(root,{getItems,classes,eraAllowed}) {
    let catalog,era,records,version=0;
    const drafts=new Map();
    const field='input[data-amp-search]';
    function index() {
        if(records)return records;
        records=new Map();
        for(const item of catalog){
            if(!weapon(item)||!title(item)||!eraAllowed(item.era))continue;
            const stats=catalogBaseStats(item);
            if(!(stats.DELAY>0))continue;
            const key=title(item);
            // Never select between two different rows with the same title.
            records.set(key,records.has(key)?null:{item,stats,key,search:fold(key+' '+item.name)});
        }
        return records;
    }
    function update(panel,choice) {
        const key=panel.dataset.ampHost,input=panel.querySelector(field);
        const output=panel.querySelector('[data-amp-results]');
        const sources=index(),host=sources.get(key);
        if(!host||!amplificationBonuses(host.stats,host.stats)){
            output.textContent='This weapon needs verified damage and delay.';
            return;
        }
        const query=fold(input.value),empty=scaledItemStats(host.item,11,{amplified:false});
        const own=ownBonuses(host.item,empty);
        const matches=query?[...sources.values()].filter(row=>row&&row!==host&&
            (choice?row.key===choice:row.search.includes(query))):[];
        const priority=row=>fold(row.key)===query?0:row.search.startsWith(query)?1:2;
        matches.sort((a,b)=>priority(a)-priority(b)||a.key.localeCompare(b.key));
        const rows=[];
        for(const row of matches){
            const bonus=amplificationBonuses(host.stats,row.stats);
            if(!bonus)continue;
            const label=`<button type="button" class="text-button" data-amp-pick="${esc(row.key)}">${esc(row.key)}</button>`;
            rows.push(resultRow(label,empty,bonus,bonus.DMG-own.DMG,overlap(host.item,row.item,classes)));
            if(rows.length===5)break;
        }
        const note=!query?'':!rows.length?'No other matching weapon with known damage and delay.':
            matches.length>rows.length?'Showing the first five matches.':'';
        output.innerHTML=`<table><thead><tr><th>Amplification</th><th>DMG</th><th>Ratio</th><th>Other bonuses</th></tr></thead>
            <tbody>${resultRow('Empty slot',empty)}${resultRow('Own',empty,own)}${rows.join('')}</tbody></table>
            ${note?`<small>${note}</small>`:''}`;
        drafts.delete(key);
        if(query)drafts.set(key,{text:input.value,choice});
        if(drafts.size>32)drafts.delete(drafts.keys().next().value);
    }
    // The main item renderer preserves native disclosure state across updates.
    // Index the cached weapons only if a player actually opens the comparison.
    root.addEventListener('toggle',event=>{
        const panel=event.target;
        if(!panel.matches('details[data-amp-host]')||!panel.open)return;
        const saved=drafts.get(panel.dataset.ampHost);
        if(saved)panel.querySelector(field).value=saved.text;
        update(panel,saved?.choice);
    },true);
    root.addEventListener('input',event=>{
        if(event.target.matches(field))update(event.target.closest('[data-amp-host]'));
    });
    root.addEventListener('click',event=>{
        const button=event.target.closest('[data-amp-pick]');
        if(!button)return;
        const panel=button.closest('[data-amp-host]'),input=panel.querySelector(field);
        input.value=button.dataset.ampPick;
        update(panel,input.value);
        input.focus({preventScroll:true});
        input.select();
    });
    return (item,currentEra)=>{
        if(!weapon(item)||!title(item)||!(catalogBaseStats(item).DELAY>0))return '';
        if(catalog!==getItems()||currentEra!==era){
            catalog=getItems();era=currentEra;records=null;version++;
        }
        return `<details class="amp-preview" data-amp-host="${esc(title(item))}" data-catalog="${version}">
            <summary>Compare amplification <small>+11 estimate</small></summary>
            <label class="plan-line">Donor weapon
                <input data-amp-search name="amp-donor" type="search" maxlength="230" autocomplete="off" placeholder="Search weapons">
            </label>
            <div data-amp-results aria-live="polite"></div>
        </details>`;
    };
}
