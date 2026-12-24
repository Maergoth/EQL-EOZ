import assert from 'node:assert/strict';
import { validateRouteGeometry, validateRouteGeometryAsync, projectRouteToGeometry } from '../app/route-validation.js';
import { runRecastRoute } from '../app/recast-route-engine.js';

function fixture(height, options = {}) {
    const positions = [], indices = [];
    const triangle = (a, b, c) => {
        const base = positions.length / 3;
        positions.push(...a, ...b, ...c);
        indices.push(base, base + 1, base + 2);
    };
    const floor = (left, right, y) => {
        triangle([left,y,-10], [left,y,10], [right,y,-10]);
        triangle([right,y,-10], [left,y,10], [right,y,10]);
    };
    const wall = (x, bottom, top) => {
        triangle([x,bottom,-10], [x,bottom,10], [x,top,-10]);
        triangle([x,top,-10], [x,bottom,10], [x,top,10]);
    };
    floor(-15, options.lowerContinues ? 15 : 0, 0);
    if (options.diamondCap) {
        triangle([-.04,height,0], [0,height,10], [15,height,0]);
        triangle([15,height,0], [0,height,-10], [-.04,height,0]);
    } else if (options.cap !== false) floor(options.overhang ? -15 : options.lip || 0, 15, height);
    if (options.fan) {
        triangle([0,0,-10], [0,0,10], [0,height,10]);
        for (const [a,b] of [[10,6], [6,4], [4,2], [2,-10]]) {
            triangle([0,0,-10], [0,height,a], [0,height,b]);
        }
    } else wall(0, options.floating ? height - .1 : 0, height);
    if (options.adjacent) {
        triangle([0,0,10], [0,0,15], [0,height,10]);
        triangle([0,height,10], [0,0,15], [0,height,15]);
    }
    if (options.ceiling !== undefined) {
        // A thin ceiling crossing the step must still block the complete body.
        triangle([-.1,options.ceiling,-10], [.1,options.ceiling,-10], [-.1,options.ceiling,10]);
        triangle([.1,options.ceiling,-10], [.1,options.ceiling,10], [-.1,options.ceiling,10]);
    }
    if (options.tallWall) wall(3, height, height + 10);
    if (options.uncappedWall) wall(-1, 0, height);
    const geometry = { positions:new Float32Array(positions), indices:new Uint32Array(indices), offMeshConnections:[] };
    const path = [{ x:-8,y:0,z:0 }, { x:0,y:0,z:0 }, { x:0,y:height,z:0 }, { x:8,y:height,z:0 }];
    return { geometry, start:path[0], goal:path.at(-1), path };
}

for (const height of [1, 6]) {
    const f = fixture(height);
    for (const path of [f.path, [...f.path].reverse()]) {
        const validation = validateRouteGeometry(f, path);
        assert.equal(validation.valid, true, `${height}-unit supported capped step passes in either direction: ${validation.violations}`);
        assert.equal((await validateRouteGeometryAsync(f, path)).valid, true,
            'Cooperative validation retains whole-route step proof for approach segments');
    }
    const offCenter = f.path.map(point => ({ ...point, z:.5 }));
    assert.equal(validateRouteGeometry(f, offCenter).valid, true,
        'The full body may touch the coplanar shared-edge sibling that the center probe misses');
    assert.equal((await validateRouteGeometryAsync(f, offCenter)).valid, true);
    for (const [start, goal] of [[f.start, f.goal], [f.goal, f.start]]) {
        const projected = projectRouteToGeometry(f, [start, goal]);
        const projectedValidation = validateRouteGeometry(f, projected);
        assert.equal(projectedValidation.valid, true, `${height}-unit ${start.y < goal.y ? 'up' : 'down'} projection retains both landing heights: ${projectedValidation.violations}`);
        const result = await runRecastRoute({ ...f, start, goal });
        assert.equal(result.ok, true, `${height}-unit step reaches the exact requested goal: ${result.reason}`);
        assert.equal(validateRouteGeometry(f, result.path).valid, true);
        assert.deepEqual(result.path[0], start);
        assert.deepEqual(result.path.at(-1), goal);
    }
    // A legal step nearby must not make an overlapping endpoint valid by itself.
    assert.equal(validateRouteGeometry(f, [f.path[1], f.path[1]]).valid, false);
}

