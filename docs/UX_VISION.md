# Eye of Zomm — Product and UX Vision

In 1.1.19 the to-do list groups private planning in one place. One action tracks a quest or an upgrade. The overlay appears only on request. Public wiki characters open separately for review before a player saves anything.

In 1.1.18 the comparison explains the score for the selected slot. The same item can contribute weapon rating in a hand and only passive stats and effects in an ear. Range counts weapon damage only for builds with Ranger.

In 1.1.17 the Blend column shows the combined score for each stat regardless of class order. How scoring works explains the 75/90/100 rule and the separate mana calculation.

In 1.1.16 the combined hand rating and effects appear in the existing score breakdown. In 1.1.15 players can compare gear from Items or Character. Show the replacement, gain and source together. Expand a suggestion to explain the tradeoffs. Grey covers ±5% of the worn score. Orange takes priority within 5% of the best slot score, so players can choose among close alternatives.

In 1.1.14 Find path handles corners and diagonal steps on the way from the South Qeynos dock. If a destination has no safe approach, keep the marker visible.

In 1.1.13 a player can start a draft preview as soon as it appears. A pending local catalog read completes before the preview starts. Switching drafts or editing the form cancels the old request.

In 1.1.12 opening Live Map starts a single zone request. A failed load still allows a deliberate retry. With the 1.1.11 download changes existing players can keep using the app without a new key or sign-in. Updates and wiki shows which feed is in use and whether the saved catalog will survive a restart.

In 1.1.10, players can start typing in the Amplification picker as soon as Character opens. The search updates when the catalog is ready.

In 1.1.9, gold labels under donors show the slots left on a weapon when a swap limits where it can be equipped. Donors with no weapon slot in common stay out of the results.

In 1.1.8, live checks use the existing wiki login. Contribute gives signed-out players one place to connect and explains the private activity report. Offline browsing stays available.

In 1.1.7, donor rows show the classes left on the weapon when a swap narrows eligibility.

In 1.1.6, a player sets classes in Character details once. The weapon comparison displays the active combination alongside donor search.

In 1.1.5, live lookups stay available without a wiki login, key entry or setup prompt.

In `v1.1.4`, opening the comparison answers which amplification offers the most damage for this class. The own row stays visible, and choosing a donor reveals losses as well as gains. An equal damage result leaves own selected.

In `v1.1.3`, a single weapon comparison keeps the empty slot and own amplification visible while the player tests donors. Changes to damage and the shared classes sit beside each choice.

In `v1.1.2`, long scroll lists start closed so ordinary equipment stays visible. The level range is the control for opening the list. Each spell keeps its own link and learning levels.

In `v1.1.1`, players can browse before choosing a folder and skip any
part of the tour. A feature choice takes effect on Next Page. After
the first route appears, movement updates guidance without resetting
the player's zoom or copying the command again.

In `v1.1.0`, a player can pick a nearby NPC from Overview, compare a
drop with worn gear and start a route from its source. Copy a waypoint on
an explicit route request and keep the clipboard untouched during automatic
updates. When 3D is enabled, draw the path too. In Parse, let players
inspect a combatant in place even when the rankings change.
See the [planning guide](PLAYER_PLANNING.md) and [player checklist](PLAYER_UX_TODO.md)
for coverage and verification.

In `v1.0.28`, players can compare a plain +11 item with one that has an
Amplification Exaltation. Show the checkbox at +11 and keep the item's
penalty behavior tied to the catalog entry.

In `v1.0.27`, players can see which monster and zone a suggestion concerns
and choose the correct instance for a live check. Known kills should leave
the queue steady while the player reviews a draft.
One nonmodal question covers a whole unmarked zone visit, with a timestamp
to distinguish later trips. Ignoring it leaves the reports saved locally.

In `v1.0.26`, players can find Sebilis drops together under Old Sebilis
even if the log used the longer zone name. A report keeps Solo or Group
when logged. Players can still distinguish Mana Robe from Manna Robe.

In `v1.0.25`, players can see new observations appear as pending while they
play. Settings explains that up to 100 observations go out once a minute
while signed in, so a large backlog may take several minutes to clear.

In `v1.0.24`, a player can see exactly which tier they looted and how often
the same monster dropped any tier of that item in the current zone. Both
figures come from the player's session log.

In `v1.0.23`, a player can reopen Eye of Zomm with their custom triggers,
filters and last view even when Windows assigns the app a different local
port. If the app cannot read the saved settings, the player can retry or
choose temporary settings for that session.

In `v1.0.22`, players can collect possible discoveries from their game log and
browse them using the installed dataset. Contribute identifies observations
that still need a live check and lets the player request it. A busy wiki should
delay a review while preserving the evidence the player gathered.

In `v1.0.21`, ordinary log following records more complete loot and combat while
keeping wiki evidence reviewable. Real item names must not disappear as money;
player deaths and generated pet names must not create automatic monster facts.
Unknown identities and old suspect batches remain visible for review without
changing their original evidence. The existing explicit raid-placement flow
remains in place. See [the log audit](LOG_PARSING_AUDIT.md).

New pages use Kunark Era and show that choice before Preview. Contributors
correct known older content on the wiki after publication. Private historical
evidence, existing article eras and saved browsing filters retain their meaning;
see [contribution eras](CONTRIBUTION_ERAS.md).

In `v1.0.20`, Contribute opens a captured drop for manual review when the wiki
page separates loot by instance. The source label stays unconfirmed until the
contributor chooses a placement.

The `v1.0.19` release resumed saved discovery replay from a separate persisted checkpoint, processed bounded pages with cooperative yields, and kept one native contribution save in flight while staging the latest snapshot. Reuse cached wiki lookup indexes in contribution rendering. Record bounded private timings and outcomes for replay, application updates and dataset refresh phases, without game contents, URLs or private paths. See [the developer contract](../DEVELOPMENT.md) and [release-image provenance](RELEASE_HISTORY.md). Synthetic backlog/restart and logging checks are separate from installed-profile reproduction and final platform/package/publication receipts.

The older implementation and acceptance notes below retain historical context. They do not identify outstanding work or replace current source inspection.

Previous `v1.0.8`: offer an optional Character picture in Share review, independently of Screen Reading. Keep selected pixels private until explicit Share; use reviewed canonical wiki File names, preserve existing images and reconcile interrupted uploads/page edits across restart. The wiki template supplies the left Add an image placeholder for existing sheets. See [Character screenshots](CHARACTER_SCREENSHOTS.md). Source, native, package and public-release receipts must identify the final commit.

Previous `v1.0.7`: choose two or three Character classes with checkboxes and automatically recognize the Default Stats tab or Default Modern stat panel. Preserve unfinished class choices and reviewed stat edits; unread or conflicting OCR values stay unknown for review. Existing private inventories and equipment-only sharing retain their contracts. See [the Character walkthrough](CHARACTER_WALKTHROUGH.md). Final source, native, package and publication receipts must identify the released commit.

Previous `v1.0.5`: retire untouched historical trade captions when exact sequential catalog names cover at least half their words and a separate trade cue proves surrounding prose. Preserve real encoded item links, exact full titles, edited/OCR/loot/source-backed drafts and all raw evidence. Full archives keep false captions quiet; failed saves preserve the prior queue. See [chat item boundaries](CHAT_ITEM_BOUNDARIES.md).

Previous `v1.0.4`: Character requests inventory and achievement exports together and loads both with one Import files action. Categories, explicit completion, objectives and progress counters stay saved per character; the wiki inspect adds a collapsible achievements section below gear/stats. Combined imports are atomic and do not poll in the background. See [the achievement guide](CHARACTER_ACHIEVEMENTS.md) for ownership, limits and wiki activation.

Previous `v1.0.3` hotfix: keep Exaltations to their names and direct effects, including typed Focus effects and literal Worn labels. Exact local dataset refresh updates saved socket effects without changing private numeric data, tiers or recorded character totals; new wiki exports omit child stats and unrelated item fields.

Previous `v1.0.2` hotfix: accept Personal-Depot inventory export locations and preserve their storage provenance, quantities and physical copies across reimport and restart. Depot contents remain unequipped, and recorded character totals keep their existing source.

Previous `v1.0.1` hotfix: procedural chat identities, reversible untouched-caption cleanup, stable Discovery rows during proof renewal, and canonical outgoing wiki item formatting. The existing fresh-proof and protected-draft boundaries remain in force.

1.0.0 keeps map movement prompt, shares Crawl progress across Map and Intel, compares logged combatants and preserves the last Live encounter. Contributions use one numeric form and an explicit native Screen Reading permission, with fresh live-wiki proof before publication. See [the release record](RELEASE_1_0_PLAN.md).

