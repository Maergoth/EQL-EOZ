# Upgrade Suggestions stat priorities

Eye of Zomm compares base gear at +0. One listed HP earns one point
with three classes and the default weights. The percentage
estimates the change in that weighted equipment score. Actual damage,
survivability and healing can differ.

## Public baseline

On December 29, 2026 the [EQLWiki Player List](https://eqlwiki.com/Player_List)
returned 25 public profiles with 567 equipped entries. All 25 were three-class
builds and accounted for 25 different equipment sets. All item titles had
unique matches in the December 25 EoZ catalog, `wiki-20261225T223436Z`.

We used 490 comparable equipped entries. We excluded 50 Any-slot placements,
five that did not match the listed class combination, 21 without positive
modeled stats in the comparison pool (mostly ammunition), and one with fewer
than three alternatives. Tiers, augments, character stat totals and screenshots
did not enter the comparison.

| Profiles containing a class | Class codes |
| ---: | --- |
| 9 | MNK, SHM |
| 6 | ENC, PAL, RNG, SHD |
| 5 | BRD, DRU, NEC |
| 4 | ROG |
| 3 | CLR, MAG, WAR |
| 2 | BER, WIZ |
| 1 | BST |

These small, overlapping groups cannot isolate exactly what a single class
values. An item can be worn for a proc, a set of bundled stats, or simply
because it dropped. For example, Wisdom and Charisma were both common on
equipment with bonuses to many attributes. Neither observation by itself
justifies heavily weighting those stats across every build.

## From equipment to weights

1. Start with explicit estimates for each class in
   [the calibration script](../scripts/analyze-upgrade-priorities.mjs).
   Frontline classes prioritize armor and stamina, melee classes weapon
   ratio and haste, and casters mana, mana recovery and their casting
   attribute. Base resist estimates range from 1.1 to 1.6 points. Attack,
   accuracy and avoidance had no measurable signal here and retain their
   estimates. A zero stays zero for that class.
2. Compare each equipped title with up to 12 other Classic or Kunark items
   allowed by slot and at least one of the same character's classes.
   Separate two-handed weapons, other weapons and nonweapons. Ignore
   artifacts and require at least three alternatives. Choose the closest
   positive-stat point totals using the mean starting weights across all
   16 classes. This avoids treating every bonus on expensive gear as a
   preference over starter gear. This statistical comparison does not test
   a particular character's race, level, quest access or available loot.
3. For each stat, scale by its positive catalog 75th percentile and limit
   each item to ±2 scaled units to contain extreme values. Per profile,
   sum the worn values as W and the corresponding peer means as P.
   Calculate `(W − P) / (|W| + |P| + 2)`. The extra two units reduce
   sensitivity to a single rare bonus. In this snapshot cold and magic
   resists had positive average signals of 0.225 and 0.140.
4. For each class, average the signals from its profiles with six additional
   observations at the whole-list mean. Multiply the class's starting
   stat weight by `1 + 0.4 × smoothed signal`, then round to three decimal
   places. The adjustment stays within ±40%. HP remains fixed at one.
   The Damage / delay coefficient prices one rating point in hand slots
   and one point of damage divided by delay in Range for builds that include
   Ranger. Attack speed and haste share a single weight.

## Combining classes

For each stat, sort the weights of distinct selected classes from highest to
lowest, filling missing positions with zero. Multiply by 75%, 15% and 10%
respectively and add the results. One, two or three equal positive weights
therefore give 75%, 90% or 100% of that weight. A smaller secondary weight
contributes in proportion to its value. The rule is an estimate for comparing
gear. Equipment choices alone cannot establish exact combat effectiveness.

For flat mana (MP), average the two highest weights, including zeros. This
approximates the [multiclass mana pool](https://eqlwiki.com/Game_Mechanics#Multiclass_HP_and_Mana)
using stat priorities. It does not calculate the character's actual mana.
Intelligence, Wisdom and mana regeneration use the usual 75/90/100 rule.
For Warrior, Cleric and Monk with the bundled values, only Cleric contributes
Wisdom (1.571 × 0.75 = 1.17825) and mana (0.987 ÷ 2 = 0.4935).

The bundled table includes the pure caster STR, DEX and AGI edits from
Stat weights revision 224965. Preserve reviewed edits when recalibrating.

## Comparing a swap

Sum each base stat multiplied by its blended class weight. The local comparison
also reads unambiguous literal Attack, Accuracy, Avoidance and Haste card fields
when a catalog lacks structured values. It keeps their role weights where the
calibration had no measured signal. Only worn haste above the highest retained
piece earns points. Count each item's listed effects once as a 5% allowance
on that item's positive score, including worn items. This does not estimate
spell strength, uptime, stacking, buffs or stat caps.

For Primary and Secondary, compare the complete setup at +0 in the
selected hand. A two-hander clears the other hand. Use the
[Dual Wield calculator](https://eqlwiki.com/Skill_Dual_Wield) at the
character level (50 if unknown) with the highest capped skills across the
build and optional AA bonuses off. Primary uses twice base damage plus the
unrounded level bonus divided by delay, times expected primary attacks.
Secondary uses twice base damage divided by delay, times expected offhand
attacks and Dual Wield chance. Only a build with Ranger earns the blended
damage / delay weight for a weapon in Range. All other placements, including
an ear or an Any slot, ignore weapon damage. A weapon's backstab value
only contributes in a hand. Use the slot being compared for
both the equipped and proposed item, even when they fit multiple slots.

For builds with Dual Wield or Double Attack progression, price the combined
rating at the blended Damage / delay weight and count a hand weapon's other
stats at 25%. For remaining builds, count rating at 25% and other stats at
full weight. Shields and other non-weapons keep their normal stat weights.

For a positive worn score, show `100 × (new − worn) / worn`. An 80-point ring
replaced by a 100-point ring gains 25%. A verified empty slot or a nonpositive
baseline shows points because there is no meaningful percentage. Unknown
bases are skipped. Rank before search and filtering. Use a 5% margin for both
the current item and the best available option. These are separate comparisons.

- Sidegrades range from 95 to 105 points when your worn piece scores 100.
- Orange takes priority. When the top outcome scores 200, all options with
  at least 190 points qualify. The best outcome includes keeping your gear.
  Swaps that retain the offhand keep its value when compared with two-handers.
- These margins reflect uncertainty in model weights. They are a practical
  tolerance for comparing gear, without a measured statistical confidence level.

| Estimated gain | Display |
| --- | --- |
| At least 95% of best slot score | Orange best in slot |
| Other empty-slot options | Grey with points |
| Below −5% | Excluded from suggestions |
| −5% to +5% inclusive | Grey sidegrade |
| Over 5% to under 15% | Green upgrade |
| 15% to under 35% | Blue significant upgrade |
| 35% or more | Purple extraordinary upgrade |

## Refreshing the baseline

The desktop app ships [aggregate weights](../app/upgrade-priorities.js).
Opening Upgrade Suggestions makes no Player List request. The offline script
only reads local inputs and prints the regenerated module.

For a reviewed refresh, keep authorized public API responses in a private
ignored directory under `.local/`. Use the Player List's own
`action=eqlplayers` JSON response format with `formatversion=2`, following
its pagination. Name the directory pages `list0.json`, `list1.json`, and so
on. Keep the corresponding detail responses as `detail0.json`,
`detail1.json`, and so on in directory order across pages. The script checks
each snapshot token, revision and identifier for consistency. Use a complete
EoZ catalog in JSON or gzipped JSON format.

```text
node scripts/analyze-upgrade-priorities.mjs <catalog> <private-directory> <YYYY-MM-DD>
```

Check the class counts, excluded entries, era filter, score changes and
examples before replacing the module. Keep profile responses, names, images
and individual equipment histories out of source control and releases.
