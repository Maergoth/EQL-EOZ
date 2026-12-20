import {FEATURE_CATALOG,normalizeFeatures,validateFeaturePatch} from './feature-registry.js';
export function mountFeatureControls({root,api,onChange=()=>{},initial={features:{}},beforeChange=async()=>{}}={}){
    let state={schemaVersion:1,revision:0,...initial,features:normalizeFeatures(initial.features)},busy=false,disposed=false;
    const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
    if(root)root.innerHTML=`<h2>Enable features</h2><p class="settings-helper">Disable a feature to stop its work and hide its tools. Saved data and separate consent preferences are kept.</p><div class="feature-settings-options">${FEATURE_CATALOG.map(feature=>`<label class="check-control"><input type="checkbox" data-feature-setting="${feature.id}"><span>${escape(feature.label)}<small class="settings-helper">${escape(feature.description)}</small></span></label>`).join('')}</div><p data-feature-status role="status"></p>`;
    function render(){if(!root)return;for(const input of root.querySelectorAll('[data-feature-setting]')){input.checked=state.features[input.dataset.featureSetting];input.disabled=busy||!api?.set;}root.setAttribute('aria-busy',String(busy));}
    function accept(next){
        if(disposed||!next||next.schemaVersion!==1||!Number.isSafeInteger(next.revision)||next.revision<state.revision)return false;
        const features=normalizeFeatures(next.features);
        // The native notification and the reply to set() can carry the same revision.
        if(next.revision===state.revision&&FEATURE_CATALOG.every(({id})=>state.features[id]===features[id]))return true;
        state={...next,features};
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
    const listener=event=>{const input=event.target.closest?.('[data-feature-setting]');if(input)void change({[input.dataset.featureSetting]:input.checked});};root?.addEventListener('change',listener);const unsubscribe=api?.onChanged?.(accept);render();
    return {accept,change,snapshot:()=>state,dispose(){disposed=true;unsubscribe?.();root?.removeEventListener('change',listener);}};
}
