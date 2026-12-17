# Persistent contribution evidence

Current follow-up: [chat detection and automatic Contribute reading](CHAT_CAPTURE_FOLLOWUP_PLAN.md).
View entry is an additional explicit local capture scope. Only matching fresh
item evidence may fill the selected draft; native frame capabilities bind staged
  cropped images to the accepted observation/source/session/generation. A narrow
native gate can create one new item from eligible fresh evidence after live
duplicate checks; other screenshots/article edits keep the reviewed submission.

## Current 0.9.10 evidence and review contract

The release combines PR25 kill/evidence intake, PR26 form/review simplification
and PR27 persistent capture completion. Use
[the discovery contract](CONTRIBUTION_DISCOVERY_PLAN.md),
[the item-form contract](CONTRIBUTION_ITEM_FORM_PLAN.md) and
[the release checklist](RELEASE_0910_PLAN.md). Earlier next-release and 0.9.8
candidate statements below are historical source/acceptance records.

Automatic monster queue/journal admission requires fresh kill/death evidence or
an explicit named-corpse loot source. Consider/cast events do not create monster
submissions; known players and pets are excluded. Captured triggering lines stay
bounded, escaped and private to local review. They never enter automatic article
text or minimal observation telemetry. Reconciliation preserves protected drafts.

Other player identities can be established by `/who` rows, the exact
`Name has joined the group.` system notice, or a single-token speaker in
guild/group/raid chat. Public chat, NPC speech and private tells remain
insufficient. Identity learned during a context-only tail read can
exclude later player deaths and corpse sources without replaying session totals.
The bounded roster clears when the selected log source changes. A death before
any positive identity evidence remains ambiguous; later chat does not rewrite
earlier observations or submitted facts.
Known players and self also stay out of new NPC Intel observations. Existing
observations remain intact, and measured combat totals keep their original scope.

Accepted encoded-chat item Contribute requests wait for fresh matching live
item-examine OCR from the current session/source/generation. Explicit monster
Contribute uses `queue.armSpawnLocation(id,{persistent:true})`: the next fresh
matching `/loc` has no waiting timeout. Ordinary automatic/manual arming still
defaults to five minutes. Source/zone/cursor/time guards, cancellation and restart
boundaries remain; a persistent listener is not resumed after restart. Green
completion precedes notice closure. Reader startup/cleanup preserves Character
and preexisting contribution sessions, using native expected identity guards.

Screenshot evidence and inline Icon ID paste lead item review. Classes/slots
use multiselects and sources reuse Zone. Preview shows complete guarded page
changes. One overall **I reviewed these page changes** checkbox sits directly
above Publish/Retry; field, destination, live-match and per-page approvals are removed.
Confirmed applied pages expose canonical saved-page links, including partial
results. Captured observations remain proposals and cannot publish automatically.

## Historical pre-integration follow-up

