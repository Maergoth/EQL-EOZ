# Catalog-based discovery notices

Ordinary loot, chat item links and eligible NPC kills are checked against the installed Eye of Zomm data pack. A notice suggests recording evidence when the complete public catalog lacks the observed name. A wiki article may have been created since that export. Users can review a suggested contribution before saving it to the wiki.

The renderer and the native popup host both use the typed wiki resolver. Rich records, aliases, statless items, public redirects, and ambiguous matches suppress a candidate. A missing, sample, old-format, or incomplete catalog cannot establish a candidate. The native host reads the installed or bundled catalog again when admitting a notice, including capture/OCR and spawn-location prompts. Both layers operate offline. Dataset refresh and explicit contribution review remain separate.

Fresh log timestamps, the bounded queue, ignored names and cancellation still apply. Only the main app can register notices. The exact native notice frame can act on its displayed queue. A screenshot requires the explicit Screenshot action.

Run `npm run test:discovery-existence` for the offline catalog and renderer checks. The native popup fixtures cover frame isolation, source changes, and expiry during catalog access.
