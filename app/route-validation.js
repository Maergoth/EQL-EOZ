import { MAX_NAVIGATION_CLIMB_Z, NAVIGATION_AGENT_HEIGHT, NAVIGATION_AGENT_RADIUS, canUseDropSurface } from './navigation-policy.js';

const SAMPLE_SPACING = 2;
const SURFACE_TOLERANCE = .9;
const TRIANGLE_CELL_SIZE = 16;
const MAX_CELLS_PER_TRIANGLE = 256;
const MIN_WALKABLE_NORMAL_Y = .5;
const WALL_CHECK_HEIGHT = NAVIGATION_AGENT_HEIGHT;
const spatialIndexCache = new WeakMap();

function finitePoint(point) {
    return point && ['x', 'y', 'z'].every(axis => Number.isFinite(Number(point[axis])));
}

function distance(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

function matchingDrop(from, to, connections) {
    return connections.some(connection => connection.kind === 'drop'
        && distance(from, connection.from) <= (Number(connection.radius) || 1) + SURFACE_TOLERANCE
        && distance(to, connection.to) <= (Number(connection.radius) || 1) + SURFACE_TOLERANCE);
}

function triangleSurfaceY(positions, indices, triangleOffset, point, requireInside = true, insideTolerance = .001) {
    const ia = indices[triangleOffset] * 3;
    const ib = indices[triangleOffset + 1] * 3;
    const ic = indices[triangleOffset + 2] * 3;
    const ax = positions[ia];
    const az = positions[ia + 2];
    const bx = positions[ib];
    const bz = positions[ib + 2];
    const cx = positions[ic];
    const cz = positions[ic + 2];
    const denominator = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(denominator) < 1e-7) return null;
    const u = ((bz - cz) * (point.x - cx) + (cx - bx) * (point.z - cz)) / denominator;
    const v = ((cz - az) * (point.x - cx) + (ax - cx) * (point.z - cz)) / denominator;
    const w = 1 - u - v;
    if (requireInside && (u < -insideTolerance || v < -insideTolerance || w < -insideTolerance)) return null;
    return u * positions[ia + 1] + v * positions[ib + 1] + w * positions[ic + 1];
}

function spatialIndex(geometry) {
    const cached = spatialIndexCache.get(geometry);
    if (cached) return cached;
    const cells = new Map();
    const broadTriangles = [];
    const walkableTriangles = new Set();
    const wallTriangles = new Set();
    const { positions, indices } = geometry;
    const cellCoordinate = value => Math.floor(value / TRIANGLE_CELL_SIZE);
    for (let offset = 0; offset + 2 < indices.length; offset += 3) {
        const ia = indices[offset] * 3;
        const ib = indices[offset + 1] * 3;
        const ic = indices[offset + 2] * 3;
        const xs = [positions[ia], positions[ib], positions[ic]];
        const zs = [positions[ia + 2], positions[ib + 2], positions[ic + 2]];
        if (![...xs, ...zs].every(Number.isFinite)) continue;
        const abx = positions[ib] - positions[ia];
        const aby = positions[ib + 1] - positions[ia + 1];
        const abz = positions[ib + 2] - positions[ia + 2];
        const acx = positions[ic] - positions[ia];
        const acy = positions[ic + 1] - positions[ia + 1];
        const acz = positions[ic + 2] - positions[ia + 2];
        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        const normalY = ny / Math.hypot(nx, ny, nz);
        if (normalY >= MIN_WALKABLE_NORMAL_Y) walkableTriangles.add(offset);
        if (normalY < MIN_WALKABLE_NORMAL_Y) wallTriangles.add(offset);
        const minX = cellCoordinate(Math.min(...xs));
        const maxX = cellCoordinate(Math.max(...xs));
        const minZ = cellCoordinate(Math.min(...zs));
        const maxZ = cellCoordinate(Math.max(...zs));
        const cellCount = (maxX - minX + 1) * (maxZ - minZ + 1);
        if (cellCount > MAX_CELLS_PER_TRIANGLE) {
            broadTriangles.push(offset);
            continue;
        }
        for (let x = minX; x <= maxX; x += 1) {
            for (let z = minZ; z <= maxZ; z += 1) {
                const key = `${x}:${z}`;
                const values = cells.get(key);
                if (values) values.push(offset);
                else cells.set(key, [offset]);
            }
        }
    }
    const index = { cells, broadTriangles, cellCoordinate, walkableTriangles, wallTriangles };
    spatialIndexCache.set(geometry, index);
    return index;
}

function surfaceYs(point, geometry, walkableOnly = true, insideTolerance = .001) {
    const values = [];
    const index = spatialIndex(geometry);
    const local = index.cells.get(`${index.cellCoordinate(point.x)}:${index.cellCoordinate(point.z)}`) || [];
    for (const offset of local) {
        if (walkableOnly && !index.walkableTriangles.has(offset)) continue;
        const y = triangleSurfaceY(geometry.positions, geometry.indices, offset, point, true, insideTolerance);
        if (y !== null) values.push(y);
    }
    for (const offset of index.broadTriangles) {
        if (walkableOnly && !index.walkableTriangles.has(offset)) continue;
        const y = triangleSurfaceY(geometry.positions, geometry.indices, offset, point, true, insideTolerance);
        if (y !== null) values.push(y);
    }
    return values;
}

function hasClearance(point, geometry) {
    return !surfaceYs(point, geometry, false).some(y =>
        y > point.y + .001 && y < point.y + NAVIGATION_AGENT_HEIGHT);
}

function localTriangleOffsets(point, geometry) {
    const index = spatialIndex(geometry);
    return new Set([...(index.cells.get(`${index.cellCoordinate(point.x)}:${index.cellCoordinate(point.z)}`) || []), ...index.broadTriangles]);
}