0.9.15 keeps automatic discoveries invisible until the public live wiki confirms a missing page or exact gap. Cached data gates traffic; uncertainty never becomes a task. Device ignores and Restore live in Contribution History. Zone creation uses the shared normal/raid blueprint, log anchoring preserves readable names, and the top 3D map pans on left drag.

0.9.14 adds **Contribute → History** for signed-in account receipts, clear
partial/unconfirmed outcomes and saved-page links without retry controls.
Explicit owner-labelled pets cannot become new monster contributions. Common
versus Unique Loot uses distinct monsters across the cached wiki dataset, with
six as the Common threshold and complete provenance required for smaller Unique
counts. See [the release record](RELEASE_0914_PLAN.md).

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

0.9.10 makes gently dragged overlays detach immediately and dock only on
release, uses shared wiki-style item cards throughout, and makes contributions
Preview → Publish with clear destinations and saved-page links. Accepted chat
item and monster prompts wait for fresh matching examine or next-/loc evidence,
then show green completion. Character totals remain the reviewed recorded
sheet; item-tier previews never change them. See
[the integration/release plan](RELEASE_0910_PLAN.md).

0.9.9 makes discovery review task-specific: Page Type > New Page/Update Page, plain gap tags and filters, matching before fields, focused additions for existing articles and preserved item/monster/zone formatting. Character hover waits350ms, tier badges agree immediately and Exaltations have compact names. Recorded character totals remain authoritative.

## 0.9.8 candidate

Keep the recorded-only Character flow below. Add an equipped-hover tier slider,
rich shared item cards, imported Exaltations with five fallback sockets and
reviewed User-page sharing. Contribute leads with identity/task review, supports
scoped existing-page work, one guarded unknown-kill `/loc` prompt, screenshot
selection and local Icon Finder matching. A separate opt-out hourly observation
outbox retains minimal kill/loot evidence without publishing article edits or
calculating drop rates. See [the execution plan](RELEASE_098_PLAN.md) for focused
acceptance and separate app/wiki activation receipts. Published 0.9.7 remains the
baseline until those release gates complete.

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

0.9.6 uses a single equipment total panel, maximum resources, indexed augment
pickers and empty-slot Add item with wiki search, a tier slider and explicit
screenshot paste. Interactive own-talk sharing replaces the matching Character
(Server) sheet and preserves other characters/discussion. See
[CHARACTER_SHEETS_PLAN.md](CHARACTER_SHEETS_PLAN.md) for current acceptance and
wiki template/renderer activation. Existing persistence, known-item placement,
manual capture ownership and private evidence boundaries continue unchanged.


0.9.5 adds visible selected-item tier/progress controls with labeled catalog previews,
private Character storage independent of the loopback port, automatic cross-session
item reuse, explicit extra copies, two manual Any slots, strict compatible-slot
placement and drag highlights. Removed-item suppression is scoped to a capture
pass; fresh later passes and Rescan removed items recover valid reads. See
[the current persistence plan](CHARACTER_INVENTORY_PERSISTENCE.md) for the
archive audit, acceptance and limits.

The 0.9.4 Character inventory follows [the current execution plan](CHARACTER_INVENTORY_REVIEW.md):
compact equipment icons, identity and live stat estimates, loose physical items,
bounded catalog name recovery and explicit review before unknown gear can equip.


The 0.8.9 desktop follow-up adds installed system fonts, a one-time upgrade
cache repair, green item-level values, a complete Live Map loot pane, browsable
release screenshots, a five-second Windows restart countdown and an opt-in swing
estimate. See [frontend cache](design/FRONTEND_CACHE.md),
[release history](RELEASE_HISTORY.md) and [validation](../VALIDATION.md).

Status: working product direction and road-to-v1 release contract
Baseline: 0.9.8 candidate, extending published 0.9.7
Last updated: 2026-10-24

Execution links: [implementation status](IMPLEMENTATION_STATUS.md) · [contributor handoff](HANDOFF.md) · [validation](../VALIDATION.md) · [Windows/game-client checklist](WINDOWS_MANUAL_TEST.md)

The 0.8.8 [font/Linux follow-up](FONTS_LINUX.md) adds shared typography settings
and Linux packages to the same codebase. Combat, map and trigger data remain
log-driven; optional 0.9.0 screen reading supplements reviewed contributions
and Character capture. Distinguish X11 CI behavior from native Wayland and
foreground-game acceptance. See [the feature execution plan](CAPTURE_CONTRIBUTIONS.md).
The owner authorizes the guided Character, resize, touching-dock and corrected
overlay-cycle follow-up. Its flow and release gates are tracked in
[the walkthrough plan](CHARACTER_WALKTHROUGH.md).

The current Intel/session follow-up is indexed in
[OVERLAY_MAP_WORKSPACE.md](OVERLAY_MAP_WORKSPACE.md). Triggers retains the
existing countdown engine; New session splits parsing while preserving that
engine, the live log cursor and map context.

## 1. Product promise

Eye of Zomm is the quiet second screen for an EverQuest Legends session. It turns information the game already writes to ordinary text logs, the player's selected local map files, and a cached EQLWiki dataset into useful context without making the player manage a parser, browse several wiki tabs, or fight a general-purpose 3D editor.

The product should feel like it already knows what the player is doing:

- On first run, ask for one folder once.
- On later runs, select the newest character log automatically.
- When the character changes zones, make the correct zone useful automatically.
- When `/loc` appears, place and orient the player without another app click.
- When a mob is considered, show its relevant loot without taking over the screen.
- When combat begins, show the current fight; when it ends, preserve a clean encounter.
- When an item or NPC is requested, search local structured data first and open EQLWiki only when the player asks.

The core experience is reactive, local-first, and glanceable. It must not hook the client, read process memory, inject code, send game commands, or automate movement.

## 2. Outcomes and non-goals

### Desired outcomes

1. A new user reaches useful live state after one folder choice.
2. A returning user normally performs zero setup actions.
3. A player can answer “Where am I?”, “How do I get there?”, “What can this drop?”, and “How did that fight go?” with no more than one app navigation action.
4. The UI explains its current state before an action can fail.
5. Map coordinates, elevation, facing, and routing agree with the game closely enough to earn trust.
6. Common information is visible at a glance; depth appears on demand.
7. Every foreground wiki navigation is intentional, while dataset refresh remains lightweight and cached.

### Explicit non-goals

- Recreating the entire EQLWiki article experience inside the app.
- Guessing a live NPC target when the log does not expose one reliably.
- Mandatory screen reading for ordinary log/map/combat features; process memory inspection, packet inspection and client modification. Optional stat/contribution OCR stays explicit and local.
- Sending `/loc`, movement input, targeting input, or any other game command.
- Route-following automation. Eye of Zomm may calculate and display a route, never drive it.
- Exposing every diagnostic and rendering control from the upstream Zone Viewer.

## 3. Primary users and jobs

### The active explorer

Plays with the game in the foreground and Eye of Zomm pinned beside or over it. Frequently changes zones, spams `/loc`, looks for named mobs, and needs navigation guidance without losing focus.

Key job: “Keep me spatially oriented and help me reach something interesting.”

### The loot planner

Wants to know which current-zone targets have upgrades for the active class combination. Uses considers, NPC lists, item hovers, and wiki links.

Key job: “Show me worthwhile loot here before making me search globally.”

### The combat reviewer

Wants live DPS during a fight and a readable breakdown afterward. Does not want unrelated combat separated incorrectly or distinct pulls merged together.

Key job: “Tell me what happened in this fight and preserve it as one understandable encounter.”

### The returning multi-character player

Has several `eqlog_*.txt` files and expects the app to follow whichever character is currently active. Sometimes pins a particular log for testing or review.

Key job: “Choose the right character automatically, but let me override it clearly.”

### The cautious user

Needs confidence that the app is read-only, local-first, and not interacting with the game client in prohibited ways.

Key job: “Make it obvious what data is being read, from where, and why.”

## 4. UX principles

### 4.1 React before asking

If the app can infer the correct choice safely, it should do so. Folder selection is the one necessary first-run choice. The current log, zone, class profile, player location, and relevant zone items should flow from it.

### 4.2 One primary action per state

Each screen should have one obvious next action:

- No folder: **Choose EverQuest folder**.
- Folder but no log: **Open Settings** or explain where the log is expected.
- Zone but no location: **Type `/loc` in game**; do not tell the user to reselect an already selected folder.
- Loaded map: select a destination or change view.
- Empty search: show relevant defaults rather than an empty catalog.

### 4.3 Zero-click live updates

Log-driven changes should update automatically. Zone detection, `/loc`, considers, combat, kills, loot, and profile detection must not require a Sync click. Sync controls are recovery/manual controls, not the normal workflow.

### 4.4 Progressive disclosure

The default surface answers common questions. Detailed statistics, full drop sources, route diagnostics, rendering details, and data-management controls live behind a deliberate interaction.

### 4.5 Preserve user context

