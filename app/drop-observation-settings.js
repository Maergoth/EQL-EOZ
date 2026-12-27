import {dropObservationCharacterName} from './drop-observations.js';

export function dropObservationNameDisclosure(status,configuredCharacter,detectedCharacter){
    const name=dropObservationCharacterName({includeCharacterName:true,characterNameSupported:true,configuredCharacter,detectedCharacter});
    const selected=typeof configuredCharacter?.name==='string'?configuredCharacter.name:'';
    const identity=name?`Public character name: ${name}.`:selected?`Selected character: ${selected}. Its name is omitted unless it matches the current detected character.`:'No registered character selected. Save character details in Character Select before including a name.';
    const capability=status?.characterNameSupported?'':' Public names require a logged-in wiki session that supports them.';
    return `${identity}${capability} This option starts off. It applies to new observations; names already queued can still be published when this is turned off.`;
}

function mountVisitReview(root,api,notify,onDecision){
    if(!root||!api)return null;
    const question=root.querySelector('[data-visit-question]'),time=root.querySelector('[data-visit-time]'),next=root.querySelector('[data-visit-next]');
    const choices=[...root.querySelectorAll('[data-visit-choice]')];
    let visits=[],selected=null,revision=0,saving=false,disposed=false,owner='';
    function show(visit){
        selected=visit;root.hidden=!visit;
        if(!visit)return;
        const label=visit.zone||'this unrecognized zone';
        const title=`Was ${label} a raid instance?`;
        if(question.textContent!==title)question.textContent=title;
        time.textContent=`${new Date(visit.firstAt).toLocaleString()} · Kills and loot stay here until you choose. Unsure sends them as unknown.`;
        next.hidden=visits.length<2;
        for(const button of [...choices,next])button.disabled=saving;
    }
    async function refresh(status){
        const current=++revision,account=JSON.stringify(status?.account||null);
        if(account!==owner||!status?.enabled||!status.held){owner=account;visits=[];show(null);}
        if(disposed||!status?.enabled||!status.held)return;
        try{
            const pending=await api.waitingVisits();
            if(disposed||current!==revision)return;
            visits=pending;show(visits.find(visit=>visit.id===selected?.id)||visits[0]);
        }catch{if(current===revision&&!disposed)notify('Zone reports are saved. Could not load the visits waiting for review.',{tone:'warning'});}
    }
    next.onclick=()=>show(visits[(visits.indexOf(selected)+1)%visits.length]);
    for(const button of choices)button.onclick=async()=>{
        if(saving||!selected)return;
        const visit=selected;saving=true;show(visit);
        try{
            const answer=await api.decideVisit(visit.id,button.dataset.visitChoice);
            if(disposed||!answer)return;
            visits=visits.filter(row=>row.id!==visit.id);
            if(selected?.id===visit.id)show(visits[0]);
            onDecision(answer);
        }catch{if(!disposed)notify('Could not confirm the visit choice. Check the pending reports in Settings.',{tone:'warning'});}
        finally{saving=false;if(!disposed)show(selected);}
    };
    return {refresh,dispose(){disposed=true;revision++;show(null);for(const button of [...choices,next])button.onclick=null;}};
}

export function mountDropObservationSettings({root,api,login=()=>Promise.resolve(),isFeatureEnabled=()=>true,getConfiguredCharacter=()=>null,getDetectedCharacter=()=>'',onStatus=()=>{},onDecision=()=>{},notify=()=>{},setIntervalImpl=setInterval,clearIntervalImpl=clearInterval}={}){
    const review=mountVisitReview(root.ownerDocument.getElementById('observation-visits'),api,notify,onDecision);
    root.innerHTML='<h2>Drop observations</h2><label class="check-control"><input type="checkbox" data-observation-enabled disabled> Collect and sync drop observations</label><p class="settings-helper">Saves kills and loot by zone visit. Only zones with a raid section ask you to classify an unmarked visit. Other unmarked visits sync as unknown. While signed in, Eye of Zomm sends up to 100 observations in one batch per minute, including saved reports. Log in to the wiki here in Eye of Zomm; a browser login is separate. Chat, screenshots and file paths are excluded. Wiki percentages describe reported loot, not drop chance.</p><button type="button" class="secondary-button" data-observation-login>Log in to wiki</button><label class="check-control"><input type="checkbox" data-observation-character-name disabled> Include character name publicly with drop observations</label><p class="settings-helper" data-observation-name-disclosure></p><p data-observation-status role="status"></p><a href="https://eqlwiki.com/API_Documentation" target="_blank" rel="noopener">Wiki API documentation</a>';
    const enabled=root.querySelector('[data-observation-enabled]'),include=root.querySelector('[data-observation-character-name]'),signIn=root.querySelector('[data-observation-login]'),disclosure=root.querySelector('[data-observation-name-disclosure]'),message=root.querySelector('[data-observation-status]');
    let status=null,disposed=false,revision=0;
    function refreshIdentity(){
        const configured=getConfiguredCharacter(),detected=getDetectedCharacter();
        disclosure.textContent=dropObservationNameDisclosure(status,configured,detected);
        const name=dropObservationCharacterName({includeCharacterName:true,characterNameSupported:status?.characterNameSupported,configuredCharacter:configured,detectedCharacter:detected});
        include.disabled=!isFeatureEnabled()||!status||!status.includeCharacterName&&(!status.enabled||!name);
    }
    function apply(next){
        if(disposed)return;void review?.refresh(isFeatureEnabled()?next:null);if(!next){root.hidden=true;return;}root.hidden=false;status=next;
        enabled.checked=next.enabled===true;enabled.disabled=!isFeatureEnabled();include.checked=next.includeCharacterName===true;signIn.hidden=next.authenticated===true;signIn.disabled=!isFeatureEnabled();
        message.textContent=!isFeatureEnabled()?'Drop observations are disabled in Features. Saved observations and your collection preference are kept.':`${next.pending} pending · ${next.acknowledged} delivered${next.uploading?' · Uploading in the background':next.pending&&!next.authenticated?' · Log in here to upload pending observations automatically.':next.error?' · '+next.error:''}`;
        const issues=(Number(next.conflicts)||0)+(Number(next.rejected)||0);if(issues)message.textContent+=` · ${issues} retained for review`;
        if(next.held)message.textContent+=` · ${next.held} waiting for a zone choice`;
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
    return{refresh,refreshIdentity,dispose(){disposed=true;revision++;review?.dispose();if(timer!==null)clearIntervalImpl(timer);unsubscribe?.();enabled.onchange=null;include.onchange=null;signIn.onclick=null;}};
}