The pending [kill/evidence PR #25](https://github.com/Maergoth/EQL-EOZ/pull/25)
remains a required related change: it gates durable NPC journal intake to deaths,
keeps the triggering log line in private captured evidence, and archives only
untouched consider-only drafts while preserving edited/submitted work. This
follow-up also closes the separate transient-discovery path: considers and nearby
casting cannot create a monster notice; player/pet deaths are excluded. No local
profile cleanup or production publication is implied by these source changes.

Item review starts with its screenshot and adjacent Icon ID/paste box, reusing
the compact picker from the pending [form PR #26](https://github.com/Maergoth/EQL-EOZ/pull/26).
That PR still owns the multiselect and broader review simplification. This
follow-up removes the extra fresh-live-matches checkbox directly; final page
review covers those displayed results. Fraction maximum and socket counts stay internal, and new item
wikicode no longer adds an Exaltation-capacity comment. Character sockets and
User-page equipment output keep their existing contract. Missing SV Void defaults
to editable `0` in item form text only; captured numeric evidence, contributor
edits, and Character totals remain authoritative. The publish receipt links only
pages with a confirmed applied result at the fixed wiki origin, for every kind.

## Current 0.9.8 candidate scope and owners

0.9.7 is the released baseline. The source contracts below include the candidate
0.9.8 changes; wiki schema, database pages, installed-list cleanup and packages
need separate receipts in [the active release plan](RELEASE_098_PLAN.md).

This extends [the inventory-export Character plan](INVENTORY_EXPORT_CHARACTER_PLAN.md).
Logs supply observed monster names, considers, kills, acquired items, zone names
and explicit `/loc` responses. Optional offline item OCR enriches Contribute
drafts. Character equipment comes from `/outputfile inventory`, and Character
OCR reads only the displayed fully equipped statistics. Neither path publishes
wiki changes automatically.

| Owner | Integration boundary |
| --- | --- |
| Root | `app/app.js`, capture workspace UI, log delivery, prompts, review forms and safe zone/NPC/item wiki draft preparation. |
| capture_pipeline_089 | Pure `app/contribution-evidence.js`, durable contribution queue, narrow parser source provenance, fixed native storage key and focused unit/restart fixture coverage. |
| Wiki/docs agent | Current public guides and component links; retain the separate historical capture validation records. |

## Observations and article presence

`queue.consumeLog(event, context)` consumes existing parser events directly. It
does not depend on screen-reading opt-in, a selected capture source or an OCR
worker. The context must contain `live: true`, a finite original `at`, current
`zone`, `logId` and increasing consumed-line `cursor`. Only consider, kill, loot,
zone and location events are accepted. Older than ten seconds, more than two
seconds in the future, out-of-order live lines and remembered duplicate IDs are
rejected. Historical journal replay uses the existing `queue.consume(record)`;
it cannot arm a spawn request or turn a historical kill into a live prompt.

Queue intake, transient notices and reconciliation share the typed resolver in
`app/wiki-identity.js`. It normalizes NFKC, supported apostrophes/backticks,
whitespace/underscores, case, canonical titles and declared aliases without
discarding NPC articles or applying fuzzy equality. Potential fuzzy matches
remain review choices. Generated pet names follow the pinned EQEmu algorithm;
positive known wiki NPC identity wins over that heuristic.

Missing articles are established only by a non-sample pack marked
`meta.wikiEntitiesComplete: true` with `wikiEntities.items`, `.npcs` and `.titles`
arrays. Older/incomplete packs establish positive presence but only **unknown**
absence. Drafts retain that `membership` distinction. Exact normalized names,
aliases, canonical titles and base item names behind a trailing tier decoration
can establish presence; no fuzzy match automatically declares an article known.
Monster articles retain grammatical `a`, `an` and `the` in their identity.

Item draft identity is global by exact normalized base name, removing only one
controlled trailing `+0` through `+10` (with or without a separating space).
`(Exaltation)` remains part of the name. Raw decorated names stay in evidence and
the observed tier stays a separate field; `+11` and other unsupported suffixes
remain literal. This is not fuzzy matching. A base inventory gap, a tiered item
screenshot with no zone, and the same item in another zone enrich one draft.
Proposed related item links use that same base identity. The first useful zone
remains its default review zone; all observed zones
remain in relationships. NPC drafts retain their zone identity. Old item
zone-specific keys remain aliases, including Ignore suppression. Historical
duplicate reviewed drafts are preserved for manual reconciliation rather than
silently deleting one or choosing conflicting verified fields.

Draft reasons distinguish `missing-page`, `missing-source`,
`missing-population`, `tier0-verification`, `catalog-unknown` and
`identity-review`. A known page with a real source/population gap is a patch
task, not a proposed duplicate. Existing exact source/zone/instance relationships
are compared before creating work; a bare acquisition in a zone does not prove
a drop source. Known quest/crafted/vendor items do not become new missing pages
merely because they have no mob source. Reviewed/ignored/submitted state remains
durable and new evidence can enrich a task without repeatedly alerting.

Existing untouched tier-named drafts receive one narrow load migration: only an
item with a supported trailing tier, a title exactly equal to its original name,
no saved plan/base recovery/match review, no confirmed or edited fields or
relationships, and an unset/needs-review status is renamed to its base name and
title. Its ID, aliases, sources and other fields remain; an absent tier field is
filled without replacing an explicit tier. The original raw name is appended as
bounded migration evidence. The migrated queue is saved immediately and loading
it again is idempotent. Custom titles, planned, reviewed and submitted/partial
historical drafts keep their names, titles, fields and review fingerprints.

## Queue and relationship contract

The UI iterates `queue.snapshot()`, and may keep editing a selected draft while
new evidence arrives. Existing confirmed or explicitly edited scalar fields are
preserved. Proposed `knownNPCs` and `knownLoot` arrays accumulate exact names;
new values require review. Removing a draft remembers its key/aliases; explicit
manual force-add may restore it.

`consumeLog` returns `{candidate, prompt, locationCaptured}`. The last two are
null unless that action occurred. A draft has bounded `evidence` and `relations`:

```js
{
  type: 'mob-zone' | 'zone-population' | 'zone-loot' |
        'drop-source' | 'spawn-location',
  name, zone, evidence, confirmed: false,
  firstAt, lastAt, evidenceIds: [id],
  item,                 // drop-source: item associated with this NPC/provider
  location: {x, y, z}    // spawn-location only: normalized world coordinates
}
```

- Consider/kill: observed NPC-zone and zone-population suggestions. A consider
  may also establish an observed level. Neither establishes spawn coordinates.
- Item acquisition: zone-loot evidence means an item was acquired while in that
  zone. It is a reviewed suggestion, not proof the item originates there.
- Explicit corpse wording: a proposed item source, missing NPC draft and its
  unconfirmed `knownLoot`; missing zone drafts can accumulate population/loot.
- Named provider without corpse wording: `explicit-source`, distinct from a
  corpse. Recent kill and encounter-target association remain low-confidence
  suggestions. They never independently populate an NPC drop list. Existing
  `candidate.sources` remains available for the current reviewed source UI.

The exact shared item title Illegible Scroll cannot identify a unique quest
item. Skip its contribution prompts, log evidence, replay and manual queue
entry. Keep ordinary drop tracking independent of that exception.

Selecting an unclassified row shows the observation before the player picks
a scope. A completed wiki check can retire only the checked draft and matching
untouched observations. A covered monster/zone pair clears both cards. A
different source, another instance or a new unclassified visit remains
eligible. Repeated facts use the current dataset's bounded local history.
These entries grant no publication permission and create no submission record.

Currency can use spaces, commas or “and” between denominations. A payout
becomes one Coin event with source evidence. It adds no item units and
cannot produce a wiki suggestion or automatic page edit. The optional
outbox uses one occurrence per sourced payout. Existing frozen batches
keep their original hashes and contents. Metal-named items retain their
names and quantities.

On reconciliation, unedited log drafts for old mixed payouts move into
bounded local history. Related NPC and zone suggestions retain independent
evidence and item names. Manual edits and prepared plans are protected.
The same filter runs on journal replay. See `tests/loot-provenance.mjs`,
`tests/contribution-evidence.mjs` and `tests/drop-observation-sqlite.mjs`.

The parser preserves existing source strings/counts, but classifies corpse
provenance only when that wording is present and never carries a recent
kill/encounter source across a zone or selected log/root change. Actual source
replacement clears its zone, short name, location, last kill and current fight.
`You have entered an area where ...` messages describe local spell rules such
as Bind Affinity and levitation. They do not emit zone events or replace known
zone, short-name, location or recent-kill context; following observations retain
the real zone. Genuine zoning messages and the character's self `/who` row remain
zone signals, including uncatalogued zone names.
Retained combat history has immutable per-event zones and current-source
membership; rebuilding encounters after changing the inactivity gap cannot make
an earlier log eligible as the current loot source. Until this log supplies a
zone or self `/who` line, its new discoveries keep an unknown/blank zone rather
than borrowing the previous character's location. A local opaque source correlation
token is stored instead of a log filesystem path; no raw chat/log lines are
persisted by this new adapter. Saved generated evidence describes the event,
entity, zone and source provenance.

## Explicit spawn confirmation

An unknown/missing NPC killed in a fresh live line creates one durable
`spawnRequest: {status:'requested', requestedAt, evidenceId}` and returns
`prompt: {candidateId,name,zone,armed:true,expiresAt}` after automatically arming
the next eligible `/loc`. Root supplies a nonblocking bottom-right prompt
without stealing focus. Killing the same NPC again does not repeatedly open it.
A newer eligible unknown kill replaces the one active target; the older request
remains saved and can be explicitly rearmed. One location cannot fill several
drafts, and a captured request does not silently advance to another monster.

The player must go to the actual spawn and type `/loc`. **Record next /loc** can
explicitly rearm a saved request. `queue.armSpawnLocation(candidateId)` returns `{ok,error?}` and
binds only that NPC, current source and current zone for five minutes. The next
fresh later line/cursor in that context supplies a proposal; an already cached
player location, kill location, historical line or `/loc` before arming cannot.
Source changes, zone changes, timeout, candidate identity edits, explicit
`cancelSpawnLocation()` and restart invalidate the listener. The request itself
remains durable, but armed listeners never resume after a restart.

Successful capture returns
`locationCaptured: {candidateId,name,zone,location:{x,y,z},display}`. `display`
and proposed `fields.location.value` use the game's **Y, X, Z** order. The
structured relation uses normalized world **X, Y, Z**. Coordinates must all be
finite; unknown Z is not zero. Both field and relation remain unconfirmed until
review, with `spawnRequest.status: 'captured'`. The app never sends `/loc` or
other gameplay commands itself.

## Reviewed editor and media

Match/task review appears before fields. The editor defaults to Classic Era
and Normal instance with a Raid Instance choice; dynamic existing raid sections
remain distinct. Human labels and optional unknown blueprint placeholders replace
per-field Verified checkboxes. Common Loot and Unique Loot are section choices,
not inferred drop-frequency claims. Fresh evidence does not overwrite deliberate
in-progress edits. A final reviewed multi-page diff is required for publication.

PNG screenshot selection/paste is separate from local OCR and actual upload.
Caption/license and the intended article link are included in the reviewed plan.
The local Icon Finder accepts only a bounded crop containing just the icon,
reuses the wiki's algorithm-6 fingerprint code and versioned static catalog,
and preserves every exact item artwork alias/ID. It fetches metadata/catalog/
fingerprint index only as needed and proxies bounded first-party thumbnails;
no crop pixels leave the renderer or upload to the wiki.

Tiered base recovery preserves original evidence, unsupported/ambiguous values
and explicit user choices. Recovered values include the visible warning:
"These stats are reverse calculated from a tier X item. Please confirm with a
tier 0 item and remove this message". A genuine reviewed tier-zero observation
can replace the proposal through a scoped existing-page patch. Missing item
effects may include a spell-blueprint page in the same guarded plan; existing
spell pages are resolved first. Sequential writes retain normal attribution,
fresh revision/create-only guards and partial-result retry.

## Durable storage and limits

Root passes the origin-independent native storage adapter to the queue through
the separate `contributionStorage` mount option. It is independent of selected
Character profiles. The fixed allowlisted key
`eql-eye-of-zomm-contributions-v1` has a **10,000,000 UTF-8 byte** bound.
Automatic discoveries use a budget of **8,000,000 bytes**, leaving room for
explicit edits and captured evidence. The Character model retains its
8 MiB limit, the walkthrough 1,500,000 bytes, and the legacy roster 32 MiB.
The native envelope admits the worst escaped sum of the fixed limits; its
361,993,984-byte bound is a validation ceiling, not a preallocated file.
Exact-main IPC, atomic queued writes, quit draining, authoritative file values,
browser migration only for absent keys, tombstones and corruption preservation
remain unchanged. Cache upgrades clear cache, not these private drafts.

The queue stores at most 1,000 active drafts. Automatic additions have a budget
of 900 drafts, reserving 100 slots for explicit contributions. Other bounds remain 2,000
Ignore keys, 2,000 remembered live IDs, six recent text evidence entries per
draft, 100 distinct relationships per draft and eight supporting event IDs per
relationship. New automatic drop-source suggestions are bounded at 100 per
item; historical and deliberate source edits are preserved. Automatic updates
are checked before replacing draft content, so a rejected discovery cannot
leave an unsavable draft behind. Manual/OCR edits and explicitly requested
spawn captures can use the reserved space. An accepted discovery saves its
draft and replay metadata together. Ordinary movement without an armed spawn
capture keeps replay state in memory until the next queue save.

The Discovery queue shows a persistent saving, saved, paused or unsaved status.
Native writes show saved only after the storage service acknowledges them;
completion and failures refresh the status without waiting for another log line.
**Process queue** saves the current form and reconciles local suggestions.
Capacity pressure first runs this local cleanup. If it still needs room, it
replaces the oldest untouched log discoveries in the same save as the new draft.
It keeps drafts in use, authored drafts, screenshots, reviewed or unfinished
submissions, and requested or captured spawn locations. If there is no eligible
discovery to replace, capture pauses and the status points to the available
cleanup actions. Saved drafts stay available for editing.
Actual save failures distinguish the hard byte limit, browser storage quota and
unavailable storage, and repeated failures do not produce a toast for every log
line. Recent manual edits remain in memory after a failed save; keep the app
open until recovered. Malformed/unsupported saved data is preserved and
write-blocked.

When completed draft copies remain in the archive, **Clear completed local
drafts** offers an explicit confirmation with their count. It removes only
archived drafts whose status is `submitted`, freeing their local evidence and
thumbnails. Active drafts, unfinished/partial archive entries, published wiki
pages and actual submission history are kept. The clear operation saves
transactionally and restores the archive if saving fails.

`queue.reconcile({apply:false})` provides a bounded dry run. Versioned apply
archives safe untouched known-complete/generated-pet/duplicate entries while
retaining edited, reviewed and partial plans and real patch tasks. Processing
also moves fully submitted drafts into the local archive, preserving submission
details. The archive admits up to 1,000 entries. Only untouched obsolete automatic
suggestions have retention applied: at most the newest 200 within 2,000,000 bytes
and 30 days. Older archive records with unfamiliar fields are kept as they
are and skipped during automatic cleanup and restoration. Authored, reviewed,
submitted and partial work is retained. A failed
save rolls back reconciliation. Existing private profiles are not changed by a
source update; back up and inspect any explicit installed-profile operation
before claiming the user's list is cleaned. No player list or private backup
belongs in Git.

Successful automatic source submissions and verified quiet coverage decisions
retire matching source-only tasks from the active list. They do not retire
unrelated gaps or protected work. Quiet decisions are scoped to the dataset;
retained unresolved suggestions can return when that dataset changes, whereas
successful publication receipts remain valid.

## Separate durable observation outbox

The observation archive is independent of the editable contribution queue.
Discoveries are proposed wiki work, so unfinished drafts need review rather
than automatic publication. Processing their local queue cannot transmit or
erase the durable kill/loot observations described below. Those observations
have their own automatic upload and retry path.
`collectDropObservation(event, context)` taps fresh parsed kill/loot events
before Ignore, submitted and wiki-presence filters. Known NPCs/items therefore
still supply observations. Explicit player/pet evidence and generated-name
rules exclude ineligible kills; uncertain loot sources stay unknown. No zero
drop or probability calculation is performed.

Fresh loot reports use the same `dropItemIdentity` as the session Drops view.
A terminal `+N` or `+N (Exaltation)` with a nonempty base contributes one event
to that base. Embedded plus signs and unranked `(Exaltation)` names remain
intact. Resolve `itemTitle` against the base and retain the optional `tier`
only within the schema's 0–10 range. The event ID still hashes the observed
spelling and cursor. Existing pending events and saved batches keep their
original bytes, including ranked names. The wiki combines those reports with
new ones when computing each base item's share of reported loot.

For Old Sebilis and its verified aliases, send the readable label in `zone`
and the canonical title in `zoneTitle`. The suffix Solo or Group describes
the visit and leaves `instance` unknown. Guard Mana Robe and Manna Robe
against cross-spelling catalog aliases. Retries of a failed log window
preserve the source cursor, so an accepted line reuses its original ID.

`desktop/drop-observation-sqlite.cjs` and its worker store minimal allowlisted
events, stable IDs, SHA-256 payload hashes and acknowledged dedup receipts in a
private SQLite database without lifetime count limits. Indexed queries prepare
bounded chunks without loading the whole backlog. New pending rows sort by
observed time descending with an event-ID tie-break; existing immutable batches
are retried first. Legacy JSON is validated and copied to a fresh private backup
before transactional import, preserving original IDs, hashes, account bindings,
preferences and saved batches. Corrupt sources are preserved and paused. Disk
failures never silently evict records. New parse sessions, Contribute Ignore/clear
and journal retention cannot erase this outbox.

`desktop/drop-observation-host.cjs` restricts collection/status/configure IPC to
the exact main frame. **Collect and sync drop observations** defaults on and
controls both collection and upload; disabling retains existing pending data.
Uploads require the normal logged-in wiki account in EoZ's dedicated session.
Settings provides an explicit login button; startup never opens the login window.
The main window paints before remote account restoration. A native readiness
gate delays new durable collection until that first account check settles,
preserving account binding without blocking the UI. The host sends at most one
batch of up to 100 observations per minute. Both timers respect the last saved
attempt. New events, login, re-enabling and startup can wake an idle queue
without bypassing that minimum interval. A persisted rolling
budget honors the server's advertised hourly allowance; failures back off from
one minute to one hour and honor `Retry-After` up to 24 hours. Pending records
continue automatically while running and signed in. Closing the app cannot
promise background transmission.

Events contain only ID, kill/loot kind, observed time, optional server/catalog
version, zone/NPC/item and canonical titles, quantity, tier, instance, source
kind and opaque source/session/sequence tokens. An optional `characterName`
contains only a registered Character Select name under the separate default-off
public-name consent. The current detected character must match that selection;
parser names, log filenames and wiki account names never supply the public name.
The native service must first see `characterName` in
`eozobservations.limits.optionalEventFields`. Missing capability means unnamed
collection; capability loss preserves existing named batches unchanged while
unnamed records can continue. Consent applies at new-event creation, with no
retroactive naming or stripping after opt-out. Names have 1–120 Unicode codepoints
and reject controls, slashes, backslashes and drive-letter colons. Absent names
remain omitted rather than becoming null, retaining old hashes.
No account/actor event fields, chat, raw logs, paths, screenshots or coordinates
are accepted. Batches have schema
version 1 and at most 100 events/262,144 bytes; each event is at most 4,096 bytes.
The client honors advertised limits, including older servers' smaller hourly
allowance, with hard per-request bounds of 100 events and 262,144 bytes. These
request/rate bounds do not cap the lifetime backlog or delete unsent records.

Records collected with a known account are bound to it. An immutable persisted
batch precedes network work. A receipt must match schema, batch, account, payload
hashes and an exhaustive disjoint partition of accepted/duplicate/conflict/
rejected event IDs. Only accepted/duplicate records are acknowledged; conflicts
and rejected records remain for review. Uncertain writes retry the same IDs;
logout/account changes invalidate in-flight acknowledgements. Different accounts
cannot drain already-bound records.

Reviewed article edits use the normal attributed MediaWiki Action API, distinct
from `action=eozobservations` ingestion. The public
[API_Documentation](https://eqlwiki.com/API_Documentation) page must document
supported create/edit/upload, blueprint retrieval, metadata and observation
contracts for other tools. Server schema/API and the database documentation page
require actual activation; an app/source push is insufficient.

## Validation ledger

Synthetic pure checks (no installed profile, player data, OCR or production wiki
writes):

- `node tests/contribution-evidence.mjs`: live parser-to-draft flow, presence
  completeness, relationship retention, explicit versus speculative source,
  global base/tier/Exaltation item and blank-zone OCR enrichment, confirmed field
  protection, unchanged/changed base-review fingerprints, persistent
  replay/Ignore, guarded durable legacy tier-title migration and targeted `/loc`
  before/after restart/source/zone/timeout.
- Existing `tests/contribution-queue.mjs` and `tests/loot-provenance.mjs`: edited
  field/plan persistence and unchanged parse totals, including zone isolation and
  named provider versus actual corpse wording.
- `tests/character-storage.mjs` and `tests/character-storage-host.mjs`: fourth
  key limits, fallback-origin authority, malformed entry preservation and actual
  host file close/reopen beside full independently bounded entries.

`node scripts/test-character-storage.mjs` passed using the actual main/preload
and three disposable-profile processes. It restored the exact contribution key
and visible Contribute card after same-origin restart, actual frontend cache
upgrade and occupied preferred port causing a new browser origin. Both saved
Character profiles/equipment also restored; a foreign renderer was denied read,
write to all four keys and flush. The fixture uses the current inactive
`flowVersion: 2` schema with synthetic legacy history preserved; the obsolete
pre-overhaul seed was intentionally updated because its legitimate migration
cannot satisfy a byte-identical restart assertion. All helpers exited normally.
These checks do not establish new live-game wording, OCR accuracy or a production
wiki write. No installed app or profile was used.

Final integration review rechecked source reset, form snapshots and inventory
poll ownership. Untouched form metadata now retains newly arrived queue values;
an old in-flight inventory poll cannot block the selected profile's next poll.
The old result is still rejected by profile/session/revision and visibility
guards before it can change gear. The root-owned native walkthrough passed its
held-old-poll/profile-switch regression. Focused reruns of `tests/test.mjs`,
`tests/loot-provenance.mjs`, `tests/map-sync-integration.mjs`,
`tests/contribution-evidence.mjs` and `tests/contribution-queue.mjs` passed after
the fixes; the source provenance test also changes the encounter gap and returns
to the same zone before checking that an old source remains ineligible.