function strictlyInsideTriangle(point, geometry, offset, requireInterior = false) {
    const { positions, indices } = geometry;
    const vertices = [0, 1, 2].map(corner => indices[offset + corner] * 3);
    let positive = false, negative = false, boundary = false;
    for (let corner = 0; corner < 3; corner += 1) {
        const a = vertices[corner], b = vertices[(corner + 1) % 3];
        const side = (positions[b] - positions[a]) * (point.z - positions[a + 2]) -
            (positions[b + 2] - positions[a + 2]) * (point.x - positions[a]);
        positive ||= side > 1e-7;
        negative ||= side < -1e-7;
        boundary ||= Math.abs(side) <= 1e-7;
    }
    return !(positive && negative) && !(requireInterior && boundary);
}

function stepSupports(point, geometry) {
    const index = spatialIndex(geometry);
    return [...localTriangleOffsets(point, geometry)].filter(offset => index.walkableTriangles.has(offset) &&
        strictlyInsideTriangle(point, geometry, offset) &&
        Math.abs(triangleSurfaceY(geometry.positions, geometry.indices, offset, point, false) - point.y) <= .001);
}

function insideCapUnion(point, geometry, capOffsets) {
    const offsets = [...capOffsets].filter(offset => strictlyInsideTriangle(point, geometry, offset));
    if (!offsets.length) return false;
    if (offsets.some(offset => strictlyInsideTriangle(point, geometry, offset, true))) return true;
    // A mesh seam is interior when the cap continues on every side. Treating
    // each triangle's shared edge as an external boundary permits overhangs.
    const epsilon = .00001;
    return [[epsilon, 0], [-epsilon, 0], [0, epsilon], [0, -epsilon]].every(([dx, dz]) =>
        offsets.some(offset => strictlyInsideTriangle({ x:point.x + dx, z:point.z + dz }, geometry, offset)));
}

// A small raised tread may fit entirely within the agent's footprint. The
// other sides of that same solid can then touch the body during a legal step.
// Accept only a closed rim of vertical quads joined to one flat, triangulated
// cap. Never extend the center-line, floor, headroom or climb exceptions.
function compactTreadWalls(candidates, vertices, step) {
    const { lowerY, upperY, capOffsets, riserOffsets, center } = step;
    const key = p => p.x + ',' + p.z;
    const edge = (a, b) => a < b ? a + '/' + b : b + '/' + a;
    const local = p => Math.hypot(p.x - center.x, p.z - center.z) <= 2 * NAVIGATION_AGENT_RADIUS;
    const flat = points => points.every(p => local(p) && Math.abs(p.y - upperY) <= .001);
    const seed = [...capOffsets].find(i => flat(vertices(i)));
    if (seed === undefined) return riserOffsets;

    const edges = new Map(), sides = new Map();
    for (const offset of candidates.offsets) {
        const points = vertices(offset);
        if (candidates.index.walkableTriangles.has(offset)) {
            if (!flat(points)) continue;
            const keys = points.map(key);
            for (let i = 0; i < 3; i++) {
                const id = edge(keys[i], keys[(i + 1) % 3]);
                if (!edges.has(id)) edges.set(id, []);
                edges.get(id).push(offset);
            }
        } else {
            if (!points.every(p => local(p) && (Math.abs(p.y - lowerY) <= .001 || Math.abs(p.y - upperY) <= .001))) continue;
            const ends = [...new Set(points.map(key))];
            if (ends.length !== 2) continue;
            const id = edge(...ends);
            if (!sides.has(id)) sides.set(id, []);
            sides.get(id).push(offset);
        }
    }
    const cap = new Set([seed]), walls = new Set();
    for (const offset of cap) {
        const keys = vertices(offset).map(key);
        for (let i = 0; i < 3; i++) {
            const id = edge(keys[i], keys[(i + 1) % 3]);
            const neighbors = edges.get(id);
            if (neighbors?.length === 2) {
                const neighbor = neighbors.find(other => other !== offset);
                if (neighbor === undefined) return riserOffsets;
                cap.add(neighbor);
                continue;
            }
            const pair = sides.get(id);
            if (neighbors?.length !== 1 || pair?.length !== 2) return riserOffsets;
            // Both triangles must span the full height and share a diagonal.
            // Bit 1 identifies the end of the edge and bit 0 its elevation.
            const corner = p => (key(p) === keys[i] ? 0 : 2) + (p.y > (lowerY + upperY) / 2 ? 1 : 0);
            const corners = pair.map(face => vertices(face).map(corner));
            const shared = corners[0].filter(value => corners[1].includes(value));
            if (new Set(corners.flat()).size !== 4 || shared.length !== 2 || (shared[0] ^ shared[1]) !== 3) return riserOffsets;
            pair.forEach(face => walls.add(face));
        }
    }
    if (![...riserOffsets].every(offset => walls.has(offset))) return riserOffsets;
    // At a shared vertex the probe may see only one of the two cap
    // triangles. Only include siblings meeting the same crossing.
    for (const offset of cap) {
        if (vertices(offset).some(p => Math.hypot(p.x - center.x, p.z - center.z) <= .001)) capOffsets.add(offset);
    }
    return walls;
}

