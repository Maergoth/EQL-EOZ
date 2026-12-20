# Validation report

## Eye of Zomm 1.1.1 release candidate

On Windows, six replays fed 214 historical movement samples through a
disposable log and the native Electron viewer using local zone geometry.
Each sample reached the player marker. The table measures the first WebGL
draw of the route after a click on a loaded map. Marker p95 includes the
log reader. The game client was offline. Neither measure captures the
delay before a game writes a new position or physical display latency.

| Route | First draw | Marker p95 |
| --- | ---: | ---: |
| East Freeport, recorded endpoint | 337 ms | 128 ms |
| East Freeport, Brek Stolrus | 762 ms | 98 ms |
| Nektropos Castle | 65 ms | 123 ms |
| Ak'Anon | 202 ms | 121 ms |
| West Freeport | 174 ms | 93 ms |
| East Commonlands | 99 ms | 104 ms |

Opening the zone took 2.1–6.2 seconds in these runs. The 36-case route
matrix retained all 20 earlier walks and found one more detour in Befallen.
All 21 displayed lines passed a second check on full-zone collision
geometry with exact endpoints. The other 15 cases retained a marker.
Synthetic cases also cover a gap between two supported lips, a cancelled
wider search, an in-flight handoff and stopping during a reroute.

Both Windows preview launch modes passed. Six Windows packaged checks
covered feature choices, capture with an isolated clipboard, system fonts,
character storage, drop observations and appearance. A preliminary Linux
source run covered the tour, settings persistence and window lifecycle.
Local Linux package inspection passed before a disk-space failure
interrupted runtime testing. The release workflows build both platforms
independently from the tagged source and a shared public catalog.

