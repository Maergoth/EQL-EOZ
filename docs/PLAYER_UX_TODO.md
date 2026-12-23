# Eye of Zomm · Player experience to-do list

**Local preview** · [Try these changes with Rowan](PLAYER_PLANNING.md).
Checked items have implementation and local test coverage. The two open
checks need independent observations in game and from players.

**First goal** — A player enters a zone, spots a useful drop, understands what
they would gain or lose, and can head straight to its source.

Start in **Items**, **Zone & loot** and **Live Map**. Keep the existing screens.
Finish and test the first journey before adding more controls.

## What the player sees

Example with fictional data, showing one row in **Items**.

```text
Old Sebilis                               [Search items]
[Finger ×]  [Through Kunark ×]                 [Filters]

☆  Ashen Band                 +20 HP   −2 AC
   Finger · the vault keeper                       Route
```

The name opens the comparison in place. The star saves the item. **Route**
leads to the named source. Keep the tradeoff visible even in the narrow
overlay. Put the full stat table, alternate sources and report counts in
details. If a player needs instructions to read the row, change the row first.

## 1 · First release — What is worth farming here?

- [x] **Test one row first.** Try a long item name, a clear upgrade and a
  mixed tradeoff in the main window and narrow overlay. Remove repeated
  labels, decorative badges and help text that restates the controls.
- [x] **Simplify the list.** Keep search, zone and active filters visible.
  Tuck inactive choices under **Filters**. Let players remove one filter in
  place. If a filter hides every match, offer a specific action such as
  **Show all slots**. Preserve the query.
- [x] **Compare with worn gear.** Use the matching character and server,
  equipped slot, recorded tier and Amplification. Preview changes only on
  the candidate. Show both eligible ring slots and account for both hands
  when a two-handed weapon would replace them.
- [x] **Show the tradeoff.** Lead with the most relevant gain and any
  meaningful loss. Expand to aligned **Worn / Preview / Change** columns,
  with changed stats first. Include the replaced item's name. Keep a missing
  stat or unknown slot distinct from a confirmed zero or empty slot.
- [x] **Make Recommended useful.** Group clear gains ahead of mixed choices
  and other matches. Compare like weapons by numeric damage/delay. Keep
  conflicting effects or incomparable builds available for review. Leave
  internal scores off the screen.
- [x] **Work without an import.** Show class, era and zone matches immediately.
  Offer **Compare gear** once in Items when importing would help. Never call
  a match an upgrade without a reliable baseline.
- [x] **Save with one click.** Toggle the same star in Items, Zone & loot
  and the map loot pane. Surface saved drops on the relevant NPC when the
  character returns. Let the player undo it there. Keep lists private to
  each character and server.
- [x] **Get to the source.** Show **Route** for one known, reachable source.
  For several, offer **Sources** with Normal and Raid clearly separated.
  If only the player position is missing, show `/loc`. Never borrow a
  normal spawn location for a raid. Inspecting loot leaves the route alone.
- [x] **Use community evidence carefully.** Show scoped counts such as
  **37 reports** in source details. Keep session drops per kill separate.
  Omit missing report counts.

### Check the recommendations

- [ ] **Verify Amplified Haste.** Recheck Belt of the Four Winds at +11
  with and without Amplification, then test a second Haste item that can
  distinguish the formulas. Our preview stays at 52% where the
  reported +11 Amplified belt reading from Kaltinril’s 0.1.80 test
  reaches 57%. Keep uncertain Haste gains out of automatic recommendations.
  Follow the [shared scaling process](SHARED_ITEM_SCALING.md) for confirmed changes.
- [x] **Recheck the crowded list.** In the [Kunark sample](https://github.com/Maergoth/EQL-EOZ/blob/d0b05c23d4cc25b02bcc061f449e8998f4f1ac4b/manifest.json)
  for WAR/CLR/SHM, 32 of 40 Old Sebilis primary items tied for first. With a
  synthetic worn set, verify that a stronger otherwise identical weapon
  beats an alphabetically earlier one. Check equal values, different tiers,
  missing data and switching characters.

## 2 · Next — Do I need to keep this?

- [x] **Show ownership where the item appears.** Use a short location such
  as **Bank ×2**. Open it to find the exact bag, slot and last import time.
  Keep worn, carried, banked and depot copies distinct.
- [x] **Protect planned gear.** Add a reversible **Keep** mark and named
  equipment sets in Character. Show which set uses a copy before suggesting
  cleanup. Leave all game inventory actions to the player.
- [x] **Connect quests and recipes.** Index confirmed uses in the cached
  dataset. Let players track a quest from the item and see **2 of 4** after
  counting eligible copies. Missing coverage must never imply safe to sell.
- [x] **Warn only when useful.** On a logged merchant offer for a still-needed
  item, show the quest and remaining quantity once, without taking focus.
  Stop when the goal is complete or untracked.
- [x] **Plan an upgrade.** Put the mote and fragment shortfall beside the
  existing tier preview. Expand for conversions or a different budget.
  Offer owned-only choices and slot locks inside comparison details.

## 3 · Then — What happened, and when should I return?

- [x] **Death recap.** Open the final hits, heals and killing blow from the
  encounter in Combat. Mark gaps in the log. Keep the live overlay quiet.
- [x] **Combat options.** Keep encounter DPS as the default. Put active DPS
  and combining confirmed pets with owners in Parse options. Preserve totals.
- [x] **Respawn estimates.** Suggest a timer after repeated local observations
  for the same NPC, zone and instance. Show an estimate and sample count.
  Start it only on request and preserve manual timers.
- [x] **Raid planning.** Add a compact view to the existing Raid list with
  wanted loot, tracked quests and known lockouts. Expand a boss for notes
  and last kill. Distinguish an unknown lockout from an available target.

## 4 · Later — Extend what already works

- [x] **Travel.** Add cross-zone legs to Live Map. Present the next step
  first. Offer faster ports or succor only when the character can use them.
- [x] **Prices.** Start in item details with dated vendor, asking and actual
  sale prices. Add a manual value. Test demand before building a market page.
- [x] **Release notes.** Lead with the most useful player changes and known
  limitations. Link to the full changelog for detail.

## Usability checks for each release

- [ ] Give five players the goals below without naming any controls. Record
  their first action, wrong turns and what they think the app knows. If two
  people take the same wrong turn, revise the layout or wording and retest.
- [x] Check the narrowest supported overlay and enlarged text. Keep gains,
  losses and saved state readable without color. Give every icon a keyboard
  action, visible focus and an accessible name.
- [x] Refresh during inspection. Keep the selected row, scroll position,
  filters and game focus stable. Respect [disabled features](FEATURE_CONTROLS.md)
  and keep browsing local.

| Give the player this task | Success looks like |
| --- | --- |
| Find something useful here. | With Items open, identify a candidate without typing or changing filters. |
| What would you give up? | Identify the loss at a glance and the replaced item in one action. |
| Remember it for next time. | Save in one action and recognize it on the next visit. |
| Take me to the source. | Start a known single-source route in one action, or understand what is missing. |
| Do I already have enough? | Find the owned quantity, location and remaining quest need from the item. |