// At an oblique crossing the swept body touches the riser before the
// center is a radius from the crossing point. Measure proximity to the
// actual finite face, using the same square end caps as segmentBodyBlocked.
function stepBodyRange(path, step, vertices) {
    const { segmentIndex:index, lowerY, from, to, center } = step;
    const sign = from.y < to.y ? -1 : 1;
    const outwardTravel = { x:step.direction.x * sign, z:step.direction.z * sign };
    const edges = [];
    for (const offset of step.riserOffsets) {
        const [a, b, c] = vertices(offset);
        const end = a.x === b.x && a.z === b.z ? c : b;
        if (end === b && (c.x !== a.x || c.z !== a.z) && (c.x !== b.x || c.z !== b.z)) continue;
        const dx = end.x - a.x, dz = end.z - a.z, length = Math.hypot(dx, dz);
        if (!length) continue;
        const outward = Math.sign(dx * outwardTravel.z - dz * outwardTravel.x);
        if (!outward) continue;
        edges.push(p => {
            const u = ((p.x - a.x) * dx + (p.z - a.z) * dz) / length;
            const v = ((p.z - a.z) * dx - (p.x - a.x) * dz) / length * outward;
            return { v, distance:Math.hypot(v, Math.max(0, -u, u - length)) };
        });
    }
    let limit = index;
    const pad = NAVIGATION_AGENT_RADIUS * Math.SQRT2 + .02;
    // A grazing crossing must still make progress away from the face. Cap
    // that contact to four body widths, even along a very long curb.
    const maxReach = 8 * NAVIGATION_AGENT_RADIUS;
    for (let i = index + sign; i >= 1 && i < path.length; i += sign) {
        const near = path[sign > 0 ? i - 1 : i], far = path[sign > 0 ? i : i - 1];
        if (Math.abs(near.y - lowerY) > .001 || Math.abs(far.y - lowerY) > .001 ||
            Math.hypot(near.x - center.x, near.z - center.z) > maxReach ||
            (far.x - near.x) * outwardTravel.x + (far.z - near.z) * outwardTravel.z < -.001 ||
            !edges.some(project => {
                const a = project(near), b = project(far);
                if (a.v < -.001 || b.v < a.v - .001 || a.distance > pad) return false;
                const t = b.v > pad ? (pad - a.v) / (b.v - a.v) : 1;
                const reach = Math.hypot(near.x + t * (far.x - near.x) - center.x, near.z + t * (far.z - near.z) - center.z);
                return reach <= (b.v > a.v ? maxReach : pad);
            })) break;
        limit = i;
    }
    return [Math.min(index, limit), Math.max(index, limit)];
}

