# Generated pet names

`app/generated-pets.js` recognizes the exact finite union of published EQEmu
pet-name implementations: **1,190 distinct names**. It does not classify names
by approximate syllables, a prefix, length or resemblance to a pet name.

| Published implementation | Pinned source | Distinct outputs |
| --- | --- | ---: |
| Original static table | [876335bb, `zone/pets.cpp`](https://github.com/EQEmu/EQEmu/blob/876335bb54a5ef0c9f7954a0c4b1d1bc51e27e5c/zone/pets.cpp) | 559 |
| First procedural generator | [d59931dc, `GetRandPetName`](https://github.com/EQEmu/EQEmu/blob/d59931dc4db8879f55fbf2760c59b17941260c0a/zone/pets.cpp) | 1,183 |
| Generator with later exclusions | [4aceae18, `GetRandPetName`](https://github.com/EQEmu/EQEmu/blob/4aceae18b94ffaafc08e2b17bc41cd72c77f795d/zone/pets.cpp) | 1,119 |

The first algorithm appeared on March 9, 2018. It chooses one initial from
`G/J/K/L/V/X/Z`, an optional second part from `ab/ar/as/eb/en/ib/ob/on`, an
optional third part from `an/ar/ek/ob`, and an ending from `er/ab/n/tik`.
When both optional parts are empty, it forces the ending to `tik`. Exhaustively
enumerating its 1,260 random input combinations produces 1,183 unique names;
different inputs can produce the same name.

[The subsequent filtering commit](https://github.com/EQEmu/EQEmu/commit/ca29cb037e2a75854ffc08eb8cd6099e14782997)
replaced `ek` plus `tik` endings and `Laser`, reducing the possible outputs to
1,119. Every filtered output already belongs to the earlier algorithm. Those
exclusions cannot establish that a historical pet never had an earlier name.
The original table contributes seven further exact names: `Gobaber`, `Gotik`,
`Jebarar`, `Jonnarn`, `Lasik`, `Vanikk`, and `Venar`. The union is 1,190.

## Generate the complete public list

```sh
node scripts/list-generated-pet-names.mjs
```

The command writes deterministic JSON to stdout, including the sorted names,
count and pinned source metadata. It reads no game log, does not contact the wiki
and does not publish or upload anything. `listGeneratedPetNames()` returns a new
array, leaving the runtime classification set private.

Generated-name matches are excluded from unconfirmed monster discoveries and
the public NPC observation outbox. A positively resolved real wiki NPC retains the existing
identity exception. An ambiguous wiki identity remains available for review;
it is not positive proof of a real NPC for automatic publication. Explicit pet
labels remain pets independently of cached wiki membership.

There is a concrete collision in the checked public catalog:
[Gibartik](https://eqlwiki.com/Gibartik) is documented as a named elemental in
The Hole. Its name also belongs to the generator. This is why a name match alone
cannot override positive evidence of a real NPC.

Fresh observation intake checks observed names and canonical/ambiguous aliases.
An ambiguous generated-name death stays out of the automatic outbox; loot still
retains its item observation with an unknown source. This keeps new uncertain
pet facts from blocking otherwise eligible batches. Manual draft review retains
its separate ambiguity policy.

The shared resolver's additive `typed` flag distinguishes an NPC-index match
from generic page-title presence. A generated name resolved only through the
generic title list cannot use the NPC exception in local collection either.
Flat typed NPC names and rich NPC records both retain that exception.

Native publication checks the observed and canonical NPC identities again,
including saved plans. A generic wiki title or an item with the same name is
not typed NPC proof. An existing verified `Namedmobpage` or a typed NPC catalog
entry can establish the real-NPC exception. An explicitly authored, reviewed
manual monster plan can override the name heuristic; its exception is bound to
the plan digest and cannot authorize an automatic plan. Exact prior writes are
reconciled before checking remaining writes.

The native observation transport also checks old frozen batches. A batch with
an unproven generated NPC name is retained unchanged with a visible review
message and the normal persisted retry backoff. It is not rewritten, split or
discarded. If later typed NPC proof establishes a genuine name collision, that
same batch can drain with its original IDs, hashes and account binding.

The finite catalog cannot enumerate custom/renamed pets or unrelated name
generators. An unmatched name stays unresolved until positive identity evidence
is available. It must not be added to the catalog solely because it appeared in
a private log or resembles a generated name.

`tests/generated-pets.mjs` independently executes every upstream random input
and replacement branch, checks exact equality with the full union, exercises
name boundaries and wiki exceptions, and verifies downstream queue/outbox
exclusion and the public CLI output. Its fixtures contain public procedural and
synthetic names only.