The [exporter change](https://github.com/Maergoth/EQLWiki/pull/221)
passed 475 synthetic count checks and 268 producer checks. Offline review
recovered 13 item pages with repeated notes and three explicit empty lists.
All 69 reviewed pages with a mismatched item name stayed unverified. The
local preview bundle and the replay data are excluded from the release.

## Global loot counts and preview shutdown, December 20, 2026

The 09:34 UTC public pack `20261220T093412Z-592b13b643dc` marked
all 11,784 source counts incomplete. Two NPCs referenced articles containing
only their own thumbnails. Replaying the four public revisions showed that
either [Head of Guard Nash](https://eqlwiki.com/index.php?oldid=203775)
or [Tier'Dal Chainmail Tunic](https://eqlwiki.com/index.php?oldid=204631)
alone could make every item uncertain. The exporter treated each as a loot
group whose membership could include any item.

The [wiki fix](https://github.com/Maergoth/EQLWiki/pull/220) limits uncertainty
to the matching article for a single, self-named image. It requires a public
revision and creates no positive drop from the image. Ten PHP suites passed
on the staging and production versions, including 341 checks for loot counts.
The [production deployment](https://github.com/Maergoth/EQLWiki/actions/runs/50627480573)
passed its health check. The installed PHP files matched the tested versions.

### Public refresh

The [public dataset](https://github.com/Maergoth/EQL-EOZ/blob/dataset/manifest.json)
`20261220T131225Z-08e133a48f82` passed the normal download, SHA-256 and
release catalog checks. It retained every earlier source list unchanged
and added one item, Bloodbeast Tooth. Both thumbnail articles retained
their public revision and an empty list of confirmed drops.

| Evidence in the refreshed index | Titles | Desktop result |
| --- | ---: | --- |
| Complete count below six, unambiguous name | 9,937 | Unique |
| Complete count below six, similar item names | 29 | Review exact titles |
| Complete count of at least six | 858 | Common |
| Incomplete count with at least six verified sources | 532 | Common |
| Incomplete count with fewer than six verified sources | 429 | Review sources |

In total, 10,824 of 11,785 counts were complete. The 961 remaining
incomplete counts apply to individual items. They include 132 possible
members of conditional loot groups and the legacy Research catalog.
No incomplete count produced Unique. A Broken Vine changed from Unique
at five sources to Common with a proposed sixth in an offline test.
Players can obtain the new data in **Settings → Updates and wiki → Sync
with Wiki**. The desktop code below remains unreleased.

### Local desktop checks

On the same 09:34 pack, v1.1.0 disagreed with 95 counts. Ten crossed the
six-source Common threshold. Distinct wiki pages can share a search spelling.
The new lookup preserved the exact source lists for all 11,784 titles.
Resubmitting the NPCs in uppercase for counts below six added no duplicate
sources across 7,765 checks. A genuine sixth source still establishes Common.
The release check rejected this earlier pack and identified both unresolved
groups. Against the refreshed pack the desktop agreed with all 11,785
NPC lists. Tests also checked revalidation of saved drafts. Different item
titles keep their own proposed sources, including on a partial retry.
All 250 source checks passed. The unsigned Windows build passed
`test:artifact` with the refreshed dataset.

A hidden tour preview outlived its output pipe. Repeated `EPIPE` failures
opened Electron error dialogs. The unattended preview now exits after its
own assertions. Tests with connected and closed output pipes left no
preview running and recorded no fatal error. The change is confined to
the preview tool.

## Local follow-up to 1.1.0, December 20, 2026

The baseline was the published v1.1.0 tag at `4ed4147`. This follow-up
was tested on Windows x64 with Electron 43.8.3, Node 25.7.0 and PHP 8.3.
It has no new tag, installer or public release.

| Check | Result |
| --- | --- |
| Source suite | All 250 commands in `npm test` passed, including parser, settings, tour, worker, storage, map and packaging checks. |
| Windows desktop | All 43 distinct desktop checks passed with isolated profiles. These covered first launch, map startup and routing, overlays, OCR, character imports, combat, contributions, log changes and restart. |
| Player tour | All 26 pages passed at 1310 × 880 with 13 px text and 1024 × 700 with 20 px text. The checks covered visible buttons, targets, image decoding, no unwanted viewer startup and unchanged defaults. The README image is a capture of the desktop preview with synthetic data. |
| First launch | A player can take the full tour without a game directory, cancel the picker, replay, then select a directory from the tutorial. Empty Drops and Combat views showed labeled examples. |
| Choices | The native test disabled all 11 tools one at a time through the tour. It checked the exact settings after every change and verified retained data and consent after a second launch. DOM checks covered skip, Escape, focus, filtering, failed saves, retries and late replies. |
| Character photo | The local wiki fixture passed with and without screenshots. Expanding a completed submission kept Share disabled. Reopening the review reused the image with one upload total, two edits and zero OCR calls. |
| Unpacked Windows app | The unsigned build passed `test:artifact`, including runtime source and image checks, the verified public catalog and 238 files in 14 offline OCR packages. Six packaged checks covered feature settings across restart, appearance, fonts, Character storage, drop observations and native screen reading. |

An additional packaged capture run timed out while switching from item
tooltips to the character fixture. The timeout bypassed clipboard cleanup.
The test now brings the synthetic window back into view before waiting for
its next frame and verifies the native image with an in-memory clipboard.
This keeps test runs off the system clipboard even if the process exits early.
The packaged and source reruns passed with the existing timing and OCR assertions.

### Data and verification limits

The public dataset `20261219T083416Z-5a4e0635649b` passed the catalog
checks with 137 zones, 9,870 NPCs and 11,626 item records. All 11,780
titles in its broader loot index had incomplete source counts. At least six
distinct monsters established Common for 1,390 titles. This earlier pack
could not establish Unique. The December 20 investigation above covers the
cause and the fix.

The project's dependency audit passed its high-severity threshold. npm
reported 12 moderate findings in development dependencies. The suggested
forced fix would downgrade electron-builder across major versions. The
lockfile is unchanged.

The desktop checks used sample logs, synthetic characters and local wiki
fixtures. Live gameplay, public writes, Linux behavior, signing and upgrade
installation remain unverified for this follow-up. The original release
results below describe the earlier builds.

## 1.1.0 Navigation, planning and Parse

The Windows Electron checks used isolated profiles and synthetic data. They
covered opening the correct loot source from Overview, copying a waypoint
and showing confirmation, native map and Parse overlays, combatant details,
gear comparisons, bank matches, quest planning, death recap and Item Check.
The clipboard check used a substitute clipboard. Item Check used a synthetic
examine window and wiki.

The desktop preview exercised all ten tour pages with default features,
checked button visibility, skipped a section, exited early and replayed from
Settings. The DOM tests covered hidden features, keyboard controls and focus
restoration. The viewer bridge test verified that a background path updates
the overlay snapshot immediately, including when a shortened map label
resolves to its full name in the owner.

The map tests exercised overlapping destination requests, fresh logged
locations, failed clipboard access, routing with the map disabled and
repeated starts on a synthetic floor. They do not measure performance in
a live game zone. Door state, real log frequency and map coverage still matter.
Amplified Haste remains excluded from upgrade rankings pending another reading.


## 1.0.28 Item previews and contributions

The production wiki parser passed 191 Itembox and 101 reader checks with
unsaved overlays. The staging pages and scripts matched both +11 readings
for Engineer's Ring and the +10 and two +11 readings for Wu's Fist of Mastery.
The native Windows capture workspace, using an isolated profile and synthetic
wiki, checked the hidden control at +10 and 210 HP versus 230 HP at +11.
The illustrated catalog example used a synthetic negative stat.

These checks cover the same-item Amplification model. The bonus from a
different donor has no independent in-game measurement.

## 1.0.27 Contribution review

Synthetic log entries covered explicit raid markers, numeric difficulty,
same-zone re-entry and self `/who` refresh. SQLite and host tests covered
held reports across restart, per-account decisions, all three choices,
bounded batches, unchanged retries and release of other eligible visits.
The native loot writer skipped unanswered, raid and unsure visits.
The schema-1 upgrade kept prepared retries byte-for-byte equivalent and
separate from held records. The SQLite worker in Electron also passed
legacy backup, restart, and account-isolation checks in a disposable profile.

Synthetic loot events against the December 12 catalog reproduced redundant
suggestions for Dirty Goblin Parchment and Fine Steel Rapier. Both documented
sources stayed out of the corrected queue. Mounted tests with a synthetic
wiki covered normal and raid gaps, an existing source, a missing source
field, and retrying a population check with another instance. The original
source observations remained unclassified.

An isolated Windows Electron fixture verified keyboard activation at the
focused control and layout at 480, 820 and 1120 pixels. Fourteen known kills
left focus and the draft write count unchanged. No live game session or
production wiki submission was used.

The 245 source checks passed locally. Focused reruns covered the final
decision reuse and upgrade cases. Native Windows checks also covered
discovery stability, the Parse view, and both release walkthrough steps.

## 1.0.26 Sebilis reports

Synthetic parser and collector checks covered the long and short zone
names, Solo and Group, a self `/who`, restored visit state and New Sebilis
Expedition. Both robe spellings retained their own observed base even with
opposing catalog aliases. The renderer fixture interrupted collection
after the first line of a two-line window. Its retry produced the same
event ID and payload for the first line, a distinct ID for the second,
and no new deliveries from a stale window.

The Windows Electron fixture showed one Old Sebilis source and separate
robe spellings at 1400 × 950 and 1024 × 700. All records were synthetic.
These checks made no production submissions.

## 1.0.25 drop upload timing

The Windows source test used a simulated clock, a disposable SQLite
database and a synthetic wiki. It delivered 10,052 observations in 101
batches over 101 simulated minutes. Calling both timers together produced
one submission each minute. Five new observations collected ten seconds
apart shared the next batch. Signing back in and toggling collection did
not advance that deadline. These tests made no production submissions.

## 1.0.24 item tiers in Drops

On Windows, `npm run test:feature-controls` passed in a disposable Electron
profile. The app parsed four keeper kills, a base ring and a +3 ring. Both
rows retained their exact item names and showed **2 drops / 4 kills** and
**50% observed**. A separate sentinel drop showed **1 drop / 1 kill**.
The 1400 × 950 and 1024 × 900 views were inspected with all three rows
visible. The fixture uses synthetic log lines and blocks public network
requests. It covers the desktop source build and leaves installed-game and
live upload verification separate.

## 1.0.23 loopback startup and preference migration

The Windows source checkout passed `npm test` with 1.0.23 release metadata,
Node.js 25.7.0 and PHP 8.3.36. The generated-worker build and all 245 ordered
source checks completed successfully.

On Windows, the Electron fixture seeded a disposable profile with an older
origin's settings and launched the app four times. A simulated `EACCES` on
the preferred bind led to one real retry
on an OS-assigned loopback port. The renderer opened on that port, restored
the saved view and custom trigger, and displayed the saved contribution
filters. A trigger deleted in the app stayed deleted across relaunches.
Character profiles, equipped gear and manual contribution drafts survived.
Legacy preference migration made zero HTTP requests to the old port.

Separate Electron fixtures covered retrying a failed preference read, using
temporary settings, and recovering data from an unknown historical port in
a synthetic Chromium profile. Opening Live Map mounted its viewer. An
overlay route request saved the destination and waited for the player to
open Live Map. The cause of the bind denial on the reporter's PC and recovery
of that installed profile still require confirmation.

## 1.0.22 discovery verification

In a local comparison using the December 7 data pack (11,456 items and 9,794
NPCs), the released 1.0.21 native verifier attempted 16 HTTP calls for 16
distinct synthetic missing item names. The 1.0.22 verifier attempted zero.
The same run took 2,548 ms and 170 ms respectively with a stubbed transport.
These timings include local catalog lookup and exclude network latency.

The focused verifier and live-cache tests cover passive lookup, explicit
review, shared reads, retained public source, cancellation, overload responses
and revision-based invalidation. A separate host fixture verifies that an
explicit review supplies evidence for the next passive check.

The mounted workspace and native verifier processed 1,000 synthetic gameplay
observations, an hour of simulated idle time, and twelve refreshes with zero
wiki HTTP requests. Checking one row requested only its title. A separate run
of 1,000 signed-out loot observations made zero account or source requests.
Thirty simultaneous native catalog lookups shared a single read and parse.
When the fixture wiki returned HTTP 429 with a 120-second Retry-After during
an edit, subsequent automatic preflights paused and the failed edit stayed
available for review.

## 1.0.21 release candidate — December 7, 2026

The implementation is based on released 1.0.20 plus log-audit commit `ecc247f`.
The completed implementation checks below precede the final 1.0.21 metadata and
capture commit; they are not final platform or public-release receipts.

The final candidate adds the owner-approved Kunark publication cutoff and
three reviewed native release captures. All 242 source gates passed in ordered
resumed runs after updating historical fixture clocks and renderer helpers;
the final native capture adds one syntax gate. The actual Contribute workflow
also passed its loopback-wiki fixture (ten synthetic edits, no image uploads),
and the focused era fixture passed three local previews with zero publications.
Both platform workflows require that focused era fixture on every release.

- The normal generated-worker build and all **239 ordered source gates** passed
  on the 1.0.20 base. Coverage includes exact historical/current pet enumeration,
  typed NPC identity versus item-title collisions, native publication checks,
  immutable observation batches, UTF-8 byte windows, line framing and actual-ASAR
  missing/stale-source checks.
- An isolated Windows Electron main/updater/CSP/browser-worker smoke test passed
  with synthetic data and external networking disabled.
- A local replay of 1,062,410 private records completed without parser exceptions.
  It recovered 46 item-loot events and 317,088 measured own shield damage while
  excluding identified players and supported generated pets from NPC evidence.
  No player log, private identity annotation, player screenshot or account data was committed
  or published. The aggregate method and limits are in
  [the feature audit](docs/LOG_PARSING_AUDIT.md).
- Synthetic native/HTTP fixtures verify that generated-name uncertainty cannot
  authorize automatic publication, reviewed manual exceptions remain bound to
  their plan digest, and old suspect batches retain their exact IDs, payloads
  and account binding with visible review status and normal retry backoff.
  Verified NPC name collisions remain eligible. Existing 1.0.20 canonical-zone,
  unknown-instance and manual raid-placement rules remain intact.

Before publication, run the final candidate's source and native checks and both
platform workflows. Windows and Linux must consume the same verified public
bootstrap and wiki-formula snapshot, pass packaged source/image/OCR and actual
observation-worker checks, and produce the complete checksummed asset set. The
unified publisher may publish only after both platform jobs pass. Record those
run URLs and the final source commit separately; none is claimed here yet.

Physical-game behavior, proprietary archives, installed-user upgrades, production
wiki authentication/publication and OS/compositor acceptance remain distinct
from these isolated fixtures. No game input, production content or installed
profile was changed as part of the replay.

## 1.0.13 candidate checks — November 21, 2026

The isolated client branch is based on released `origin/main` 1.0.12. The
following checks used synthetic records and disposable profiles; they did not
read an installed player's outbox or upload game/account data to production.

- `npm test` passed all **219 ordered source gates**, including worker builds,
  observation collection/storage/transport, feature and account boundaries,
  release documentation, screenshot hashes and actual-ASAR byte checks. A
  sequential Node runner preserves the original command list and fail-fast
  behavior while avoiding Windows cmd's command-length limit.
- `tests/drop-observation-sqlite.mjs` retained and drained **11,025 records**
  exceeding 16 MiB, preserved deduplication beyond 5,000 acknowledged records,
  and exercised byte-identical legacy backup, transactional activation/recovery,
  corruption and write failures, account/name isolation, exact pre-submit/ACK
  proofs and persistent rolling quota/Retry-After deadlines. A legacy 24-hour
  capacity backoff resets once during migration and drains through a healthy
  host immediately; subsequent SQLite hard deadlines survive restart/login.
- `tests/drop-observation-drain.mjs` drained **10,052 records to zero** in
  **101 bounded requests over 11 yielded cycles**. The original frozen batch
  went first, then unprepared rows sorted newest to oldest. Offline failures
  retained the identical retry batch; opt-out and feature disable made zero
  sends; signing into EoZ resumed without an hourly wait. Email, restriction,
  authentication/assertion, allowance and capacity errors showed their specific
  next action; foreign-account pending records stayed bound and explained which
  sign-in was needed.
- `test:drop-observations-native` passed with **Electron 43.8.3, Node 24.22.0
  and SQLite 3.53.4**, a hidden sandboxed renderer and no public network. The
  same migration/backup/restart/immutable-batch/account/newest-chunk checks passed
  from a disposable four-file ASAR containing the exact current package and
  three storage sources. Its worker SHA-256 was
  `32c8671443a275ba0213cfc37bdfb3596ef707a11684029add515e374b6e83ee`.
- Dependency audit passed the configured high-severity threshold; six existing
  moderate advisories remain. The SHA-256-verified bootstrap generation
  `20261121T073302Z-e2501d608b52` supplied 137 zones, 9,761 NPCs and 11,433 items;
  catalog and wiki-formula checks passed.
- Two version-owned Settings captures show the actual component in isolated
  Chromium with synthetic status/profile replies. They contain no player logs,
  installed profile or public wiki requests. UI regressions cover explicit login,
  default-off names, disclosure, capability/mismatch/feature handling, safe text
  and native status ordering.

Windows/Linux CI now requires both source and **full packaged-app ASAR** worker
migration checks, including release builds with extended UI checks disabled.
Full release-package/platform results and publication are separate pending
receipts. The local four-file ASAR proves worker/archive runtime compatibility;
it is not an installer test. Actual installed-user migration, live game behavior
and a real user's authenticated production upload were not performed here.

Previous `v1.0.9` candidate: tag generated and edited wiki pages with the page-only EoZ category before preview hashes and publication. Preserve manual source, sort keys, managed Character identities and image reuse; older untagged saved drafts require a fresh Preview. See [wiki page tracking](docs/WIKI_PAGE_TRACKING.md). Source, native, package and public-release receipts must identify the final commit.

Previous `v1.0.7`: choose two or three Character classes with checkboxes and automatically recognize the Default Stats tab or Default Modern stat panel. Preserve unfinished class choices and reviewed stat edits; unread or conflicting OCR values stay unknown for review. Existing private inventories and equipment-only sharing retain their contracts. See [the Character walkthrough](docs/CHARACTER_WALKTHROUGH.md). Final source, native, package and publication receipts must identify the released commit.

Previous `v1.0.5`: retire untouched historical trade captions when exact sequential catalog names cover at least half their words and a separate trade cue proves surrounding prose. Preserve real encoded item links, exact full titles, edited/OCR/loot/source-backed drafts and all raw evidence. Full archives keep false captions quiet; failed saves preserve the prior queue. See [chat item boundaries](docs/CHAT_ITEM_BOUNDARIES.md).

Previous `v1.0.4`: Character requests inventory and achievement exports together and loads both with one Import files action. Categories, explicit completion, objectives and progress counters stay saved per character; the wiki inspect adds a collapsible achievements section below gear/stats. Combined imports are atomic and do not poll in the background. See [the achievement guide](docs/CHARACTER_ACHIEVEMENTS.md) for ownership, limits and wiki activation.

Previous `v1.0.3` hotfix: keep Exaltations to their names and direct effects, including typed Focus effects and literal Worn labels. Exact local dataset refresh updates saved socket effects without changing private numeric data, tiers or recorded character totals; new wiki exports omit child stats and unrelated item fields.

Previous `v1.0.2` hotfix: accept Personal-Depot inventory export locations and preserve their storage provenance, quantities and physical copies across reimport and restart. Depot contents remain unequipped, and recorded character totals keep their existing source.

Previous `v1.0.1` hotfix: procedural chat identities, reversible untouched-caption cleanup, stable Discovery rows during proof renewal, and canonical outgoing wiki item formatting. The existing fresh-proof and protected-draft boundaries remain in force.

1.0.0 release integration uses the reviewed combined source tree and preserves all original feature test commands and historical captures. See [the 1.0 release record](docs/RELEASE_1_0_PLAN.md) for exact CI, package, formula and dataset receipts. Synthetic native tests do not establish installed-game or compositor acceptance.

0.9.10 release preparation: source/native synthetic receipts for overlay drag,
shared wiki cards, map trajectory/transparency, tiered item forms and persistent
fresh-evidence discovery flows are indexed in
[the release plan](docs/RELEASE_0910_PLAN.md). Final PR24–27 integration and
exact-head platform/package/publication receipts are separate gates. No dataset
producer run, installer execution, installed-profile edit or live-game
acceptance is implied by release-note preparation.

0.9.9: focused identity, import, update-planning and Character source regressions pass. The isolated native component checks match-card layout/dedup, gap filtering, compact source update forms, 350ms actual pointer hover/adjacent transitions, tier badge/focus consistency and unchanged recorded totals at ordinary/large text. These checks are synthetic; exact-head platform/package/publication receipts belong in docs/RELEASE_099_PLAN.md.

## 0.9.7 candidate: inventory export and observed stats

The current flow replaces the unreleased baseline-retry story: keep gear on,
import a fresh `/outputfile inventory`, then Open Inventory, Scroll down and
Click off buffs before reviewing the fully equipped stat panel. Totals are
recorded current values only; no gear/base/catalog addition or Character item
OCR. Optional reading uses 1 FPS. Missing wiki gear/augments leave public
slots/sockets empty and need reviewed contribution, sync and re-export.

The complete local `npm test` and dependency audit pass (zero vulnerabilities).
Actual native source/4K priority/Default Modern/hover/offline OCR suites pass with
1 FPS capture and Character stats-only purpose. Real main/preload workspace checks
pass fresh/malformed inventory IPC, known-only import, maximum resources with no
gear addition, approved wiki fixtures and PNG export. Actual isolated game-log
following with OCR disabled creates zone/NPC/item evidence; next-/loc proposals,
base-loot to tiered screenshot dedup, icon selection, previous/next review and
verified/edited field preservation pass without automatic wiki writes. Native
Character checks cover preparation, stale file handling, profiles, cancellation,
the retired-poll handoff and isolated Clear inventory. Three-process persistence
passes actual same-origin restart/cache upgrade/occupied-port fallback for all
four keys, with foreign-frame denial.

Exact-head Windows/Linux CI, installer and public artifact acceptance remain
release gates. Actual live-game accuracy of the new full scrolled stat pane,
foreground composition, OS-wide DPI and native Wayland remain manual. Synthetic
and saved-frame checks do not establish those live observations.

The separately prepared wiki display-only modifier update passed 41 unsaved
MediaWiki parser checks and a 590-check actual current app serializer roundtrip
with synthetic records, including recorded-only HP despite old baseline/gear,
all ten modifiers, distinct accuracy fields, unknown/zero values and dense known
augments. Its isolated component rendering passed at desktop/360 CSS px. This
is not a live-game or new package pass; template activation is separately held
for release coordination.

## Prior 0.9.6 inspect acceptance

The 0.9.6 character inspect work passes the full source suite, catalog relevance,
native walkthrough, deterministic real-canvas PNG export, and actual main/preload
capture/workspace checks against an isolated loopback wiki. The latter covers
24 slots, whole-tier controls, weapon augments in armor without double counting,
explicit clipboard OCR, filtered empty-slot add, and three interactive A/B/A
shares preserving two characters and unrelated discussion without PNG uploads.
Wiki-side unsaved MediaWiki parsing and DOM checks are tracked in its staging PR;
the actual app serializer also passed a 182-check two-character parser roundtrip.
No production wiki write, live-game recapture, Linux desktop session or new
public package verification is implied by these local synthetic checks.


## 0.9.5 durable Character inventory

The private installed-app audit found 26 journal item observations covering 16
normalized names. Seventeen were suppressed by saved removal aliases before
model intake; all 26 satisfied the recorded phase/source timing. The journal
contains emitted OCR text and parsed observations, not every sampled frame or
negative read, so this does not establish complete live tooltip recall. The
installed app/profile was read only, using allowlisted Character keys; no
private text, account data or player pixels enter fixtures or Git.

Focused model, walkthrough, view and host/renderer storage suites pass. The
actual main/preload storage fixture passes three separate Electron processes,
including upgrade cache handling and an occupied preferred port that forces
a new browser origin. Character values and visible equipment survive while an
ordinary localStorage marker does not; foreign-frame storage calls are denied.
A deliberate new walkthrough retains inventory while rebuilding placements and
the fresh No Equipment baseline. Old abandoned origins are not automatically
scanned for migration.

Both native Character and full-main workspace gates pass: trusted keyboard
tier/progress changes preserve focus and scroll, persist immediately and update
HP estimates; cross-session item reuse, explicit-copy choice, pass-scoped Rescan,
manual unequip stability, both Any slots and strict drag placement are covered.
The full npm test suite, dependency audit (zero vulnerabilities) and production
catalog relevance checks pass. Five actual synthetic UI captures were visually
reviewed and archived under 0.9.5.

Final review also reproduced malformed inner JSON in a valid storage envelope.
The adapter now preserves and write-blocks malformed/unsupported per-key data
before model mount; focused tests cover both keys, host/browser-only records,
startup seed attempts and unchanged originals.

The final native gates also pass equipped X and drag-to-inventory unassignment,
direct focused wiki search, and same-name/different-server Character Select.
Separate gear, metadata, baseline and flow survive selection/reload; switching
stops capture, explicit resume remains necessary and foreign-profile journal
rows cannot join an identically named item. Inactive profiles also reject
foreign or unsolicited stat proposals; an explicit current-profile screenshot
can supply a baseline without changing another character. The three-process actual-main gate
also restores both roster entries and active equipment across cache/port changes.

Final exact-head Windows/Linux and published-download results belong to the
release PR/private ledger after completion. Synthetic fixtures do not
establish all skins, transient live capture recall, native Wayland or production
wiki writes.


## 0.9.4 compact Character inventory

The scoped source/model/view checks and isolated native walkthrough passed.
The walkthrough exercises canonical names, one displayed tier, ambiguous match
selection with evidence preservation, known-only assignment, loose/equipped
physical identity, metadata and AA persistence, dynamic estimates and an actual
legacy unknown assignment excluded from totals. Compact 1024px and 20px-font
layout checks pass. Two actual synthetic screenshots were visually reviewed and
archived under 0.9.4; historical images remain unchanged.

Independent review found a mixed AC/ATK fallback issue: each stat family now
suppresses its generic value only when its own detailed components are present.
Unit regressions cover both partial-baseline directions. The compact resource
summary also selects one HP/Mana/Endurance row when maximum values are known.

The full `npm test` suite and dependency audit passed locally. The full-main
workspace fixture also passed against 0.9.4: offline PNG import, Character
matching/copies and persistence, sharing, reviewed loopback wiki plans and
partial retry. Additional full-app 13/20px screenshots were visually inspected;
fixture framing was corrected without changing production behavior.

Initial Linux CI exposed an older Modern OCR fixture that assigned bare OCR
cards without catalog identity. Its name/stat pixel assertions had passed.
The fixture now first confirms that rejection, explicitly selects independent
golden catalog records and checks observed text/stats/evidence/progress remain
unchanged before assigning. Both source and assembled-runtime Modern pixel
checks passed locally after the fixture correction; production code is unchanged.

Final changed-head Windows/Linux native/package CI and public-download
verification are required before publication is reported complete.
Exact results belong to the release PR and private publication ledger. Fixtures
do not establish all game skins, transient live tooltip throughput, production
wiki authentication/writes or native Wayland. The installed player profile is
untouched; no user/game pixels or new game artwork enter the repository.


## 0.9.3 live item recovery

The installed 0.9.2 journal contains actual item observations rejected after
Re-equip ended, while the walkthrough still displayed running capture. Native
full-resolution game pixels also reproduce a missed tooltip anchor. Reading
the same frame's complete tooltip region recovers its item and supported stats
in about 1.6 seconds versus 6.5 seconds for the failed full-scene read. This
single-frame comparison does not establish transient capture throughput.

A deterministic transition test also reproduces live-video reads producing one
frame's fingerprint with the next frame's PNG. The source now freezes once for
detector geometry, fingerprinting and encoding, following PNUT's coherent-frame
pattern. The regression and independent cleanup/throttle review pass. Native
fixtures match original PNG hashes, capture times and context within real tooltip
exposures, including multiple valid compositor variants; late heartbeats cannot
substitute for queued items.

A Windows CI trace also retained all three correct frozen tooltip images while
renderer PNG callbacks took 6.7 and 5.2 seconds and blocked admission. Encoding
now uses one same-origin browser worker; it receives only immutable pixels and
an opaque job ID. The source keeps original capture metadata and validates
context again before submission. Exact-head worker, native and package gates
are required; the earlier main-thread encoder passes do not certify that change.

Source changes, actual-pixel measurements and acceptance are tracked in
[LIVE_CAPTURE_RECOVERY.md](docs/LIVE_CAPTURE_RECOVERY.md). Private screenshots,
OCR text and profile projections are excluded from Git. Exact-head CI,
packaging and public release verification remain pending until recorded in
the release PR/private publication ledger. Historical results below retain
their original scope.

## 0.9.1 guided Character and overlay layout

The owner authorizes publishing the completed walkthrough, resizing, touching
docks and **Unlocked → Locked → Hidden** cycle. The active source map and gates
are in [CHARACTER_WALKTHROUGH.md](docs/CHARACTER_WALKTHROUGH.md). Every platform
must pass on the final changed head; exact CI/public-download results belong to
the release PR and private publication ledger. Earlier records below describe
their stated historical heads.

Local synthetic native checks exercise the complete guided flow at 1024px and
13/20px fonts, stage-scoped base reads, separate AC/ATK components, raw Haste
correction, durable manual edits and removal, ANY-slot review, source replacement,
and copy/save completion versus cancellation. Source capture tests retain the
Character session across transient failures and allow explicit lost-source
recovery. Actual Windows native checks resize all 32 panel edge/corner targets,
verify client hit tests, touching shared dimensions, resize following and cycle.
The full source suite, exact-ASAR contracts and physical 238-file OCR manifest
also pass locally. These fixtures do not establish live-client totals, all UI
skins, foreground-game compositing, production wiki writes or native Wayland.

## 0.9.0 feature observations and release scope

The owner authorizes completing PR11 and publishing 0.9.0. Final changed-head
CI/package checks and public asset verification are pending in
[the release plan](docs/RELEASE_090.md); the earlier runs below establish their
recorded baseline only.

[CI 39874322031](https://github.com/Maergoth/EQL-EOZ/actions/runs/39874322031)
passed the source, Windows native and Linux native/package jobs for feature head
`5b967c5` through PR merge `61fbaa8` against main `6937d35`.
[Windows installer 39874315883](https://github.com/Maergoth/EQL-EOZ/actions/runs/39874315883)
passed on that feature head. The Linux job used Ubuntu 22.04, Xvfb and Openbox;
its shipped-executable smoke explicitly recorded `installed:false` and
`waylandTested:false`. Both platforms passed exact-ASAR and packaged local OCR
checks. This does not establish an installed-player upgrade or native Wayland.

The combined source suite passed after merging 0.8.9 into the feature branch.
Native font/cache/map-loot regressions also passed against the combined app.
The [shared plan](docs/CAPTURE_CONTRIBUTIONS.md) links the implementation ledgers
for capture, wiki contribution and Character components. Actual isolated native
fixtures exercised local OCR and capture ownership, offline PNG import, current
blueprint review, hardened login cookies, guarded multi-page partial retry across
renderer restart, editable gear/augments, separate base/equipped values and PNG
clipboard/save. Loopback wiki writes used only synthetic state.

Final calibration of the supplied small private examine image yields observed
`Boots of the Long Road +10`, AC14, HP15, tier10 and size. Bounded item-name/stat
row follow-up reads preserve the original name alternative and raw text. Weight
loses its decimal and remains unknown; full character totals remain unverified.
Four existing combat/world screenshots yielded zero item/character proposals.
The optional current-frame calibration dialog has mouse/keyboard, saved-owner,
resize/reset and preview-cleanup checks, with actual native crop OCR exercised.
The history includes 29 versions/29 images and six current-version captures.
Details are in the release plan. This does not certify arbitrary
game skins/resolutions. Production login/2FA/CAPTCHA, live wiki contributions,
Linux portal/Wayland capture and installed upgrades remain manual acceptance.

An independent Character audit reproduced real epoch timestamps being rejected
by the stat-value bound. The correction retains capture/stat times and stable-
instance removal cutoffs across reload. Real-2026 replay/removal regressions,
share-host checks, the main/preload workspace fixture and deterministic canvas
exports passed locally after that correction. The inspected exports remain
1800 × 4032 / 366,581 bytes and 1800 × 4224 / 578,154 bytes. Linux CI Character
editor/share captures were also inspected. See the
[component audit](docs/design/CHARACTER_CAPTURE.md#090-platform-and-character-acceptance-audit)
for exact scope. Final-head remote checks must include this and later fixes.

## 0.8.9 pre-release observations

The full source suite passed on Windows before the release PR. Isolated native
fixtures verified 193 installed font families, selection of Calibri outside the
presets, main/four-overlay/viewer propagation, full process persistence and reset.
Unicode manual fallback and CSS quoting were checked without font downloads.
The font policy retains main-viewer pointer lock/fullscreen while denying its
font enumeration and unrelated device permissions.

A real Chromium cache regression reproduced missing Fonts across old process
restarts, then verified one-time eviction and current `no-store` responses. Live
Map tests selected eight normal drops and one same-name raid drop through the
real viewer iframe, checked matching tier tooltips and explicit actions,
rejected a sibling iframe, and kept the eighth drop reachable at 1024 px / 20 px
text. Main and Intel changed-value colors were inspected.

Swing engine/UI/native fixtures verify off by default and explicit opt-in.
Countdown tests cover five-second installation, cancellation, Later-to-download,
pending IPC, restored packages, installer errors and Linux's manual handoff.
History checks cover 28 releases and 23 version-owned screenshots, unread skipped
versions, reviewed image hashes and exact packaged bytes. Captures use synthetic
records without player logs, game archives or account data.

Windows/Linux workflows repeat source, native and packaging gates, including
installed-font access in the verified ASAR. Record CI outcomes and published
asset digests in the release PR after completion. These observations are not
foreground-game, physical-DPI, native-Wayland or installed-upgrade certification.

## 0.8.8 font controls and Linux

The owner requested font-family/base-size options and a Linux release from the
same repository, then authorized publication after completion. Source ownership
and required platform checks are recorded in [FONTS_LINUX.md](docs/FONTS_LINUX.md).
The candidate keeps Windows and Linux on one version and shared verified wiki
bootstrap. Tests/builds/captures run in GitHub CI; the owner's local application
is not run or installed for this work.

The [Windows package build](https://github.com/Maergoth/EQL-EOZ/actions/runs/39862378605)
and [Linux package job](https://github.com/Maergoth/EQL-EOZ/actions/runs/39862385659/job/120116045766)
passed on candidate `74d9cbd`. Both ran the full source suite, catalog relevance,
actual Electron native-window/session checks, map sizing, software WebGL camera
and file-isolation checks, and appearance controls. Font checks exercised 10/20
px with 0.75/1.75 panel multipliers, bounded menus and controls at a non-maximized
1024px main window, Triggers auto-height, canvas labels, active timer identity/
deadline retention, renderer reload, process restart and Reset fonts. Review
also retained native panels' `connect-src 'none'` with deterministically generated
font presets and matched Linux names to the pinned builder's real expansion.

Linux produced AppImage/deb artifacts and launched the original packaged binary
with its original ASAR, sandbox intact and isolated XDG/profile directories.
The real packaged app selected a synthetic Proton path, read appended log damage,
zone and location, exposed four native panels and opened its real tour dialog.
The appearance harness additionally ran against exact packaged ASAR sources.
Windows produced the NSIS installer with its existing identity and updater flow.
Exact source/image/bootstrap byte checks passed on both platforms. Both included
manifest `20261022T000652Z-ecd7d8648c90`, pack `wiki-20261022T000157Z`, with 124 zones,
8,679 NPCs and 11,270 items; the production refresh policy is unchanged.

The [release PR](https://github.com/Maergoth/EQL-EOZ/pull/9) records final-head
checks after the capture/download-note follow-up. One publisher waits for both
platforms, supplies one verified bootstrap to both, validates package checksums,
and publishes the complete asset set together. It generates direct Windows and
Linux download links and refuses to replace published artifacts on reruns.

Ubuntu 22.04/Xvfb/Openbox establishes an X11 baseline. Native Wayland, foreground
game/compositor behavior, OS clipboard capture and complete installed upgrades
remain separate acceptance. The Linux binary smoke is not an AppImage mount,
deb installation, distribution-wide certification or installed upgrade test.

## 0.8.7 Triggers, sessions and complete Intel

The Timers workspace/native panel is now labeled Triggers while keeping its
existing view IDs, storage keys, definitions and deadlines. Rune grants appear
under Healing as capacity granted, separately from actual healing/HPS and
measured incoming damage. A manual New session clears parse/encounter/loot
totals at the consumed log cursor while preserving partial lines, profile,
location, Intel identity, trigger/discovery owners and their replay guards.

The reported missing Hate drops originate in wiki NPC `known_loot` entries
without matching item `dropsfrom` entries. The matching producer now reconciles
both directions against canonical exported item pages, with exact instance
scope and public NPC revision/field provenance. It does not generate item stats
or rewrite articles. Counter fixtures ensure existing joins are not counted as
new and repeated merges add nothing; internal-case title collisions remain
distinct. The catalog gate requires the refreshed capability plus Vicar's 11
documented items and Lord of Loathing's Diamond Rod/Wand of Conflagration.
My Class still enforces class eligibility but retains equippable click/worn/
focus-effect gear that lacks numeric stats.

Intel mob actions overlay the existing name row, with keyboard access and no
hover reflow. Name/icon tooltips use bounded local item metadata and the shared
tier/base values; the viewport-constrained popup supports scrolling. Raid and
normal sections have explicit disclosure state that survives heartbeats, tier
and search changes; a fresh named focus can reopen its matching section.
Plane of Hate's native map starts/resets at Z 120, preserving manual overrides
and unknown-Z markers. An unknown-height inspection uses the selected slice
for its estimated camera ground ray; known wiki Z remains authoritative.

Authored checks cover the actual owner split/cursor/backfill functions, parser
totals, trigger-state preservation, trusted native command, enriched snapshot
bounds, rendered row geometry at tier 7 and multiple font scales/widths,
name/icon/stat-popup interaction, disclosure/focus transitions, healing rune
placement and logged Hate/default/manual-slice behavior. Execution and captures
run in GitHub CI. No local app tests/build/install are used. Live game focus,
actual Hate ceiling geometry and a complete installed update remain separate
manual acceptance; the Z 120 presentation default does not change collision data.

The follow-up Fine Steel Rapier report concerns the main app. Its published
record has an exact name/wikiTitle and numeric stats. Item-browser pictures
lacked hover hooks, while unconditional Item/NPC list reconstruction could
detach a hovered target during live updates. Both name/icon surfaces now share
the local tooltip path; unchanged presentation keeps its DOM, required redraws
rebind an active item, and real pointer motion can recover a dismissed target.
Native CI exercises trusted main-window name/icon hover, keyboard focus,
preserved Wiki links and active tooltip/DOM retention through a logged rune.

The refreshed public dataset is `20261022T000652Z-ecd7d8648c90`, with 124 zones,
8,679 NPC records and 11,270 item pages. All NPC identities/locations and
source-independent item metadata remain unchanged, and all 21,440 prior source
identities remain. Reconciliation adds 23,151 source variants to 1,997 items;
the actual differences match producer counters. Vicar has 11 normal-source
items; Lord of Loathing has five items in each normal/raid source variant.
There are no raw markup names, exact duplicates or unjoined known-loot sources.
The raw audit flagged nine evidence/stat-article differences. All eight exact
public revisions were independently reviewed: four existing internal-case NPC
article pairs explain those nine entries. Loot provenance identifies the actual
article, independently of the case-folded stat winner. The private review keeps
these exact exceptions; unrelated revision/title mismatches are not waived.

Wiki producer PRs #47/#48 passed their source checks and separate deployments;
the installed producer SHA-256 matched `1f74b8209cde131049d756c177845e062f6a43be7925d5be8832be43c0cc7cf3`.
The first export exposed a separate 128 MB CLI validator limit. Wiki PR #49
passed [CI 39696823387](https://github.com/Maergoth/EQLWiki/actions/runs/39696823387),
including 71 producer, 111 raid/presence and synthetic actual-wrapper checks.
Its reviewed 768 MB/stdin validator was explicitly installed with a private backup
and exact hash verification. The second complete candidate passed that actual
validator and the reviewed audit before publication through the existing syncer.
GitHub API/raw manifest delivery agreed; the public 3,792,469-byte gzip matched
SHA-256 `ab756d21c86dac9373ee1b098f767d9a3762818bb8fd2a8efa4c07aa38695061`.

The unified refresh follow-up uses hourly host eligibility checks with a 24-hour
successful-completion guard for expensive exports/staging database copies.
The app checks the published manifest at startup, hourly while open and on
manual sync. One in-flight operation owns those requests; completion schedules
the next attempt even after failure. Settings distinguishes successful checks,
dataset generation and downloads. Authored CI regressions cover overlap, offline
last-good retention, completion-relative scheduling, shutdown and status display.
Private staging database replacement retains its separate recovery/access rules;
it is not a public dataset or a database backup published to clients.

[GitHub CI 39698239325](https://github.com/Maergoth/EQL-EOZ/actions/runs/39698239325)
passed full Linux/Windows source, production catalog and native Electron gates
on `1b937de`. The Intel geometry check uses a focused native document and trusted
Tab/Shift+Tab, retaining strict same-row/no-reflow/full-button bounds. An inactive
window probe confirms that changing `activeElement` alone emitted no focus events.
Main hover checks use trusted pointer delivery with frame/departure settlement,
then actual logged considers change the NPC card from level 30 to 35/36. Duplicate
drop removal hides the old hover; keyboard focus restores the exact source row.
Shared parse splits preserve trigger deadlines, and Hate slicing/unknown-height
camera plumbing pass the existing native gates. Updated bundled/README captures
come from this run and were visually reviewed; all data and geometry are synthetic.

Unified refresh Wiki PRs #50/#51 passed
[staging CI 39697959120](https://github.com/Maergoth/EQLWiki/actions/runs/39697959120)
and [isolated production CI 39698086772](https://github.com/Maergoth/EQLWiki/actions/runs/39698086772).
Their separate staging and
[production deployment 39698214062](https://github.com/Maergoth/EQLWiki/actions/runs/39698214062)
passed. The installed producer remained byte-identical. The private refresh wrapper
was explicitly backed up and installed, with SHA-256
`8afc2c480d9b95982bbf4b6658cd6da9d69760707a1930f0d9f2bcaca4a4d171`.
Its completion marker was seeded from the verified dataset publication, and an
actual `--if-stale` invocation skipped without rebuilding. Only the existing EoZ
cron entry changed; all other cron entries matched their prior bytes. The default
branch staging workflow is active with its hourly schedule; its first scheduled
execution has not been observed as part of these checks. Explicit manual staging
refresh still means a full replacement and retains its existing recovery rules.

## 0.8.6 map interaction and Intel source repair

The live 0.8.5 report exposed gaps in the earlier synthetic acceptance checks:
keyboard focus revealed the header, but did not prove mouse hover over its
Windows drag region; substituted folder/archive setup did not exercise the
loader's complete support-file requests. The new header uses a full-width
pointer surface with a separate drag grip, and the loading regression must use
the real configured directory and file hydration code.

Source inspection confirms `filesForZone` includes `mp3index.txt` for S3D and
EQG, and reads EQG asset-list text. The 0.8.5 Map policy rejected those paths.
The selected local installation contains `mp3index.txt`; no game file was
changed or published. Execution remains in GitHub CI per owner preference,
with physical game input and complete proprietary-zone acceptance separate.

The Intel screenshot also exposed raw `Loc` and `VeliousGray` templates in item
drop sources, which Intel projects into mob rows. The reported 0.8.5 pack
contained 145 template-shaped drop sources (64 location notes and 68 styled
labels among them), and 173 sources with raw template/link markup in total,
while its actual NPC records have no template-shaped names.
The producer must interpret supported style/link syntax, exclude annotation
templates and resolve styled zone headings before associating drops. The live
producer and filtered dataset require their separate reviewed deployment and
refresh; changing the desktop alone does not repair existing cached records.

[GitHub CI 39687241470](https://github.com/Maergoth/EQL-EOZ/actions/runs/39687241470)
passed source and Windows native checks on `aca75f6`. The Map test uses trusted
Electron pointer input over the title at 260/460px in both lock states, checks
same-row geometry and Follow clicks/exit collapse, then checks real Tab focus.
The loader test restores the actual configured folder, hydrates S3D/EQG support
files over the restricted bridge and delivers native Files to the shipped parser
Worker. Empty synthetic archives deliberately produce no geometry; camera/WebGL
assertions then use synthetic geometry. No proprietary archive render is claimed.
Current tour/README images were collected by that run and visually reviewed.

The matching producer passed both PHP source harnesses in wiki PR #43 and the
isolated production promotion #44. Production deployment
[39687256914](https://github.com/Maergoth/EQLWiki/actions/runs/39687256914)
passed; the installed producer hash matched the reviewed source. The structured
follow-up in #45/#46 also passed its PHP checks and isolated staging/production
deployments; the final installed SHA-256 was
`f2335fffc7704a3546666c0fd99462bde7920796fcbcf04ec8cfc307c1dce9bb`.

The complete source audit found one valid structured `ItemWhereRow` association
among the remaining malformed entries. Narrow positional parsing preserves its
Zone/NPC fields, including balanced multiline/piped/numeric arguments and explicit
instance anchors. Area/Loc links, commented rows and unrelated transclusions do
not establish sources; a row cannot change the surrounding list's zone. Wiki
PRs #45/#46 carry the isolated follow-up and matching PHP regression fixtures.
The production-catalog gate also rejects raw template/link markup in NPC and
item-source names. An older cached production pack must fail this gate before
an installer can publish; a successful source-only fixture is insufficient.

The existing low-priority host refresh rebuilt the full filtered pack. A
before/after read-only audit found zero raw template/link NPC or source names
(previously 173 malformed sources), preserved all NPC identities/locations and
confirmed the Book of Souls, Slowstone Amber and Tiny Brass Shuriken associations.
Exact same-zone/instance NPC source joins increased from 18,350 to 18,915. Two
existing normalized NPC alias collisions are unchanged. The item metadata flags
were reviewed against 90 public revisions: all 45 old/new item pairs reproduced
exactly through the installed producer. Newer wiki edits and two existing
redirect consolidations explain every difference; no article edits were made.

The reviewed [public dataset manifest](https://raw.githubusercontent.com/Maergoth/EQL-EOZ/dataset/manifest.json)
is `20261021T225644Z-29f86651a9b9`: 124 zones, 8,679 NPC records and 11,270 items.
GitHub API and raw delivery agreed; the published 3,155,997-byte gzip matched
SHA-256 `5aea0f63f5942f29ffd37f27ab060e53734392442884f32579a5187568e74109`.
Installer bootstrap/catalog and exact packaged-content checks remain required
on the final release commit.

## 0.8.6 explicit silent restart/update

The explicit **Restart to install update** action replaces the second native
confirmation and normal setup wizard. Source inspection of the pinned
electron-builder 26.15.3 NSIS templates establishes `/S`, `--updated` and
`--force-run`, with the unquoted `/D` argument last. The launcher uses no shell,
preserves the running installation directory, and matches its canonical path
to the existing application's fixed HKCU/HKLM registration before choosing scope.
An ambiguous registration, or a machine upgrade that would remove a separate
user copy, keeps EoZ running with manual recovery guidance.

Regression coverage checks registry identity against the pinned builder, scope
selection, custom paths with spaces, fixed launch arguments, accepted-spawn
ordering, failed-launch retry, re-verification and duplicate click suppression.
The main-frame-only IPC boundary remains intact. A disposable Windows CI
fixture roundtrips a real non-ASCII HKCU install path through the fixed UTF-8
registry reader and canonical resolver; it refuses existing values and cleans
up its own value/key. Ordinary local runs skip that fixture. Other coverage
uses launch/registry mocks and Electron UI/IPC checks, not an executed installation.
OS security/elevation prompts, cancellation after process handoff and a complete
installed silent upgrade remain separate Windows acceptance. The owner's local
build and profile have not been upgraded or used for these checks.

## 0.8.5 native Map and Intel workspace

This slice adds a collapsing Map header, Reset/default view, matching monster
name/marker hit targets, on-demand Top/First modes in the native window, pinned
Intel tier/class controls and source-specific first-person camera previews.
The source and security map lives in
[OVERLAY_MAP_WORKSPACE.md](docs/OVERLAY_MAP_WORKSPACE.md).

Regression coverage is authored for GitHub execution: exact source identity,
camera-only focus without changing logged position, shared tier persistence,
header/hover/keyboard behavior, label hit rectangles, Map-only request policy,
stale iframe cancellation and actual Electron wiring. The additional viewer
reuses the shipped parser/rendering code; synthetic camera/scene fixtures do
not prove every proprietary zone, physical pointer-lock comfort or game focus.

The owner requested no local test/build/install runs. Current UI screenshots
are collected by GitHub's synthetic Electron fixture and reviewed before
packaging. All existing source, native-window, worker, discovery, catalog and
exact ASAR source/image/bootstrap gates remain required.

[GitHub CI run 39658890201](https://github.com/Maergoth/EQL-EOZ/actions/runs/39658890201)
passed on `f5df94e`: Linux/Windows source suites, production bootstrap/catalog,
desktop worker/CSP, window lifecycle, map sizing, native Map WebGL/cameras/file
isolation, native overlay session/UI and inline discovery checks. Its real
Electron captures were visually inspected and copied into the README and tour.
The name-target check observes actual canvas text and dispatches renderer
pointer events because its native windows stay hidden; it does not establish
physical OS input or foreground-game compositing. The Intel check covers
name-only action activation, pointer travel, keyboard focus and anchored
filters while the list scrolls. Final packaged contents remain a release gate.

## 0.8.4 window and map follow-up

The initial focused checks reproduced the map-footer clipping in the current
build: at 1024×700 the footer was below the embedded frame. The responsive
shell and wrapper now fit the footer at 1100×760, 1024×700, 900×600 and emulated
125/150% renderer scaling. These are renderer measurements, not physical OS DPI
or second-monitor acceptance. Local Map zoom retains its player-follow basis.

The initial disposable-profile Electron lifecycle check passed native framing,
Settings IPC/persistence, normal placement behind maximization, immediate Quit
flush, deferred startup maximization, foreign-renderer denial, and taskbar
fallback when tray creation fails. Unit coverage checks negative-coordinate
monitors, removed displays and unrestricted dragging between monitors.

Current routing was separately verified with two actual Mistmoore wall detours,
including a candidate recovery without an established fallback. Both routes
passed full decoded-geometry validation with zero violations; see the
[rejection audit](docs/ROUTE_REJECTION_AUDIT.md). The routing modules are
unchanged between tagged 0.8.1 and 0.8.3. This is evidence of current detour
support, not a fix for the unlocated original target.

Later additions cover the native Z slider/tolerance with unknown-Z markers,
raid-first Intel, the green update header action, Settings repository link and
the packaged screenshot tour. The source suite, actual Electron lifecycle,
map-layout, native-overlay and discovery checks are required in GitHub CI;
the user requested no further local test/build/install runs. Documentation
captures use a disposable synthetic profile. The release also requires current
catalog and exact source/image/bootstrap ASAR checks.

Production bootstrap refreshed for this slice:
`20261021T101150Z-dd346c8cc55d`, 124 zones, 8,679 NPCs and 11,270 items;
production catalog relevance passed. The dependency audit gate passed without
adding a runtime dependency. Physical game focus, monitor/DPI changes and live
movement retain their manual acceptance limits.

## 0.8.3 map, intel, triggers and inline wiki notices

The full source suite passes, including dynamic Raid Instance section fixtures,
normal/raid identities, complete lazy drop replies, catalog completeness,
regex worker timeouts/recovery, capture/Ignore authorization, fifteen-second
notice deadlines and hover/focus holds. Source review also recovered stale
map-root races and rejects an incomplete file inventory instead of claiming a
map is missing. No runtime dependency was added.

The actual Electron native-window smoke passes with a synthetic layered map,
twelve normal drops versus two raid drops, consider selection/expansion without
window activation, regex match preview and live named captures, Taken totals,
hidden-owner continuity and cumulative Classic/Velious item filtering. All
First/Top/Map controls are contained by the main map page. The worker/CSP smoke
passes with JavaScript evaluation blocked and the WASM route worker available.

Read-only parsing of the selected local client Maps directory matched 123 of
124 catalog identities after the Kerra Island `kerraridge` alias correction,
covering 862,469 lines and 4,358 labels. New Sebilis Expedition has no matching
client map in this installation. Missing maps show an explicit fallback;
markers never fabricate a validated route. Game files and raw logs are excluded.

The discovery smoke uses a synthetic capture source and an in-memory clipboard
spy. It verifies explicit capture, copied pixels and instructions without
touching the user's clipboard or reading the desktop. This is separate from a
physical game screenshot, foreground/DPI, click-through or audio-device check.
Known named targets continue to use log text; screenshots do not drive parsing.

The reviewed wiki producer reached staging in EQLWiki #39 and production through
the separate scoped promotion #40 (`cc70c432`). Deployment succeeded; the installed
producer matched the reviewed Git source hash. The prior filtered manifest/gzip
pair was preserved before the existing low-priority refresh job published
`20261021T095417Z-c7004672e0f3` to the dataset branch. This export contains 124
zones, 8,679 NPC records (117 raid variants), 11,270 items and a complete public
presence index (8,159 NPC names, 11,259 item names and 26,342 titles). King Tranix
remains raid-only; Fire Giant Warrior retains both variants; Robe of the Kedge
retains raid and normal-zone sources. No database pages or host scripts changed.

The local 0.8.3 NSIS build passes exact-source ASAR validation against that freshly
fetched bootstrap, including the map renderer, regex worker, discovery UI/host,
timer editor, and native preloads. The installer remains unsigned. Physical
game/DPI/audio/desktop-capture checks and installed upgrades are distinct from
these build and synthetic checks. Earlier 0.8.2 observations remain historical.

The first public Windows build stopped before publication when its normal
8.3 TEMP path was rejected by a lexical cache-path comparison. The updater now
checks requested directory components for symlinks/junctions and pins normal
paths to their canonical spelling. Twenty-six updater tests pass on Windows
Node 22 and Node 25, including a distinct real 8.3 alias, case variants,
verified handoff, restore and redirected-parent rejection. PR CI now runs the
entire source suite on Windows as well as Linux before release.

The follow-up producer ordering fix passed wiki staging #41 and scoped main
promotion #42 (`c1fe84d2`). Its installed source hash was verified after a
successful deployment. Only NPC ordering changed in the fresh filtered public
export; an unordered content digest, round-trip check and unchanged counts
proved every field and NPC record was preserved. Normal coordinates for 25
shared NPCs survive older clients' last-record-wins behavior again. The existing
publisher/syncer published `20261021T101150Z-dd346c8cc55d`; that verified pack is
the final 0.8.3 bootstrap. Catalog and artifact gates reject the earlier unsafe
ordering. The previous filtered manifest/gzip pair remains available privately.

## 0.8.2 application updates, native overlays and timers

The dependency-free updater has 22 mocked lifecycle/network/IPC checks plus
renderer checks for progress, cancellation, Later, explicit install action,
retryable error visibility and stale responses. Independent review identified
and verified fixes for hidden retry errors and redownloading changed/missing
staged installers. Actual Electron smoke exercises the preload API and Settings
controls in unsupported development mode while retaining the worker/CSP check.

The full test suite, both 8/8 route corpora, production catalog relevance (64
Befallen/MNK items), and the high-severity dependency gate pass. The existing
eight moderate builder-chain advisories remain; no new dependency is added.
A read-only unauthenticated GitHub check selects the actual v0.8.1 installer
and valid asset digest for a simulated 0.8.0 client, and correctly finds no newer
release for the 0.8.2 candidate. It downloads or executes no installer.

Local Windows NSIS compilation and the expanded exact-source ASAR gate pass
for 0.8.2 with production snapshot `20261021T062421Z-830bd5a89bfa` (124 zones,
8,645 NPC records, 11,262 items). The ASAR exact-source gate includes the updater, isolated native host/preload,
parser/timer/session/controller modules, panel HTML/CSS/JS and Settings markup. The installer reports `NotSigned`
and was not installed or used to perform an upgrade.

The overlay implementation now creates four actual independent transparent
BrowserWindows: Parse, Zone & loot, Consider and Timers. Twenty-one mocked native
checks cover bounds/default grid, trust, independent preferences, lock versus
passthrough, unavailable recovery controls, stale/crashed owner, explicit recovery
and route actions that span a zone/opt-in change. Renderer tests cover complete
parse aggregates, scopes, escaped dataset text, timer forms, scaling/opacity,
menus, recovery and command-error visibility. The source map is retained in the
[PNUT UX plan](docs/PNUT_UX_PLAN.md).

Timer tests cover manual/repeat and sleep/restart phase, pause/resume/reset,
literal triggers, kill-based deadlines, zone filters, malformed saved data,
capacity, replay guards, valid original timestamp freshness, initial history,
character/log changes, own melee hits/misses, same-second deduplication, special
exclusion, casts, delay seeds, idle reset and faster/slower estimate changes.
Snapshot tests prove bounded UTF-8 payloads below 2 MiB preserve aggregate
damage/healing/rune totals, action counts and timer deadlines; raw lines and
paths are omitted. No runtime dependency is added.

`npm run test:native-overlays` passes using the real desktop bootstrap and
separate native handles with an isolated profile and synthetic log. It proves
four frameless/transparent sandboxed windows, independent bounds, locked
interaction, native passthrough/recovery calls, real preload IPC, storage isolation and CSP
rejection of direct HTTP API access, a shared
140-damage parse and two timers using an isolated synthetic dataset/icon,
editor values across timer paints, error
feedback, panel reload/recreation and continued parsing with the owner hidden.
Five synthetic compositor captures were inspected: parse, intel, consider,
timers and the main controller. They were captured at this desktop's 1.5 device
pixel ratio, not a complete OS-wide DPI matrix.

The native test keeps windows hidden and captures their actual renderers. It
does not click through a foreground game, establish foreground focus behavior,
exercise physical monitor removal or sleep, or validate live log wording.
Native docking and another 3D map window are not implemented. Installed upgrade
execution also remains untested; use the updated [Windows checklist](docs/WINDOWS_MANUAL_TEST.md)
for those checks. Building/hash-checking an unsigned installer does not prove
installation or signing.

## 0.8.1 integration audit

Checked October 21, 2026 on Windows. `npm test` passes, including Range/class
parity, exporter zone aliases, actual-wrapper routing, 15 dataset/runtime
checks, supported stair flights, certified drops, and exact endpoint guards.
The regressions reproduced failures before their fixes. Both synthetic route
corpora remain 8/8; no routing engine promotion is included.

The corrected producer/catalog passed staging and production deployment.
The subsequent live-wiki export published
`20261021T062421Z-830bd5a89bfa`. Bootstrap SHA-256/schema checks pass for 124
zones, 8,645 NPC records, and 11,262 items. It recovers 750 previously unzoned
NPC pages (19 remain unresolved) and normalizes all 712 `ALL except` records.
`npm run test:catalog` passes with 64 Befallen/MNK items. A rebuilt Windows
ASAR contains exactly the fetched bootstrap bytes and tested runtime sources.
Direct final-data checks confirm the repaired explicit/multiple-zone records;
all represented NPC pages and revision IDs are preserved. See the
[integration audit](docs/INTEGRATION_AUDIT.md) for exact provenance.

The follow-up [map validation](docs/MAP_VALIDATION.md) uses the actual Electron
renderer and bundled workers against five local zones. The
[destination-only audit](docs/ROUTE_REJECTION_AUDIT.md) repeats the original
14 paths/14 markers and adds eight verified probes: **36 requests, 20 valid
paths, 16 markers, zero displayed violations, and exact endpoint matches**.
It recovers real Mistmoore/Kurn drops, corrects ramp candidate completion, and
tests supported stair flights. Twenty-seven view/scale captures cover
Mistmoore, Commonlands, and Befallen at emulated 100/125/150% renderer scale.
Loader, readiness, body-clearance, stale route, hidden framing, and browser
WASM-policy regressions are repaired. No client files, raw logs, generated
geometry, or packs are committed. These results do not establish live game
movement, dynamic doors, complete safe-route coverage, or OS-wide DPI behavior.

`npm run test:desktop-worker` runs the real desktop response policy and browser
worker in isolated Electron: a synthetic route succeeds with zero violations
while JavaScript string evaluation remains blocked. Windows CI and installer
build workflows enforce this check. Focused regressions cover queued loads,
exact archive selection, async app/route ownership, deferred viewport fitting,
walls/ceilings/narrow passages/drop clearance, and redacted rejection reasons.

Electron 43.8.3 and compatible transitive updates clear all high findings;
`npm run audit:deps` passes with eight remaining moderate builder-chain
advisories. `npm ls --all` passes. The packaged-artifact check now additionally
requires the tested app/map/class/scaling/desktop source bytes in the ASAR.
The unpacked Windows build, NSIS compilation, and `npm run test:artifact` pass with the fresh
production bootstrap, all new runtime modules, and the 759 KiB worker checked
against current source. The generated installer reports `NotSigned` under
`Get-AuthenticodeSignature`; installation and the interactive game-client
matrix were not exercised.

## Prior 0.8.0 validation context

Validated in the build environment on 2026-09-05 UTC.

## Automated checks

- `npm test` passes.
- Parser/scaling/con tests and folder/log-selection filesystem tests pass.
- Inline Zone Viewer module validation and `node --check` pass for first-party JavaScript.
- Focused contracts prove intel-first Minimal defaults, removal of its destination surface and legacy CSS/JS hooks, optional map/row-routing controls, class-stat loot eligibility, lazy current-zone archive hydration, WLD material-group cursor alignment, one-row viewer chrome, fly initialization, Succor reset, worker-first routing, persistent cancellation, and repeating texture sampling.
- Static UI validation confirms the removed overview surfaces stay absent, all three map modes persist across window modes, Settings owns the EQ folder, route/readiness surfaces exist, routine browser alerts are absent, and retired naming is absent.
- Release validation confirms the current package/lock/changelog version, required production data, optional certificate handling, and Authenticode verification whenever signing is enabled in either Windows workflow.
- Release validation requires the first successful `main` build of a new `0.x` version to publish one immutable-tagged GitHub prerelease, while repeat builds at the same version preserve that release and explicit `0.x` tags remain classified as prerelease.
- Item scaling tests cover standalone DMG, static Cold DMG, Ammo +10 Range/tier, and negative-stat recovery.
- Con-color tests cover modern blue/light-blue/green/gray boundaries plus white, +1 through +3 yellow, and +4 red.
- Exporter checks require schema v3 and exercise two-coordinate, three-coordinate, template, and multiple-tuple location fixtures when PHP is available.
- `bash -n` passes for the dataset refresh/publish/GitHub-sync shell scripts.
- Bundled JSON files parse successfully.
- The bootstrap script validates manifest shape, gzip SHA-256, decompression, and schema v3 before embedding a production snapshot.
- Runtime dataset checks now target the GitHub `dataset` branch rather than eqlwiki.com.
- The exact side-by-side Mistmoore capture is fixed as a regression: the app Map HUD must show `X -222.75, Y 125.50, Z -154.10`, and its canonical-world and client-map-file paths must resolve to the same viewer point.
- The exact multi-player Legends `/who` capture is covered: another player's row is ignored, the current character's row emits one zone transition, the volatile instance number is removed, `mistmoore` is retained for catalog/archive resolution, and a repeated row does not reload the zone.
- The reported coordinate regression is covered end to end: displayed Mistmoore `/loc -330, 120, -178.13` normalizes to world `X 120, Y -330, Z -178.13`, projects to the real map's Succor anchor around `X -120, Y 330, Z -180`, and both paths reach the same viewer point. A Befallen Succor anchor independently guards the same no-swap `(-world X,-world Y,Z)` rule.
- Location and named-destination grounding are release-checked to start at the trusted Z rather than a 24–35 unit offset that could select Befallen's next floor.
- Legends rare-creature/scowls consider wording is covered with the reported Soldier of V Zher line and clean-name assertion.
- Directed route-policy tests allow exactly +6 Z, reject greater climbs, allow exposed drops of any height, and reject drops through an overlapping upper floor.
- UI checks require the four-step readiness rail, the full-view destination planner, no Minimal-view destination form or stale styling/hooks, list-driven optional Route actions, NPC waypoint-copy affordances and clipboard bridge, current-zone item scope, keyboard Itembox access, and player-centered Top/Map restoration.
- Movement tracking tests cover first-sample behavior, recent-step heading, jitter/duplicate suppression, reversal, teleport rejection, and active-map/route polling cadence.
- Route-guidance tests cover nearest-segment projection, remaining distance, right-turn detection, opposite-facing recovery, off-route recovery, arrival, and absent-path behavior.
- The asset-free route corpus passes 8/8 expected outcomes (100%) with zero segment-policy violations across outdoor, indoor, stacked-floor, ramp, closed-door, exposed-drop, and illegal-ascent topology fixtures.
- Every corpus fixture emits finite typed triangle buffers with in-range indices and upward-facing winding; route requests retain their start/goal anchors, closed doors have no bridge geometry, and exposed drops emit exactly one directed off-mesh link.
- Pinned `recast-navigation` 0.43.1 passes the same 8/8 shared geometry outcomes; Detour partial paths are treated as no-path rather than displayed.
- Sparse candidate paths are projected back to supplied collision surfaces, then independently sampled through a worker-local X/Z triangle index; routes that leave the surface, exceed the +6 upward climb, or reverse a directed drop fail closed, and a broad-surface fixture protects triangles spanning many index cells.
- Viewer collision-export tests apply mesh world transforms, preserve upward winding under mirrored transforms, exclude props, reject non-finite/degenerate triangles, support cooperative cancellation, crop only the route corridor, cap route payload size, and emit downward-only links.
- An integration contract sends exported/cropped viewer-format triangles through Recast and the independent validator with a successful full-goal result and zero violations.
- The wrapper's static contract requires cooperative zone export, route-local transfer, established-first scheduling, atomic candidate-owner messaging, aggregate spatial status, and cancellation on clear/unload. Runtime client tests require transferred buffers, latest-request-wins worker termination, fallback, and engine-fault restart.
- The deterministic module worker builds to approximately 748 KiB and contains no build-machine/Node filesystem references. Windows ASAR checks require the collision exporter/cropper, client, viewer orchestration, app-owner update, generated worker, route engine/validator, and both Recast license files.
- A local unpacked Electron build completes. Windows workflows also run `npm run test:artifact` after packaging to prove the ASAR contains a production-scale schema-v3 bootstrap pack and that its version, always-visible version label, coordinate formatter, viewer transform, Map HUD, texture cursor patch, and spatial candidate modules match the source being released.
- MIT and Zlib notices are retained. `npm ls --all` validates the pinned dependency tree; local and GitHub CI/Windows workflows enforce `npm audit --audit-level=high`.
- Route-distance formatting tests retain near-target precision while quantizing medium/long distances to prevent noisy HUD churn.
- Diagnostic-export tests prove schema v2 retains useful session/map/route readiness plus aggregate collision/candidate identity, counts, timings, outcome, and fallback reason while excluding character and target names, player/route coordinates, raw worker detail, log filename, filesystem paths, viewer messages, and unknown future settings.
- Inline viewer checks require dataset rare markers, marker-to-route messaging, mode-preserving location sync, and the shared heading tracker.
- Inline viewer checks require both local-label and wiki-coordinate route starts to preserve the active First/Top/Map presentation while retaining the route-progress message.
- Application checks require newest-location coalescing, continuous-movement route scheduling, current-zone rare ranking, and compact mob/loot search.
- A production-size relevance gate exercises all 11,168 embedded items and confirms Befallen/MNK defaults return useful local equipment before generic consumables.
- The S3D parser check requires WLD bitmap `fileName` resolution, expanded BMP/DDS/material aliases, animated-frame filenames, repeat wrapping for out-of-range WLD UVs, skipped-group polygon cursor advancement, parsed-zone cache version v18, and a resolved-local-texture marker exposed only as aggregate redacted diagnostics. Map Overlay remains `.txt` line art; First/Top are the texture acceptance surfaces.
- The product/UX vision is release-checked for click budgets, complete flows, feature user stories, acceptance scenarios, and the release-gated road to v1.
- README, vision, implementation status, and contributor handoff cross-link the current baseline and exact next spatial-confidence task.

## Full supplied-log parse

The parser was previously run across the complete supplied 133,220-line log rather than only fixtures.

Observed parsed events:

- zone transitions: 40
- consider events: 70
- profile/level events: 7
- raw target lines in the source log: 36 (intentionally no longer used by the app)
- outgoing damage events: 27,393
- rune events: 4,185
- healing events: 1,107
- kills: 232
- distinct locally observed NPC/zone keys: 99
- total outgoing damage parsed: 2,079,300
- total healing parsed: 90,003

## Real-client checks still required

The repository cannot redistribute proprietary S3D/EQG archives. Authorized local inspection and rendering are recorded in [MAP_VALIDATION.md](docs/MAP_VALIDATION.md). Live coordinate placement, heading, dynamic doors, and route quality still use [`docs/WINDOWS_MANUAL_TEST.md`](docs/WINDOWS_MANUAL_TEST.md). Automated and local rendered tests do not substitute for comparison against the running game.

## Desktop packaging note

The final Windows NSIS compilation runs in GitHub Actions. The workflow installs the locked Electron/Electron Builder versions, runs the test suite, and requires the schema-v3 GitHub dataset. When both trusted PFX secrets are configured it signs and verifies the application and installer; otherwise it records an unsigned-build warning and still uploads the installer.

A release tag uses the same gates. It attaches a verified signed installer when credentials are configured, or a clearly identified unsigned installer while signing is deferred.

## PNUT layout correction in the 0.8.2 PR

The native UI now directly follows PNUT's compact encounter header, exact
Overview/Damage/Healing/Taken/Session tabs, flat meter tables, radial timer rows
and thin attack bar. All timer forms, countdown actions and swing configuration
are in the main Timers page. The native timer window fits its visible rows,
with a 36px minimum; it no longer retains a 420px configuration window.
The pinned PNUT MIT attribution is bundled and checked in the ASAR.

Taken grammar is backed by a read-only local-log pattern audit and synthetic
regressions for own incoming melee, direct spells, DoTs, unknown casters,
player/pet exclusion, rune capacity, mixed encounters and counts/rates. No raw
logs or player names are committed. Main editor tests cover editing, all overlap
modes, live draft retention, pause/resume/reset/dismiss, kill reminders, swing
preferences and visible error handling.

The read-only grammar rerun recognized 135,916/135,916 candidate incoming lines
across 11 local logs: 115,341 melee, 11,251 direct/unknown-caster non-melee and
9,324 DoT lines. This measures recognition of those grammar families, not an
independent gameplay damage total. Nine synthetic Taken regressions retain the
observed multiword-attacker and additional-verb forms. A native geometry check
also prevents Chromium table pseudo-elements from creating an empty first cell
and clipping attacker/ability names.