// A step needs adjacent supported landings and an actual capped riser. Height
// alone cannot distinguish a legal stair from a wall or overlapping floors.
function legalStepTransitions(geometry, path) {
    if (!geometry?.positions || !geometry?.indices || !Array.isArray(path)) return [];
    const steps = [];
    for (let index = 1; index < path.length; index += 1) {
        const from = path[index - 1], to = path[index];
        if (!finitePoint(from) || !finitePoint(to)) continue;
        const rise = Math.abs(to.y - from.y);
        const planar = Math.hypot(to.x - from.x, to.z - from.z);
        if (rise <= .001 || rise > MAX_NAVIGATION_CLIMB_Z + 1e-7 || planar > .02) continue;
        let dx = to.x - from.x, dz = to.z - from.z;
        if (planar < 1e-5) {
            const before = path[index - 2], after = path[index + 1];
            if (!before || !after) continue;
            dx = after.x - before.x;
            dz = after.z - before.z;
        }
        const length = Math.hypot(dx, dz);
        if (length < 1e-5) continue;
        dx /= length; dz /= length;
        const center = { x:(from.x + to.x) / 2, z:(from.z + to.z) / 2 };
        const entry = { x:center.x - dx * .05, y:from.y, z:center.z - dz * .05 };
        const exit = { x:center.x + dx * .05, y:to.y, z:center.z + dz * .05 };
        if (!stepSupports(entry, geometry).length || !stepSupports(exit, geometry).length) continue;
        const lowerY = Math.min(from.y, to.y), upperY = Math.max(from.y, to.y);
        const lowerProbe = from.y < to.y ? entry : exit;
        // A cap spanning the lower landing is an overhead floor, not a step.
        if (stepSupports({ ...lowerProbe, y:upperY }, geometry).length) continue;
        const upperProbe = from.y > to.y ? entry : exit;
        const capOffsets = new Set(stepSupports(upperProbe, geometry));
        const lowerEndpoint = from.y < to.y ? from : to;
        const lowerCaps = new Set(stepSupports({ ...lowerEndpoint, y:upperY }, geometry));
        if (insideCapUnion(lowerEndpoint, geometry, lowerCaps)) continue;
        const riserOffsets = new Set();
        const candidates = segmentTriangleCandidates(entry, exit, geometry, NAVIGATION_AGENT_RADIUS);
        for (const offset of candidates.offsets) {
            if (!candidates.index.wallTriangles.has(offset)) continue;
            const ys = [0, 1, 2].map(corner => geometry.positions[geometry.indices[offset + corner] * 3 + 1]);
            if (Math.abs(Math.min(...ys) - lowerY) > .001 || Math.abs(Math.max(...ys) - upperY) > .001) continue;
            const middle = (lowerY + upperY) / 2;
            if (intersectsWallTriangle({ ...entry, y:middle }, { ...exit, y:middle }, geometry, offset, 0)) riserOffsets.add(offset);
        }
        // A single vertical face can be a triangle fan. Follow full-height
        // diagonals through that plane, stopping at vertical seams so an
        // adjacent wall cannot inherit clearance.
        const vertices = offset => [0, 1, 2].map(corner => {
            const vertex = geometry.indices[offset + corner] * 3;
            return { x:geometry.positions[vertex], y:geometry.positions[vertex + 1], z:geometry.positions[vertex + 2] };
        });
        for (const seed of riserOffsets) {
            const seedVertices = vertices(seed), [a, b, c] = seedVertices;
            const ab = { x:b.x - a.x, y:b.y - a.y, z:b.z - a.z }, ac = { x:c.x - a.x, y:c.y - a.y, z:c.z - a.z };
            const normal = { x:ab.y * ac.z - ab.z * ac.y, y:ab.z * ac.x - ab.x * ac.z, z:ab.x * ac.y - ab.y * ac.x };
            const magnitude = Math.hypot(normal.x, normal.y, normal.z);
            for (const offset of candidates.offsets) {
                if (riserOffsets.has(offset) || !candidates.index.wallTriangles.has(offset)) continue;
                const points = vertices(offset);
                if (Math.abs(Math.min(...points.map(p => p.y)) - lowerY) > .001 || Math.abs(Math.max(...points.map(p => p.y)) - upperY) > .001) continue;
                if (points.some(p => Math.abs(normal.x * (p.x - a.x) + normal.y * (p.y - a.y) + normal.z * (p.z - a.z)) > magnitude * .001)) continue;
                const shared = points.filter(p => seedVertices.some(q => distance(p, q) < .001));
                if (shared.length !== 2) continue;
                const [start, end] = shared;
                if (Math.abs(start.y - end.y) >= rise - .001 && Math.hypot(start.x - end.x, start.z - end.z) > .001) {
                    riserOffsets.add(offset);
                }
            }
        }
        if (riserOffsets.size) {
            const side = point => (point.x - center.x) * dx + (point.z - center.z) * dz;
            let firstSegment = index, lastSegment = index;
            // Only this occurrence's contiguous approach/exit can use its step
            // proof. Earlier loops under the cap cannot borrow later stairs.
            for (let before = index - 1; before >= 1; before -= 1) {
                const a = path[before - 1], b = path[before];
                if (Math.abs(a.y - from.y) > .001 || Math.abs(b.y - from.y) > .001 || side(a) > .001 || side(b) > .001 || side(b) < side(a) - .001) break;
                firstSegment = before;
                if (Math.hypot(a.x - center.x, a.z - center.z) > NAVIGATION_AGENT_RADIUS + .02) break;
            }
            for (let after = index + 1; after < path.length; after += 1) {
                const a = path[after - 1], b = path[after];
                if (Math.abs(a.y - to.y) > .001 || Math.abs(b.y - to.y) > .001 || side(a) < -.001 || side(b) < -.001 || side(b) < side(a) - .001) break;
                lastSegment = after;
                if (Math.hypot(b.x - center.x, b.z - center.z) > NAVIGATION_AGENT_RADIUS + .02) break;
            }
            const step = { from, to, center, lowerY, upperY, riserOffsets, capOffsets, firstSegment, lastSegment, segmentIndex:index, direction:{ x:dx, z:dz } };
            step.bodyOffsets = compactTreadWalls(candidates, vertices, step);
            [step.bodyFirst, step.bodyLast] = stepBodyRange(path, step, vertices);
            steps.push(step);
        }
    }
    for (let index = 0; index + 1 < steps.length; index += 1) {
        const step = steps[index], next = steps[index + 1];
        // A narrow recessed strip has two independently proved risers.
        // A player's footprint can touch both while descending into it.
        // Link only matching, opposite sides of the same depression.
        const recessed = step.to.y < step.from.y && next.to.y > next.from.y &&
            Math.abs(step.from.y - next.to.y) <= .001 &&
            Math.hypot(step.center.x - next.center.x, step.center.z - next.center.z) <= NAVIGATION_AGENT_RADIUS;
        if (Math.abs(step.to.y - next.from.y) > .001 ||
            (!recessed && Math.sign(step.to.y - step.from.y) !== Math.sign(next.to.y - next.from.y)) ||
            step.direction.x * next.direction.x + step.direction.z * next.direction.z < .95) continue;
        let contiguous = true;
        for (let pointIndex = step.segmentIndex; pointIndex < next.segmentIndex; pointIndex += 1) {
            const point = path[pointIndex], following = path[pointIndex + 1];
            // The lower lip probes alone cannot rule out a gap shorter than
            // the normal walk sample spacing. Check every triangle interval.
            if (recessed && pointIndex + 1 < next.segmentIndex && !continuousLanding(point,following,geometry,{step:true})) {
                contiguous = false; break;
            }
            if (Math.abs(point.y - step.to.y) > .001 || pointIndex + 1 < next.segmentIndex && Math.abs(following.y - step.to.y) > .001 ||
                (following.x - point.x) * step.direction.x + (following.z - point.z) * step.direction.z < -.001) {
                contiguous = false; break;
            }
        }
        if (contiguous) {
            step.nextIndex = index + 1;
            next.previousIndex = index;
        }
    }
    return steps;
}

function stepClearanceForSegment(from, to, steps, segmentIndex) {
    const riserOffsets = new Set(), capOffsets = new Set(), bodyOffsets = new Set();
    let transition = false;
    const dx = to.x - from.x, dz = to.z - from.z, denominator = dx * dx + dz * dz;
    for (const step of steps) {
        if (segmentIndex >= step.bodyFirst && segmentIndex <= step.bodyLast) {
            for (const offset of step.bodyOffsets) bodyOffsets.add(offset);
        }
        if (segmentIndex < step.firstSegment || segmentIndex > step.lastSegment) continue;
        const parameter = denominator ? Math.max(0, Math.min(1, ((step.center.x - from.x) * dx + (step.center.z - from.z) * dz) / denominator)) : 0;
        const separation = Math.hypot(from.x + dx * parameter - step.center.x, from.z + dz * parameter - step.center.z);
        if (separation > NAVIGATION_AGENT_RADIUS + .02 || Math.min(from.y, to.y) < step.lowerY - .001 || Math.max(from.y, to.y) > step.upperY + .001) continue;
        for (const offset of step.riserOffsets) riserOffsets.add(offset);
        for (const offset of step.capOffsets) capOffsets.add(offset);
        transition ||= segmentIndex === step.segmentIndex;
        for (const link of ['nextIndex', 'previousIndex']) {
            let next = step;
            while (next[link] !== undefined) {
                next = steps[next[link]];
                const t = denominator ? Math.max(0, Math.min(1, ((next.center.x - from.x) * dx + (next.center.z - from.z) * dz) / denominator)) : 0;
                const distanceToNext = Math.hypot(from.x + dx * t - next.center.x, from.z + dz * t - next.center.z);
                const totalRise = Math.max(next.upperY, from.y, to.y) - Math.min(next.lowerY, from.y, to.y);
                if (distanceToNext > NAVIGATION_AGENT_RADIUS + .02 || totalRise > MAX_NAVIGATION_CLIMB_Z + 1e-7) break;
                for (const offset of next.riserOffsets) riserOffsets.add(offset);
                for (const offset of next.capOffsets) capOffsets.add(offset);
            }
        }
    }
    return { riserOffsets, capOffsets, bodyOffsets, transition };
}

