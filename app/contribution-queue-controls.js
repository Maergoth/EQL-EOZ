import { zoneHasRaidHeader } from './zone-identity.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function contributionQueueControls(candidate,{canIgnore=false,disabled=false}={}){
    const name=escape(candidate.name),id=escape(candidate.id),entity=['npc','item'].includes(candidate.kind);
    const ignore=entity?`<button type="button" class="contribution-ignore-forever" data-ignore-forever="${id}" aria-label="Ignore ${name} forever" title="Ignore ${name} forever · restore in Contribution History" ${!canIgnore||disabled?'disabled':''}><span class="ignore-forever-symbol" aria-hidden="true"><span>∞</span><b>×</b></span></button>`:'';
    const dismiss=`<button type="button" class="contribution-dismiss" data-dismiss-discovery="${id}" aria-label="Dismiss ${name} discovery" title="Dismiss this discovery" ${disabled?'disabled':''}>×</button>`;
    return `<div class="contribution-row-controls">${ignore}${dismiss}</div>`;
}

export function contributionReviewControls(candidate,{details=false,checking=false,visitZones=null}={}){
    const id=escape(candidate.id),name=escape(candidate.name);
    const source=candidate.reasons?.includes('missing-source');
    const population=candidate.reasons?.includes('missing-population');
    const facts=(candidate.relations||[]).slice(-20).filter(fact=>
        (!fact.instance||fact.instance==='unknown')&&(
            source&&fact.type==='drop-source'&&fact.evidence==='explicit-corpse'||
            population&&fact.type===(candidate.kind==='zone'?'zone-population':'mob-zone')));
    if(!facts.length)return details?'':`<button type="button" class="contribution-row-select" data-review-gap="${id}"><strong>${name}</strong><small>Local observation · Check live wiki</small></button>`;
    const context=new Set(facts.map(fact=>[candidate.kind!=='npc'&&(fact.npc||fact.name),candidate.kind!=='zone'&&fact.zone].filter(Boolean).join(' · ')));
    const label=(source?'Drop source':'Zone population')+' · '+escape([...context].join(', '));
    const offerRaid=facts.some(fact=>zoneHasRaidHeader(visitZones,fact.zone||candidate.zone));
    const actions=`<div class="capture-actions"><button type="button" class="secondary-button" data-review-gap="${id}" data-review-instance="normal">${offerRaid?'Normal zone':'Check live wiki'}</button>
        ${offerRaid?`<button type="button" class="secondary-button" data-review-gap="${id}" data-review-instance="raid">Raid instance</button>`:''}</div>`;
    if(details)return `<section class="contribution-change-summary" data-observation-details="${id}">
        <h2>${name}</h2><p>${label}</p>
        ${checking?'<p role="status">Checking the live wiki…</p>':offerRaid?'<p>Choose the instance you visited to check whether the wiki already covers this observation.</p>':''}
        ${actions}</section>`;
    return `<div class="contribution-scope-review" role="group" aria-label="Check live wiki for ${name}">
        <button type="button" class="contribution-row-select" data-select-observation="${id}">
            <strong>${name}</strong><small>${label}</small>
            ${offerRaid?'<small>Check live wiki for the instance you visited</small>':''}
        </button>${actions}</div>`;
}