The app should remember the folder, log-selection mode, pin state, window mode, selected map view, item tier, era, and deliberate filters. Automatic events may update content but should not silently undo an explicit view choice.

### 4.6 State before error

Show “Folder ready · type `/loc` in game” before the user clicks Sync. Distinguish:

- folder not chosen;
- folder chosen and being indexed;
- folder ready but log absent;
- log ready but zone absent;
- zone ready but no location seen;
- zone and location synchronized;
- local map file unavailable.

### 4.7 Spatial truth is a contract

Coordinate conversion, player marker, camera focus, labels, and paths must share one canonical world basis. Boundaries are named and tested: logs/wiki display `(Y, X, Z)`, runtime world uses `(X, Y, Z)`, client `.txt` maps use `(-X, -Y, Z)`, and decoded viewer geometry uses `(-Y, Z, X)`. No screen or route engine may invent another axis swap or sign inversion.

### 4.8 Color is reinforcement, not the only signal

NPC con colors tint the card or row and retain a text label. Route/error/success states use text and shape in addition to color.

### 4.9 The game keeps focus

Transient intelligence should appear without demanding a click. Pinned mode hides only custom window chrome, remains in the Windows taskbar, and never steals focus for routine log events.

### 4.10 Recovery is part of the happy path

A renamed folder, rotated log, missing map file, stale cache, or interrupted dataset update should have a specific recovery action and preserve unrelated preferences.

### 4.11 Every change carries its proof

Every behavioral change adds the nearest deterministic regression test in the same commit. A reported bug starts with a fixture that fails for the reported case; coordinate, parser, routing, clipboard, and state rules belong in unit or contract tests. Visual behavior that requires proprietary archives or Windows still gets an automated structural guard plus a specific manual acceptance step and redacted diagnostics—not an undocumented “looks right” assumption.

### 4.12 PNUT-style native overlays and timers

Use EQL's navy/gold visual identity with PNUT's compact encounter tabs,
hover/focus menus and independent overlay panels. Layout lock preserves tab/menu
interaction; Ignore mouse is a separate state with tray/main-window recovery.
Keep the named/rare loot, considered-target Intel focus, item scaling, wiki links and validated
map/route tools. Exclude Elitist/Carebear and Revenge. Current parses remain
player-only; rune grants are capacity rather than proven absorption.

The 0.8.3 PR implements four independent transparent native windows: Parse,
Map, Zone & loot and Triggers. One main-renderer session owns parsing, timers,
pack and routes while hidden. Panels save independent bounds and use restricted
snapshot/command IPC, tray/main recovery and a checked global shortcut. Since
0.8.5, native Map can cycle its lightweight line map into an on-demand Top/First
viewer in the same window. Its extra selected-zone scene is released when idle;
the main Map Explorer retains the authoritative route owner.
Intel separates Normal Zone/Raid Zone sources, lazily expands every matching
drop with Show More, and selects/expands on a named consider or kill with a mild
flash/blip. It never activates the window. Minimal and Consider windows are retired.

The [PNUT UX plan](PNUT_UX_PLAN.md) records the reference commit, implementation
seams and acceptance gates. [Timers](TIMERS.md) include manual/repeat, literal or
worker-isolated regex triggers, PNUT named captures, preview, cooldown/overlap,
warning/end colors and sound/speech, kill-based reminders and an observed swing estimate with optional
weapon-delay seed. Historical/stale log reads cannot trigger them. Live-game
compositing, physical passthrough and OS-wide scaling remain manual acceptance;
this implementation does not claim docking or hand-precise swing timing.

Verified missing wiki entities appear inside main/native Timers/Triggers only
with a complete catalog. Screenshot/Ignore notices last 15 visible seconds,
pausing for hover/focus and source selection. Visible interactive native Timers
takes priority over main Timers so one surface owns the notice clock. Explicit capture copies a chosen
window/display to the clipboard, plays a mild shutter and says “Paste your clipboard
into discord!”; no upload or new popup occurs. Ignore persists locally.

## 5. Information architecture

The application has eight destinations, ordered by frequency and immediacy:

1. **Overview** — session orientation and recent activity.
2. **Live Map** — position, navigation, named mobs, and full Map Explorer.
3. **NPCs** — current-zone target intelligence and paths.
4. **Items** — current-zone/class loot first, global research on demand.
5. **Drops** — observed loot history and evidence-based rates.
6. **Combat** — current and historical encounters.
7. **Timers** — PNUT-style trigger list/editor, countdowns, cues and swing preferences.
8. **Settings** — folder/log, character fallback, window, parser, and dataset controls.

The persistent header contains only cross-cutting state and actions:

- character;
- classes;
- level;
- zone;
- log readiness;
- Search EQLWiki;
- Overlays.

Parse, Map, Intel and Timers are independent native windows with separately saved
visibility/layout/input preferences. The main app retains detailed browsing and
editing. Main Map and native Map each offer a view selector within their own map surface; item filtering
uses cumulative **Through era** options drawn from eras present in the dataset.

## 6. Click budgets

These are design constraints, not aspirational marketing numbers.

| Goal | First session | Returning session | App clicks after prerequisite log event |
|---|---:|---:|---:|
| Reach useful live state | 1 folder choice | 0 | 0 |
| Open the live map | 1 | 1 | 1 |
| Place the player from `/loc` | 0 | 0 | 0 |
| Switch First/Top/Map view | 1 | 1 | 1 |
| Inspect a considered mob's loot | 0 | 0 | 0 |
| Keep selected named loot expanded | 0 until collapsed | 0 | 0 |
| Route to the considered mob | 1 | 1 | 1 |
| Route to a listed current-zone mob | 2 from anywhere; 1 from NPC/Map | same | 1 |
| See useful current-zone class items | 1 to open Items | 1 | 1 |
| Search the global item catalog | 1 field focus + typing | same | 1 |
| Search EQLWiki | 1 field focus + typing/Enter | same | 1 |
| Show or hide one native overlay | 1 | 1 | 1 |
| Return to automatic newest-log selection | 2: Settings + action | same | 1 in Settings |

No recovery flow should make the player reselect a valid folder merely to wake up the map.

## 7. Core state model

```mermaid
stateDiagram-v2
    [*] --> FolderNeeded
    FolderNeeded --> FolderIndexing: Choose folder
    FolderIndexing --> WaitingForLog: Files ready
    WaitingForLog --> WaitingForZone: Newest log found
    WaitingForZone --> WaitingForLocation: Zone detected
    WaitingForLocation --> Live: /loc detected
    Live --> WaitingForLocation: Zone changes
    Live --> Live: /loc, consider, combat, loot
    FolderIndexing --> FolderProblem: Missing or unreadable files
    FolderProblem --> FolderIndexing: Choose folder again
```

The visible copy and available primary action must be derived from this state. “Sync” must never collapse these states into a generic “set it in options” warning.

## 8. End-to-end UX flows

### 8.1 First run

1. Launch Eye of Zomm.
2. A focused first-run card asks for the EverQuest Legends folder and explains in one sentence that `Logs`, `Maps`, and game files will be read locally.
3. Click **Choose EverQuest folder**.
4. The system picker starts at `C:\EverQuest Legends` when present.
5. After selection, the app:
   - saves the root folder;
   - finds `Logs` beneath it;
   - selects the most recently modified `eqlog_*.txt`;
   - begins polling the log;
   - indexes supported local map/archive files;
   - dismisses setup without a second confirmation.
6. Overview appears immediately. The map may index in the background and reports its readiness visibly.

Acceptance criteria:

- One system-picker confirmation is the only required setup interaction.
- Cancel leaves the setup card open and does not create a broken partial configuration.
- Selecting `Logs` or an individual `eqlog_*.txt` may be normalized back to the installation root when the root can be inferred safely.
- The chosen path survives restart.

### 8.2 Returning launch

1. Launch Eye of Zomm.
2. Cached UI/data paints without waiting for GitHub.
3. The saved root is validated and map indexing starts automatically.
4. Automatic log mode resolves the newest log at that moment, not only the file that was newest during setup.
5. The header shows the chosen character/log state.
6. New log events begin updating the app with no action.

If the root moved or disappeared, show one recovery card with the previous path and **Choose folder again**. Keep all non-path preferences.

### 8.3 Live location tracking

1. Enter a zone; Eye of Zomm loads the matching local archive/map automatically.
2. Before a location has been logged, the map says: “Zone ready · type `/loc` in game once.”
3. Type `/loc` in EverQuest.
4. Within one polling interval, Eye of Zomm:
   - reads EQ's logged Y, X, Z values;
   - normalizes them to canonical X, Y, Z without flipping signs;
   - places the player on the appropriate walkable surface;
   - centers the active map view on that position;
   - updates the marker/minimap.