function hasStepClearance(point, geometry, capOffsets, transition = false) {
    if (!capOffsets.size) return hasClearance(point, geometry);
    for (const offset of localTriangleOffsets(point, geometry)) {
        if (capOffsets.has(offset) && (transition || !insideCapUnion(point, geometry, capOffsets))) continue;
        const y = triangleSurfaceY(geometry.positions, geometry.indices, offset, point);
        if (y !== null && y > point.y + .001 && y < point.y + NAVIGATION_AGENT_HEIGHT) return false;
    }
    return true;
}

function exposedTakeoff(from, to, geometry) {
    const at = t => ({ x:from.x + (to.x - from.x) * t, y:from.y, z:from.z + (to.z - from.z) * t });
    const upperSurface = point => surfaceYs(point, geometry).find(y => Math.abs(y - from.y) <= SURFACE_TOLERANCE);
    const steps = Math.max(2, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .5));
    let last = 0;
    for (let index = 1; index <= steps; index += 1) {
        const t = index / steps;
        if (Number.isFinite(upperSurface(at(t)))) { last = t; continue; }
        let low = last;
        let high = t;
        for (let iteration = 0; iteration < 18; iteration += 1) {
            const middle = (low + high) / 2;
            if (Number.isFinite(upperSurface(at(middle)))) low = middle;
            else high = middle;
        }
        const point = at(low);
        point.y = upperSurface(point) ?? from.y;
        return point;
    }
    return null;
}

function intersectsWallTriangle(from, to, geometry, offset, height = WALL_CHECK_HEIGHT, includeEndpoints = true) {
    const { positions, indices } = geometry;
    const ia = indices[offset] * 3;
    const ib = indices[offset + 1] * 3;
    const ic = indices[offset + 2] * 3;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const e1x = positions[ib] - positions[ia];
    const e1y = positions[ib + 1] - positions[ia + 1];
    const e1z = positions[ib + 2] - positions[ia + 2];
    const e2x = positions[ic] - positions[ia];
    const e2y = positions[ic + 1] - positions[ia + 1];
    const e2z = positions[ic + 2] - positions[ia + 2];
    const px = dy * e2z - dz * e2y;
    const py = dz * e2x - dx * e2z;
    const pz = dx * e2y - dy * e2x;
    const determinant = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(determinant) < 1e-8) return false;
    const tx = from.x - positions[ia];
    const ty = from.y + height - positions[ia + 1];
    const tz = from.z - positions[ia + 2];
    const u = (tx * px + ty * py + tz * pz) / determinant;
    if (u < -1e-7 || u > 1 + 1e-7) return false;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) / determinant;
    if (v < -1e-7 || u + v > 1 + 1e-7) return false;
    const t = (e2x * qx + e2y * qy + e2z * qz) / determinant;
    return includeEndpoints ? t >= -1e-7 && t <= 1 + 1e-7 : t > 1e-7 && t < 1 - 1e-7;
}

function segmentTriangleCandidates(from, to, geometry, margin = 0) {
    const index = spatialIndex(geometry);
    const offsets = new Set(index.broadTriangles);
    const minX = index.cellCoordinate(Math.min(from.x, to.x) - margin);
    const maxX = index.cellCoordinate(Math.max(from.x, to.x) + margin);
    const minZ = index.cellCoordinate(Math.min(from.z, to.z) - margin);
    const maxZ = index.cellCoordinate(Math.max(from.z, to.z) + margin);
    for (let x = minX; x <= maxX; x += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
            for (const offset of index.cells.get(`${x}:${z}`) || []) offsets.add(offset);
        }
    }
    return { index, offsets };
}

/** Match the established route's eye-height wall check, in either direction. */
function segmentCrossesWall(from, to, geometry, permittedRisers = new Set()) {
    const { index, offsets } = segmentTriangleCandidates(from, to, geometry);
    for (const offset of offsets) {
        if (!permittedRisers.has(offset) && index.wallTriangles.has(offset) && intersectsWallTriangle(from, to, geometry, offset)) return true;
    }
    return false;
}

function dropCrossesSurface(from, to, geometry) {
    const { offsets } = segmentTriangleCandidates(from, to, geometry);
    return [...offsets].some(offset => intersectsWallTriangle(from, to, geometry, offset, 0, false));
}

function clippedTriangleIntersectsBox(vertices, minimum, maximum) {
    let polygon = vertices;
    for (let axis = 0; axis < 3; axis += 1) {
        for (const [bound, sign] of [[minimum[axis], 1], [maximum[axis], -1]]) {
            const output = [];
            for (let index = 0; index < polygon.length; index += 1) {
                const previous = polygon[(index + polygon.length - 1) % polygon.length];
                const current = polygon[index];
                const previousDistance = (previous[axis] - bound) * sign;
                const currentDistance = (current[axis] - bound) * sign;
                if ((previousDistance >= 0) !== (currentDistance >= 0)) {
                    const t = previousDistance / (previousDistance - currentDistance);
                    output.push(previous.map((value, coordinate) => value + (current[coordinate] - value) * t));
                }
                if (currentDistance >= 0) output.push(current);
            }
            polygon = output;
            if (!polygon.length) return false;
        }
    }
    return polygon.length > 0;
}

