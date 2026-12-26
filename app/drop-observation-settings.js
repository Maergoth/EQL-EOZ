import {dropObservationCharacterName} from './drop-observations.js';

export function dropObservationNameDisclosure(status,configuredCharacter,detectedCharacter){
    const name=dropObservationCharacterName({includeCharacterName:true,characterNameSupported:true,configuredCharacter,detectedCharacter});
    const selected=typeof configuredCharacter?.name==='string'?configuredCharacter.name:'';
    const identity=name?`Public character name: ${name}.`:selected?`Selected character: ${selected}. Its name is omitted unless it matches the current detected character.`:'No registered character selected. Save character details in Character Select before including a name.';
    const capability=status?.characterNameSupported?'':' Public names require a logged-in wiki session that supports them.';
    return `${identity}${capability} This option starts off. It applies to new observations; names already queued can still be published when this is turned off.`;
}

// Optional, account-scoped report gaps live alongside the article discovery queue.
// Keep inputs intact through background status ticks and page only on demand.
function mountReportGaps(root,api,notify){
    if(!root||!api?.missingDetails)return null;
    const doc=root.ownerDocument,form=doc.createElement('form');
    form.innerHTML='<p data-subject></p><small>Only add details you know. Never enter player names. A suggested NPC cannot establish a corpse drop.</small><div data-fields></div><div class="capture-actions"><button type="submit" class="secondary-button">Save details</button><button type="button" class="text-button" data-next>Next report</button></div><p role="status"></p>';
    root.append(form);
    const fields=form.querySelector('[data-fields]'),next=form.querySelector('[data-next]'),message=form.querySelector('[role=status]');
    const labels={zone:'Zone',npc:'NPC',tier:'Item tier (0–10)',server:'Server'};
    let owner='',revision=0,current=null,rows=[],saving=false,active=false;
    function show(row){
        current=row;root.hidden=!row;fields.replaceChildren();message.textContent='';
        if(!row)return;
        form.querySelector('[data-subject]').textContent=`${row.label} · ${new Date(row.at).toLocaleString()}`;
        for(const name of row.missing){
            const label=doc.createElement('label'),input=doc.createElement('input');
            label.textContent=labels[name];input.name=name;input.autocomplete='off';
            if(name==='tier'){input.type='number';input.min='0';input.max='10';input.step='1';}
            else input.maxLength=name==='server'?80:230;
            label.append(input);fields.append(label);
        }
    }
    async function load(before=null){
        const request=++revision;
        try{
            let page=await api.missingDetails(before);
            if(request!==revision)return;
            if(!page.length&&before!==null)page=await api.missingDetails();
            if(request!==revision)return;
            rows=page;show(rows[0]);next.hidden=before===null&&rows.length<2;
        }catch{if(request===revision)notify('Could not load missing report details.',{tone:'warning'});}
    }
    function refresh(status){
        const key=JSON.stringify(status?.account||null);
        active=Boolean(status?.enabled&&status.authenticated&&status.detailsSupported&&status.hasDetails);
        if(!active||owner!==key){owner=key;revision++;rows=[];show(null);root.open=false;}
        if(active&&!current&&!saving)return load();
    }
    next.onclick=()=>{
        if(saving||!current)return;
        const row=rows[rows.indexOf(current)+1];
        if(row)show(row);else void load(current.cursor);
    };
    form.onsubmit=async event=>{
        event.preventDefault();
        if(!active||!current||saving)return;
        const row=current,account=owner,patch={};
        for(const input of fields.querySelectorAll('input')){
            const value=input.value.trim();
            if(value)patch[input.name]=input.name==='tier'?Number(value):value;
        }
        if(!Object.keys(patch).length){message.textContent='Fill in at least one detail.';return;}
        saving=true;
        try{
            const result=await api.addDetails(row.id,patch);
            if(account===owner&&result?.queued){
                notify('Details saved for the next sync.');
                if(active)await load();
            }
        }catch{if(account===owner)message.textContent='Could not save these details. Check the fields and try again.';}
        finally{saving=false;}
    };
    return {refresh,dispose(){active=false;owner='';revision++;form.remove();next.onclick=form.onsubmit=null;}};
}

