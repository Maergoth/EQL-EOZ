import { init, NavMeshQuery, Detour, statusDetail } from 'recast-navigation';
import { generateSoloNavMesh } from 'recast-navigation/generators';
import { approachOnLanding, projectRouteToGeometry, validateRouteGeometry } from './route-validation.js';
import { MAX_NAVIGATION_CLIMB_Z, NAVIGATION_AGENT_HEIGHT, NAVIGATION_AGENT_RADIUS } from './navigation-policy.js';

export const RECAST_ENGINE_VERSION = '0.43.1';

const GENERATOR_CONFIG = Object.freeze({
    cs:.25,
    ch:.25,
    walkableSlopeAngle:60,
    walkableHeight:Math.ceil(NAVIGATION_AGENT_HEIGHT / .25),
    walkableClimb:Math.floor(MAX_NAVIGATION_CLIMB_Z / .25),
    walkableRadius:Math.ceil(NAVIGATION_AGENT_RADIUS / .25),
    maxEdgeLen:48,
    maxSimplificationError:.5,
    minRegionArea:0,
    mergeRegionArea:0,
    maxVertsPerPoly:6,
    detailSampleDist:6,
    detailSampleMaxError:1
});

const QUERY_HALF_EXTENTS = Object.freeze({ x:3, y:8, z:3 });
const GOAL_TOLERANCE = 1;
const MAX_RASTER_CELLS = 4_000_000;
let initialization;

function now() {
    return globalThis.performance?.now?.() ?? Date.now();
}

function finitePoint(point) {
    return point && ['x', 'y', 'z'].every(axis => Number.isFinite(Number(point[axis])));
}

function validateRequest(request) {
    const geometry = request?.geometry;
    if (!finitePoint(request?.start) || !finitePoint(request?.goal)) throw new Error('Route request needs finite start and goal coordinates.');
    if (!geometry?.positions || geometry.positions.length < 9 || geometry.positions.length % 3 !== 0) throw new Error('Route request has invalid positions.');
    if (!geometry?.indices || geometry.indices.length < 3 || geometry.indices.length % 3 !== 0) throw new Error('Route request has invalid indices.');
}

function offMeshConnectionsFor(request) {
    return (request.geometry.offMeshConnections || []).map((connection, index) => ({
        startPosition:connection.from,
        endPosition:connection.to,
        radius:Number(connection.radius) || 1,
        bidirectional:connection.bidirectional === true,
        area:0,
        flags:1,
        userId:index + 1
    }));
}

function publicPoint(point) {
    return { x:Number(point.x), y:Number(point.y), z:Number(point.z) };
}

function reachedGoal(path, goal) {
    const last = path.at(-1);
    return finitePoint(last) && Math.hypot(last.x - goal.x, last.y - goal.y, last.z - goal.z) <= GOAL_TOLERANCE;
}

function completeNavMeshPath(query, request, details) {
    let corridor;
    let straight;
    try {
        const start = query.findClosestPoint(request.start, { halfExtents:QUERY_HALF_EXTENTS });
        const goal = query.findClosestPoint(request.goal, { halfExtents:QUERY_HALF_EXTENTS });
        if (!start.success || !goal.success || !start.polyRef || !goal.polyRef) return [];
        corridor = query.findPath(start.polyRef, goal.polyRef, start.point, goal.point, { maxPathPolys:512 });
        if (!corridor.success || !corridor.polys.size ||
            statusDetail(corridor.status, Detour.DT_BUFFER_TOO_SMALL) ||
            statusDetail(corridor.status, Detour.DT_OUT_OF_NODES)) return [];
        if (statusDetail(corridor.status, Detour.DT_PARTIAL_RESULT) ||
            corridor.polys.get(corridor.polys.size - 1) !== goal.polyRef) {
            details.disconnected = true;
            return [];
        }
        // The high-level computePath helper uses unsnapped input positions for
        // its funnel. Near eroded edges that can clamp to the wrong height even
        // when the complete polygon corridor reaches the requested goal floor.
        straight = query.findStraightPath(start.point, goal.point, corridor.polys, { maxStraightPathPoints:512 });
        if (!straight.success || statusDetail(straight.status, Detour.DT_BUFFER_TOO_SMALL)) return [];
        const path = [];
        for (let index = 0; index < straight.straightPathCount; index += 1) {
            path.push({
                x:straight.straightPath.get(index * 3),
                y:straight.straightPath.get(index * 3 + 1),
                z:straight.straightPath.get(index * 3 + 2)
            });
        }
        return path.every(finitePoint) && reachedGoal(path, goal.point) ? path : [];
    } finally {
        corridor?.polys.destroy();
        straight?.straightPath.destroy();
        straight?.straightPathFlags.destroy();
        straight?.straightPathRefs.destroy();
    }
}