/** Continuous upright body sweep; thin barriers cannot hide between samples. */
function segmentBodyBlocked(from, to, geometry, clearance = null, radius = NAVIGATION_AGENT_RADIUS) {
    const { index, offsets } = segmentTriangleCandidates(from, to, geometry, radius * Math.SQRT2);
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const directionX = length > .0001 ? (to.x - from.x) / length : 1;
    const directionZ = length > .0001 ? (to.z - from.z) / length : 0;
    const sections = length > .0001 ? [
        { minimumU:0, maximumU:length, start:from, end:to, slope:(to.y - from.y) / length, floorY:from.y },
        { minimumU:-radius, maximumU:0, start:from, end:from, slope:0, floorY:from.y },
        { minimumU:length, maximumU:length + radius, start:to, end:to, slope:0, floorY:to.y }
    ] : [{ minimumU:-radius, maximumU:radius, start:from, end:from, slope:0, floorY:from.y }];
    for (const offset of offsets) {
        if (clearance?.riserOffsets.has(offset) || clearance?.bodyOffsets.has(offset) || clearance?.transition && clearance.capOffsets.has(offset)) continue;
        // Cull stacked floors and nearby cells before constructing the sweep.
        const {positions, indices} = geometry;
        const a = indices[offset] * 3, b = indices[offset + 1] * 3, c = indices[offset + 2] * 3;
        const pad = radius * Math.SQRT2;
        if (Math.max(positions[a+1],positions[b+1],positions[c+1]) < Math.min(from.y,to.y) + .001 ||
            Math.min(positions[a+1],positions[b+1],positions[c+1]) > Math.max(from.y,to.y) + NAVIGATION_AGENT_HEIGHT - .001 ||
            Math.max(positions[a],positions[b],positions[c]) < Math.min(from.x,to.x) - pad ||
            Math.min(positions[a],positions[b],positions[c]) > Math.max(from.x,to.x) + pad ||
            Math.max(positions[a+2],positions[b+2],positions[c+2]) < Math.min(from.z,to.z) - pad ||
            Math.min(positions[a+2],positions[b+2],positions[c+2]) > Math.max(from.z,to.z) + pad) continue;
        const points = [0, 1, 2].map(corner => {
            const vertex = geometry.indices[offset + corner] * 3;
            return { x:geometry.positions[vertex], y:geometry.positions[vertex + 1], z:geometry.positions[vertex + 2] };
        });
        for (const section of sections) {
            const walkable = index.walkableTriangles.has(offset);
            if (walkable) {
                // A climbable surface beside the feet is not a lateral wall.
                // Its overhead intersection still blocks the continuous
                // center body sweep; solid walls/ceilings use the full radius.
                if (section !== sections[0] || length <= .0001) continue;
                const startY = triangleSurfaceY(geometry.positions, geometry.indices, offset, section.start, false);
                const endY = triangleSurfaceY(geometry.positions, geometry.indices, offset, section.end, false);
                // A walkable supporting ramp is not a body obstacle. Its
                // upward face is still checked whenever it lies overhead.
                if (Math.abs(startY - section.start.y) <= .001 &&
                    Math.abs(endY - section.end.y) <= .001) continue;
            }
            const transformed = points.map(point => {
                const dx = point.x - from.x;
                const dz = point.z - from.z;
                const u = dx * directionX + dz * directionZ;
                const v = -dx * directionZ + dz * directionX;
                return [u, v, point.y - section.floorY - section.slope * u];
            });
            const capApproach = clearance?.capOffsets.has(offset);
            if (clippedTriangleIntersectsBox(transformed,
                [section.minimumU + (capApproach ? .00001 : 0), walkable ? 0 : -radius, .001],
                [section.maximumU - (capApproach ? .00001 : 0), walkable ? 0 : radius, NAVIGATION_AGENT_HEIGHT - .001])) return true;
        }
    }
    return false;
}

function surfaceEdgeParameters(from, to, geometry) {
    const { index, offsets } = segmentTriangleCandidates(from, to, geometry);
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const values = [];
    for (const offset of offsets) {
        if (!index.walkableTriangles.has(offset)) continue;
        for (let corner = 0; corner < 3; corner += 1) {
            const a = geometry.indices[offset + corner] * 3;
            const b = geometry.indices[offset + (corner + 1) % 3] * 3;
            const ax = geometry.positions[a] - from.x;
            const az = geometry.positions[a + 2] - from.z;
            const ex = geometry.positions[b] - geometry.positions[a];
            const ez = geometry.positions[b + 2] - geometry.positions[a + 2];
            const determinant = dx * ez - dz * ex;
            if (Math.abs(determinant) < 1e-8) continue;
            const t = (ax * ez - az * ex) / determinant;
            const u = (ax * dz - az * dx) / determinant;
            if (t > 1e-7 && t < 1 - 1e-7 && u >= -1e-7 && u <= 1 + 1e-7) values.push(t);
        }
    }
    return values;
}

function supported(point, geometry) {
    return surfaceYs(point, geometry).some(y => Math.abs(y - point.y) <= SURFACE_TOLERANCE);
}

function continuousLanding(from, to, geometry, {step=false} = {}) {
    const cuts = [0,...surfaceEdgeParameters(from,to,geometry),1].sort((a,b)=>a-b);
    // Step sweeps already account for the adjoining upper caps. Raw headroom
    // samples at their shared edges can mistake the lip itself for a ceiling.
    const onGround = p => surfaceYs(p,geometry,true,1e-7).some(y=>Math.abs(y-from.y)<=.001) &&
        (step || hasClearance(p,geometry));
    if (!onGround(from) || !onGround(to)) return false;
    for (let j = 1; j < cuts.length; j++) {
        const t = (cuts[j-1] + cuts[j]) / 2;
        if (!onGround({x:from.x+(to.x-from.x)*t,y:from.y,z:from.z+(to.z-from.z)*t})) return false;
    }
    return true;
}