5. A later `/loc` computes a planar movement vector from the previous point and orients first person/minimap to that trajectory.
6. The player may switch First, Top, or Map at any time. Later `/loc` updates preserve that explicit view and re-center it rather than forcing First Person.

### 8.4 Navigate to a named mob

Entry points:

- **Route** beside a current-zone mob in Intel;
- **Path in map** on an NPC card;
- a named marker on the native Map;
- the persistent **Navigate to** field within Live Map.

Flow:

1. Click **Path**.
2. Eye of Zomm ensures the current zone is loaded. Native Route keeps the game
   foregrounded and shares the result with the native Map; full Map Explorer opens explicitly.
3. Resolve the destination in this order:
   - exact baked-in local map label;
   - normalized local map label;
   - schema-v3 EQLWiki NPC coordinate.
4. Mark the destination immediately, even while routing is calculated.
5. Build a collision-validated, directed route from the player's current location.
6. Show the route and shortest traversable distance.
7. Preserve the player's selected First/Top/Map presentation.
8. Keep the destination active. A later `/loc` re-routes after meaningful movement without making the player select the NPC again.
9. **Clear** removes the route and destination explicitly; a zone change clears a destination from the old zone.

Movement contract:

- every edge must be clear of blocking geometry;
- upward movement may gain at most 6 EQ Z units per traversable step;
- downward movement has no height limit when the lower surface is exposed;
- a downward edge is not assumed reversible;
- a route may not fall through an overlapping upper floor;
- floors, ramps, corridors, and doors must remain spatially distinct;
- “no route found” still leaves a useful destination marker and source explanation.

### 8.5 Named consider/kill-to-loot

1. Consider or kill a listed named NPC in game.
2. The parser recognizes standard and Legends descriptor forms such as `- a rare creature - scowls at you`.
3. Intel selects, scrolls to and expands the matching source without changing
   OS focus; a mild flash/blip draws attention and respects reduced motion.
4. Its Normal Zone/Raid Zone identity, con/level, class-filtered tier-scaled
   drops, wiki link, waypoint and optional Route remain available.
5. Expansion survives snapshots until the player collapses it or selects another
   target. Show More retrieves every matching drop, including lists beyond five.
6. Explicit item/details actions open the full browser. No separate Consider
   window or dismissal timer competes with the list.

If no drops are known, keep the NPC identity and path action visible. Explain whether the dataset has no drops or the class filter removed them.

### 8.6 Current-zone item discovery

1. Open **Items**.
2. With no query, show only items known to drop in the current zone and usable by the detected/selected class combination.
3. Rank equipment and meaningful-stat items above consumables, tradeskill pieces, and generic inventory objects.
4. Show one compact scope line stating item count, class scope, zone scope, and query if present.
5. Typing in Search broadens to all zones by default, because a deliberate query overrides the contextual default.
6. The user can explicitly re-enable **Current zone** to constrain that search.
7. Class, slot, era, sort, and tier changes update results locally.
8. **Reset** restores the contextual current-zone, detected-class, recommended-order state.
9. Hovering or keyboard-focusing an item shows its wiki-formatted Itembox data. Tier greater than zero adds a clearly labeled adjusted-stat block, shows base values beside changed values, and updates an already open tooltip immediately.

### 8.7 Combat and loot review

1. The current fight begins with the first outgoing hostile action.
2. Current-fight DPS stays prominent on Overview and native Parse.
3. Combat events remain in the same encounter while successive events are no farther apart than the configured quiet period.
4. A later hostile event starts a new encounter.
5. Encounter name is the first attacked NPC plus start timestamp.
6. Logged loot is recorded with item, quantity, source, zone, and time.
7. Observed drop chance is shown only as local evidence: drops observed divided by matching kills observed, capped at 100%, with numerator/denominator visible.

The product must never present a local observed percentage as an authoritative wiki drop rate.

## 9. Feature specifications and user stories

### 9.1 Global shell

User stories:

- As a player, I want character, classes, level, and zone in one line so I can verify the app is following the correct session.
- As a player, I want global wiki search to remain typeable and predictable so I can research without navigating to another app tab first.
- As a player, I want a normal main window that remembers its location, with independent overlays for use beside the game.
- As a keyboard user, I want visible focus and Enter behavior on search and buttons.

Requirements:

- Search is strictly EQLWiki `Special:Search` and opens the system browser.
- The search field cannot be covered by an invisible overlay or lose pointer events.
- The main window uses normal Windows title-bar controls, saves its size/location/maximized state and stays in the taskbar unless Minimize to tray is enabled and a tray icon is available.
- Minimize to tray and Start minimized are independent saved settings, both off by default; a missing tray must retain taskbar recovery.
- Window controls remain reachable in every mode.
- A green glowing **Update Available** header action opens Application updates when a release is offered. Later preserves that recovery path; reduced-motion mode uses a static glow.
- Settings links to the exact GitHub project and opens a manual screenshot walkthrough with Previous/Next, keyboard dismissal and links into the featured tools.
- Product copy uses “Eye of Zomm”; retired naming never appears.

### 9.2 Overview

User stories:

- As a player, I want to see my current zone and fight at a glance.
- As an explorer, I want a short list of level-relevant current-zone NPCs, not an exhaustive database dump.
- As a troubleshooter, I want a small recent-event stream so I can tell whether the log parser is alive.

Requirements:

- Current zone is the visual anchor.
- Current fight is the only primary metric.
- No permanent Current Target, player card, or last-location card.
- NPC rows use con tint plus textual con/level.
- Recent activity is capped and secondary.
- Primary action is **Open live map**.

### 9.3 Live Map

User stories:

- As an explorer, I want first person centered at my logged location so the viewer mirrors my movement.
- As a planner, I want a navigable top-down 3D view without losing my current location.
- As a classic-map user, I want the local map-file overlay with all floors visible by default.
- As a compact-mode user, I want all three view controls to remain reachable.
- As a player, I want named mobs labeled and pathable without exposing editor controls.
- As a user with a configured folder, I want the viewer to reconnect on launch automatically.
- As a player following a route, I want my destination and route result to remain visible while `/loc` updates re-center me.

Requirements:

- Parent and embedded viewer expose the same three named modes.
- Selected mode persists and survives `/loc` updates and window-mode changes.
- All geometry is visible by default; the compact Z slicer can hide geometry above a chosen elevation without requiring discrete floor detection.
- Folder badge conveys needed, connecting, ready, or unavailable.
- Folder, log, zone, and `/loc` readiness are separate visible steps; an already valid folder is never described as missing.
- Manual Sync actions are available as recovery, but automatic log events are primary.
- Location status uses labeled X/Y/Z to make axis debugging possible.
- Named-mob labels, player marker, destination, and route share the same transform.
- Destination search, route status, distance, and **Clear** remain in the full Live Map workspace. Intel exposes row-level Route actions only when enabled; native Map shares the selected destination and route.
- Advanced rendering diagnostics and duplicate navigation controls remain hidden.

### 9.4 Native overlay workspace

User stories:

- As a player keeping the game foregrounded, I want independently positioned parse, map, named-loot and timer surfaces.
- As a loot planner, I want source variants, **My Class**, search and every matching drop without opening Settings.
- As a player who wants routes, I want shared validated guidance without activating the main app.

Requirements:

- Four actual native windows: Parse, Map, Zone & loot and Triggers. Each saves bounds, opacity, text size, lock and mouse passthrough.
- Main/tray/shortcut recovery restores input; closing main with visible recoverable panels keeps one log session alive.
- Normal Zone and slightly red Raid Zone sections preserve variant identity through browsing, routes and lazy drop requests.
- Three-item previews are bounded; Show More retrieves all matching drops and rejects stale zone/class/tier/era/pack responses.
- Named considers/kills select and expand Intel with a mild flash/blip and no OS focus change.
- **My Class** excludes statless, weight-only, and zero-value placeholder records.
- Native Timers is a display surface; all editing lives on main Timers, with inline missing-wiki Screenshot/Ignore notices on both surfaces.
- No Minimal mode, separate Consider window, second 3D decoder or per-panel parser.
- Native Map uses client line geometry and owner location/route state; full Map Explorer remains explicit.

### 9.5 NPCs

User stories:

- As a player, I want the current zone preselected so results are immediately relevant.
- As a leveler, I want con tint and level together so color is not ambiguous.
- As a loot hunter, I want several known drops on the NPC card with item hover details.
- As an explorer, I want one-click routing from a card.

Requirements:

- Current-zone-only is on by default.
- Search works within the current scope; the scope toggle is explicit.
- Cards show zone, level, con, selected known drops, Wiki, and Path.
- Unknown levels and missing locations have honest fallbacks.

### 9.6 Items

User stories:

- As a player, I want gear available in my current zone for my classes before generic global items.
- As a researcher, I want a deliberate search to override contextual defaults.
- As a multi-class player, I want detected classes shown as automatic selections and manual overrides available.
- As a Legends player, I want tier scaling visible in cards and tooltips.
- As a focused researcher, I want slot and sort controls that override the smart default without losing my class context.

