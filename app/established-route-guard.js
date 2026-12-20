import { cropCollisionGeometryForRoute } from './collision-geometry.js';
import { approachOnLanding, validateRouteGeometryAsync } from './route-validation.js';
import { MAX_NAVIGATION_CLIMB_Z } from './navigation-policy.js';

// Test only the actual straight walk. Do not manufacture a directed drop
// link from two arbitrary endpoints. A blocked or oversized probe falls back
// to the map search and the independently validated mesh planner.
async function directWalk(start, goal, geometry, shouldCancel) {
    const distance = Math.hypot(goal.x - start.x, goal.z - start.z);
    if (distance < .01 || distance > 1400 || Math.abs(goal.y - start.y) > MAX_NAVIGATION_CLIMB_Z) return null;
    const path = [start, goal];
    const crop = await cropCollisionGeometryForRoute(geometry, path, {
        margin:12, maxTriangles:12_000, dropPath:[], shouldCancel
    });
    if (!crop.ok || shouldCancel()) return null;
    const proof = await validateRouteGeometryAsync({ geometry:crop.geometry }, path, { shouldCancel });
    if (shouldCancel()) return null;
    if (proof.valid) return path;
    const approach = approachOnLanding(crop.geometry, path);
    if (!approach || approach.length < 2) return null;
    const walk = await validateRouteGeometryAsync({geometry:crop.geometry}, approach, {shouldCancel});
    if (!walk.valid || shouldCancel()) return null;
    return approach.map(p => start.clone ? start.clone().set(p.x,p.y,p.z) : p);
}

/** No established planner result may reach its drawing caller unvalidated. */
export function installEstablishedRouteGuard(app, { getGeometry, getZoneIdentity, onState = () => {},
    quickWalk = false, cachedWalk, meshWalk, timeoutMs = 1200 }) {
    const original = app.findNavigationPath.bind(app);
    let expiredToken = null;
    // A raycast projection yields between samples. Stop its repair loop on
    // the next sample if the line worker already used up the route budget.
    if (app.navigationRepairStep) {
        const repair = app.navigationRepairStep.bind(app);
        app.navigationRepairStep = (...args) => app.navigationBuildToken === expiredToken ? null : repair(...args);
    }
    app.findNavigationPath = async (...args) => {
        const token = args[2];
        const zoneIdentity = getZoneIdentity();
        const superseded = () => token !== app.navigationBuildToken || zoneIdentity !== getZoneIdentity();
        if (superseded()) return null;
        expiredToken = null;
        const shouldCancel = () => superseded() || expiredToken === token;
        onState({ status:'calculating', violationCount:0 });
        const search = async () => {
            const cached = await cachedWalk?.(args[0], args[1]);
            if (shouldCancel()) return null;
            if (cached?.ok && cached.path?.length >= 2) {
                // The worker ran exact-endpoint collision validation for the
                // new start. Reuse only its newly certified route.
                const path = cached.path.map(p => args[0].clone().set(p.x, p.y, p.z));
                onState({ status:'ready', cached:true, violationCount:0 });
                return path;
            }
            const geometry = await getGeometry();
            if (shouldCancel()) return null;
            if (!geometry) {
                onState({ status:'rejected', reason:'collision-geometry-unavailable', violationCount:0 });
                return null;
            }
            if (quickWalk) {
                const direct = await directWalk(args[0], args[1], geometry, shouldCancel);
                if (shouldCancel()) return null;
                if (direct) {
                    onState({ status:'ready', direct:true, violationCount:0 });
                    return direct;
                }
            }
            if (meshWalk) {
                const result = await meshWalk(args[0], args[1], geometry, shouldCancel);
                if (shouldCancel()) return null;
                if (result?.ok && result.path?.length >= 2) {
                    onState({ status:'ready', mesh:true, violationCount:0 });
                    return result.path.map(p => args[0].clone().set(p.x,p.y,p.z));
                }
            }
            const path = await original(...args);
            if (shouldCancel()) return null;
            if (!path || path.length < 2) {
                onState({ status:'no-path', violationCount:0 });
                return null;
            }
            onState({ status:'validating', violationCount:0 });
            const crop = await cropCollisionGeometryForRoute(geometry, path, { dropPath:path, shouldCancel });
            if (shouldCancel()) return null;
            if (!crop.ok) {
                onState({ status:'rejected', reason:crop.reason, violationCount:0 });
                return null;
            }
            const validation = await validateRouteGeometryAsync({ geometry:crop.geometry }, path, { shouldCancel });
            if (shouldCancel()) return null;
            onState({
                status:validation.valid ? 'ready' : 'rejected',
                reason:validation.valid ? '' : 'validation-failed',
                violationCount:validation.violations.length
            });
            return validation.valid ? path : null;
        };
        let timer;
        const deadline = new Promise(resolve => {
            timer = setTimeout(() => {
                if (!superseded()) {
                    expiredToken = token;
                    if (app.navigationWorkerInitResolve || app.navigationWorkerPending?.size) {
                        app.navigationWorkerInitResolve?.(false);
                        app.terminateNavigationWorker?.();
                    }
                    onState({ status:'no-path', reason:'timeout', violationCount:0 });
                }
                resolve(null);
            }, timeoutMs);
        });
        try {
            return await Promise.race([search(), deadline]);
        } catch {
            if (!shouldCancel()) onState({ status:'rejected', reason:'validation-unavailable', violationCount:0 });
            return null;
        } finally {
            clearTimeout(timer);
        }
    };
}