function mountVisitReview(root,api,notify,onDecision){
    if(!root||!api)return null;
    const question=root.querySelector('[data-visit-question]'),time=root.querySelector('[data-visit-time]'),next=root.querySelector('[data-visit-next]');
    const choices=[...root.querySelectorAll('[data-visit-choice]')];
    const reopen=[...root.ownerDocument.querySelectorAll('[data-review-visits]')];
    let visits=[],deferred=[],selected=null,revision=0,saving=false,disposed=false,owner='',supported=false;
    function buttons(){
        for(const button of reopen)button.hidden=!deferred.length;
    }
    function show(visit){
        selected=visit;root.hidden=!visit;
        if(!visit)return;
        const label=visit.zone||'this unrecognized zone';
        const title=`Was ${label} a raid instance?`;
        if(question.textContent!==title)question.textContent=title;
        const hint=supported?'Reports sync automatically. Label this visit now or come back later.':'Unsure sends reports as unknown. Older wikis wait for your choice.';
        time.textContent=`${new Date(visit.firstAt).toLocaleString()} · ${hint}`;
        choices.find(button=>button.dataset.visitChoice==='unknown').textContent=visit.deferred?'Close':'Unsure';
        next.hidden=(visit.deferred?deferred:visits).length<2;
        for(const button of [...choices,next])button.disabled=saving;
    }
    async function refresh(status){
        const current=++revision,account=JSON.stringify(status?.account||null);
        const active=status?.enabled&&(status.held||status.hasVisits);
        supported=status?.instanceSupported===true;
        if(account!==owner||!active){owner=account;visits=[];deferred=[];buttons();show(null);}
        if(disposed||!active)return;
        try{
            const pending=await api.waitingVisits();
            if(disposed||current!==revision)return;
            visits=pending.filter(row=>!row.deferred);deferred=pending.filter(row=>row.deferred);buttons();
            show(pending.find(visit=>visit.id===selected?.id&&Boolean(visit.deferred)===Boolean(selected.deferred))||visits[0]);
        }catch{if(current===revision&&!disposed)notify('Zone reports are saved. Could not load the visits waiting for review.',{tone:'warning'});}
    }
    next.onclick=()=>{const list=selected?.deferred?deferred:visits;show(list[(list.indexOf(selected)+1)%list.length]);};
    for(const button of reopen)button.onclick=()=>{show(deferred[0]);root.scrollIntoView?.({block:'nearest'});choices[0].focus();};
    for(const button of choices)button.onclick=async()=>{
        if(saving||!selected)return;
        const visit=selected,account=owner;
        if(visit.deferred&&button.dataset.visitChoice==='unknown'){show(visits[0]);return;}
        saving=true;show(visit);
        try{
            const answer=await api.decideVisit(visit.id,button.dataset.visitChoice);
            if(disposed||!answer||owner!==account)return;
            visits=visits.filter(row=>row.id!==visit.id);
            deferred=deferred.filter(row=>row.id!==visit.id);
            if(answer.decision==='unknown')deferred.push({...visit,deferred:true});
            buttons();
            if(selected?.id===visit.id)show(visits[0]);
            onDecision(answer);
        }catch{if(!disposed)notify('Could not confirm the visit choice. Check the pending reports in Settings.',{tone:'warning'});}
        finally{saving=false;if(!disposed)show(selected);}
    };
    return {refresh,dispose(){disposed=true;revision++;show(null);for(const button of [...choices,next,...reopen])button.onclick=null;}};
}