Requirements:

- Default scope is current zone + effective class + era.
- Ranking favors equipped slots, meaningful stats, and named sources.
- Generic consumables do not dominate the first screen.
- An **Auto** class chip returns to detected log classes.
- Search index includes name, class, slot, source, and source zone.
- Slot and sort overrides persist; **Reset** restores contextual recommended browsing.
- Item hovers use cached data/icons and never fetch an article in the background.
- Adjusted stats are distinctly labeled, changed values include their base value, and the open detail updates while the slider moves.

### 9.7 Drop log

User stories:

- As a player, I want every recognized loot event recorded with source and time.
- As an analyst, I want the evidence behind a percentage.
- As a researcher, I want item details on hover.

Requirements:

- Support linked items, quantities, corpse wording variants, and Dragon Hoard/storage wording.
- Newest entries appear first.
- Percentage copy says “observed” and shows drops/kills.
- Unknown source remains explicit rather than guessed.
- Session/current-zone summary stays compact.

### 9.8 Combat

User stories:

- As a player, I want pulls grouped by a quiet-time threshold that I control.
- As a reviewer, I want an encounter named after the first NPC attacked and its time.
- As a player, I want outgoing player damage distinguished from unrelated group damage.

Requirements:

- Quiet period range is validated and persists.
- Encounter list and detail use a stable selection.
- Current-fight DPS expires after the same quiet-period model.
- Healing, runes, kills, and damage remain distinguishable.
- Large sessions cap rendered rows without discarding parser state unexpectedly.

### 9.9 Settings

User stories:

- As a returning user, I want the game folder to be the primary configuration.
- As a multi-character player, I want newest-log automatic mode and an explicit file override.
- As a troubleshooter, I want to see whether map files and the active log are ready.
- As a user, I want to restore detected level/classes after manual fallback values.

Requirements:

- First card is EverQuest folder, active log, log mode, and map-file state.
- **Change folder** is primary; **Choose log** is secondary; **Use newest log** appears when overridden.
- Character inputs are labeled as fallbacks, not a required setup form.
- Window, encounter gap, and wiki data are separate compact cards.
- Changing the folder resets only path-derived state and reconnects the viewer immediately.

### 9.10 Dataset and wiki boundary

User stories:

- As a player, I want the app useful offline after installation.
- As a wiki operator, I do not want clients crawling MediaWiki.
- As a user, I want explicit wiki links when the local summary is insufficient.

Requirements:

- Release bundles include a validated schema-v3 production snapshot.
- Startup checks only the small GitHub dataset manifest and never delays first paint.
- Changed gzip is hash-checked, schema-validated, and atomically installed.
- Failure retains the last valid dataset.
- Search and exact page links are foreground user actions.

## 10. Empty, loading, error, and recovery language

| State | Preferred message | Primary recovery |
|---|---|---|
| No folder | Choose your EverQuest folder to load maps and logs. | Choose folder |
| Folder indexing | Connecting to Maps and game files… | Wait; allow cancel only if genuinely cancellable |
| Folder ready, no log | Game folder ready · waiting for an `eqlog_*.txt` in Logs. | Open Settings |
| Log ready, no zone | Game folder and log ready · waiting for a zoning or `/who` zone signal. | None |
| Zone ready, no `/loc` | Zone ready · type `/loc` in game once. | Type `/loc` in game |
| Location ready | Map X … · Y … · Z … | None |
| Missing zone archive | No local archive matched this zone. | Show expected filename; Change folder |
| Missing map overlay | 3D is ready, but no matching map `.txt` was found. | Stay in 3D; show Maps path |
| No NPC coordinate | NPC is known, but no map label or wiki location is available. | Open Wiki |
| No traversable route | Destination marked; no collision-valid route was found. | Inspect marker/change floor/report zone |
| No class drops | No known drops match your classes. | Turn off My Class |
| Dataset update failure | Using the last valid dataset; update unavailable. | Retry Sync with Wiki |

Avoid “try again” without identifying what is missing. Avoid directing users to Settings when the configured value is already valid.

## 11. Interaction and accessibility standards

- Every actionable control is a semantic button, link, input, or select.
- Visible focus treatment meets the same prominence as hover treatment.
- Enter submits Search EQLWiki; Escape closes transient menus/tooltips where appropriate.
- Con, connection, and route states include text in addition to color.
- Minimum pointer target is 32×32 px in compact surfaces and 36×36 px elsewhere where layout permits.
- Tooltips are reachable by keyboard focus; Escape dismisses transient content without moving focus automatically.
- Named-event Intel attention uses a polite live region and does not move keyboard or OS focus automatically.
- Animation is short and nonessential; reduced-motion preferences should disable entrance movement.
- Text remains legible at 125% and 150% Windows scale.
- Main supports the documented minimum 720×420 window; native panels clamp to reachable monitor bounds without hiding recovery actions.

## 12. Visual hierarchy

### Always strongest

- current zone;
- current fight while active;
- map/player/destination when on Live Map;
- selected named NPC in Intel.

### Secondary

- character profile verification;
- named mob/drop list;
- active filters and scope;
- connection state when healthy.

### Tertiary/on demand

- exact source lists beyond the first few;
- revision/data-pack metadata;
- parser diagnostics;
- renderer performance and advanced display tuning.

Gold is reserved for interactive emphasis and EverQuest-flavored headings. Con colors should not compete with primary actions. Healthy states should be calm rather than permanently bright.

## 13. Performance and responsiveness targets

These are product targets to measure in representative Windows builds:

| Interaction | Target |
|---|---:|
| Cached shell first paint | under 2 seconds on a mid-range PC |
| New log line to visible UI | under 1 second at default polling |
| Tab/view switch | under 100 ms excluding first zone decode |
| Item/NPC filtering | under 100 ms for the production pack |
| Tooltip open/update | next animation frame |
| Folder readiness feedback | visible within 250 ms |
| Cached zone reopen | under 3 seconds |
| Initial zone decode | continuous progress; never frozen UI |
| Typical in-zone route | first marker immediately, route target under 3 seconds |

Long operations must publish stage-specific progress and remain cancellable where cancellation is safe.

## 14. Product analytics without telemetry

The project should not add remote behavioral telemetry by default. Quality can be measured through:

- deterministic parser fixtures from redacted log lines;
- opt-in diagnostic export containing app version, state labels, map/archive identities, transforms, and route result without account credentials;
- automated production-pack relevance checks;
- release checklists and structured tester reports;
- local timing counters visible only in a diagnostic export.

A future diagnostic bundle must redact character names and filesystem paths by default.

## 15. Acceptance scenarios for release candidates

### Setup and persistence

- Fresh profile: choose `C:\EverQuest Legends` once; newest file in `Logs` becomes active.
- Restart: no picker appears; the then-newest automatic log is selected.
- Manual log override: restart preserves that file.
- **Use newest log** returns to automatic mode.
- Moved root: one recovery prompt, preferences preserved.

### Coordinate and camera truth

- Logged `Your Location is -961, -30, -66` displays unchanged as `/loc -961, -30, -66`, while its internal client-map anchor is X `30`, Y `961`, Z `-66`.
- In a stacked zone, that Z remains on the nearest valid floor around `-66`; it must not snap to the floor around `-37` merely because collision was queried from above.
- Two different `/loc` values orient first person along the observed trajectory.
- First, Top, and Map remain centered on the same location.
- Switching window modes does not remove map-mode controls or change the chosen map mode.
- The full Map Explorer starts without a floor restriction. The native Map uses a center-Z slider with an adjustable tolerance, initially near the logged player height; unknown-Z NPCs remain visible across every slice, while known Z=0 is a real floor.
- When several map folders contain the zone, Eye of Zomm uses the root `maps` family that corresponds to the game's `default` selection and names the active map set in sync status. A future explicit map-set selector may override it; file size must never choose a custom set silently.

### Named events and loot

- `Soldier of V Zher - a rare creature - scowls at you, ready to attack -- looks like quite a gamble. (Lvl: 26)` selects and expands the matching Intel source for `Soldier of V Zher` at level 26; a named kill does the same without OS activation.
- Selection survives snapshots; Show More displays every matching drop, with normal and raid sources kept distinct.
- My Class changes visible drops without losing current source context.
- Item hover shows cached icon/data and tier-adjusted stats when tier is nonzero.

### Navigation

- An exact local map label is preferred over wiki coordinates.
- A wiki coordinate marks the fallback destination.
- +6 Z traversal is allowed; greater upward traversal is rejected.
- Any exposed downward height is allowed.
- An overlapping upper floor prevents a route from falling through it.
- Every displayed route segment is collision-valid.
- A selected destination survives later `/loc` samples and re-routes after at least eight units of movement.
- Route state says whether a path was built, only a marker was available, or no destination coordinate was found.