function anchoredProjectedRoute(request, rawPath) {
    const path = projectRouteToGeometry(request, [request.start, ...rawPath, request.goal]);
    if (path.length < 2) return [];
    // Navmesh snapping never authorizes a teleport. The connectors from the
    // exact trusted endpoints pass the same floor/body/elevation validation.
    path[0] = publicPoint(request.start);
    path[path.length - 1] = publicPoint(request.goal);
    return path;
}

async function initialize() {
    initialization ||= init();
    await initialization;
}

// A funnel can graze a raised object even when every polygon in the
// corridor is connected. Try a few local bends, keeping all probes inside
// the original collision crop. Never return a partial or unvalidated line.
function repairClearance(request, path, blocked) {
    const bounds = request.geometry.generationBounds;
    if (!bounds || !blocked.length || blocked.length > 96) return null;
    const groups = [];
    for (const index of blocked) {
        const last = groups.at(-1);
        if (last && index - last.end < 14) last.end = index;
        else groups.push({ begin:index-1, end:index });
    }
    if (groups.length > 5) return null;
    const horizontal = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
    const inside = p => p.x >= bounds[0][0]+4 && p.z >= bounds[0][2]+4 &&
        p.x <= bounds[1][0]-4 && p.z <= bounds[1][2]-4;
    const candidate = path.slice();
    const deadline = now()+100;
    let nextBend = candidate.length-1;
    for (const {begin,end} of groups.reverse()) {
        // Close surface edges can pack many samples into a single stride.
        // Original indices past the last splice no longer address this path.
        if (end > nextBend) return null;
        let fixed = false;
        const middle = path[Math.round((begin+end)/2)];
        for (const extra of [9,19,32]) {
            let i = begin, j = end;
            while (i>0 && horizontal(path[i],path[begin])<extra) i--;
            while (j<nextBend && horizontal(path[j],path[end])<extra) j++;
            const a = path[i], b = path[j], span = horizontal(a,b);
            if (span<1 || span>160 || !inside(a) || !inside(b)) continue;
            for (const offset of [0,5,-5,11,-11,18,-18,27,-27]) {
                if (now()>deadline) return null;
                const bend = {x:middle.x+offset*(b.z-a.z)/span, y:(a.y+b.y)/2, z:middle.z-offset*(b.x-a.x)/span};
                if (!inside(bend)) continue;
                const walk = projectRouteToGeometry(request,offset ? [a,bend,b] : [a,b]);
                if (walk.length<2) continue;
                walk[0]=a;
                walk[walk.length-1]=b;
                if (!validateRouteGeometry(request,walk).valid) continue;
                candidate.splice(i,j-i+1,...walk);
                nextBend=i;
                fixed=true;
                break;
            }
            if (fixed) break;
        }
        if (!fixed) return null;
    }
    if (candidate[0] !== path[0] || candidate.at(-1) !== path.at(-1) || candidate.length > 5000) return null;
    return validateRouteGeometry(request,candidate).valid ? candidate : null;
}

function queryRoute(request, query, generationMs, startedAt) {
    const queryStartedAt = now();
    const details = {};
    const rawPath = completeNavMeshPath(query, request, details);
    const queryMs = now() - queryStartedAt;
    const complete = rawPath.length >= 2;
    let path = complete ? anchoredProjectedRoute(request, rawPath) : [];
    const blocked = [];
    if (complete && request.allowApproach) {
        // A logged start can also be right against a wall. Only move the
        // drawn endpoint onto the same open landing. Keep both markers exact.
        const entry = approachOnLanding(request.geometry, path.slice().reverse());
        if (entry?.length >= 2) path = entry.reverse();
        const exit = approachOnLanding(request.geometry, path);
        if (exit?.length >= 2) path = exit;
    }
    let validation = complete ? validateRouteGeometry(request, path, blocked) : { valid:false, violations:[] };
    if (request.allowApproach && blocked.length && blocked.length===validation.violations.length) {
        const repaired = repairClearance(request,path,blocked);
        if (repaired) { path=repaired; validation={valid:true,violations:[]}; }
    }
    const eligible = complete && validation.valid;
    return {
        ok:eligible,
        ...details,
        status:eligible ? 'ready' : (complete ? 'fallback' : 'no-path'),
        reason:eligible ? undefined : (complete ? 'validation-failed' : 'goal-unreachable'),
        violationCount:validation.violations.length,
        path:eligible ? path : [],
        engine:'recast-navigation',
        engineVersion:RECAST_ENGINE_VERSION,
        generationMs,
        queryMs,
        totalMs:now() - startedAt
    };
}