export function mountDropObservationSettings({root,api,login=()=>Promise.resolve(),isFeatureEnabled=()=>true,getConfiguredCharacter=()=>null,getDetectedCharacter=()=>'',onStatus=()=>{},onDecision=()=>{},notify=()=>{},setIntervalImpl=setInterval,clearIntervalImpl=clearInterval}={}){
    root.innerHTML='<h2>Drop observations</h2><label class="check-control"><input type="checkbox" data-observation-enabled disabled> Collect and sync drop observations</label><p class="settings-helper">Sends eligible kills and loot automatically on supported wikis. You can label a visit later or fill in missing details in Contribute. While signed in, Eye of Zomm sends up to 100 observations in one batch per minute, including saved reports. Log in to the wiki here in Eye of Zomm; a browser login is separate. Chat, screenshots and file paths are excluded. Wiki percentages describe reported loot, not drop chance.</p><button type="button" class="secondary-button" data-review-visits hidden>Review saved visits</button><button type="button" class="secondary-button" data-observation-login>Log in to wiki</button><label class="check-control"><input type="checkbox" data-observation-character-name disabled> Include character name publicly with drop observations</label><p class="settings-helper" data-observation-name-disclosure></p><p data-observation-status role="status"></p><a href="https://eqlwiki.com/API_Documentation" target="_blank" rel="noopener">Wiki API documentation</a>';
    const review=mountVisitReview(root.ownerDocument.getElementById('observation-visits'),api,notify,onDecision);
    const details=mountReportGaps(root.ownerDocument.querySelector('[data-report-gaps]'),api,notify);
    const enabled=root.querySelector('[data-observation-enabled]'),include=root.querySelector('[data-observation-character-name]'),signIn=root.querySelector('[data-observation-login]'),disclosure=root.querySelector('[data-observation-name-disclosure]'),message=root.querySelector('[data-observation-status]');
    let status=null,disposed=false,revision=0;
    function refreshIdentity(){
        const configured=getConfiguredCharacter(),detected=getDetectedCharacter();
        disclosure.textContent=dropObservationNameDisclosure(status,configured,detected);
        const name=dropObservationCharacterName({includeCharacterName:true,characterNameSupported:status?.characterNameSupported,configuredCharacter:configured,detectedCharacter:detected});
        include.disabled=!isFeatureEnabled()||!status||!status.includeCharacterName&&(!status.enabled||!name);
    }
    function apply(next){
        if(disposed)return;void review?.refresh(isFeatureEnabled()?next:null);void details?.refresh(isFeatureEnabled()?next:null);if(!next){root.hidden=true;return;}root.hidden=false;status=next;
        enabled.checked=next.enabled===true;enabled.disabled=!isFeatureEnabled();include.checked=next.includeCharacterName===true;signIn.hidden=next.authenticated===true;signIn.disabled=!isFeatureEnabled();
        message.textContent=!isFeatureEnabled()?'Drop observations are disabled in Features. Saved observations and your collection preference are kept.':`${next.pending} pending · ${next.acknowledged} delivered${next.uploading?' · Uploading in the background':next.pending&&!next.authenticated?' · Log in here to upload pending observations automatically.':next.error?' · '+next.error:''}`;
        const issues=(Number(next.conflicts)||0)+(Number(next.rejected)||0);if(issues)message.textContent+=` · ${issues} retained for review`;
        if(next.pendingAnswers)message.textContent+=next.instanceSupported?" · Details queued":" · Details saved until the wiki supports them";
        if(next.answerIssues)message.textContent+=" · Some details could not be applied and were kept locally.";
        if(next.held&&!next.instanceSupported)message.textContent+=` · ${next.held} waiting for a zone choice`;
        onStatus(next);refreshIdentity();
    }
    let timer=null;
    async function refresh(){
        if(disposed)return;
        const current=++revision;
        if(!isFeatureEnabled()){
            if(timer!==null){clearIntervalImpl(timer);timer=null;}
            apply(status);return;
        }
        if(timer===null)timer=setIntervalImpl(()=>void refresh(),60000);
        try{const next=await api?.status();if(current===revision)apply(next);}
        catch{if(!disposed&&current===revision)message.textContent='Observation storage unavailable.';}
    }
    async function configure(patch){const current=++revision;try{const next=await api.configure(patch);if(current===revision)apply(next);}catch(error){notify(error.message,{tone:'warning'});await refresh();}}
    enabled.onchange=()=>void configure({enabled:enabled.checked});
    include.onchange=()=>void configure({includeCharacterName:include.checked});
    signIn.onclick=()=>void Promise.resolve().then(login).then(refresh).catch(error=>notify(error.message,{tone:'warning'}));
    const unsubscribe=api?.onStatus?.(next=>{revision++;apply(next);});
    void refresh();refreshIdentity();
    return{refresh,refreshIdentity,dispose(){disposed=true;revision++;review?.dispose();details?.dispose();if(timer!==null)clearIntervalImpl(timer);unsubscribe?.();enabled.onchange=null;include.onchange=null;signIn.onclick=null;}};
}