### Catalog relevance

- Items opens with current-zone/class results, not alphabetic global potion results.
- Equipment/stat items rank before generic consumables.
- Search broadens globally by default.
- Explicit Current zone toggle remains respected.
- Auto classes reflect the detected class combination.
- Slot and alphabetical sort are explicit overrides; Reset returns to recommended current-zone browsing.
- Moving Item tier updates the visible cards and an already-open Itembox hover immediately.

### Window behavior

- Pin keeps the app above the game.
- Pin hides custom titlebar only.
- App remains on the taskbar.
- Native Parse/Map/Intel/Triggers visibility and layouts are independent; recovery remains reachable. Map/Top/First controls belong to their map surface. Native Map loads 3D on demand; Intel's shared item-level/class controls stay anchored while mobs scroll.

## 16. Road to v1

The 0.5–0.7 milestones below retain historical implementation evidence. Their
Minimal/consider-tray surfaces were superseded by the 0.8.3 native workspace in
sections 4.12 and 9.4; those retired surfaces are not current acceptance gates.

The route to 1.0 is organized around user confidence, not the number of features shipped. Each release must close one complete loop and retain all earlier acceptance contracts.

| Release | Product question it must answer | Primary scope | Exit gate |
|---|---|---|---|
| 0.5 — foundation | “Can the app read the right things safely?” | Folder/log selection, coordinate contract, three map modes, consider tray, encounters, drops, production data | Automated contracts pass and the app installs with a real dataset |
| 0.6 — usable loop | “Can I understand state and get somewhere without fighting the UI?” | Explicit readiness, persistent destination routing, item relevance, texture correction, keyboard details, non-modal recovery | Complete explorer and loot-planner journeys work with no dead-end or generic Sync error |
| 0.7 — replacement map | “Can this replace the in-game map during normal play?” | Rare-mob labels, compact loot browsing, continuous `/loc` heading, mode-safe recentering, route continuity | A player can orient, choose a worthwhile target, inspect loot, and follow a route in every map mode |
| 0.8 — spatial confidence | “Can I trust this path in difficult zones?” | Formal navmesh, directed movement links, next-turn guidance, diagnostics, route corpus | Route matrix passes on outdoor, indoor, stacked-floor, ramp, door, and drop cases |
| 0.9 — decision intelligence beta | “What is worth doing, and will this recover on another PC?” | Durable sessions, encounter/loot evidence, upgrade ranking, export, migration, updater, accessibility, beta feedback | A user can plan/play/review and no release blockers remain across the Windows test matrix |
| 1.0 — trusted release | “Can we support this as a stable public product?” | Signed distribution, support docs, compatibility policy, final polish | Signed reproducible installer, green release gates, documented known limits, support path |

### 16.1 Version 0.6 — usable loop

Release thesis: the app should reveal what it knows, preserve what the player chose, and turn the most frequent goals into either zero-click reactions or one-click actions.

Committed user stories:

- As a first-time user, I choose the game folder once and immediately see whether folder, log, zone, and `/loc` are individually ready.
- As a returning user, I resume my last full view and map mode while automatic log selection follows the newest log.
- As an explorer, I type or choose a current-zone destination once, see whether it produced a path or marker, and keep that destination while later `/loc` lines re-route me.
- As a minimal-mode user, I get the named/rare intel list by default and can opt into the map and row-level routes without a duplicate destination field.
- As a loot planner, I open Items to current-zone/class gear and deliberately override slot, order, zone, class, era, or search.
- As an item researcher, I can focus the same Itembox card with mouse or keyboard and see tier-adjusted values update while the slider moves.
- As a player with the game foregrounded, routine recovery feedback appears inside Eye of Zomm instead of a modal browser alert.

0.6 implementation contract:

- A four-step map readiness rail: Folder → Log → Zone → `/loc`.
- One synchronized full Live Map destination model with current-zone suggestions, Enter support, Find path, Clear, route source/result, distance, and re-route-on-movement; Minimal uses the named/rare list as its only route source when routing is enabled.
- Route recalculation threshold of eight 3D units to prevent rebuilding for duplicate `/loc` lines.
- Selected destination waits for the first `/loc` instead of failing or asking for the folder again.
- Header map-mode controls remain available whenever Live Map is active, including minimal mode.
- Last full-mode view and selected map presentation persist across window-mode changes.
- Minimal intel defaults visible while map and row-level routing are remembered independent opt-ins that default off.
- Items default to current zone, effective classes, current era, and recommended order. Search broadens globally unless zone was explicitly pinned.
- Slot and sort overrides plus one-click Reset.
- Item icons in result cards and keyboard-focusable Itembox details.
- Tier-adjusted Itembox values visually identify changes and retain base values in parentheses.
- S3D bitmap lookup uses the WLD bitmap fragment's actual `fileName`, normalizes `.bmp`/`.dds`, supports animated frame filenames, and invalidates stale parsed-zone cache entries.
- In-app status notices replace focus-stealing `alert()` recovery.
- Automated release checks assert all of the above and retain coordinate, floor, con, consider, loot, encounter, and production-catalog contracts.

Known 0.6 limits, stated rather than hidden:

- Routing is still a collision-validated walkable-surface graph plus local-map fallback, not a polygonal Recast navmesh.
- A route can only be as good as the decoded collision geometry and destination coordinate.
- The app cannot know the player moved until a new `/loc` line is written.
- Real game archives cannot be included in the repository, so final texture/geometry acceptance requires a tester's selected installation.
- The unsigned installer may trigger Windows reputation warnings until a trusted Authenticode certificate is configured.

0.6 exit checklist:

1. Fresh-folder and returning-startup flows complete with the expected automatic log.
2. Befallen `/loc -961, -30, -66` normalizes to world X `-30`, Y `-961`, Z `-66`, projects to client-map X `30`, Y `961`, Z `-66`, and both paths meet on the same stacked-floor viewer anchor. This fixture was corrected against local archive/map bounds in 0.8.1.
3. Mistmoore `/loc -330, 120, -178.13` projects to the real map's Succor anchor near X `-120`, Y `330`, Z `-180` through the shared `(-world X,-world Y,Z)` transform. The viewer HUD/footer use the in-game Map window's explicit `X -330.00, Y 120.00, Z -178.13` labels; canonical world and client-map-file axes never appear as competing player locations.
4. Two `/loc` samples update facing; a live destination re-routes without another selection.
5. First/Top/Map remain available through full/minimal transitions.
6. The exact Legends rare-creature consider line opens the bottom tray.
7. Befallen + MNK production data opens with equipment ahead of potions.
8. Item tier changes an open detail and changed values are visibly different from base.
9. WLD material lookup resolves static and animated bitmap filenames after a v16 zone-cache rebuild.
10. Clean-checkout tests, production-catalog gate, Windows build, and installer artifact all succeed.

### 16.2 Version 0.7 — replacement map

Release thesis: during ordinary exploration, the player should not need the in-game map to know where they are, what named targets matter, what those targets drop, or which direction to travel.

Committed user stories:

- As an explorer, I see named and rare mobs anchored in First Person, Top Down, and Map Overlay and can make one my destination with one click.
- As a class combination, I see targets with relevant loot before targets with no known upgrade, without losing the ability to inspect all known drops.
- As a minimal-mode player, I can search a mob or item in the intel rail, expand loot, read Itembox details, copy a paste-ready `/waypoint`, optionally select a row route, and optionally switch map presentation without returning to the full app.
- As a player who binds `/loc` to movement, repeated lines follow my latest position without queuing stale camera moves or spinning on coordinate jitter.
- As a player who explicitly chose Top or Map, live location updates preserve that choice instead of flashing through First Person.
- As a route follower, the golden line remains usable in every presentation and continuous movement cannot indefinitely postpone re-routing.

0.7 implementation contract:

1. Logged and EQLWiki displayed Y/X coordinates normalize to canonical world X/Y; client `.txt` map and Three.js projections are separate named adapters with an end-to-end Befallen anchor fixture.
2. Rare labels remain screen-anchored while moving/zooming, honor selected floors, cap density, and favor current-class loot relevance.
3. A map-label click selects a persistent route. The compact rail supplies expandable class-filtered/all-loot browsing and Itembox details; clicking an NPC name copies `/waypoint Y X [Z]` with non-modal confirmation while Route remains explicit.
4. The log reader uses an active-map cadence and retains only the newest unrendered location when movement bindings produce bursts.
5. Heading derives from a short recency-weighted movement window. Sub-unit jitter is ignored, duplicate samples preserve facing, and zone-scale jumps do not invent a direction.
6. Location placement updates the retained First Person pose and player arrow without using a visible intermediate mode.
7. Route refresh uses an eight-unit movement threshold but cannot have its timer continuously reset by new samples; expensive path work never blocks the newest player marker.
8. The product remains read-only: the player creates the `/loc` bindings in EverQuest and Eye of Zomm only consumes the resulting log lines.
9. The current character's Legends `/who` row is an authoritative zone signal: other player rows are ignored, the volatile instance number is removed, the stable short name resolves the catalog/archive, and a duplicate row does not reload the zone.
10. The running version is always visible, and Windows workflows inspect the packaged ASAR before uploading an installer so stale or source-divergent builds are diagnosable.

