# Eye of Zomm · Local planning preview

Run `npm run preview:planning` from the checkout. Each launch gives Rowan a
fresh, private Preview profile, a sample log and the Vault Keeper encounter.
The profile and screenshots live under the ignored `.local/ux-preview/`
directory. The preview uses a local catalog, disables external data requests
and includes a synthetic map outline. It has no real zone geometry.

## Try it with Rowan

1. **Items** opens on Ashen Band. Both worn rings are visible. Lock a finger,
   then move the tier slider. Only the preview and the budget should change.
2. Star the band. Check **Saved** and **Zone & loot**. Compare Moonstone
   Signet's two sources. The normal Vault Keeper has a location. The raid
   version has none, so only the normal source offers a route.
3. Search for **Bone Chips**. Two are banked. Track the Kaladim turn-in,
   inspect **Prices** and open **NPCs → Raid targets**. Save notes or an
   expiry time. Unknown lockouts stay unknown until you supply a time.
4. Try **Character → Equipment sets**, the **Combat** death recap and
   **Live Map → Zone travel**. Choose Emerald Jungle for a two-leg trip.

## What the app knows

- Character name and server must match before the app compares gear or
  counts copies. Without a match the catalog is still searchable. Equipment
  sets and Keep refer to copies in the local profile. The app never moves,
  equips or sells game items. Refresh an import to pick up changes in game.
- A worn item uses its recorded stats and tier. Both hands count for
  two-handed replacements. Effects, incomplete data and unverified
  Amplified Haste require review. Community reports belong to a particular
  item, zone, source and instance. Your session counts stay separate.
- Counts cover confirmed individual requirements. Examples include
  [Bone Chips (Kaladim)](https://eqlwiki.com/Bone_Chips_%28Kaladim%29),
  [Deathfist Slashed Belts](https://eqlwiki.com/Deathfist_Slashed_Belts) and
  [Silk Swatch](https://eqlwiki.com/Silk_Swatch). The built-in list covers
  four quests and five recipes. A catalog can extend it with confirmed rows
  in `itemUses` or `items[].uses`. Each row supplies `confirmed: true`, a
  `kind` of `quest` or `recipe`, a page `title` and a positive integer `count`.
  Top-level rows also need `item`. A missing use implies nothing about sale safety.
- The [mote budget](https://eqlwiki.com/Mote_Guide) uses the catalog's XP
  values and tier caps. The starting tier defaults to base. Adjust the
  starting tier, progress and stock for the copy you plan to upgrade.
- Prices show the latest recognized vendor offer, player ask, completed
  sale and manual value per item and tier. Plans store amounts, quantities,
  dates and item keys locally. They omit chat text and seller names.
- Respawn estimates use at least three similar kill-to-sighting intervals
  within one zone visit and instance. Only **Start timer** starts a timer.
  An observed raid kill records the time. The player supplies the lockout.
- Active DPS uses first to last observed damage with a one-second floor.
  Pet ownership requires a player choice. The death recap shows up to
  15 seconds of logged hits and heals. A missing final hit stays unconfirmed.
- Travel minimizes known zone transitions. One-way links stay one-way.
  Spell shortcuts need a matching class, level and player confirmation.
  Coverage includes five ports and six documented exits for Egress or
  Abscond. See [Ring of Commons](https://eqlwiki.com/Ring_of_Commons)
  and [City of Mist](https://eqlwiki.com/City_of_Mist). Keys, access and
  spell readiness still depend on your character.

## Upgrade Suggestions

Open **Items → Upgrade Suggestions** or use the shortcut above **Equipment sets**
in **Character**. The existing comparison slider continues to work separately.
The estimates use +0 stats for every piece and ignore augments, effects and
the slider. Slot and class filters in the regular item list stay in place
when you return. The player can switch classes in Settings. Manual classes
take precedence over the log and the matching saved character.

- Use the name and server match from `player-plans.js`. An incomplete import
  cannot establish a vacant slot. When a catalog entry is ambiguous and
  there is no verified base, display the skipped slot and preserve the record.
- One of the selected classes must be allowed. Check race, required level,
  era, lore conflicts and locked positions. Ammo and consumables are outside
  the gear comparison. A two-hander can cost both existing hands. On
  [Any slots](https://eqlwiki.com/Game_Mechanics#Any_Slots), evaluate passive
  stats without adding a weapon ratio or displacing hand gear.
- Every swap stands alone. Prioritize gains over worn gear, then vacant
  slots, then small losses. **All placements** includes both ring positions.
  Treat ±5% as a sidegrade and mark items within 5% of the highest slot
  score orange. Apply the best-in-slot range before filtering.
  A shortlist can show the same item as an option for more than one slot.
- Show known drop sources with raid context, distinct public reports and
  confirmed acquisition fields. Label related quests separately. An item
  with no reliable source still has a link to its article.

## Local checks

With the same offline catalog as the planning preview, run
`npm run test:planning -- --upgrades` to check both entry points, searching,
saving an upgrade, opening sources, owned copies, pagination and large text.
`npm run preview:planning -- --upgrades` opens the interactive version.
The focused tests are `node tests/upgrade-gear.mjs`,
`node tests/upgrade-sources.mjs` and `node tests/upgrade-suggestions.mjs`.


`node tests/player-planning.mjs` exercises the underlying rules. With the public
Kunark sample available locally, the synthetic WAR/CLR/SHM baseline yields
36 distinct combinations of recommendation group and ratio across 40 Old
Sebilis primary items. Equal values can tie.

Run `npm run test:planning`
on Windows for the desktop walkthrough. It uses a fresh profile, a real
native overlay at 260 pixels and 140% text, and fictional character data.
The [checklist](PLAYER_UX_TODO.md) separates automation from the remaining
in-game measurements and player sessions.

### Two checks before release

For a fresh, uncoached session run `npm run preview:planning -- --playtest`.
This starts with the full zone list and all comparisons closed. Give each
player the five [tasks](PLAYER_UX_TODO.md#usability-checks-for-each-release)
in order. Keep separate notes for each task. Use a private copy of this
table and omit names, logs and account details.

| Participant | First action | Wrong turns | What they thought the app knew | Outcome |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |

For Haste, use same-item Exaltation and record both +11 tooltips without
other stat changes. Leave the formula unchanged until the observations
can distinguish it. Follow [shared item scaling](SHARED_ITEM_SCALING.md).

| Item | Catalog base | +11 plain in game | +11 Amplified in game |
| --- | ---: | --- | --- |
| Belt of the Four Winds | 41% | Pending | Pending |
| Belt of Contention | 21% | Pending | Pending |
