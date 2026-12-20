# EQLWiki server-side dataset sync

The optional `npc.spellLoot` field carries up to 512 distinct scroll titles, including the `Spell: ` prefix. The exporter reuses anonymous public loot fields, scoped to the applicable zone and instance. These names provide display evidence only. Global source counts and the item catalog are unchanged. Older datasets work without the field. The client ships a reviewed copy of `extensions/EQLClientData/resources/spell-loot-levels.json` from EQLWiki. Refresh it alongside the wiki using the instructions in `docs/EQL_DEVELOPMENT.md` there.

These files build the **EQLWiki - Eye of Zomm** dataset directly from the production MediaWiki installation and mirror it to the public GitHub repository.

No player/client requests are involved in this process, and the exporter itself makes **zero HTTP/API requests** back into EQLWiki.

## Look up observed drops for a mob

Read the [manifest](https://raw.githubusercontent.com/Maergoth/EQL-EOZ/dataset/manifest.json),
verify the [gzip file](https://raw.githubusercontent.com/Maergoth/EQL-EOZ/dataset/eqlwiki-eye-of-zomm-data.json.gz)
against its SHA-256, then decompress and parse the JSON. Full packs with
`meta.observedDropsVersion === 1` include the public [Drop Database](https://eqlwiki.com/Special:DropDatabase)
reports behind the grey loot entries. Older or limited packs can omit this
section. Treat missing data as unknown.

Each exact NPC name in `observedDrops` maps to a list of scopes. Each scope
has a `zone`, an `instance` (`normal`, `raid` or `unknown`), an optional
`difficulty` (`Solo` or `Group`), `totalReports` and an `items` list.
Each item row gives the base name in `item`, the number of loot reports in
`reports` and the number of units in `quantity`. The pack counts each item
row in each scope once in `meta.counts.observedDrops`.

To combine all scopes for one mob, sum the reports for each base item.

```js
function reportedLoot(pack, npc) {
  if (pack.meta?.observedDropsVersion !== 1 || !pack.observedDrops) return null;
  const scopes = Object.hasOwn(pack.observedDrops, npc) ? pack.observedDrops[npc] : [];
  const totals = new Map();
  for (const scope of scopes) {
    for (const { item, reports } of scope.items) {
      totals.set(item, (totals.get(item) ?? 0) + reports);
    }
  }
  return totals;
}

const loot = reportedLoot(pack, "Trakanon");
```

Keep items even when they have no wiki page. For a combined list, match
`items[].dropSources[].name` to the NPC for authored loot, then merge the
observed items by base name. Show the authored entry once when both sources
agree. The wiki groups some sets and hides universal drops on mob pages.
The export retains individual items. Reports measure recorded loot events
and cannot establish a drop chance per kill.

For a current lookup, use the [Trakanon API example](https://eqlwiki.com/api.php?action=eqldrops&format=json&formatversion=2&pool=npc&npc=Trakanon&limit=500&origin=*).
Replace `npc` with the URL-encoded exact name. Read `eqldrops.rows`, then
increase `offset` by the page's row count while `eqldrops.hasMore` is true.
Each request can return up to 500 items. Omit `pool=npc` for separate zones,
difficulties and instances.

## Files

EQLWiki's deployed producer lives in its application repository at
`maintenance/BuildEyeOfZommPack.php`, `maintenance/ItemLootSourceCounts.php`,
`maintenance/zone-catalog.json` and
`extensions/DynamicZoneList/NpcLootWikitext.php`.
The files here mirror that contract. Review matching producer changes in both
repositories; merging an EoZ PR alone does not install a wiki exporter or
publish a new dataset. EQLWiki contribution PRs target `staging`, and promotion
of those reviewed commits to production is a separate owner action.

The queued tier-stat correction mirrors [EQLWiki PR 102](https://github.com/Maergoth/EQLWiki/pull/102):
literal Backstab, delay and damage bonus values become numeric base fields,
including explicit zero. A producer deployment and filtered dataset rebuild are
needed to publish those additions. The app also hydrates explicit weapon fields
from existing snapshot text; see [tier-stat corrections](../docs/TIER_STAT_CORRECTIONS.md).

Copy to MediaWiki `maintenance/`:

- `BuildEyeOfZommPack.php`
- `ItemLootSourceCounts.php`
- `zone-catalog.json`

Copy the matching `NpcLootWikitext.php` to
`extensions/DynamicZoneList/NpcLootWikitext.php`. These PHP files are exact
source mirrors; keep their dependency paths and versions together. The exporter
check loads the mirrored parser and collector with synthetic data, without a
MediaWiki installation or database.

Full builds also require the wiki's installed `EQLClientData` extension with
`CumulativeDropReader::exportObservedDrops()` and a ready cumulative drop
projection. The extension stays in the wiki repository. An unavailable or
empty drop table stops publication. Limited builds omit observed loot.

Copy to `$HOME/bin/` and make executable:

- `eoz-pack-refresh.sh`
- `eoz-publish-dataset.sh`
- `eoz-sync-github.sh`

## Initial local data pull

From the wiki account:

```bash
bash "$HOME/bin/eoz-pack-refresh.sh" --local-only
```

This builds the full dataset at low priority and **does not modify GitHub**.

It produces:

```text
$HOME/private-cache/mediawiki/eoz-dataset/manifest.json
$HOME/private-cache/mediawiki/eoz-dataset/eqlwiki-eye-of-zomm-data.json.gz
```

Those are the only two generated files needed by the desktop app. If you want to inspect or transfer the initial dataset manually, download those two files. There is no need to download `public_html`, `LocalSettings.php`, database credentials, uploads, or the entire hosting account.

## One-time GitHub deploy-key setup

The automated sync uses a repository-scoped SSH deploy key so the server does not need a personal GitHub token.

Generate the key on cPanel:

```bash
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
ssh-keygen -t ed25519 \
  -f "$HOME/.ssh/eql_eoz_dataset" \
  -C "eqlwiki-eye-of-zomm-dataset" \
  -N ''
chmod 600 "$HOME/.ssh/eql_eoz_dataset"
cat "$HOME/.ssh/eql_eoz_dataset.pub"
```

In GitHub, open `Maergoth/EQL-EOZ` → **Settings → Deploy keys → Add deploy key**. Paste the public key and enable **Allow write access**.

The private key never leaves cPanel.

Make sure GitHub's host key is present in the account's `known_hosts` using your hosting provider's normal SSH/GitHub setup procedure.

## Manual production sync

Once the deploy key is configured:

```bash
bash "$HOME/bin/eoz-pack-refresh.sh"
```

That performs a complete rebuild, validates it, compresses it, and force-replaces the dedicated GitHub `dataset` branch with one new commit containing only:

```text
manifest.json
eqlwiki-eye-of-zomm-data.json.gz
```

The force push is intentional and limited to the `dataset` branch. Keeping the branch at one commit prevents repeated binary snapshots from bloating repository history.

## Coordinated refresh timing

Recommended example: Monday at 4:17 AM server time.

```cron
17 * * * * /bin/bash /home/eqlwikdq/bin/eoz-pack-refresh.sh --if-stale >> /home/eqlwikdq/private-cache/mediawiki/eoz-pack-refresh.log 2>&1
```

The host uses UTC. Each hourly invocation checks eligibility under the existing
lock; the expensive export runs only after 24 hours since the last successful
GitHub publication. The private `eoz-pack-last-success` completion marker advances
only after sync succeeds. A local-only review or failed attempt does not make
unpublished data look fresh. Default/manual refresh and `--local-only` bypass age.
Adjust the account path if needed. Install reviewed private host scripts explicitly;
an application deployment does not install them.

The wiki's separate staging workflow checks eligibility hourly at minute 47,
using its existing 24-hour successful-refresh guard, deployment lock and failure
recovery rules. An explicit manual staging refresh can force replacement. Both
derivatives read production independently; staging database copies stay private.

The refresh wrapper uses:

- `flock` so two runs cannot overlap;
- `nice -n 19`;
- `ionice -c 3`;
- a default 25 ms cooperative pause after each content page;
- JSON validation before publication;
- SHA-256 in the manifest.

The schema-v3 exporter also reads each unique `File:Item_<lucy_img_ID>.png` from MediaWiki's local file repository and embeds it once in the compressed pack. It accepts two- or three-coordinate NPC locations and keeps the first complete tuple when a page lists multiple spawns. It does not fetch icon URLs over HTTP. Clients therefore receive Itembox icons through the same GitHub dataset mirror as the rest of the wiki data.

Schema v3 changes only the exported JSON pack. It does not require SQL, a MediaWiki database migration, or table changes.

Item `classes` contains allowed playable class codes, `ALL` for unrestricted
equipment, or `NONE` when no class can equip the item. An empty array means
missing/unknown class metadata. `ALL except ...` expands to the complement of
the 16 playable classes; never export `ALL` alongside excluded classes.

Run the same command manually after major wiki changes whenever you want an immediate dataset update.

### Applying the 0.8.1 producer corrections

The [integration audit](../docs/INTEGRATION_AUDIT.md) records missing exact zone
aliases and `Class: ALL except ...` parsing errors. After review, promote the
matching EQLWiki producer/catalog commits through its normal release process,
then run the existing refresh command once. Check the new manifest version,
gzip checksum, affected zone NPC coverage, and class-excluded items. The EoZ
client also understands exclusions in legacy packs while that rebuild is pending.

Recognized explicit NPC template zones take precedence and retain every listed
zone. Categories and article-title suffixes are fallbacks; newly recognized
categories must not override a field or remove a second spawn zone.
The optional `zones[].viewerId` records a reviewed primary archive for the four
catalog display labels shared by multiple supported client archives. A verified
logged short name wins, including an alternate supported ID. Unknown/conflicting
short names and missing requested archives must not fall back to another map.
The exact client filename aliases `oceanoftears` and `newsebexp` join their
existing canonical zones; they do not create new zone records. See the
[map identity contract and full-alias regression](../docs/MAP_ZONE_ALIASES.md).

Drop-source names use wiki-link destinations rather than display labels or
revamp notes. The producer unwraps `VeliousGray` presentation, removes `Era`
and `Loc` annotations, and recognizes styled zone headings before assigning
the following NPCs. Real nested NPC links remain sources; coordinate-only
bullets, file links, and unresolved templates do not become monsters. These
repairs take effect after the matching wiki producer is deployed and its
dataset is rebuilt/published; no wiki article or database edit is required.
Structured `ItemWhereRow` sources use their explicit Zone/NPC fields, including
piped links and multiline rows; their Area/Loc columns and surrounding
`ItemWhereTable` wrapper never become NPC identities or change another list's zone.
Explicit normal/raid zone anchors override the enclosing section for that row.

The producer also reconciles the NPC template's `known_loot` with item
`dropsfrom`. A leading item transclusion or direct item link in a loot entry
adds that NPC's zone/instance source to the existing canonical item record.
It does not create missing item stats or alter item eras/classes. Exact item
page titles win over display names and retain internal case after MediaWiki's
normal first-letter/space normalization; a bounded local redirect lookup supports
item aliases. Public NPC revision/field evidence is retained in `lootSources`.
Normal/raid NPC template and loot-section scope still apply, with shared NPC
variants derived through the existing instance index.
An unlabeled public NPC template preceding a separate explicit raid NPC template
retains its own loot; a single shared template still supplies both known variants.
Explicit loot sections preserve their scope even when that instance has no stat
block; the client can still display its documented source row. Sibling sections
return to the enclosing template's default instance. Notes, unknown templates,
comments, namespace links and prose do not establish additional drops.
`meta.npcLootSourcesIncluded` marks completed reconciliation;
`npcLootSourceCounts` reports candidate titles, distinct resolved items,
unresolved candidate titles, enriched items and added unique source variants.
These additions require producer deployment and a new published dataset.

`meta.lootSourceCountsVersion: 2` marks the additive global loot-count contract.
The top-level `lootSourceCounts` map is keyed by canonical item title, including
statless materials and item redlinks documented by public NPC loot. Each entry
contains `lootSourceCount`, `lootSourceCountComplete` and `lootSourceNpcs`;
rich item records mirror those fields. Counts union direct item `dropsfrom`
with authored NPC `known_loot`/`common_loot` across every zone and instance.
Public redirects and page IDs deduplicate monsters; NPC records also carry
their public redirect aliases. Explicit pet labels and the exact normalized
`Ground Spawn`/`Ground Spawns` source labels are excluded from monster counts.
Version 2 requires an actual public canonical NPC/Merchant card for every
counted monster; redlinks remain relationship evidence and withhold complete
count proof instead of inflating the verified lower bound.

The global collector accepts a single static Itempage with repeated
lower-case `notes` and a literal linked source list. A sole `* None`
denotes an empty direct list. Authored NPC sources still count. For public
links outside Category:Items, the producer can reuse an already-read
revision with exact item identity and literal sources. It caps these at
512 cards and 2,048 extra monster names. No rich cards or contribution
permissions are generated by this fallback. Display variants can confirm
an existing source list only if every named monster independently links
that exact item page, directly or via the public redirect for its literal
display name. The generic `wikiEntities.titles` list can identify a verified
apostrophe redirect to a complete uncategorized item using `{name, wikiTitle}`.
Typed lists retain their existing membership. Legacy lists check zone and NPC types separately.
Reviewed incidental notes are bound to the title and complete public source.
Explicitly disputed entries cannot establish a positive count on their own.
See the wiki repository's `docs/LOOT_SOURCE_GROUP_COUNTS.md` for the
verification procedure. The build log separates
`incompleteUnderSix` from `incompleteCommon` by primary reason. These
diagnostics are aggregate-only and leave the pack format unchanged.

Only anonymous-readable current public source contributes. Bounded parsing,
redirect resolution or scans that fail or overflow mark counts incomplete and
retain the proven lower bound. Six known monsters prove Common even then;
fewer than six prove Unique only with complete metadata. Clients classify from
the cached GitHub pack, without live count requests. Old packs remain readable
and lack proof of a complete count. Deploy the matching wiki source and rebuild
the dataset to provide this metadata; no host-wrapper installation is needed.

`meta.lootSetsVersion: 1` marks the additive `lootSets` map. A canonical public
set title maps to `{items, complete}` from literal positional members of public
top-level `Gear Set` cards, with canonical nested membership flattened and
bounded. An NPC's authored set reference supplies each member's source count
once, alongside direct item references; the set title does not become an item.
Clients may treat a complete listed set as sufficient coverage of its members.
Incomplete membership, cycles, hidden pages and expansion limits cannot prove
that an absent member is covered. Membership never comes from naming patterns.
Bounded possible identities are separate uncertainty metadata. The reviewed
legacy Research catalog records `possibleRule: reviewed-research-catalog` and
both `source`/`possibleSource` revisions; a literal self-title stub uses
`possibleRule: literal-self-title`. Both retain `items: []`, `complete: false`,
and never establish a positive member/drop cross-product. Unsupported or missing
catalogs fail closed. These additive fields retain count v2 and set v1 schemas.

A self-title stub may be a single literal image whose filename matches
its article. Supported extensions include PNG, JPEG, JPG, GIF and WebP.
Only the bare image or a single `thumb` or `thumbnail` option qualifies.
The filename alone never creates a drop. The exporter records the public
revision, keeps the article uncertain and leaves unrelated counts intact.
Captions, different names, extra markup and hidden sources do not qualify.

The build log reports how many global counts were verified and the
aggregate reasons for an incomplete scan. If coverage falls to zero,
`npm run test:catalog` lists unbounded group examples with their public
revision IDs. After refreshing the pack, run
`npm run test:catalog -- --release` to verify the publication check.
Individual counts can still be incomplete. A pack with no complete
counts is unsuitable for a new desktop release.

The curated zone/map catalog is augmented from canonical current public
Category:Zones pages, including normal zones without raids. New records have no
invented viewer ID/name. Only a single literal normal-overview `/who` row can
add an alias; placeholders, raid-only values and conflicting public claims do
not replace curated identities. A refreshed dataset is required for clients to
receive new zone presence and classifications.

Global count parsing uses the final repeated exact static NPC parameter, and
recognizes reviewed metadata-only badges without inventing item references.
Unknown wrappers remain incomplete. Zero-argument legacy item templates require
public current-source proof of a literal unconditional item hover; template
proof keys preserve case after the first letter. Ordinary wiki renderer/helper
calls retain strict duplicate handling. These changes require matching producer,
collector and parser sources, followed by a newly published filtered dataset.

The October 21, 2026 owner-approved rollout completed staging and production
deployment via EQLWiki PRs #35/#36 and the explicit-zone precedence follow-up
#37/#38, then rebuilt and published final manifest
`20261021T062421Z-830bd5a89bfa`: 124 zones, 8,645 NPC records, 11,262 items.
The [integration audit](../docs/INTEGRATION_AUDIT.md#approved-production-rollout)
records the verified checksum, recovered coverage, and initial-download checks.

Keep the old verified manifest/pack as a private recovery pair before rebuilding.
To recover from incorrect exported data, restore the reviewed producer/catalog
and rebuild a new dataset version; clients skip an unchanged manifest version.
Never substitute a database dump or game-file archive for the filtered pack.

## What the clients hit

Desktop clients check GitHub, not EQLWiki:

```text
https://raw.githubusercontent.com/Maergoth/EQL-EOZ/dataset/manifest.json
https://raw.githubusercontent.com/Maergoth/EQL-EOZ/dataset/eqlwiki-eye-of-zomm-data.json.gz
```

The manifest is checked on startup, hourly while the application remains open,
and when the user presses **Sync with Wiki**. These requests share one in-flight
operation; the next automatic attempt is one hour after completion, including
failure. The gzip is downloaded only when the manifest version changes or a
matching local copy is invalid. A verified pack replaces the cache atomically.
Settings distinguishes check/success/download times from the dataset's own
generation time. Offline or invalid downloads retain the last valid pack.

An exact literal NPC `zone = Various` exports `zoneScope: various` on its scoped
record. Concrete category-derived zone rows remain available for map and
DynamicZoneList membership; the marker does not invent coordinates or cross
separate normal/raid templates.
NPC `categoryZones` independently retains concrete zone-category membership for
normal DynamicZoneList presence checks. It does not replace an explicit spawn
field or provide raid-instance membership or coordinates.
The additive version-1 `wikiContributionPolicies` map stores public page opt-outs
before rich stats are parsed; rich NPC/item/zone records mirror them as
`automaticContributions`. Markers contain only the schema version, blocked flag,
`various` reason and public revision ID. Various is a case-insensitive whole word
in unexpanded authored source after underscore normalization and HTML comment
removal. Literal nowiki/pre words count. Cached markers stop automatic work;
existing facts remain usable and absence of a marker does not replace the native
last check of already-fetched current source before an automatic write.
