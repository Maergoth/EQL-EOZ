# Navmesh dependency and UX evaluation

Status: the desktop preview tries a bounded mesh search before the line search in dense areas.

Reviewed 2026-12-20

Candidate: [`recast-navigation` 0.43.1](https://github.com/isaac-mason/recast-navigation-js)

## Decision

### Desktop route refresh

Paths approximate movement in game using local collision geometry. A request
tries a new query against the last verified corridor for the same zone and
target, then tests an unobstructed direct walk. A worker searches nearby
walkable surfaces and widens the search once for a disconnected corridor.
On long, level routes with few triangles the validated map-line search runs
first. The initial response has a 1.2 second budget. A separate 4.5 second
deadline covers the background search, including a worker still in progress
and any certified drop retry. Changing targets cancels pending work. When
movement stops during a search the ready event checks the latest location
against the original start.

The worker requires a complete corridor. Every visible line passes a fresh
collision and clearance check against the original triangles. A wall can put
the exact logged point inside the actor's clearance radius. The visible line
may start or end up to four units away only on the same continuously supported
landing with an unobstructed connection. The marker and waypoint retain the
requested coordinates. The initial top-down framing leaves manual zoom alone
during refreshes. A marker alone means no verified walk is available.

The worker retains a single successful corridor. Long routes can use larger
search cells within the existing allocation limit. The final check still uses
the original triangles and agent dimensions. On a synthetic 700 × 700 floor,
`node tests/route-refresh.mjs` measured about 230 ms for initial generation
and validation and 0.5 ms median for 15 subsequent starts. That floor exceeded
the old fixed grid budget. These timings exclude file loading, rendering and
game log latency. In-game performance varies by zone and machine.

### Historical integration decision from October 2026

The pinned `recast-navigation` 0.43.1 worker passed the shared geometry corpus and now runs as a guarded candidate against decoded viewer collision geometry. The established collision-validated pathfinder still produces the first visible route when its result passes the independent pre-draw guard. Recast may install or atomically replace the rendered ribbon after full-goal, collision-surface, body-clearance, and directed-elevation validation. Do not make it first choice or add a player-facing engine toggle until the proprietary-zone and responsiveness gates pass.

The initial rendered local-asset matrix covered 28 requests with 14 valid paths/14 markers. The [destination-only audit](ROUTE_REJECTION_AUDIT.md) repeats those outcomes and adds eight independently verified ramp/drop probes: 20 valid paths/16 markers across 36 requests, zero displayed violations, and exact endpoints. Two clear descents recover through certified retries; their reverse ascents remain markers. These observations do not prove every legal route is found or promote Recast to first choice.

Why it is the preferred prototype:

- It is a maintained WebAssembly port of upstream [Recast Navigation](https://github.com/recastnavigation/recastnavigation), with high-level generation and Detour query APIs.
- It ships as ECMAScript modules for browsers and Node, accepts flat right-handed counter-clockwise triangle input, and documents both solo and tiled generation.
- Its maintained example demonstrates navmesh generation in a Web Worker and transfer through exported navmesh bytes, matching Eye of Zomm's non-blocking requirement.
- The wrapper is MIT licensed; upstream Recast/Detour is Zlib licensed. Both are compatible with Eye of Zomm's MIT distribution when notices are retained.
- Version 0.43.1's published umbrella/core/generator/WASM packages total approximately 2.35 MB unpacked according to npm registry metadata. The WASM package is the majority at approximately 1.99 MB.

## Risks and required proof

| Risk | Consequence | Required mitigation before production |
|---|---|---|
| The API remains pre-1.0 | Minor releases may break integration | Pin the exact version and update only through corpus-tested dependency review |
| The package supplies an example, not a ready-made worker | Main-thread use could stall map interaction | Bundle a dedicated module worker; generation and queries must never execute in the renderer |
| Eye of Zomm currently ships browser modules without a bundler | Bare npm imports will not resolve reliably from the packaged viewer | Add a deterministic build step that emits one local worker bundle and verify it is included in ASAR |
| Directed drops need off-mesh connections | A bidirectional link could display an impossible climb | Generate downward-only links and retain post-query +6 ascent/collision validation |
| Navmesh generation can fail on unusual decoded geometry | A route could vanish or block the user | Keep the current engine ready as fallback and never clear a usable route before a validated replacement exists |
| Not all upstream functionality is exposed by the wrapper | A required low-level operation may be unavailable | Prove generation, queries, serialization, off-mesh links, and cleanup in the synthetic corpus before integration |
| New supply-chain surface | A compromised dependency would enter a desktop release | Pin lockfile integrity, run `npm audit`, record notices, inspect transitive packages, and build only through CI |

Directly compiling upstream Recast/Detour with Emscripten remains the control-heavy fallback if the wrapper cannot support directed links or stable worker packaging. It is not preferred for the first prototype because Eye of Zomm would own the bindings and build toolchain.

## Route-engine boundary

The integrated candidate lives behind `app/recast-route-client.js`. `app/collision-geometry.js` cooperatively flattens the viewer's transformed `zoneGroup` collision meshes in the existing right-handed Y-up basis, skips props/pass-through/degenerate triangles, and crops a bounded corridor around the established route. The full zone buffer remains local; only ephemeral route-local typed buffers transfer to the generated module worker.

The first route that needs collision validation starts the shared full-zone
export. Later routes reuse the buffers while that zone is open, and releasing
the viewer or switching zones discards them with the scene.

`app/established-route-guard.js` wraps `app.findNavigationPath` before its callers can draw a line. It awaits the same zone-scoped collision export, crops cooperatively, and independently validates the established planner's result. Missing geometry, failed validation, cancellation, or a changed zone returns no line; the destination can remain an honest marker. This closes shortcuts in the established planner as well as guarding Recast candidates.

The client applies a 12-second per-query timeout, uses latest-request-wins worker termination, and restarts after worker-level failure. Zone, destination, clear, and reroute changes invalidate orchestration serials before any response can display. `app/recast-route-engine.js` rejects partial/truncated polygon corridors, requires the final goal polygon, funnels using closest polygon points, and validates connectors to the exact trusted endpoints. `app/route-validation.js` retains the incoming/outgoing heights of triangle edges and independently rejects paths that leave the supplied surface, exceed the +6 policy, or reverse an exposed drop.

The controller, candidate generator, and validator share the actor dimensions in `app/navigation-policy.js`. Recast's generation settings use voxel counts, so EQ units must be converted explicitly:

| Constraint | EQ units | Generator setting at 0.25-unit cells |
|---|---:|---:|
| Height | 6 | `walkableHeight: 24` |
| Radius | 2.25 | `walkableRadius: 9` |
| Maximum upward climb | 6 | `walkableClimb: 24` |

Independent validation requires upward walkable support and uses continuous, conservative swept-body triangle clipping. Solid walls and nonwalkable ceilings receive lateral/end clearance; upward walkable faces receive a continuous center-body obstruction check while side contact remains eligible for climbing. Thin overhead faces cannot hide between support samples. Declared drops require supported endpoints, an exposed takeoff and landing, no overlapping reachable upper floor, and no intersection with intervening solid geometry. Projection may advance a declared drop to its supported edge without expanding the connection radius. Rejection preserves the valid established route or an honest destination marker.

Supported stairs need adjacent landings and actual capped risers, with each
transition no greater than +6. Contiguous monotone flights permit body overlap
only within the shared radius and bounded aggregate height. Permission belongs
to that route occurrence; unrelated loops, uncapped side walls, floating caps,
and overhangs—including internal triangle seams—cannot borrow it.

Without a valid established line, `app/drop-certification.js` can prove a
local exposed descent before creating its exact takeoff-to-landing link.
The ordinary worker query runs first. After unreachable/validation-failed
results, at most one certified retry is allowed; successful detours stay
unchanged. Proof is bounded to 64 horizontal units/60 descent units and shares
request/zone cancellation. Radius attachment includes a 0.75-unit voxel-edge
margin beyond the 2.25-unit actor radius; final exact-endpoint/body validation
still applies. Engine faults and allocation limits do not trigger retries.

The crop retains complete triangles for collision validation but supplies the intended corridor X/Z rectangle and selected geometry's Y range as Recast generation bounds. A large floor triangle therefore cannot expand rasterization to its distant vertices. The 250,000-triangle payload cap remains, and a separate 4,000,000-cell raster budget rejects oversized allocation before generation; neither limit is raised to force a route.

The shared corpus emits:

- `Float32Array positions` in viewer `(x, y-up, z)` coordinates;
- `Uint32Array indices` with upward-facing winding;
- start and goal points in the same basis;
- directed off-mesh drop connections;
- agent constraints including the +6 EQ-Z climb limit, six-unit height, and 2.25-unit radius.

The synthetic corpus now uses six-unit corridors and landings, with flat ramp landings and clearance beyond endpoint centers. Its former two-unit passages were narrower than the actual 4.5-unit actor diameter. All eight original category expectations remain; explicit two-unit passages now reject, and an eight-unit corridor remains valid.

The spatial boundary is explicit and singular: logged and wiki values arrive in displayed `(Y, X, Z)` order, normalize to world `(X, Y, Z)`, then convert to viewer/Recast `(-Y, Z, X)`. Client `.txt` map points use `(-world X, -world Y, world Z)` and therefore convert to the same viewer anchor as world/WLD geometry. No route engine should parse displayed or client-map coordinates or perform its own second transform.

The worker response includes engine/version, status, path points, generation/query duration, validation count, and a machine-readable fallback reason. Before display, both established and candidate paths pass the independent validator. Diagnostics schema v2 retains only the aggregate engine/version, counts, timings, status, validation count, and reason; it deliberately drops path points, targets, coordinates, worker error detail, and local paths. `viewer.spatial.established` records the pre-draw status, reason, and violation count alongside the collision/candidate aggregates. A failed candidate is evidence for diagnostics, never permission to display an invalid segment.

## 0.8.0 integration state

- `exportViewerCollisionGeometry` applies each collision mesh's `matrixWorld`, reverses winding under negative determinants, produces finite `Float32Array` positions and `Uint32Array` indices, and yields cooperatively during large zones.
- Viewer preparation, shared-material batching, and individual merge fallback preserve inherited pass-through collision flags before either planner consumes the scene.
- `cropCollisionGeometryForRoute` bounds work around the established route, caps the payload at 250,000 triangles, and derives downward-only links from exposed drops already accepted by that route.
- The established route is calculated, independently validated, and shown before candidate work is scheduled; a rejected result retains its destination marker. Recast success removes only render-order 910–912 route meshes, preserves the destination beam/target/camera/presentation, and installs the new line and existing cue logic atomically.
- Missing geometry, empty/oversized crops, generation/query failure, partial goals, validator rejection, timeout, cancellation, and stale responses cannot remove the established line.
- The asset-free integration test runs exported/cropped viewer-format triangles through Recast and independent validation; winding, prop exclusion, crop selection, mirrored transforms, cancellation, and one-way drops have focused contracts.
- Windows ASAR verification requires the collision exporter, worker client, viewer orchestration, owner-state message, and bundled Recast worker to ship together.

The 0.8.1 guards and rendered local-asset matrix extend this integration evidence without changing the established-first policy. In-game route following and the remaining responsiveness/coverage gates still govern any first-choice promotion. See the exact matrix and failure taxonomy in [the handoff](HANDOFF.md#exact-next-work) and [Windows checklist](WINDOWS_MANUAL_TEST.md#5b-guarded-spatial-candidate-and-fallback).

## Player-facing UX contract

The route engine is implementation detail. Smooth behavior matters more than exposing its sophistication.

| Internal state | Player experience |
|---|---|
| Zone geometry is still preparing | Map, markers, view controls, and `/loc` continue working. The existing route engine starts planning; its line waits for independent collision validation. |
| Candidate route is calculating | Keep the last valid golden path visible and label the state “Updating path…”; never blank the map or force a view change. |
| Candidate route is better and valid | Replace the line atomically, retain the destination, and continue the same calm turn/distance cue. |
| Candidate generation/query fails | Continue with the existing valid route. Only mention compatibility routing when it materially affects the result; put technical detail in redacted diagnostics. |
| Neither engine finds a valid route | Keep the destination marker and say why a line is unavailable, with Clear and Wiki actions preserved. |
| `/loc` arrives during work | The newest position wins. Stale worker results are discarded by request/zone/destination identity. |

Normal use gets no engine selector, navmesh settings, Recast terminology, blocking spinner, or success toast. First/Top/Map and full/minimal choices remain untouched. Distance is quantized for glanceability while the underlying value remains exact for route logic and diagnostics.

## Prototype acceptance

1. Both reference and candidate adapters consume the same generated triangle fixtures.
2. Candidate generation and query execute in a module worker with transferable buffers.
3. At least 95% of corpus expectations match and zero displayed segments violate collision or directed elevation.
4. Slow or failed candidate work leaves the existing path and input responsiveness intact.
5. The packaged Windows build contains only pinned local worker/WASM assets and required MIT/Zlib notices.
6. Real-client tests confirm stacked floors, ramps, doors, and drops without adding engine-specific controls to the UI.

Items 1–5 pass through 0.8.0: 8/8 shared outcomes, zero accepted validation violations, a deterministic worker artifact, decoded-viewer export-to-Recast coverage, and retained MIT/Zlib notices. The 0.8.1 work retains both 8/8 corpora and adds focused regressions for established-route rejection, stale validation, pass-through batching, thin walls/ceilings, actor width, exposed drops, intermediate floors, ramp height breakpoints, and bounded raster allocation. Item 6—real-client correctness and responsiveness across the complete matrix—remains the promotion gate. `npm audit --audit-level=high` is enforced locally and in GitHub CI/build/release, and `npm ls --all` confirms the pinned dependency tree.

## Sources reviewed

- [`recast-navigation-js` README](https://github.com/isaac-mason/recast-navigation-js): browser/Node ESM support, geometry format, generation/query APIs, worker approach, and MIT license.
- [`recast-navigation-js` worker example](https://github.com/isaac-mason/recast-navigation-js/blob/main/examples/three-vite-worker-example/src/navmesh-worker.ts): worker initialization, generation, serialization, transfer, and cleanup.
- [`recast-navigation` changelog](https://github.com/isaac-mason/recast-navigation-js/blob/main/packages/recast-navigation/CHANGELOG.md): current 0.43.1 package line and ongoing changes.
- [Upstream Recast Navigation](https://github.com/recastnavigation/recastnavigation): rasterization model, Detour modules, industry use, and Zlib license.