// Some logged destinations are closer to a wall than the player's radius.
// Retain that exact marker. Only stop the ribbon short if it stays on the
// same continuous landing, within reach, with no intervening obstruction.
// The caller must still validate the entire proposed walk at full radius.
export function approachOnLanding(geometry, path) {
    const goal = path.at(-1);
    if (!goal || !segmentBodyBlocked(goal, goal, geometry)) return null;
    for (let i = path.length - 2; i >= 0; i--) {
        const previous = path[i];
        if (Math.abs(previous.y - goal.y) > .001) return null;
        const span = distance(previous, goal);
        if (span < .001) continue;
        const along = fraction => ({
            x:goal.x + (previous.x - goal.x) * fraction, y:goal.y,
            z:goal.z + (previous.z - goal.z) * fraction
        });
        const limit = Math.min(1, 4 / span);
        const end = along(limit);
        if (segmentCrossesWall(end, goal, geometry) || segmentBodyBlocked(end, goal, geometry, null, 0)) return null;
        const entry = limit < 1 ? previous : path[i-1];
        if (entry && !segmentBodyBlocked(entry,end,geometry)) {
            if (!continuousLanding(goal,end,geometry)) return null;
            return limit === 1 ? path.slice(0,i+1) : [...path.slice(0,i+1), end];
        }
        if (limit < 1) break;
    }
    return null;
}

/** Densify Detour's funnel result and restore the collision-surface height. */
export function projectRouteToGeometry(request, path) {
    const geometry = request?.geometry;
    if (!geometry?.positions || !geometry?.indices || !Array.isArray(path) || !path.length) return [];
    const projected = [];
    for (let segmentIndex = 1; segmentIndex < path.length; segmentIndex += 1) {
        const from = path[segmentIndex - 1];
        const to = path[segmentIndex];
        if (!finitePoint(from) || !finitePoint(to)) return [];
        if (segmentIndex === 1) {
            const startSurfaces = surfaceYs(from, geometry);
            const startY = startSurfaces.sort((a, b) => Math.abs(a - from.y) - Math.abs(b - from.y))[0];
            projected.push({ ...from, y:Number.isFinite(startY) ? startY : from.y });
        }
        if (matchingDrop(from, to, geometry.offMeshConnections || [])) {
            const takeoff = exposedTakeoff(projected.at(-1), to, geometry);
            if (takeoff && distance(projected.at(-1), takeoff) > .01) projected.push(takeoff);
            projected.push({ ...to });
            continue;
        }
        const planarLength = Math.hypot(to.x - from.x, to.z - from.z);
        const samples = Math.max(1, Math.ceil(planarLength / SAMPLE_SPACING));
        const parameters = [...surfaceEdgeParameters(from, to, geometry)];
        const boundaryPoints = new Map();
        const pointAt = t => ({ x:from.x + (to.x - from.x) * t, y:from.y + (to.y - from.y) * t, z:from.z + (to.z - from.z) * t });
        const nearest = point => surfaceYs(point, geometry, true, 1e-7)
            .sort((a, b) => Math.abs(a - point.y) - Math.abs(b - point.y))[0];
        // A funnel corner can land exactly on a step. Neither segment then
        // has an interior edge cut. Keep both heights at that same corner
        // only when the two landings meet there and bracket the turn.
        const previous = path[segmentIndex - 2];
        if (previous && planarLength > .005 && !matchingDrop(previous, from, geometry.offMeshConnections || [])) {
            const levels = surfaceYs(from, geometry, true, 1e-7);
            const incoming = Math.hypot(previous.x - from.x, previous.z - from.z);
            if (levels.length > 1 && incoming > .005) {
                const t = .005 / incoming;
                const before = { x:from.x + (previous.x - from.x) * t, y:from.y, z:from.z + (previous.z - from.z) * t };
                const after = pointAt(.005 / planarLength);
                const atCorner = y => levels.find(level => Math.abs(level - y) <= .001);
                const beforeY = atCorner(nearest(before)), afterY = atCorner(nearest(after));
                const rise = Math.abs(afterY - beforeY);
                if (rise > .005 && rise <= MAX_NAVIGATION_CLIMB_Z) {
                    // Preserve the exact XZ and both contact heights. The
                    // ordinary step proof must still certify the crossing.
                    projected.at(-1).y = beforeY;
                    projected.push({ ...from, y:afterY });
                }
            }
        }
        for (const t of [...parameters]) {
            const probe = Math.min(.0001, .001 / Math.max(.001, planarLength), t / 2, (1 - t) / 2);
            const before = pointAt(t - probe);
            const after = pointAt(t + probe);
            const beforeY = nearest(before);
            const afterY = nearest(after);
            const continuousRise = Math.hypot(after.x - before.x, after.z - before.z) * Math.sqrt(3);
            if (Number.isFinite(beforeY) && Number.isFinite(afterY) && Math.abs(afterY - beforeY) > continuousRise + .001) {
                // Preserve both sides of a real discontinuity. A single edge
                // height can turn a supported riser into a diagonal through
                // its upper floor; the validator must see the actual step.
                boundaryPoints.set(t - probe, { ...before, y:beforeY });
                boundaryPoints.set(t + probe, { ...after, y:afterY });
                parameters.push(t - probe, t + probe);
            }
        }
        for (let sampleIndex = 1; sampleIndex <= samples; sampleIndex += 1) parameters.push(sampleIndex / samples);
        parameters.sort((a, b) => a - b);
        for (let parameterIndex = 0; parameterIndex < parameters.length; parameterIndex += 1) {
            const t = parameters[parameterIndex];
            if (parameterIndex && t - parameters[parameterIndex - 1] < 1e-7) continue;
            const boundaryPoint = boundaryPoints.get(t);
            const point = boundaryPoint ? { ...boundaryPoint } : pointAt(t);
            if (boundaryPoint) {
                projected.push(point);
                continue;
            }
            const surfaces = surfaceYs(point, geometry);
            surfaces.sort((a, b) => Math.abs(a - point.y) - Math.abs(b - point.y));
            if (Number.isFinite(surfaces[0])) point.y = surfaces[0];
            projected.push(point);
        }
    }
    return projected;
}

