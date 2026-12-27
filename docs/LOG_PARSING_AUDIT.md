# Log parsing audit — December 7, 2026

Grammar comparisons use released source `8192ccc` (1.0.19). The completed
`codex/log-feature-audit` implementation also incorporates `83475f4` (1.0.20),
including its canonical base-zone and manual raid-review rules.
The supplied private log was read locally; it was
not copied into Git, uploaded, or used to publish wiki pages. The existing
automatic publication policy remains in place. Uncertain identities and fields
still need evidence and review.

## Corpus and method

The file contains 88,342,958 bytes and 1,062,410 LF-terminated records, covering
October 23 through December 7 in the game's timestamp notation. All line endings
are CRLF. There are zero invalid or backward timestamps, zero oversized records,
and zero parser exceptions. The longest record is 804 bytes. One record contains
an embedded bare CR and one contains a preexisting replacement character; these
are input characteristics, not proof that the decoder corrupted the file.

The final catalog replay uses SHA-256-verified public generation
`20261206T223256Z-1da9dc0bcbae`: 137 zones, 9,786 NPCs and 11,454 items.
Catalog absence is not current public absence proof. No live page lookup or
authenticated production write was part of this replay.

Run the same aggregate-only check locally:

```powershell
node scripts/audit-game-log.mjs <private-log-path> app/data/eye-of-zomm-pack.bootstrap.json
```

For identities independently confirmed by the owner, add
`--non-npcs <private-name-array-json>`, where the private JSON contains an array
of names. These annotations affect only the offline evidence simulation. Output
includes their count and exclusion reason without disclosing the names. They do
not alter the public pet catalog, the installed app, or any pending upload.

The optional catalog controls known flattened chat matches. The script streams
input using the production LF/CRLF framing rules, waits for unfinished EOF
fragments, and outputs counts and timestamps only. It never prints names, paths,
raw lines, catalog entries, or arbitrary exception messages. `families` is an
independent format inventory, with parsed/ignored counts; `other` is not a claim
that every unmatched line needs support. Oversized records are counted and
discarded before timestamp checks. ISO times follow JavaScript `Date.parse`;
the log does not establish a timezone for zone-less game timestamps.

`contributionObservations`, `contributionRelations` and `dropRecords` simulate
the evidence helpers at each recorded timestamp, using unknown instance scope.
They are not durable queue counts, live freshness, authorization to publish,
or a list of missing pages. Queue admission additionally applies pet, catalog,
ignore, duplicate and current-public-proof gates. Known item mentions can be
counted by the helper while producing no queue work.

## Feature coverage

| Feature | Observed records and outcome |
| --- | --- |
| Zone context | 428 entries, all parsed. Reentry/instance/source boundaries are separately covered by synthetic tests. Area-rule notices are not present here. |
| Character identity and level | Selected identity comes from the filename; 176 level messages parse. No `/who` rows occur, so this corpus cannot validate class or `/who` instance detection. Quoted level claims cannot change the profile. |
| Consider levels | 88 numeric considers now parse, including `glowers at you dubiously`; previously 87 parsed. Same-visit explicit levels remain unconfirmed draft values. |
| Location and spawn proposals | Both `/loc` records parse. The log cannot establish that either position was a spawn; the existing targeted, fresh, explicit confirmation flow remains required. |
| Own kills and nearby deaths | 6,438 own and 1,224 nearby kill/death messages parse. Earlier group-join notices identify seven player deaths that previously entered NPC evidence. Players now stay out of new NPC Intel records, contributions and the observation outbox. Player identity and generated-pet eligibility are separate checks; a death line alone does not prove an unknown victim was an NPC. |
| Loot and quantity | 7,524 item-loot events now parse, versus 7,478 before. All 46 recovered drops had metal-prefixed names mistaken for money. Quantities total 9,179; 5,739 actual currency messages remain excluded. Known outer `--…--` wrappers are included. |
| Loot source provenance | 6,753 explicit corpse and 771 named-provider events. Provider/reward messages retain provider evidence; they do not establish a corpse or create a monster. All explicit corpse names and all item/quantity identities matched their original grammar. |
| Melee | 173,506 own and 127,539 nearby/incoming measured hits parse. There are 91,447 ordinary own misses. Another 21,533 failed ability/avoidance messages intentionally add no damage and do not inform the existing hit/miss swing estimate. |
| Direct spells and DoTs | 6,475 own direct spells, 13,239 nearby/incoming spells, 6,172 own DoTs and 7,345 named DoTs parse. All 218 casterless ticks now parse, including four critical ticks previously missed. Unknown attribution remains unknown unless the existing selected inference policy supplies bounded provenance. |
| Damage shields | All 32,948 own `YOUR` shield hits now parse, recovering 317,088 damage. All 44,267 named-wearer shield hits also parse. Credit stays with the wearer; it does not identify the original buff caster or merge pets with owners. |
| Healing and rune capacity | All 43,925 measured healing messages and 21,080 numeric rune-capacity messages parse. The 529 source-less heals already worked. Amount-free bandage/effect text cannot establish healing or measured absorption. |
| Cast lifecycle | All 39,360 starts now parse, including 26 actors with comma titles. Ninety-three spell-specific own interruption messages now invalidate the player's pending cast instead of becoming a fictitious nearby actor. Concentration-wavering/recovery messages are not assumed to be failed casts. |
| Earned AA | All 179 earned-point messages parse. Experience messages, balances and spends remain separate. |
| Chat items | The current catalog recognizes 412 chat events containing 509 item mentions. Flattened names require a positive catalog boundary; unknown prose cannot create item identities. The file contains no authentic encoded item-link controls, so encoded extraction remains synthetic-test coverage. Chat supplies no loot or zone relationship. |
| Automatic contributions and observations | Historical replay grants no write authority. The native witness keeps fresh-byte continuity, freshness, player/pet exclusions, source provenance and independent publication gates. The separate durable observation outbox is not an article editor. |
| Triggers and session presentation | The shared parser/session ownership and trigger suites are exercised synthetically. This log does not contain the user's trigger configuration or demonstrate physical-game overlay timing. |
| Character/import/OCR fields | Logs do not supply full item stats, icons, screenshot evidence, inventory/achievement exports, or reviewed unbuffed Character totals. Those features retain their separate file/capture tests; this log cannot certify them. |

