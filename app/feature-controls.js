import {FEATURE_CATALOG,normalizeFeatures,validateFeaturePatch} from './feature-registry.js';
export function mountFeatureControls({root,api,onChange=()=>{},initial={features:{}},beforeChange=async()=>{}}={}){
    let state={schemaVersion:1,revision:0,...initial,features:normalizeFeatures(initial.features)},busy=false,disposed=false;
    const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
    if(root)root.innerHTML=`<h2>Enable features</h2><p class="settings-helper">Disable a feature to stop its work and hide its tools. Saved data and separate consent preferences are kept.</p><div class="feature-settings-options">${FEATURE_CATALOG.map(feature=>`<label class="check-control"><input type="checkbox" data-feature-setting="${feature.id}"><span>${escape(feature.label)}<small class="settings-helper">${escape(feature.description)}</small></span></label>`).join('')}</div><p data-feature-status role="status"></p>`;
    function render(){if(!root)return;for(const input of root.querySelectorAll('[data-feature-setting]')){input.checked=state.features[input.dataset.featureSetting];input.disabled=busy||!api?.set;}root.setAttribute('aria-busy',String(busy));}
    function accept(next){
        if(disposed||!next||next.schemaVersion!==1||!Number.isSafeInteger(next.revision)||next.revision<state.revision)return false;
        const features=normalizeFeatures(next.features);
        // The native notification and reply can carry the same revision. A
        // rollback can also advance the revision without changing any flag.
        const changed=FEATURE_CATALOG.some(({id})=>state.features[id]!==features[id]);
        if(next.revision===state.revision)return !changed;
        state={...next,features};
        if(!changed)return true;
        render();
        onChange(state);
        return true;
    }
    async function change(patch){
        const changes=validateFeaturePatch(patch);
        if(disposed||busy||!api?.set)return false;
        busy=true;
        render();
        const status=root?.querySelector('[data-feature-status]');
        status?.replaceChildren('Saving feature settings…');
        try{
            await beforeChange(changes);
            if(disposed)return false;
            const next=await api.set(changes);
            if(!accept(next)||!Object.entries(changes).every(([id,value])=>state.features[id]===value)){
                throw Error('Feature settings changed. Check your selection and try again.');
            }
            status?.replaceChildren('Feature settings saved.');
            return true;
        }catch(error){
            if(!disposed)status?.replaceChildren(error.message||'Feature settings could not be saved.');
            return false;
        }finally{
            busy=false;
            if(!disposed)render();
        }
    }
    async function listener(event){
        const input=event.target.closest?.('[data-feature-setting]');
        if(!input)return;
        const doc=input.ownerDocument,focused=doc.activeElement===input;
        await change({[input.dataset.featureSetting]:input.checked});
        // A disabled checkbox loses keyboard focus during the save. Only
        // return focus if the player hasn't moved on to another control.
        if(!disposed&&focused&&doc.activeElement===doc.body)input.focus({preventScroll:true});
    }
    root?.addEventListener('change',listener);
    const unsubscribe=api?.onChanged?.(accept);
    render();
    return {accept,change,snapshot:()=>state,dispose(){disposed=true;unsubscribe?.();root?.removeEventListener('change',listener);}};
}