for (const [name, f] of [
    ['excessive rise', fixture(6.1)],
    ['floating cap', fixture(1, { floating:true })],
    ['unsupported upper landing', fixture(1, { cap:false })],
    ['overlapping floors', fixture(1, { overhang:true })],
    ['thin ceiling over legal step', fixture(1, { ceiling:3 })],
    ['tall wall after step', fixture(1, { tallWall:true })],
    ['uncapped parallel low wall before genuine step', fixture(1, { uncappedWall:true })]
]) {
    assert.equal(validateRouteGeometry(f, f.path).valid, false, `${name} cannot use the capped-step exception`);
}

{
    const f = fixture(1);
    // Declaring an upward move between two floors without crossing the adjacent
    // landings cannot borrow a different step's clearance.
    const vertical = [{ x:4,y:0,z:0 }, { x:4,y:1,z:0 }];
    assert.equal(validateRouteGeometry(f, vertical).valid, false);
    assert.equal((await validateRouteGeometryAsync(f, f.path, { shouldCancel:() => true })).valid, false,
        'Step preparation does not override cancellation');
}

{
    const f = fixture(1, { lowerContinues:true });
    const intrusion = [f.start, { x:1,y:0,z:0 }, { x:-1,y:0,z:0 }, ...f.path.slice(1)];
    assert.equal(validateRouteGeometry(f, intrusion).valid, false,
        'An earlier excursion under the cap cannot borrow a later legitimate step');
    assert.equal((await validateRouteGeometryAsync(f, intrusion)).valid, false,
        'Cooperative segment validation preserves the actual step occurrence');
    const throughCap = [f.start, { x:1,y:0,z:0 }, { x:0,y:0,z:0 }, ...f.path.slice(2)];
    assert.equal(validateRouteGeometry(f, throughCap).valid, false, 'A route cannot pass through a cap and return to its riser');
}

assert.doesNotThrow(() => {
    const invalid = validateRouteGeometry({ geometry:{ positions:new Float32Array(9) } }, fixture(1).path);
    assert.equal(invalid.valid, false, 'Missing indices fail closed for a step-shaped route');
});

{
    const f = fixture(1, { lip:-.04 });
    const path = [{ x:-.001,y:0,z:0 }, { x:.001,y:1,z:0 }, f.goal];
    assert.equal(validateRouteGeometry(f, path).valid, false, 'A small cap overhang cannot hide between the landing probes');
    assert.equal((await validateRouteGeometryAsync(f, path)).valid, false);
}

{
    const f = fixture(1, { diamondCap:true });
    const path = [{ x:-.001,y:0,z:0 }, { x:.001,y:1,z:0 }, f.goal];
    assert.equal(validateRouteGeometry(f, path).valid, false, 'An internal triangle seam is still inside an overhanging cap');
    assert.equal((await validateRouteGeometryAsync(f, path)).valid, false);
}

{
    const positions = [], indices = [];
    const triangle = (a,b,c) => { const i = positions.length / 3; positions.push(...a,...b,...c); indices.push(i,i+1,i+2); };
    const floor = (left,right,y) => { triangle([left,y,-10],[left,y,10],[right,y,-10]); triangle([right,y,-10],[left,y,10],[right,y,10]); };
    floor(-15,0,0);
    const path = [{ x:-8,y:0,z:0 }, { x:0,y:0,z:0 }];
    for (let step = 0; step < 4; step += 1) {
        triangle([step,step,-10],[step,step,10],[step,step+1,-10]);
        triangle([step,step+1,-10],[step,step,10],[step,step+1,10]);
        floor(step, step === 3 ? 15 : step+1, step+1);
        path.push({ x:step,y:step+1,z:0 });
        if (step < 3) path.push({ x:step+1,y:step+1,z:0 });
    }
    path.push({ x:8,y:4,z:0 });
    const geometry = { positions:new Float32Array(positions), indices:new Uint32Array(indices), offMeshConnections:[] };
    for (const points of [path, [...path].reverse()]) {
        const request = { geometry, start:points[0], goal:points.at(-1) };
        const validation = validateRouteGeometry(request, points);
        assert.equal(validation.valid, true, `The body may overlap a contiguous supported flight of low risers: ${validation.violations}`);
        assert.equal((await validateRouteGeometryAsync(request, points)).valid, true);
        const result = await runRecastRoute(request);
        assert.equal(result.ok, true, `A full supported stair flight reaches its exact goal: ${result.reason}`);
        assert.deepEqual(result.path.at(-1), request.goal);
    }
}