The current/historical [EQEmu pet-name union](GENERATED_PET_NAMES.md) adds two
further generated-pet deaths missed by the previous current-version-only rule.
The corpus now excludes 159 explicit pet deaths, 20 generated-pet deaths and
seven positively identified player deaths from the NPC observation outbox,
leaving 7,476 NPC kill records and 7,524 item-loot records in the default
recorded-time simulation. The owner separately confirmed one further victim was
a player or renamed pet. Applying that private annotation leaves 7,475 NPC kill
records. That identity is not added to the public generator catalog; the default
runtime cannot infer custom or renamed pets from an arbitrary name.

## Additional robustness fixes

The file's small records do not trigger these failures, but inspection of its
active read paths exposed two reproducible boundary defects:

- The native witness discarded an oversized unfinished line without retaining
  discard-through-newline state. A later suffix could become a false fresh
  kill/loot record. The same flaw affected initial tails starting inside a line.
  It now shares the renderer's framing helper, including split CRLF and reset
  behavior. Synthetic tests reproduce the former false contribution and prove
  that only the next complete record is admitted.
- Native bounded byte windows decoded independently, splitting multibyte names.
  A new bounded reader retains up to three valid unfinished UTF-8 bytes at the
  original cursor. Accented, CJK and emoji identities survive window boundaries;
  malformed bytes still advance, and incomplete appends wait for their remaining
  bytes. Byte offsets continue measuring consumed file bytes.

## Acceptance and remaining uncertainty

Final checks on the 1.0.20 base passed:

- The normal worker build and all **239 ordered source gates**, including
  missing/stale real-ASAR checks for the new byte reader, exhaustive pet-name
  enumeration, native publication/outbox guards and upstream raid-review cases.
- An isolated Windows Electron main/updater/CSP/browser-worker smoke test with
  synthetic data and external networking disabled.
- The annotated 1,062,410-record private replay: zero parser exceptions,
  7,475 NPC kill observations and 7,524 item-loot observations in the offline
  evidence simulation.

Focused parser, contribution, outbox, context-history, native-witness, trigger,
map/session and packaging-source regressions use synthetic records. The full
source gate and a native Electron smoke test are recorded with this change.
These checks do not establish installer behavior, live wiki authentication,
production publication or physical-game acceptance.

Two existing source checks needed environment-independent fixture corrections:
the dataset diagnostic test now supplies its own synthetic bundled cache and
expects the existing cache stage, and the UI wording scan excludes ignored
private/generated directories. Neither correction changes product behavior.

Unknown normal/raid context, unsupported item fields and unproven NPC identities
remain unknown. Do not replay this historical file into automatic publication to
recover old contributions. Any historical backfill needs its own explicit plan,
deduplication, current public checks and reviewed content.

In 1.0.27, explicit terminal raid labels on zone entry establish raid scope
and are removed from the display name. These spellings have synthetic test
coverage. A self `/who` refresh preserves the visit. Difficulty, numeric
instance IDs, Solo and Group alone leave normal versus raid unknown.
The first eligible report for an unmarked visit prompts only when the local
zone page has a raid section. Other unmarked reports sync as unknown.
The native loot writer still requires fresh independent evidence and live
coverage checks. With report collection on, only Normal permits its ordinary
source check. Raid and partitioned loot placement require manual review.
