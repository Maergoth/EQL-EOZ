# Contribution eras for the Kunark launch

From the owner-approved cutoff, **December 7, 2026 at 7:01:38 PM America/New_York**
(`2026-12-08T00:01:38Z`), new pages submitted through EOZ use `{{Kunark Era}}`.
If a contributor is confident the content predates Kunark, they can correct its
era on the wiki after publishing. Updating an existing Classic article preserves
its existing era markup.

The browsing filter is independent. New profiles default to Kunark, including
when an old local dataset still says Classic. A saved Classic or other explicit
era selection remains unchanged. Changing **Through era** does not choose the
era of a contribution.

Private drafts retain their original capture date and era evidence. Publication
projects the current era before Preview and the review digest are generated;
it does not rewrite the original evidence. An old saved creation plan with a
different era needs a fresh Preview before a new write. A previously completed
exact write still reconciles before pending-write guards, without a duplicate
edit. Newly created missing spell pages follow the current publication era,
even when their parent item article remains Classic.

`app/contribution-era.js` owns the cutoff and default helpers. The queue owns
first-capture provenance; the contribution workspace and native WikiClient own
the reviewed publication projection. Native automatic item creation uses the
same policy. The public dataset's `meta.currentEra` supplies the advertised
browsing default; the host refresh job explicitly sets `EQL_CURRENT_ERA=Kunark`.
Neither moving a wiki era to in-era nor choosing a browsing filter is itself a
publication-policy change.

At the next expansion, review the new cutoff and publication policy, update the
dataset's current-era setting and the wiki's `Template:PageEra` independently,
and test pending plans and existing article updates again. Do not relabel the
existing Classic or Kunark catalog wholesale.

Tests cover the cutoff, fresh and old drafts, saved filters, native automatic
captures, current publication defaults, unchanged existing articles, dependent
spell creation and exact pending-write reconciliation. These are synthetic
checks; no historical player log is submitted to the wiki as a backfill.
