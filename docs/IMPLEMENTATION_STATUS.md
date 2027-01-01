# Eye of Zomm implementation status

1.1.19 adds local and account lists, catalog quest and equipment tracking, a dedicated overlay and on-demand public character reads. Existing notes stay editable on the wiki. The quest index covers item-linked quests in the catalog.

1.1.18 scores damage in Primary and Secondary, plus Range for Ranger builds. The shared scorer checks both sides of the swap and the worn item's best-in-slot eligibility.

1.1.17 weights each stat by the strongest three priorities (75%, 15%, 10%). Flat mana averages the top two. The bundled table also includes the caster adjustments from Stat weights revision 224965.

1.1.16 compares both hands using the skill caps and damage bonus model on Skill Dual Wield. An item with effects gets one 5% allowance on its positive score.

1.1.15 compares +0 equipment against the local catalog and blends the selected classes equally. It validates each shared [Stat weights](https://eqlwiki.com/Stat_weights) revision as a whole and retains the last valid weights or bundled estimates offline. The review queue keeps Dismiss on the right. Only zones with a documented raid section prompt for an unmarked visit.

1.1.14 preserves both floor heights at a step corner and checks body clearance along the crossed face. The shared route validator recognizes closed platforms and triangulated curbs. Walls and unsupported gaps still block a route.

1.1.13 includes direct wiki downloads, encrypted offline catalogs and app updates independent of wiki login. Saved drafts wait for an in-flight local catalog read before making a review snapshot. The existing live proof and change checks still apply.

1.1.12 carries the 1.1.11 download changes and coalesces duplicate map startup requests until the first load settles. An explicit retry is still available afterward.

1.1.11 adds direct signed-in dataset downloads, public signed-out checks, encrypted SQLite catalog storage and a separate signed installer index. The source tree and compatibility feed stay public. See [download operations](../server/DOWNLOADS.md).

1.1.10 ships the slot restrictions from the 1.1.9 source tag. The open Amplification picker refreshes its filtered results when the local catalog loads or changes.

In 1.1.9, the shared engine filters weapon amplifications by slot as well as class. The Character picker checks the slot being worn before accepting a replacement donor.

In 1.1.8, the desktop client signs live wiki API calls with the confirmed wiki username, profile key, server-observed address and app name. Cookie-free checks carry a short-lived link to the most recent login sync. Public dataset updates remain independent.

In 1.1.7, donor rows use the shared engine’s resulting class list in suggestions and search. The saved character filters the list without changing which classes the resulting weapon allows.

1.1.6 uses the matched character’s class combination for amplification rankings. If there is no match, the comparison uses the active browser classes. With no classes configured it considers all eligible shared classes.

1.1.5 adds automatic profile signatures on live wiki reads and URL-encoded requests.
Signing stays in the main process. Offline features and the Settings UI are unchanged.

In `v1.1.4`, the weapon comparison automatically selects the highest estimated +11 damage increase for the chosen class. The local catalog provides the candidates. Equipped and imported characters remain independent of these previews.

In `v1.1.3`, Items compares +11 weapons using the local catalog and the shared revision 6 engine. Imported weapon previews use the donor recorded in physical slot 11. An unresolved donor keeps a warning and unamplified estimates. Captured numbers remain authoritative.

In `v1.1.2`, NPC cards, map loot and Intel use the bundled spell-level reference. They combine scoped item drops, explicit public scroll lists and matching observations. The disclosure uses the verified minimum and maximum across classes. Unverified levels stay blank.

In `v1.1.1`, a dedicated worker reuses a verified corridor and searches
for detours around corners. A slower search can finish after the initial
response deadline. The optional tour covers eleven feature choices in
thirteen two-page sections. Loot counts use exact wiki titles before
falling back to an unambiguous alternate spelling.

In `v1.1.0`, Overview opens a nearby NPC and its drops. Items compares
against the matching character and server. An explicit route request copies
a known waypoint and also draws the path when 3D is enabled. Parse lets
players sort the overview and inspect
individual combatants. [Planning coverage](PLAYER_PLANNING.md) lists the
current limits, including unverified Amplified Haste.

In `v1.0.28`, wiki rules revision 5 drives catalog previews and base recovery.
The catalog carries `amplifyNegatives` per item. Only a +11 preview or
a filled Amplification slot on a +11 inventory import sets `amplified`.

In `v1.0.27`, players can choose an instance for live source and population
checks. The matching proof applies only to that choice. Routine log events
with no draft changes defer saving their cursor until the next draft save.
Automatic reports use one visit per batch. Unclassified visits remain on
disk until a Normal, Raid or Unsure choice. Explicit raid entries bypass
the question. The existing wiki observation format is unchanged.

In `v1.0.26`, Drops groups verified Sebilis names under Old Sebilis.
New observations retain the reported visit label and base robe spelling.
When a live log read fails partway through, the reader restores the
line sequence so repeat deliveries use the same observation IDs.

In `v1.0.25`, the drop uploader sends one batch per minute while eligible
observations are pending. Wiki upload limits and longer retry delays
can slow delivery. Wiki page edits run independently.

In `v1.0.24`, the session parser counts base and ranked drops together per
source and zone. Recent drops preserves the original names. New observations
use the base name and include the rank when the upload schema allows it.
The [validation report](../VALIDATION.md) covers the combined count.

The `v1.0.23` desktop server retries once on an OS-assigned loopback port
when the preferred bind returns `EACCES` or `EADDRINUSE`. The main renderer
loads the saved profile preferences before opening the player's last view.
The [validation report](../VALIDATION.md) covers the denied bind, migration
and restarts across ports.

In `v1.0.22`, passive discovery checks use the installed catalog and retained
public evidence. An explicit review shares validated title reads across
candidates, observes a per-client request allowance and honors wiki backoff.
The [validation report](../VALIDATION.md) records the synthetic comparison
with the previous release.

The `v1.0.21` candidate closes observed loot, combat, cast and consider grammar
gaps and adds source-pinned historical pet exclusions to wiki evidence. Native
publication and observation checks preserve verified NPC exceptions, manual
review and unchanged frozen batches. Read
[the log audit](LOG_PARSING_AUDIT.md) and [pet-name contract](GENERATED_PET_NAMES.md)
for the measured coverage and remaining identity limits. Local source/native
fixtures passed; release-head platform/package/publication checks remain pending.

The Kunark cutoff independently controls new profile defaults and new page
publication. Existing article eras and private capture provenance remain intact;
old Classic creation plans require a new Preview. See
[contribution eras](CONTRIBUTION_ERAS.md).

Previous `v1.0.20` requires manual review for explicit raid loot and
instance-specific wiki sections. Contribute can open the captured draft to
choose its placement. Verify the version-owned captures alongside native and
release checks.

The `v1.0.19` release resumed saved discovery replay from a separate persisted checkpoint, processed bounded pages with cooperative yields, and kept one native contribution save in flight while staging the latest snapshot. Reuse cached wiki lookup indexes in contribution rendering. Record bounded private timings and outcomes for replay, application updates and dataset refresh phases, without game contents, URLs or private paths. See [the developer contract](../DEVELOPMENT.md) and [release-image provenance](RELEASE_HISTORY.md). Synthetic backlog/restart and logging checks are separate from installed-profile reproduction and final platform/package/publication receipts.

The older implementation and acceptance notes below retain historical context. They do not identify outstanding work or replace current source inspection.

Previous `v1.0.8`: offer an optional Character picture in Share review, independently of Screen Reading. Keep selected pixels private until explicit Share; use reviewed canonical wiki File names, preserve existing images and reconcile interrupted uploads/page edits across restart. The wiki template supplies the left Add an image placeholder for existing sheets. See [Character screenshots](CHARACTER_SCREENSHOTS.md). Source, native, package and public-release receipts must identify the final commit.

Previous `v1.0.7`: choose two or three Character classes with checkboxes and automatically recognize the Default Stats tab or Default Modern stat panel. Preserve unfinished class choices and reviewed stat edits; unread or conflicting OCR values stay unknown for review. Existing private inventories and equipment-only sharing retain their contracts. See [the Character walkthrough](CHARACTER_WALKTHROUGH.md). Final source, native, package and publication receipts must identify the released commit.

Previous `v1.0.5`: retire untouched historical trade captions when exact sequential catalog names cover at least half their words and a separate trade cue proves surrounding prose. Preserve real encoded item links, exact full titles, edited/OCR/loot/source-backed drafts and all raw evidence. Full archives keep false captions quiet; failed saves preserve the prior queue. See [chat item boundaries](CHAT_ITEM_BOUNDARIES.md).

Previous `v1.0.4`: Character requests inventory and achievement exports together and loads both with one Import files action. Categories, explicit completion, objectives and progress counters stay saved per character; the wiki inspect adds a collapsible achievements section below gear/stats. Combined imports are atomic and do not poll in the background. See [the achievement guide](CHARACTER_ACHIEVEMENTS.md) for ownership, limits and wiki activation.

Previous `v1.0.3` hotfix: keep Exaltations to their names and direct effects, including typed Focus effects and literal Worn labels. Exact local dataset refresh updates saved socket effects without changing private numeric data, tiers or recorded character totals; new wiki exports omit child stats and unrelated item fields.

Previous `v1.0.2` hotfix: accept Personal-Depot inventory export locations and preserve their storage provenance, quantities and physical copies across reimport and restart. Depot contents remain unequipped, and recorded character totals keep their existing source.

Previous `v1.0.1` hotfix: procedural chat identities, reversible untouched-caption cleanup, stable Discovery rows during proof renewal, and canonical outgoing wiki item formatting. The existing fresh-proof and protected-draft boundaries remain in force.

1.0.0 current baseline integrates native eye branding, corrected explicit weapon stats and decimal weight, Crawl, per-combatant parsing/AA/retained Live, structured log-backed contributions and prompt minimap delivery. See [RELEASE_1_0_PLAN.md](RELEASE_1_0_PLAN.md) for final source, platform, dataset and publication receipts.

0.9.15 baseline: automatic discovery admission requires fresh anonymous live-wiki proof after the cached-data gate. Pending, unsupported, failed and inconclusive checks remain internal. Explicit user-created reviews and actual partial submission receipts are preserved. Zone creation, permanent ignores, readable log anchoring, same-visit /con suggestions and visible 3D markers/top-view pan are included; final release gates are recorded in [RELEASE_0915_PLAN.md](RELEASE_0915_PLAN.md).

0.9.14 adds native contribution History receipts with account filtering and
bounded private storage inside a unified Contribute section. Shared account
controls, embedded tabs, a compact reader and one latest-result summary preserve
discovery edits and keep complete receipts in History. It also adds explicit
owner-labelled pet exclusion and global
Common/Unique placement from the trusted cached wiki dataset without live count
queries. Shared item rules revision 2 floors large positive primary stats and
expands Void qualifiers to AC, pools and regeneration, and uses that same engine
for reverse recovery; older recovery reviews invalidate.
Negative-penalty rounding remains unchanged. Missing-wiki cards use a dedicated
lower-right native window with no Timers dependency or automatic capture;
cache-first/public existence checks protect item admission. See
[the release record](RELEASE_0914_PLAN.md) for integration and
publication gates; synthetic fixtures do not certify installed profiles or
production wiki edits.

Items has a persisted Any override before Auto without changing profile classes.
Complete documented sets cover their authored loot members within the selected
instance. Rich item previews share a 350 ms pointer delay; keyboard access stays
immediate. Intel avoids row geometry and replacement for unrelated heartbeats
and distance-only updates. See the release record for the synthetic/native
evidence and the remaining physical acceptance limits.

0.9.13 corrects the canonical category to Tier 0 Verification Needed. The
category-only hotfix preserves the existing contribution and formula flows.

0.9.12 bundles the wiki-owned calculation engine and one release-time formula
snapshot for both platforms, with no runtime formula checks. Item-tier previews
agree with the wiki while recorded totals remain unchanged. New item pages
with unverified ranked or recovered bases join Tier 0 verification needed.

0.9.11 adds gentle automatic reading while Contribute is open, fresh matching
item proposals and frame-bound screenshot/icon assistance. Tier-decorated plain
chat mentions work when the client strips link codes. Manual edits, Character
ownership and reviewed wiki publication remain protected. See
[the follow-up and release record](CHAT_CAPTURE_FOLLOWUP_PLAN.md).

0.9.10 integrates reliable drag detachment, shared wiki Itembox cards, map
trajectory/opacity, screenshot-first tiered item review and persistent
chat-item/monster contribution completion. The related sharing, kill-evidence
and simplified-form changes are tracked as explicit integration gates in
[RELEASE_0910_PLAN.md](RELEASE_0910_PLAN.md). Exact-head CI, public packages and
physical acceptance remain separate receipts; earlier sections are historical.

0.9.9 candidate implements deduplicated canonical match cards, decorated-item presence, filtered/ranked gap browsing, compact existing-page update reviews and reciprocal source/zone patches. Character uses numeric tiers, in-place badges and cancellable 350ms hover. See [the release plan](RELEASE_099_PLAN.md) for actual acceptance and publication status; earlier sections are historical.

## 0.9.8 candidate implementation

Character pure modules, rich card serialization, socket-only Exaltation aliases,
typed contribution reconciliation, guarded spawn prompting, reviewed existing-
page/spell/screenshot plans, local Icon Finder and the atomic hourly observation
outbox are implemented. Focused pure and actual Chromium component checks pass
with synthetic data. Recorded current Character totals remain independent of
gear/tier previews. Root owns the final main/preload/native/platform/package
gates, installed-profile cleanup and wiki schema/templates/API_Documentation
activation. See [the active plan](RELEASE_098_PLAN.md); passing source fixtures
does not establish those live receipts. Published baseline: 0.9.7.

## Current 0.9.7 inventory-export contract

Keep all gear equipped. Enter metadata, generate a fresh `/outputfile inventory`
and auto-import the matching file, then **Open Inventory → Scroll down → Click
off buffs** for a reviewed fully equipped stat reading. Optional screen reading
uses 1 FPS. Totals come only from confirmed current stats, never item/catalog,
augment or old baseline addition. Character item OCR is retired; Contribute owns
item examine evidence. Missing wiki items/augments leave public slots/sockets
empty until reviewed contribution, wiki sync and re-export. See
[the active plan](INVENTORY_EXPORT_CHARACTER_PLAN.md). Final new native/platform/
package acceptance remains pending; prior receipts certify only their releases.

### Earlier released context

0.9.6 adds a compact total-only character inspect, clickable indexed augment
sockets, filtered empty-slot Add item with a tier slider and explicit screenshot
paste, and reviewed interactive wiki sheets. Power Source and Character
fractional progress controls are removed without discarding saved cards or
observations. See [CHARACTER_SHEETS_PLAN.md](CHARACTER_SHEETS_PLAN.md) for the
cross-repository schema, ownership, actual checks and wiki activation boundary.
The wiki component and two database templates must be installed before app
sharing is enabled; source/PR preparation alone is not live deployment.


0.9.5 adds visible selected-item tier/progress controls with labeled catalog previews,
private Character storage independent of the loopback port, automatic cross-session
item reuse, explicit extra copies, two manual Any slots, strict compatible-slot
placement and drag highlights. Removed-item suppression is scoped to a capture
pass; fresh later passes and Rescan removed items recover valid reads. See
[the current persistence plan](CHARACTER_INVENTORY_PERSISTENCE.md) for the
archive audit, acceptance and limits.

The 0.9.4 Character inventory follow-up adds a compact 23-slot icon board,
identity and live estimates, known-only placement and explicit unmatched-item
review. [The current plan](CHARACTER_INVENTORY_REVIEW.md) records source ownership,
legacy recovery, native fixtures and release gates.


The 0.8.9 desktop follow-up adds installed system fonts, a one-time upgrade
cache repair, green item-level values, a complete Live Map loot pane, browsable
release screenshots, a five-second Windows restart countdown and an opt-in swing
estimate. See [frontend cache](design/FRONTEND_CACHE.md),
[release history](RELEASE_HISTORY.md) and [validation](../VALIDATION.md).

Last updated: 2026-10-24

Code baseline: 0.9.10 candidate, extending published 0.9.9; active work tracked in [RELEASE_0910_PLAN.md](RELEASE_0910_PLAN.md)

This is the compact execution index for the [road to v1](UX_VISION.md#16-road-to-v1). For setup and architecture, use the [contributor handoff](HANDOFF.md). “Implemented” means the code and automated contract exist; proprietary map behavior still requires the linked Windows/game-client test.

| Vision area | Status | Evidence | Next condition |
|---|---|---|---|
| Optional capture and wiki contributions | Implemented; Windows/Linux X11 source/native baseline passed | Local OCR/journal, log-first candidates, current Help blueprints, hardened wiki login, reviewed multi-page changes and persisted partial retry; [execution plan](CAPTURE_CONTRIBUTIONS.md) | Final changed-head CI/package checks; real game skins, production CAPTCHA/2FA and native Wayland remain manual |
| Character snapshots | 0.9.7 inventory/current-stat baseline published; 0.9.8 rich cards and User-page follow-up implemented | Known-only fresh export, recorded totals, Exaltation alias/prefill/five fallback sockets, equipped-hover tier, rich proc cards and guarded User-page sharing; [plan](RELEASE_098_PLAN.md) | Complete changed-head source/native/platform/package and wiki-template activation; do not infer live-game accuracy from fixtures |
| Minimal drop observations | 0.9.8 candidate implemented; focused storage/host checks passed | Independent atomic outbox, fresh known/unknown kill/loot intake, account-bound hourly batches, strict receipts/backoff and Settings opt-out; [contract](CONTRIBUTION_EVIDENCE_PLAN.md) | Verify integrated shutdown/account gates, actual wiki schema/API activation and package closure; no drop-rate or zero-drop claims |
| Font preferences | Implemented; native Windows/Linux CI passed | Shared main/overlay family and bounded base size, retained panel multipliers, process persistence/reset, canvas labels and compact Trigger sizing; [evidence](../VALIDATION.md) | Retain physical DPI/compositor acceptance |
| Linux desktop | Implemented; Ubuntu 22.04/X11 package/runtime CI passed | Same source/version, AppImage/deb, actual packaged binary/log/panels smoke, selected-folder paths and verified package handoff | Native Wayland, other desktops and complete installed upgrades remain manual acceptance |
| 0.6 usable loop | Implemented | Folder/log/zone/`/loc` readiness, persistent mode/destination, relevant item defaults, live tier details, non-modal recovery; `npm test` | Retain all [Windows/manual gates](WINDOWS_MANUAL_TEST.md) |
| 0.7 replacement map | Implemented; local rendering checked | Explicit coordinate adapters, exact/serialized loads, accurate logged HUD, hidden framing, intel-first defaults, optional map/routing, persistent cancel, WLD texture alignment; 27 view/scale captures | Complete live-client sections 1–5 and OS-wide DPI checks on a current build |
| 0.8 live route guidance | Implemented in 0.7.1; real-client gate required | Pure projection/remaining-distance/turn/facing/off-route tests; cue HUD in First/Top/Map; route summary updates from `/loc` | Verify cue direction and readability while moving in all three modes |
| 0.8 redacted diagnostics | Schema v2 implemented; actual export inspected | Allow-list retains aggregate collision/established/candidate status, counts, timings, and reasons; regressions and actual renderer export exclude private fields | Retain redaction when adding diagnostic fields |
| 0.8 route corpus contract | Implemented; decoded local geometry checked | Both corpora pass 8/8; expanded 36-case rendered matrix has 20 valid paths/16 markers and exact endpoints; supported stair and certified drop regressions | Extend complex stair/door/alternate-itinerary coverage without weakening validation |
| 0.8 Recast/Detour worker | Guarded real-zone candidate integrated; promotion gated | Pinned 0.43.1 + deterministic module bundle; cooperative decoded-viewer collision export; bounded route crop; transferable buffers; established-first atomic replacement; latest-request-wins cancellation; independent validation; package and notice checks | Pass the full proprietary-zone and responsiveness matrix before making Recast first choice |
| 0.9 decision intelligence beta | Planned | User stories and data rules in vision 16.4 | Begin only after the 0.8 95% corpus/collision/non-blocking exit gate |
| 1.0 trusted release | Planned | Quality gate in vision 16.5 | Signing, upgrade path, support/compatibility docs, clean Windows matrix, no S1/S2 defects |
| Application updater | Implemented; 0.8.6 adds silent upgrade/relaunch after the explicit restart action | GitHub beta discovery; verified bounded NSIS staging; trusted main-window IPC; launch-failure recovery; Electron IPC/UI smoke; prior official installer preserved profile and shortcut targets | Complete a later approved in-app silent upgrade; current publication leaves the owner's local installation unchanged |
| Native modular overlays | Implemented in 0.8.3 PR; physical game/OS acceptance pending | Parse/Map/Intel/Triggers are separate windows; PNUT five tabs, own Taken, one session, bounded complete aggregates, saved layouts, lock/passthrough and recovery; actual Electron smoke; [source map](PNUT_UX_PLAN.md) | Physical passthrough, focus, scaling and monitor/sleep matrix; no duplicate 3D decoder or native docking claimed |
| Native map and Intel | Implemented with synthetic IPC evidence and production dataset | Client line-map canvas, shared routes, Normal Zone/Raid Zone identity, lazy all-drop Show More, named consider/kill focus/expand/flash/blip without activation; Through era is cumulative; map modes only on main Map page | Live source/location acceptance |
| PNUT-style timers and swing | Implemented with synthetic log evidence | Main list/editor with literal/regex PNUT captures, preview, cooldown/overlap, warning/end colors and sound/speech, notifications; persisted deadlines/replay guards and observed swing; [rules](TIMERS.md) | Live EQL grammar and timing comparison; timestamps limit precision to one second |
| Missing wiki suggestions | Implemented; explicit clipboard capture acceptance pending | Complete-catalog membership guard, shared inline main/native Triggers notices, 15 visible seconds with hover/focus pause, Screenshot source choices/clipboard and persistent Ignore; no popup/upload | Fresh complete catalog, physical capture/source selection and local clipboard check |
| Main window and map controls | Implemented in 0.8.4; physical monitor acceptance pending | Native main frame; saved placement/maximized state; tray/start preferences; responsive map footer; embedded minimap zoom; native Z slider with unknown-Z markers; Raid Zone first; [continuation index](WINDOW_MAP_POLISH.md) | Physical monitor removal/DPI and live game interaction |
| Native map modes and Intel workspace | Implemented in 0.8.5; CI and physical acceptance tracked separately | Collapsing Reset/Follow/zoom/view header; exact label hit targets; lazy overlay Top/First viewer; camera-only mob preview; pinned shared tier/class controls; [source map](OVERLAY_MAP_WORKSPACE.md) | GitHub Windows gates, physical pointer-lock/focus and live archive acceptance |

## Current highest-priority task

Complete the authorized 0.9.10 integration/release checklist in
[RELEASE_0910_PLAN.md](RELEASE_0910_PLAN.md), then verify the unified Windows/Linux
publication against the final reviewed head. Keep separate wiki deployments and
private-profile cleanup separately attributed and recorded. Screen reading is
opt-in; choosing Contribute authorizes the request's inline capture flow while
Character ownership remains protected. Existing combat/map/trigger functionality
uses logs. Preserve map acceptance and explicit wiki review boundaries.

Review the [0.8.1 integration audit](INTEGRATION_AUDIT.md) and
[rendered map validation](MAP_VALIDATION.md). The local-archive pass now covers
five zones, 36 route probes, 27 view/scale captures, and actual Electron worker
execution. Twenty routes validate and sixteen remain destination-only. The
[rejection audit](ROUTE_REJECTION_AUDIT.md) distinguishes original uncertified
probes from recovered valid ramps/drops; keep
the guarded engine policy and conservative clearance checks.

Next verify known-walkable ramp/drop/door coverage and live movement/heading,
OS-wide DPI changes, and installer behavior. The reviewed raid/catalog producer
includes raid variants and complete public presence indexes. The current
[dataset manifest](https://raw.githubusercontent.com/Maergoth/EQL-EOZ/dataset/manifest.json)
is independent of application publication; 0.8.7 additionally requires the
reviewed NPC known-loot reconciliation and reported Hate drops. Capture only
aggregate schema-v2 diagnostics. Both established and candidate paths must
validate before display; do not introduce a renderer-thread collision graph
or expose an engine selector.

Acceptance for the completed topology slice:

- synthetic redistributable topology fixtures cover outdoor, narrow indoor, stacked floors, a legal ramp, a blocked door/wall, an exposed drop, and an illegal ascent over +6 EQ Z;
- each case declares path/no-path plus any required directional asymmetry;
- test output reports pass rate and segment-policy violations;
- the harness runs from `npm test` without proprietary game files;
- all eight expectations pass and documentation names the next exact task.

Acceptance for the completed geometry/evaluation slice:

- corpus fixtures provide triangle/collision input without proprietary assets;
- typed positions/indices use one documented right-handed Y-up basis and upward winding;
- exposed drops produce directed off-mesh links while closed doors remain disconnected;
- dependency provenance, licenses, package footprint, worker requirement, fallback behavior, and smooth UX states are documented.

Acceptance for the completed worker slice:

- reference and candidate adapters consume the same start, goal, and triangle buffers;
- Recast generation and queries execute outside the renderer thread through a deterministic local bundle;
- the candidate reaches at least 95% expected outcomes with zero displayed segment-policy violations;
- pinned dependency audit/notices and packaged-worker checks pass;
- candidate work never blanks a valid path, blocks interaction, changes view mode, or exposes engine jargon.

Acceptance for the completed integration slice:

- the viewer exports one finite typed collision buffer in its existing right-handed Y-up basis;
- zone changes cancel/restart candidate work and stale zone/location/destination results are ignored;
- the established golden path is validated before its first draw and remains visible until a validated candidate replacement is ready;
- candidate projection/validation happens before any path reaches First/Top/Map or the cue HUD;
- real-zone diagnostics report only redacted zone/archive identity, timings, outcome, and fallback reason;
- Windows checks prove no camera, floor, zoom, destination, main/native-window, or input-responsiveness regression.

The first five items now have automated implementation evidence: `app/collision-geometry.js` exports/crops finite typed data in the viewer basis; zone/destination/request serials terminate stale worker work; the established route is never cleared for candidate preparation; the Recast result is projected and validated before atomic display; and diagnostics schema v2 contains only explicit aggregate fields. The final Windows item, plus actual route quality on proprietary geometry, remains open.

Acceptance for promotion to first-choice Recast routing:

- Mistmoore and one outdoor S3D zone show correct texture assignment/tiling in First and Top;
- outdoor open ground, narrow indoor, stacked-floor stairs, legal ramp, closed wall/door, downward drop, and reverse ascent all match the manual expectations;
- candidate export/query does not visibly stall rendering or input at 100%, 125%, or 150% Windows scaling;
- target changes, Cancel, route refresh, and zone changes never allow a stale result to replace current guidance;
- every candidate failure retains the established valid line or honest destination marker and has a redacted machine-readable category;
- no displayed segment violates collision support or the +6 upward/directed-drop policy.

## Known evidence gaps

- GitHub cannot contain or exercise a player's proprietary zone archives or logs.
- Automated geometry contracts do not establish visual texture fidelity, rare-label alignment at every camera angle, or route usefulness in a live dungeon.
- The Recast candidate now consumes the same decoded collision geometry shown by the viewer, but no repository fixture can establish that every proprietary archive exposes the intended collision/material semantics or that candidate quality is better in a live dungeon.
- A signed Windows release still depends on trusted Authenticode credentials being configured.

## 0.7.5–0.7.7 coordinate incident note

The earlier transform treated canonical world X/Y, wiki display order, in-game Map labels, and client-map file axes as interchangeable, then incorrectly encoded the client map as `(-world Y,-world X)`. Real map data disproves that assumption: Mistmoore `/loc -330,120,-178.13` corresponds to the map's Succor point `(-120,330,-180)`, so the map file is `(-world X,-world Y,Z)` with no swap. The bad transform placed the marker at rotated point `(330,-120)`. `app/coordinate-system.js` now owns each conversion; real Mistmoore/Befallen anchors and the side-by-side Mistmoore Map capture `X -222.75, Y 125.50, Z -154.10` require map/world paths to meet at one Three.js point. Player-facing viewer readouts use the Map window's labels, not canonical axes.

The screenshot that prompted 0.7.7 still showed the pre-0.7.6 strings (`X … Y … Z …` and `Synced to map location X…`), even though the downloaded 0.7.6 installer's ASAR was independently confirmed to contain the corrected `/loc` HUD and transform. The running build was therefore stale or from another installation. Version is now always visible, and Windows builds inspect the packaged ASAR before upload so source/package drift fails the workflow.

Legends `/who` rows now provide a second zone-detection path. The parser accepts the current character's `ZONE: Display Name 1595 (shortname)` row, strips the instance ID, and lets the app resolve the stable short name to the canonical catalog/viewer zone. Other players and duplicate rows cannot cause a zone reload.