// One worker owns at most one immutable corridor. Reuse only on explicit
// same-zone, same-target refresh. A failed shortcut falls through to the
// ordinary search, which can choose a different corridor or approach.
export class RouteCorridor {
    clear() {
        this.query?.destroy();
        this.navMesh?.destroy();
        this.query = this.navMesh = this.geometry = this.key = this.goal = null;
        this.allowApproach = false;
    }
    refresh({ corridorKey, start, goal }) {
        const bounds = this.geometry?.generationBounds;
        if (!bounds || !corridorKey || this.key !== corridorKey || !finitePoint(start) || !finitePoint(goal) ||
            !['x','y','z'].every(axis => goal[axis] === this.goal[axis]) ||
            start.x < bounds[0][0] + 8 || start.z < bounds[0][2] + 8 ||
            start.x > bounds[1][0] - 8 || start.z > bounds[1][2] - 8) {
            return { ok:false, status:'fallback', reason:'outside-corridor' };
        }
        try {
            return queryRoute({ geometry:this.geometry, start, goal, allowApproach:this.allowApproach }, this.query, 0, now());
        } catch {
            this.clear();
            return { ok:false, status:'fallback', reason:'engine-error' };
        }
    }
}

/** Partial Detour paths and unverified shortcuts are always rejected. */
export async function runRecastRoute(request, corridor = null) {
    const startedAt = now();
    let navMesh;
    let query;
    try {
        corridor?.clear();
        validateRequest(request);
        await initialize();
        let bounds = request.geometry.generationBounds;
        if (!bounds) {
            const minimum = [Infinity, Infinity, Infinity];
            const maximum = [-Infinity, -Infinity, -Infinity];
            for (let offset = 0; offset < request.geometry.positions.length; offset += 3) {
                for (let axis = 0; axis < 3; axis += 1) {
                    minimum[axis] = Math.min(minimum[axis], request.geometry.positions[offset + axis]);
                    maximum[axis] = Math.max(maximum[axis], request.geometry.positions[offset + axis]);
                }
            }
            bounds = [minimum, maximum];
        }
        // Keep narrow passages at full resolution on short routes. Longer
        // corridors formerly exhausted the raster budget at ~500 x 500 units.
        // Only polygon search scales. Height, radius and final validation use
        // the same physical units and original collision triangles.
        const xSpan = bounds[1][0] - bounds[0][0];
        const zSpan = bounds[1][2] - bounds[0][2];
        const cs = Math.min(NAVIGATION_AGENT_RADIUS / 2, Math.max(GENERATOR_CONFIG.cs,
            Math.ceil(Math.sqrt(xSpan * zSpan / (request.fast ? 300_000 : 760_000)) * 8) / 8));
        const width = Math.ceil(xSpan / cs) + 1;
        const depth = Math.ceil(zSpan / cs) + 1;
        if (!Number.isFinite(width * depth) || width < 1 || depth < 1 || width * depth > MAX_RASTER_CELLS) {
            return {
                ok:false, status:'fallback', reason:'route-geometry-too-large',
                engine:'recast-navigation', engineVersion:RECAST_ENGINE_VERSION,
                totalMs:now() - startedAt
            };
        }
        const generationStartedAt = now();
        const generated = generateSoloNavMesh(request.geometry.positions, request.geometry.indices, {
            ...GENERATOR_CONFIG,
            cs, walkableRadius:Math.ceil(NAVIGATION_AGENT_RADIUS / cs),
            ...(request.geometry.generationBounds ? { bounds:request.geometry.generationBounds } : {}),
            offMeshConnections:offMeshConnectionsFor(request)
        });
        const generationMs = now() - generationStartedAt;
        if (!generated.success) {
            return {
                ok:false,
                status:'fallback',
                reason:'generation-failed',
                detail:String(generated.error || 'Navigation mesh generation failed.'),
                engine:'recast-navigation',
                engineVersion:RECAST_ENGINE_VERSION,
                generationMs,
                totalMs:now() - startedAt
            };
        }

        navMesh = generated.navMesh;
        query = new NavMeshQuery(navMesh, { maxNodes:4096 });
        const result = queryRoute(request, query, generationMs, startedAt);
        if (result.ok && corridor && request.corridorKey && request.geometry.generationBounds) {
            Object.assign(corridor, { key:request.corridorKey, goal:publicPoint(request.goal),
                geometry:request.geometry, allowApproach:request.allowApproach, navMesh, query });
            query = navMesh = null;
            result.corridorKey = request.corridorKey;
        }
        return result;
    } catch (error) {
        return {
            ok:false,
            status:'fallback',
            reason:'engine-error',
            detail:error instanceof Error ? error.message : String(error),
            engine:'recast-navigation',
            engineVersion:RECAST_ENGINE_VERSION,
            totalMs:now() - startedAt
        };
    } finally {
        query?.destroy();
        navMesh?.destroy();
    }
}