0.7 exit gate: the Windows script passes continuous movement in First/Top/Map, rare labels stay aligned and routable, minimal mode supports complete loot browsing, and no continuous `/loc` stream can starve position or route updates.

### 16.3 Version 0.8 — spatial confidence

The 0.8.1 [integration audit](INTEGRATION_AUDIT.md) adds behavioral coverage
for wiki-to-map destination conversion, movement-driven rerouting, cancellation,
dataset recovery, and item/export parity. It retains established-first routing
and the proprietary visual/route acceptance matrix below. The follow-up
[map validation](MAP_VALIDATION.md) and [rejection audit](ROUTE_REJECTION_AUDIT.md)
record 36 rendered local-zone probes and 27 view/scale captures, verified
ramp/stair/drop repairs, safe destination-only rejections, and remaining live
movement/door/DPI/installer limits. Both route engines now validate before
display; this evidence does not authorize engine promotion.

Release thesis: paths must be predictable enough that a player will use them in a multi-floor dungeon without cross-checking every turn.

Implementation note (updated for 0.8.1): deterministic route cues, diagnostics schema v2, and both eight-expectation geometry corpora are implemented. The established line-map graph runs in a Web Worker first and is collision-projected in yielding renderer chunks. A zone/request-scoped guard checks walkable support, full body clearance, +6 climb, and directed drops before drawing. The wrapper crops decoded collision data around that safe line or the requested endpoints and transfers it to the pinned `recast-navigation` 0.43.1 worker. Only a full validated candidate replaces the ribbon; failure retains a safe route or honest marker. The actor is 6 units tall with radius 2.25; voxel settings use those world dimensions. Minimal defaults to rare-mob intel with map and routing independently opt-in. Local First/Top rendering confirms the WLD material repair in Mistmoore/Commonlands, corroborated by EQEmu's WLD exporter. Complete known-walkable route coverage and live Windows acceptance remain open. See [the navmesh evaluation](NAVMESH_EVALUATION.md), [implementation status](IMPLEMENTATION_STATUS.md), and [contributor handoff](HANDOFF.md#exact-next-work).

Navigation architecture:

1. Decode the collision mesh using the existing read-only local-file pipeline.
2. Cooperatively export and crop already-decoded collision data after the visible zone mounts, then build the Recast polygon mesh in a worker, never on the renderer/UI thread.
3. Use a single documented coordinate adapter at the boundary. EQEmu demonstrates the equivalent server-side Detour bridge by passing EQ `(x, y, z)` to Detour as `(x, z, y)` and converting it back at the route boundary.
4. Add directed off-mesh links for exposed downward drops and upward transitions no greater than +6 EQ Z.
5. Query with Detour, smooth the corridor, validate every rendered segment against local collision, and fall back to the 0.7 graph if generation fails.
6. Retain the implemented next-turn cue, remaining distance, schema-v2 aggregate diagnostics, and 8/8 shared synthetic geometry outcomes while running the outdoor/indoor/stacked/ramp/door/drop Windows matrix.

Route-engine UX contract: preparation and queries remain background work. The current valid line stays visible until a validated replacement is ready; stale results are discarded; presentation/native visibility choices never change; compatibility fallback is automatic; and normal UI uses “path,” “updating,” and concrete recovery language rather than navmesh/Recast terminology.

