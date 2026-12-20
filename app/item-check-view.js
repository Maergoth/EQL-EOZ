const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const errorText=error=>String(error?.message||'The item check failed.').replace(/^Error invoking remote method .*?: Error: /,'');
const options=values=>values.map(value=>'<option>'+value+'</option>').join('');
const detail=(label,text)=>'<details><summary>'+escape(label)+'</summary><pre>'+escape(text)+'</pre></details>';

export function mountItemCheck({root,capture,wiki,source,enabled,openDraft}){
    if(!capture?.itemCheckStatus)return {dispose(){},featuresChanged(){}};
    const doc=root.ownerDocument;
    const section=doc.createElement('section');
    section.className='item-check-settings';section.dataset.featureUi='screenReading';
    section.innerHTML=`<h3>Check an open item</h3>
        <p class="settings-helper">Open an item from inventory or a chat link. Keep its examine window visible and press the shortcut. Each check reads one frame locally and looks up the title on the wiki. No screenshot is uploaded.</p>
        <form class="item-key-form"><label>Shortcut<select name="modifiers" aria-label="Item shortcut modifier">
            <option value="">Off</option>${options(['Ctrl+Shift','Ctrl+Alt','Alt+Shift'])}</select></label>
            <label>Key<select name="key" aria-label="Item shortcut key">${options([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',...Array.from({length:12},(_,i)=>'F'+(i+1))])}</select></label>
            <button class="secondary-button">Save shortcut</button>
            <button data-check-now class="primary-button" type="button">Check open item</button>
        </form><p role="status" class="settings-helper" data-key-status></p>`;
    root.append(section);
    const dialog=doc.createElement('dialog');
    dialog.className='item-check-dialog';dialog.setAttribute('aria-labelledby','item-check-title');
    dialog.innerHTML=`<header><div><span class="eyebrow">Item check</span><h2 id="item-check-title">Reading item…</h2></div>
        <button type="button" class="text-button" data-check-close>Close</button></header>
        <p role="status" data-check-message></p><div data-check-result></div>
        <div data-check-review></div><p role="alert" data-check-error></p>`;
    doc.body.append(dialog);
    const $=sel=>dialog.querySelector(sel),form=section.querySelector('form');
    const status=section.querySelector('[data-key-status]'),check=section.querySelector('[data-check-now]');
    const message=$('[data-check-message]'),result=$('[data-check-result]'),review=$('[data-check-review]'),problem=$('[data-check-error]'),heading=$('h2');
    let disposed=false,epoch=0,pending=false,sending=false,comparison=null,plan=null,available=false,settingsEpoch=0;
    function paintSettings(state){
        const key=state.key||'',last=key.lastIndexOf('+');
        available=state.available;check.disabled=!available;
        form.elements.modifiers.value=key?key.slice(0,last):'';
        form.elements.key.value=key?key.slice(last+1):'Y';
        form.elements.key.disabled=!key;
        status.textContent=!available?'Enable screen reading above to check items.':
            !key?'Shortcut off. You can still check an item with the button.':
            state.registered?key+' is ready. Recent results are reused for one minute.':
            'The system could not register '+key+'. Choose a different shortcut or use the button.';
    }
    async function refreshSettings(key){
        const tag=++settingsEpoch;
        try{
            const state=await (key===undefined?capture.itemCheckStatus():capture.setItemCheckKey(key));
            if(!disposed&&tag===settingsEpoch)paintSettings(state);
        }catch(error){if(!disposed&&tag===settingsEpoch)status.textContent=errorText(error);}
    }
    form.elements.modifiers.onchange=()=>{form.elements.key.disabled=!form.elements.modifiers.value;};
    form.onsubmit=event=>{
        event.preventDefault();
        const modifier=form.elements.modifiers.value;
        void refreshSettings(modifier?modifier+'+'+form.elements.key.value:'');
    };
    function reset(){
        epoch++;pending=false;sending=false;comparison=plan=null;
        result.replaceChildren();review.replaceChildren();problem.textContent=message.textContent='';
        $('[data-check-close]').disabled=false;
        void capture.closeItemCheck().catch(()=>{});
    }
    const selected=()=>[...result.querySelectorAll('[data-change]:checked')].map(node=>node.value);
    function updateControls(){
        const preview=$('[data-preview-item]');
        if(preview)preview.disabled=pending||!selected().length||!$('[data-confirm-base]').checked;
        const submit=$('[data-publish-item]');
        if(submit)submit.disabled=pending||!$('[data-confirm-edit]').checked;
        result.inert=pending;review.inert=pending;
        $('[data-check-close]').disabled=sending;
    }
    function display(data){
        comparison=data;review.replaceChildren();problem.textContent='';
        if(data.choices){
            heading.textContent='Choose an item';message.textContent='Several items were visible. Only the selected title will be checked.';
            result.innerHTML=data.choices.map((name,i)=>'<button class="secondary-button" data-pick-item="'+i+'">'+escape(name)+'</button>').join('');
            return;
        }
        heading.textContent=data.name;
        const article='<a target="_blank" rel="noopener" href="https://eqlwiki.com/'+encodeURIComponent(data.title)+'">'+escape(data.title)+' ↗</a>';
        const checked=(data.cached?'Recent result':'Live wiki')+' · '+new Date(data.checkedAt).toLocaleTimeString();
        message.textContent=checked+(data.revision?' · revision '+data.revision:'');
        result.innerHTML='<p>Wiki page · '+article+'</p>';
        if(data.missing||data.unsupported){
            result.append(doc.createTextNode(data.unsupported||'No exact page found. Check the spelling and search the wiki before creating a page.'));
            if(data.missing&&openDraft&&enabled('contributions')){
                result.insertAdjacentHTML('beforeend','<p><button class="primary-button" data-new-draft>Open a local item draft</button></p><p class="settings-helper">Review the name and possible matches before creating a page. This step does not publish.</p>');
            }
            return;
        }
        const changed=data.rows.filter(r=>r.kind!=='Match'),matched=data.rows.length-changed.length;
        const editable=enabled('contributions')&&changed.some(r=>r.selectable);
        const row=r=>`<tr class="${r.kind==='Match'?'same':r.selectable?'changed':'uncertain'}">
            <th scope="row">${r.selectable&&editable?'<input type="checkbox" data-change aria-label="Include '+escape(r.label)+'" value="'+escape(r.id)+'"> ':''}${escape(r.label)}</th>
            <td>${escape(r.wiki)}</td><td>${escape(r.game)}${r.confidence!==null&&r.confidence<80?'<small>Check OCR</small>':''}</td><td>${escape(r.kind)}</td></tr>`;
        result.insertAdjacentHTML('beforeend',`
            ${data.warnings.map(s=>'<p class="check-warning">'+escape(s)+'</p>').join('')}
            <p>${changed.length?changed.length+' to review':'No differences in recognized fields'} · ${matched} matched</p>
            ${data.rows.length?`<table><thead><tr><th>Field</th><th>Wiki</th><th>In game</th><th>Result</th></tr></thead>
            <tbody>${changed.map(row).join('')}</tbody><tbody data-matches hidden>${data.rows.filter(r=>r.kind==='Match').map(row).join('')}</tbody></table>`:''}
            ${matched?'<button type="button" class="text-button" data-show-matches>Show matches</button>':''}
            ${changed.length?'<button type="button" class="text-button" data-copy-item>Copy differences</button>':''}
            <p class="settings-helper">Check the original window before selecting changes. Unread values stay on the page. Effects and custom markup need manual review.</p>
            ${detail('Examine text from OCR',data.raw)}${detail('Wiki stats as written',data.wikiBlock)}
            ${editable?`<label class="check-control"><input type="checkbox" data-confirm-base> I verified the item, base stats and original Exaltations in game.</label>
                <button type="button" class="primary-button" data-preview-item disabled>Preview selected corrections</button>`:
                !enabled('contributions')?'<p class="settings-helper">To submit corrections, enable Wiki contributions in Settings → Features.</p>':''}`);
    }
    async function task(label,action,done){
        if(disposed||pending)return;
        const tag=++epoch;
        pending=true;problem.textContent='';message.textContent=label;updateControls();
        try{const data=await action();if(tag===epoch&&!disposed)done(data);}
        catch(error){if(tag===epoch&&!disposed){problem.textContent=errorText(error);message.textContent='';if(!comparison)heading.textContent='Check interrupted';}}
        finally{if(tag===epoch&&!disposed){pending=false;sending=false;updateControls();}}
    }
    function start(){
        if(!available||disposed||pending||dialog.open||!enabled('screenReading'))return;
        heading.textContent='Reading item…';
        // Do not bring a window over the selected game/display before capture.
        void task('Looking for an open examine window…',()=>capture.checkOpenItem(source()),display)
            .then(()=>{if(!disposed&&available&&enabled('screenReading')&&!dialog.open&&(comparison||problem.textContent))dialog.showModal();});
    }
    function preview(data){
        plan=data;
        const page=plan.pages[0],blocked=plan.blockers.length>0;
        message.textContent='Review · '+page.title+' · revision '+page.baseRevision;
        review.innerHTML=`<h3>Review wiki changes</h3>
            ${[...plan.blockers,...plan.warnings].map(s=>'<p class="check-warning">'+escape(s)+'</p>').join('')}
            ${detail('Current article',page.beforeText)}
            <h4>Proposed article</h4><pre>${escape(page.afterText)}</pre>
            ${blocked?(!plan.expectedUser?'<button class="secondary-button" data-check-login>Log in to wiki</button>':''):`
                <label class="check-control"><input type="checkbox" data-confirm-edit> I reviewed this edit as ${escape(plan.expectedUser?.name)}.</label>
                <button type="button" class="primary-button" data-publish-item disabled>Publish corrections</button>`}`;
        review.scrollIntoView?.({block:'start'});
    }
    function published(data){
        if(data.status!=='submitted'){
            message.textContent='The edit was not confirmed.';
            problem.textContent=data.pages[0]?.result?.message||'Check Contribution History before retrying.';
            $('[data-confirm-edit]').checked=false;
            return;
        }
        message.textContent='Corrections published to '+data.pages[0].title+'.';
        result.replaceChildren();review.replaceChildren();plan=null;
    }
    dialog.onchange=event=>{
        if(result.contains(event.target)){review.replaceChildren();problem.textContent='';plan=null;}
        updateControls();
    };
    dialog.onclick=event=>{
        const button=event.target.closest('button');if(!button||button.disabled)return;
        if(button.hasAttribute('data-check-close')){dialog.close();return;}
        if(pending)return;
        if(button.hasAttribute('data-new-draft')){
            if(openDraft(comparison.title,comparison.draft))dialog.close();
            else problem.textContent='Unable to open this draft. Check your contribution queue.';
        }
        if(button.hasAttribute('data-copy-item')){
            const lines=comparison.rows.filter(row=>row.kind!=='Match').map(row=>row.label+' · '+row.wiki+' → '+row.game);
            void task('Copying…',()=>navigator.clipboard.writeText([comparison.title+' · wiki revision '+comparison.revision,...lines].join('\n')),
                ()=>{message.textContent='Copied differences. No wiki edit was made.';});
        }
        if(button.hasAttribute('data-pick-item'))void task('Checking the wiki…',()=>capture.selectCheckedItem({id:comparison.id,index:Number(button.dataset.pickItem)}),display);
        if(button.hasAttribute('data-show-matches')){
            const matches=$('[data-matches]');matches.hidden=!matches.hidden;button.textContent=matches.hidden?'Show matches':'Hide matches';
        }
        if(button.hasAttribute('data-preview-item')){
            plan=null;review.replaceChildren();
            void task('Checking the current article…',()=>capture.previewItemChanges({id:comparison.id,selected:selected(),confirmedBase:$('[data-confirm-base]').checked}),preview);
        }
        if(button.hasAttribute('data-check-login'))void task('Opening wiki login…',()=>wiki.login(),()=>{review.replaceChildren();message.textContent='After signing in, preview the corrections again.';});
        if(button.hasAttribute('data-publish-item')&&plan&&$('[data-confirm-edit]').checked&&enabled('contributions')){
            sending=true;
            void task('Publishing reviewed edit…',()=>wiki.submitPlan({planId:plan.id,reviewDigest:plan.reviewDigest}),published);
        }
    };
    dialog.oncancel=event=>{if(sending)event.preventDefault();};
    dialog.onclose=reset;
    check.onclick=start;
    const offKey=capture.onCheckOpenItem(start);
    const offState=capture.onStatus(next=>{
        if(next.readingEnabled===available)return;
        if(!next.readingEnabled){available=false;if(!sending){dialog.close();reset();}}
        void refreshSettings();
    });
    void refreshSettings();
    return {
        featuresChanged(){
            if(!enabled('screenReading')&&!sending){available=false;dialog.close();reset();}
            else if(dialog.open&&!sending&&comparison?.rows){reset();dialog.close();}
            void refreshSettings();
        },
        dispose({drained=false}={}){
            disposed=true;offState();offKey();
            if(!drained)reset();
            section.remove();dialog.remove();
        }
    };
}
