import { runRecastRoute, RouteCorridor } from '../recast-route-engine.js';

const corridor = new RouteCorridor();

self.addEventListener('message', async event => {
    const { id, action, request } = event.data || {};
    if (action !== 'route' || !id) return;
    const result = request.refresh ? corridor.refresh(request) : await runRecastRoute(request, corridor);
    self.postMessage({ id, result });
});