The design takes conceptual guidance from EQEmu's [Detour navmesh pathfinder](https://github.com/EQEmu/EQEmu/blob/master/zone/pathfinder_nav_mesh.cpp) and [ground/ceiling raycasts](https://github.com/EQEmu/EQEmu/blob/master/zone/map.cpp). EQEmu's sequential [azone2 WLD material/polygon loop](https://github.com/EQEmu/EQEmu/blob/master/utils/deprecated/azone2/wld.cpp) also corroborates the skipped-material cursor repair. Eye of Zomm remains a separate read-only viewer and will not copy server movement or automation behavior.

0.8 exit gate: the synthetic corpus remains at or above 95%, the decoded real-zone Windows matrix passes its outdoor/indoor/stacked/ramp/door/drop expectations, no displayed segment violates collision or directed elevation policy, fallback is automatic, and candidate route work does not block input/rendering.

### 16.4 Version 0.9 — decision intelligence and public beta

Release thesis: current context and locally observed history should help answer “what should I do next?” without claiming knowledge the evidence cannot support.

Planned user stories:

- As a multi-character player, I can separate or combine session history intentionally.
- As a combat reviewer, I can compare two encounters and expand actor/ability contributions.
- As a loot hunter, I can group observed drops by NPC and zone and always see the numerator/denominator behind a rate.
- As a researcher, I can export selected encounter/drop rows to CSV or JSON.
- As a class combination, I can rank likely upgrades by slot and relevant stats without the app pretending to know my complete build.
- As a planner, I can watch an item or NPC and see it called out when it becomes relevant in the current zone.

Data rules:

- History is local and opt-in beyond the current in-memory session.
- Retention is configurable and deletion is explicit and recoverable where practical.
- Character and filesystem identifiers are redacted from diagnostics by default.
- “Observed” percentages never become wiki-authoritative percentages.
- Recommendation explanations name the rules used: class, slot, stats, source, zone, era, and selected tier.

0.9 exit gate: a player can choose a target from current-zone loot, complete encounters, inspect observed drops, compare results, and export evidence with no ambiguous provenance, with no open release blocker across supported Windows and scale-factor tests.

#### Public beta hardening within 0.9

Release thesis: unfamiliar machines and imperfect local installs must fail in understandable, recoverable ways.

Scope:

- Crash-safe preference/data migrations from every public 0.x version.
- Update availability and release-note flow that never blocks launch.
- One-click redacted diagnostics and a prefilled issue-report template.
- Windows 10/11 validation at 100%, 125%, 150%, and 200% scaling.
- Complete keyboard traversal, focus visibility, screen-reader names, reduced motion, and contrast review.
- Performance measurements for startup, production-size search, log latency, zone decode, cache reopen, route generation, and memory pressure.
- Corrupt/rotated log, missing folder, partial dataset download, stale cache, unsupported archive, and offline recovery tests.
- First-run and first-route usability sessions with people who did not build the product.

0.9 exit gate: zero known severity-1 defects, no unresolved data-loss or safety-boundary issue, all primary journeys complete at supported scale factors, and at least five unfamiliar-user sessions meet the click/error budgets.

### 16.5 Version 1.0 — trusted public release

1.0 is a quality designation, not another feature batch. It requires:

- a trusted Authenticode certificate and signature verification for the app and installer;
- deterministic version/tag/artifact agreement and reproducible release notes;
- automatic update or an equally clear supported upgrade path;
- a compatibility statement for supported Legends client/archive variants;
- concise install, safety, troubleshooting, diagnostic, and known-limit documentation;
- production dataset freshness/rollback procedures;
- a maintained issue triage and release cadence;
- no open severity-1 or severity-2 defect in setup, log following, coordinates, map rendering, navigation, or data integrity;
- all release acceptance scenarios and performance budgets green on a clean Windows machine.

Deferred beyond 1.0 unless evidence changes the priority:

- any client hook, overlay injection, automated movement, or game command;
- a full embedded web browser/wiki renderer;
- multi-user/cloud synchronization;
- speculative build scoring without complete, explainable inputs.

## 17. Product decisions and approval points

### Implemented decisions, updated for 0.8.4

1. **Remember presentation.** Preserve First/Top/Map, the main destination, main window placement/maximized state and each native panel's visibility/layout independently.
2. **Search overrides contextual item scope.** Empty query is current-zone/class; deliberate search is global unless Current zone was explicitly selected.
3. **Make Auto visible.** Detected classes appear selected while Auto remains the explicit source of truth.
4. **Keep named attention calm.** Select and expand Intel once per consider/kill with a mild flash/blip; no popup or automatic collapse timer.
5. **Keep the route destination.** Re-route after eight or more units of observed movement; duplicate `/loc` values do not rebuild.
6. **Keep compact surfaces independent.** Native Map and Intel can be shown/hidden separately without resetting shared target state.
7. **Make item detail keyboard-reachable.** Hover and focus share one cached Itembox surface; Escape dismisses transient content.
8. **Use non-modal feedback.** Routine state/recovery notices do not steal focus from the game.
9. **Treat movement bindings as a stream.** Coalesce `/loc` bursts to the newest sample and preserve stable facing through duplicates and jitter.
10. **Put destinations on the map.** Project current-zone rare/named data into all three presentations and let a marker start navigation.
11. **Keep compact mode complete.** Search targets and loot, expand class-aware drops, and retain route/map controls beside the game.
12. **Never commandeer presentation for routing.** Starting a local-label or wiki-coordinate path retains First/Top/Map, camera state, floors and native visibility while work happens in the background.
13. **Pair every slice with regression evidence.** Code, its nearest automated contract, and any required real-client checklist update ship together.

### Approval points for 0.8–1.0

1. **Navmesh runtime — recommended:** use a maintained Recast/Detour WebAssembly implementation in a worker, subject to license/security review; do not ingest undocumented third-party prebuilt navmeshes as authoritative.
2. **Route re-build threshold — validate:** start at eight units, then tune with recorded redacted `/loc` traces; avoid a user-facing sensitivity setting unless real tests show a need.
3. **History retention — proposed:** current session by default; explicit opt-in for 30-day local history, with Clear history beside the setting.
4. **Upgrade ranking — proposed:** explainable stat/slot relevance, never a single unexplained “best item” score.
5. **Beta diagnostics — recommended:** one redacted JSON bundle plus optional screenshot added by the user; never package logs or filesystem paths by default.
6. **Signing — required for 1.0:** continue clearly labeled unsigned 0.x builds while procurement is deferred; do not imply Windows warnings can be eliminated without trust/signing.

## 18. Definition of done for any UX change

A change is done only when:

1. Its happy path needs no unnecessary click or repeated configuration.
2. Loading, empty, error, and recovery states are defined.
3. Explicit user choices survive unrelated automatic events.
4. The local-first/safety boundary is preserved.
5. Keyboard and non-color signals are considered.
6. Production-size data has been exercised.
7. Parser/transform/business rules have regression coverage.
8. Version, changelog, and release artifact agree, the running version is always visible without opening Settings, and verified `0.x` distribution is labeled as a GitHub prerelease rather than stable software.
9. The Windows build has a concrete manual verification script.
10. Any known limitation is named in user-facing language rather than hidden behind a generic failure.

## 19. Journey contracts

This table is the compact product contract for the app's most common jobs. A journey is incomplete if its recovery state sends the user through setup that has already succeeded.

| Journey | Entry condition | Default response | One primary action | Automatic continuation | Recovery without context loss |
|---|---|---|---|---|---|
| First launch | No saved game root | Focused folder chooser explains what is read | Choose EverQuest folder | Follow newest log, index maps, dismiss setup | Cancel keeps setup intact; no partial path is saved |
| Returning launch | Saved root exists | Restore shell, last full view, window state, and map mode | None | Resolve the newest log and reconnect map files | Preserve preferences and ask only for a moved root |
| Place player | Zone known, no location | Readiness stops at `/loc` and explains the in-game action | Type `/loc` in game | Place, ground, center, and later orient the player | Center control repeats the exact missing prerequisite |
| Change map presentation | Zone loaded | Retain the last selected First, Top, or Map mode | Choose mode | Later `/loc` re-centers that same mode | An unavailable overlay leaves working 3D visible |
| Navigate | Current zone plus destination | Mark destination and show calculating/waiting state | Find path or Path | Re-route after meaningful `/loc` movement | Retain destination; identify missing coordinate versus no valid path |
| Named loot | Listed named consider/kill line | Matching Intel row selects, expands and flashes/blips mildly | None | Repeated snapshots retain expansion; no OS activation | My Class, Wiki and honest empty-drop context remain available |
| Browse items | Items opened | Current-zone, detected-class, recommended results | None beyond opening Items | Zone/profile changes refresh scope | Search, slot, sort, class, era, and Reset are explicit overrides |
| Inspect an item | Hover or keyboard focus | Cached Itembox detail and icon | Hover/focus | Tier changes refresh adjusted values immediately | Missing fields are omitted or labeled unknown; Wiki remains explicit |
| Review a fight | Outgoing hostile event | Current fight becomes the primary metric | None | Quiet-period grouping produces an encounter | Gap setting rebuilds encounter grouping without losing raw events |
| Review a drop | Loot line | Newest row records item, source, zone, time, and evidence | Open Drops | Nearby kills update observed numerator/denominator | Unknown source stays unknown; no authoritative-rate claim is invented |
| Search the wiki | Any screen | Search EQLWiki remains globally available | Type and press Enter | System browser opens Special:Search | Empty submission does nothing; local app state is unchanged |
| Arrange compact surfaces | Any screen | Native Parse/Map/Intel/Triggers save independent layouts | Show/hide a panel | One session keeps shared target, parse and timers current | Main/tray/shortcut recover input; main retains detailed browsing |

## 20. Prioritization and risk register

Severity is based on broken player trust, not implementation size. P0 issues stop a release; P1 issues require a documented owner and near-term milestone; P2 issues may enter the scored backlog.

| Risk | Priority | Why it matters | Release evidence | Owner milestone |
|---|---|---|---|---|
| X/Y order or sign regression | P0 | A confidently wrong map is worse than no map | Parser fixture plus Befallen game-client check | Every release |
| `/who` zone signal ignored or misattributed | P0 | The replacement map can remain unusable despite the game stating the current zone | Exact multi-player Legends row fixture plus no-zoning manual check | Every release |
| Stale or duplicate installed build | P0 | Test evidence becomes misleading when the running code cannot be identified | Always-visible version plus packaged-ASAR integrity gate | Every release |
| Wrong stacked-floor grounding | P0 | Marker/path can appear in an inaccessible room | Synthetic policy tests plus Befallen Z `-66` check | Every release |
| Folder/log state contradicts reality | P0 | The first useful action becomes a dead end | Filesystem tests and clean-profile Windows run | Every release |
| Named Intel attention does not appear | P0 | Removes the zero-click loot loop | Exact Legends consider/kill fixtures and foreground-game no-activation check | Every release |
| Search field cannot receive input | P0 | Breaks the only global research action | Static drag-region check and keyboard/mouse smoke test | Every release |
| Texture lookup falls back to gray/white | P0 | Makes 3D navigation unreadable | WLD `fileName` contract, cache bump, visual zone check | 0.6 |
| Route crosses wall or floor | P0 | Guidance becomes actively misleading | Collision/elevation tests; never label an unvalidated line valid | 0.6 graph, 0.7 navmesh |
| Destination disappears after `/loc` | P1 | Repeated selection makes navigation unusable | Persistent route state and movement re-route test | 0.6 |
| Catalog starts with generic consumables | P1 | Items looks broken despite valid data | Production pack relevance gate | Every release |
| Tier control and detail disagree | P1 | Item comparison cannot be trusted | Unit scaling plus open-tooltip interaction test | 0.6 |
| Large-zone decode blocks input | P1 | App appears crashed during a primary flow | Worker timing and cancellation budget | 0.7/0.9 |
| Local observed rate looks authoritative | P1 | Misrepresents evidence and wiki truth | Numerator/denominator copy review | 0.8 |
| Windows reputation warning | P1 before 1.0, P0 at 1.0 | Adds install friction and erodes trust | Authenticode verification in release workflow | 1.0 |
| Preference/data migration loses state | P0 at public beta | Upgrading punishes returning users | Migration matrix from every public 0.x version | 0.9 |

## 21. Uncoached usability validation

Before 0.9, run at least five sessions with players who did not build Eye of Zomm. Give the goals below without telling participants which control to use.

| Task | Starting state | Success | Target |
|---|---|---|---:|
| Get the app following the game | Fresh profile, game installed | Correct folder and newest log are active | One folder choice; under 60 seconds |
| Find where the character is | Zone entered, no prior `/loc` | Participant understands the prompt, types `/loc`, and verifies the marker | Zero app recovery clicks |
| Navigate to a named NPC | Player placed in a zone with a known named | Destination, route/marker state, and distance are understood | At most one app action from Map/NPC/consider context |
| Find a useful item here | Known zone and class profile | Participant finds current-zone class gear and can broaden deliberately | No query required for the first useful result |
| Inspect considered loot | Game foregrounded | Matching Intel row is noticed, expanded, filtered, and an item is inspected | No focus theft; no prerequisite explanation |
| Review the last pull and loot | At least two pulls separated by the configured gap | Correct encounter and observed drop evidence are found | At most two destination changes |
| Recover a moved install folder | Saved root made unavailable | Participant identifies the failed step and restores it | One new folder choice; other preferences survive |

Record task completion, app clicks, wrong turns, time to first useful result, and the participant's description of what the app currently knows. Do not add behavioral telemetry to collect this silently. A release fails the usability gate when two or more participants make the same wrong turn, cannot distinguish a missing coordinate from a failed route, or treat an observed drop percentage as an authoritative wiki rate.
