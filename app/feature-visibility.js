import { FEATURE_IDS, normalizeFeatures } from './feature-registry.js';

// Presentation is a projection of availability, never the component's own hidden
// state. Space-separated identities require every listed feature to be enabled.
export function mountFeatureVisibility({ root = globalThis.document, features = {}, MutationObserver = globalThis.MutationObserver } = {}) {
    let available = normalizeFeatures(features);
    let disposed = false;
    function project(scope=root) {
        if (disposed || !scope?.querySelectorAll) return;
        const nodes = [...scope.querySelectorAll('[data-feature-ui]')];
        if (scope.matches?.('[data-feature-ui]')) nodes.unshift(scope);
        for (const node of nodes) {
            const ids = String(node.getAttribute('data-feature-ui') || '').trim().split(/\s+/).filter(Boolean);
            const visible = ids.length > 0 && ids.every(id => FEATURE_IDS.includes(id) && available[id]);
            node.toggleAttribute('data-feature-ui-hidden', !visible);
        }
    }
    const observer = MutationObserver && root ? new MutationObserver(records => {
        // Status text, log lines and countdowns change frequently. Only new
        // elements and reassigned ownership can change the projection.
        for (const record of records) {
            if(record.type==='attributes'){
                if(!record.target.hasAttribute('data-feature-ui'))record.target.removeAttribute('data-feature-ui-hidden');
                else project(record.target);
            }else for(const node of record.addedNodes||[])if(node.nodeType===1)project(node);
        }
    }) : null;
    observer?.observe(root, { childList:true, subtree:true, attributes:true, attributeFilter:['data-feature-ui'] });
    project();
    return {
        setFeatures(value) { available = normalizeFeatures(value);project(); },
        dispose() { disposed = true;observer?.disconnect(); }
    };
}