{
    const f = fixture(1, { fan:true });
    const path = f.path.map(p => ({ ...p, z:-5 }));
    assert.equal(validateRouteGeometry(f, path).valid, true, 'Follow a full face across multiple diagonals');
    const adjacent = fixture(1, { adjacent:true });
    const nearSeam = adjacent.path.map(p => ({ ...p, z:9 }));
    assert.equal(validateRouteGeometry(adjacent, nearSeam).valid, false, 'A vertical seam ends a face');
}

// At a diagonal curb the square body contacts the finite riser before
// the center comes within one agent radius of the crossing.
{
    const path = [[-5,0,-10], [-2,0,-4], [-1.5,0,-3], [-1,0,-2],
        [0,0,0], [0,1,0], [1,1,2], [5,1,10]].map(([x,y,z]) => ({ x,y,z }));
    const f = fixture(1);
    for (const points of [path, [...path].reverse()]) {
        assert.equal(validateRouteGeometry(f, points).valid, true, 'Oblique approach and exit stay clear');
        assert.equal((await validateRouteGeometryAsync(f, points)).valid, true);
        assert.equal(validateRouteGeometry(fixture(1, { uncappedWall:true }), points).valid, false);
    }
    const parallel = [{ x:-1.5,y:0,z:-10 }, ...path.slice(2)];
    assert.equal(validateRouteGeometry(f, parallel).valid, false,
        'Following a wall beyond the local crossing cannot use step clearance');
}

function smallPlatform({ open = false, badDiagonal = false, barrier = false } = {}) {
    const positions = [];
    const quad = (a,b,c,d) => positions.push(...a,...b,...c, ...c,...b,...d);
    const floor = (x0,x1,z0,z1,y) => quad([x0,y,z0], [x0,y,z1], [x1,y,z0], [x1,y,z1]);
    floor(-12,-1,-12,12,0);
    floor(1,12,-12,12,0);
    floor(-1,1,-12,-1,0);
    floor(-1,1,1,12,0);
    floor(-1,1,-1,1,3);
    for (const z of [-1,1]) quad([-1,0,z], [1,0,z], [-1,3,z], [1,3,z]);
    quad([1,0,-1], [1,0,1], [1,3,-1], [1,3,1]);
    if (!open) {
        quad([-1,0,-1], [-1,0,1], [-1,3,-1], [-1,3,1]);
        if (badDiagonal) positions[positions.length - 4] = -1;
    }
    if (barrier) quad([1,0,1], [4,0,1], [1,3,1], [4,3,1]);
    const indices = Uint32Array.from({ length:positions.length / 3 }, (_, i) => i);
    return { geometry:{ positions:new Float32Array(positions), indices, offMeshConnections:[] } };
}

{
    const f = smallPlatform();
    const path = [{ x:0,y:3,z:0 },{ x:1,y:3,z:0 },{ x:1,y:0,z:0 },{ x:2,y:0,z:0 },{ x:8,y:0,z:0 }];
    for (const points of [path, [...path].reverse()]) {
        const validation = validateRouteGeometry(f, points);
        assert.equal(validation.valid, true, `A closed platform narrower than the agent clears its own rim: ${validation.violations}`);
        assert.equal((await validateRouteGeometryAsync(f, points)).valid, true);
        for (const option of ['open', 'badDiagonal', 'barrier']) {
            const invalid = smallPlatform({ [option]:true });
            assert.equal(validateRouteGeometry(invalid, points).valid, false, option);
            assert.equal((await validateRouteGeometryAsync(invalid, points)).valid, false, option);
        }
    }
    const turn = [path[0], { x:1,y:3,z:1 }, { x:8,y:0,z:2 }];
    for (const points of [turn, [...turn].reverse()]) {
        const projected = projectRouteToGeometry(f, points);
        const heights = projected.filter(p => p.x === 1 && p.z === 1).map(p => p.y);
        assert.deepEqual(heights, [points[0].y, points.at(-1).y], 'Retain both sides at an exact funnel corner');
        assert.equal(validateRouteGeometry(f, projected).valid, true);
        assert.equal((await validateRouteGeometryAsync(f, projected)).valid, true);
    }
    assert.equal(validateRouteGeometry(f, path.slice(2)).valid, false,
        'An endpoint against the platform has no crossing of its own');
}

console.log('Supported compact, oblique and capped +1/+6 steps pass in both directions; floating caps, overlap, ceilings, tall walls and cancellation remain guarded.');