/** First-party post-query guard; no candidate path is eligible without it. */
export function validateRouteGeometry(request, path, blockedSegments) {
    return validateRouteWithSteps(request, path, legalStepTransitions(request?.geometry, path), 0, blockedSegments);
}

function validateRouteWithSteps(request, path, steps, segmentIndexOffset = 0, blockedSegments) {
    const violations = [];
    const geometry = request?.geometry;
    if (!geometry?.positions || !geometry?.indices || !Array.isArray(path) || path.length < 2) {
        return { valid:false, violations:['route or geometry is incomplete'] };
    }
    for (let segmentIndex = 1; segmentIndex < path.length; segmentIndex += 1) {
        const from = path[segmentIndex - 1];
        const to = path[segmentIndex];
        if (!finitePoint(from) || !finitePoint(to)) {
            violations.push(`segment ${segmentIndex}: non-finite coordinate`);
            continue;
        }
        const deltaY = to.y - from.y;
        if (deltaY > MAX_NAVIGATION_CLIMB_Z + 1e-7) {
            violations.push(`segment ${segmentIndex}: exceeds upward climb limit`);
            continue;
        }
        const isDrop = deltaY < -MAX_NAVIGATION_CLIMB_Z - 1e-7 && matchingDrop(from, to, geometry.offMeshConnections || []);
        if (deltaY < -MAX_NAVIGATION_CLIMB_Z - 1e-7 && !isDrop) {
            violations.push(`segment ${segmentIndex}: undeclared drop`);
            continue;
        }
        const clearance = stepClearanceForSegment(from, to, steps, segmentIndex + segmentIndexOffset);
        if (segmentCrossesWall(from, to, geometry, clearance.riserOffsets)) {
            violations.push(`segment ${segmentIndex}: crosses solid wall`);
            continue;
        }
        if (segmentBodyBlocked(from, to, geometry, clearance)) {
            blockedSegments?.push(segmentIndex);
            violations.push(`segment ${segmentIndex}: insufficient body clearance`);
            continue;
        }
        if (isDrop) {
            if (!supported(from, geometry) || !supported(to, geometry) || !hasClearance(from, geometry) || !hasClearance(to, geometry) ||
                !canUseDropSurface(from.y, to.y, surfaceYs(to, geometry))) {
                violations.push(`segment ${segmentIndex}: drop is unsupported or not exposed`);
                continue;
            }
            if (dropCrossesSurface(from, to, geometry)) {
                violations.push(`segment ${segmentIndex}: drop crosses solid geometry`);
                continue;
            }
            // A declared connection is not proof of an exposed takeoff. A
            // diagonal descent starting inside a platform can otherwise pass
            // through that platform before reaching the exposed landing.
            const samples = Math.max(2, Math.ceil(distance(from, to) / SAMPLE_SPACING));
            for (let sampleIndex = 1; sampleIndex < samples; sampleIndex += 1) {
                const t = sampleIndex / samples;
                const point = {
                    x:from.x + (to.x - from.x) * t,
                    y:from.y + deltaY * t,
                    z:from.z + (to.z - from.z) * t
                };
                if (surfaceYs(point, geometry).some(y => y > point.y + SURFACE_TOLERANCE && y <= from.y + MAX_NAVIGATION_CLIMB_Z)) {
                    violations.push(`segment ${segmentIndex}: drop intersects an intervening walkable floor`);
                    break;
                }
                if (!hasClearance(point, geometry)) {
                    violations.push(`segment ${segmentIndex}: insufficient headroom`);
                    break;
                }
            }
            continue;
        }
        if (clearance.transition) {
            if (!supported(from, geometry) || !supported(to, geometry) ||
                !hasStepClearance(from, geometry, clearance.capOffsets, true) || !hasStepClearance(to, geometry, clearance.capOffsets, true)) {
                violations.push(`segment ${segmentIndex}: unsupported step or insufficient headroom`);
            }
            continue;
        }
        const length = distance(from, to);
        const samples = Math.max(1, Math.ceil(length / SAMPLE_SPACING));
        for (let sampleIndex = 0; sampleIndex <= samples; sampleIndex += 1) {
            const t = sampleIndex / samples;
            const point = {
                x:from.x + (to.x - from.x) * t,
                y:from.y + deltaY * t,
                z:from.z + (to.z - from.z) * t
            };
            if (!supported(point, geometry)) {
                violations.push(`segment ${segmentIndex}: leaves walkable surface`);
                break;
            }
            if (!hasStepClearance(point, geometry, clearance.capOffsets)) {
                violations.push(`segment ${segmentIndex}: insufficient headroom`);
                break;
            }
        }
    }
    return { valid:violations.length === 0, violations };
}

/** Cooperatively validate established lines on the renderer's shared geometry. */
export async function validateRouteGeometryAsync(request, path, options = {}) {
    if (!Array.isArray(path) || path.length < 2) return validateRouteGeometry(request, path);
    const violations = [];
    const shouldCancel = options.shouldCancel || (() => false);
    if (shouldCancel()) return { valid:false, violations:['validation cancelled'] };
    const steps = legalStepTransitions(request?.geometry, path);
    const yieldControl = options.yieldControl || (() => new Promise(resolve => setTimeout(resolve, 0)));
    let lastYield = performance.now();
    for (let index = 1; index < path.length; index += 1) {
        if (shouldCancel()) return { valid:false, violations:['validation cancelled'] };
        const result = validateRouteWithSteps(request, [path[index - 1], path[index]], steps, index - 1);
        violations.push(...result.violations);
        if (performance.now() - lastYield >= 6) {
            await yieldControl();
            lastYield = performance.now();
        }
    }
    return { valid:violations.length === 0, violations };
}
