# Shared item formulas

The wiki owns item rank calculations in
[`extensions/ItemLevelSlider`](https://github.com/Maergoth/EQLWiki/tree/main/extensions/ItemLevelSlider).
Eye of Zomm uses that portable MIT engine and its revisioned JSON coefficient
file. Each installed app version has fixed formulas. There is no formula API,
startup/hourly source check, remote rule cache or runtime override.

## Release process

1. Change the wiki-owned engine/rules, increment the rules revision when balance
   changes, and deploy the reviewed wiki change through its normal process.
2. Push the next Eye of Zomm app version. The release coordinator resolves the
   wiki's production `main` **once**, downloads the shared files at that immutable
   commit and checks their source hashes/schema.
3. Both Windows and Linux receive the **same** generated formula artifact before
   source tests and packaging. A missing/incompatible source or failed formula
   regression blocks the release; it never silently publishes stale formulas.
4. Publish the normal app update. Users get the new bundled formulas through
   that update. Older installations retain their own version's formulas.

Release notes record the exact wiki source commit. The packaged
`app/vendor/item-scaling-source.json` records that commit and each file's SHA-256.
Both platforms' archive checks verify the bundled formula files against the
shared snapshot. Existing published versions and their formula snapshots are
never replaced in place.

The item database mirror is independent. A formula change needs no item-data
pull; it ships in a normal application update. Formula refreshes happen centrally
when preparing app releases, not on players' machines. If a new algorithm needs
adapter changes, update the app and compatibility fixtures before its release.

## Development synchronization

For a reviewed wiki feature commit before it reaches production:

```sh
npm run sync:item-scaling -- --ref FULL_WIKI_COMMIT_SHA
npm run check:item-scaling
node tests/wiki-item-scaling.mjs
node tests/item-base-recovery.mjs
node tests/item-scaling-release.mjs
```

For a committed local checkout, append `--source-root PATH`; the helper verifies
working bytes against that exact commit. Commit the generated vendor files
together, never edit a second formula implementation. Normal development/PR
checks use these pinned files and do not query the live wiki.

The release coordinator uses `--from-wiki-main` automatically. That command is
release tooling and is not part of the installed app. It generates one artifact
for both package builds; no platform independently resolves a later wiki commit.

## Consumers and evidence

`app/item-scaling.js` adapts catalog fields and whole-card context to the shared
engine. Browsing, equipment previews and overlay cards use the same Backstab,
percentage Accuracy, listed Range, conditional Void, weight and rank-cap rules
as the wiki. Unitless Accuracy stays unchanged; ammo-only cards do not gain
weapon Accuracy. Recorded examine values are never scaled twice.

Reverse-calculation proposals use the same forward engine and record its fixed
rules identity. An app update can invalidate an older pending recovery review
if its formula identity changed. Existing ambiguity/review guards remain;
aligned weight rounding does not independently certify its inverse. Character
totals still come solely from the recorded character sheet.

## Penalties, rank 11 and Amplification

Rules revision 6 follows [the wiki's documented calculations and measured examples](https://github.com/Maergoth/EQLWiki/blob/9fa289fb519739ddf35f7618311b075baa6e7d9a/extensions/ItemLevelSlider/README.md#rank-11-and-amplification).
For a single Itempage with `Neg=yes`, the pack and live overlay expose
`amplifyNegatives: true`. The name is case-sensitive. A blank or absent
field, `Neg=no` and older packs default to reduction. Do not derive it
from the item name, date, era or the presence of a penalty.

For attributes, AC, HP, mana, endurance and the five ordinary resists,
magnitudes up to 10 move by one per full rank. Larger values use the floor
of the magnitude times `log2(2^rank + fraction) / 10` for the change.
At +5, −25 becomes −37 with `Neg=yes` and −13 otherwise. Damage uses the
same logarithmic progress. Backstab retains linear fractional progress.
Positive Range gains 10 per full rank. Negative haste and regeneration stay fixed.

Only ranks 1 through 9 have fractional states. +10 and +11 are consecutive
whole ranks. At +11 the **Amplified** checkbox models a filled Amplification
Exaltation slot. The physical inventory export uses a nonempty Exaltation
in source slot 11. A +11 name and the general Augmented label alone cannot
establish this. A preview never rescales a recorded examine or Character total.

An amplified weapon uses 10% of the donor's +10 DMG times the host delay
divided by the donor delay. Add this to empty +11 damage, rounding the
bonus to nearest with exact halves down. For HP, attributes and ordinary
saves, take 10% of positive +10 donor values and round down. Attribute
bonuses are heroic. Haste and effect transfers remain unverified.

Use `amplified: true` alone for the weapon's own amplification. For a
different weapon also pass `amplificationDonor` with its unranked stats.
Unresolved weapon donors give an empty-slot estimate with a warning in
Character. A matching stat block alone cannot establish identity.
Same-item Backstab, AC, mana, endurance, nonweapon primary stats and
growing penalties retain the existing 20% of base magnitude, rounded
down. Shrinking penalties and ammo-only items skip this addition.

`rankAmplificationDonors` compares each candidate with the
weapon's own amplification at +11. The wiki supplies a projection of the
public catalog. The app uses the locally available items in the selected
era. Each adapter expands class lists and marks GM event items. The engine
accepts a class code or an array as of 1.1.6. At least one selected class
must appear on both weapons. The engine rejects duplicate identities,
event donors and unresolved stats. Sort by final damage, then HP and title.
Equal damage alone never displaces own. These recommendations use the same
revision 6 calculations and do not change saved items or observations.

From 1.1.7 each eligible row includes `resultClasses`, the complete intersection
of the weapon’s classes and the donor’s listed classes. The public pack uses
the donor weapon as the source of its amplification restrictions. A selected
build must contain a class in the intersection.

From 1.1.9, recommendations also require at least one shared weapon slot
(PRIMARY, SECONDARY or RANGE). The shared engine returns `resultSlots`
with every listed slot common to both items. Extra slots such as AMMO can
survive a swap but cannot qualify the pair by themselves. Missing slot data
cannot authorize a swap. The comparison, donor search and Character’s
identified physical Amplification socket use the same slot intersection.
An incompatible import keeps its recorded evidence. Unverified estimates
show the unamplified weapon. Numeric revision 6 remains unchanged.

Two distinct positive primary or regen fields grant one generated Void
point per whole rank. Amplification adds two generated points even without
qualifiers. An explicit Void value suppresses generation and gains one per
whole rank if positive. Other explicit values, including unknown, stay fixed.

The paired +11 readings for Engineer's Ring show AC 42 to 46, HP 16 to 17,
attributes 16 to 17, mana and endurance 42 to 46, and Void 11 to 13.
Wu's Fist of Mastery goes from DMG 32 at +10 to 33 or 36 at +11.
Both +11 states show 27.5% Accuracy. Only the amplified fist shows Void 2.

Void captured from a ranked item still does not independently establish a base:
the reading may contain the conditional generated resist or other modifiers.
Recovery omits an uncertified contextual value rather than assuming zero.
Direct tier-zero item fields and known wiki base values remain authoritative.

Focused checks cover canonical math/wiki DOM behavior, Character/cards/recovery,
release snapshot integrity and the shared Windows/Linux artifact contract.
Synthetic checks do not constitute new game calibration or live-site testing.

## Calibration limits

The current wiki statistics are treated as tier-zero values, as requested.
The supplied Lustrous Russet Vambraces +3 screenshot remains an AC outlier:
wiki base AC 15 predicts 19 under the shared rule, while the screenshot shows
16. Its Strength and Dexterity agree with rank three. No item-specific
exception or silent change to the wiki base was added. Another unmodified
examine of that item at tier zero and a known higher rank would resolve this
disagreement more reliably than fitting an exception to one image.

Backstab here is the listed weapon Backstab Dmg field, not final combat damage.
The rule is `base + floor(base × effectiveRank / 20)`. Whole ranks alone cannot
distinguish linear accuracy from logarithmic progress; the supplied fractional
Thornstinger, bow and staff readings provide that additional evidence.
Weight follows the requested screenshot rule: subtract nine percent of base
weight per logarithmic rank, then round upward to one decimal place.
