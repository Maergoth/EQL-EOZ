# Download channels

The [public API guide](https://eqlwiki.com/API_Documentation#eql-dataset)
covers the current mode, credentials and formats. Existing public URLs work.
A wiki app key is a revocable credential for one integration. Keep it off
command lines, out of URLs and out of distributed binaries. The original
licence and attribution requirements continue to apply to the contents.

## Daily catalog

The shared host runs the wiki repository's private refresh wrapper. This
directory mirrors the wrapper and CLI for review. Changes here do not deploy
them. Install the matching wiki DatasetStore, back up the current files and
follow the EQLWiki operator guide. Keep the export, signing key and usage
database outside web roots. Never check them in. Provision once, pin the
public key in desktop/update-keys.cjs and protect the private key separately.
Do not reinitialize an existing installation.

A successful refresh stages one signed gzip, publishes the compatibility
feed and then advances the active manifest under the export lock. A failed
publication retains the previous active version. Local-only runs do not
publish. Open and transition modes maintain both feeds. Restricted mode stops
future pushes to the compatibility branch. It does not retract public files,
alter GitHub permissions or purge clones.

A linked desktop profile reuses its existing login context and signs the
exact manifest and versioned download requests independently. The wiki can
check the account and revoke service access. The client never follows a
redirect with this proof. It verifies the signed version, size, generation
time and SHA-256 before using the archive. No automatic retry through GitHub
follows a denied direct transfer. A signed-out profile uses the public feed.
Private app data, logins and API keys are never part of the export.

The desktop stores encrypted records in catalog-v1.sqlite using AES-256-GCM,
a fresh key per replacement and OS-protected key storage. Without a secure
keyring new catalog records stay in memory. The trusted main window requests
versioned sections over IPC. EOZ uses ordinary plaintext in memory and
can display and export information. The current public installer contains
a public production snapshot. These protections cover transport, integrity
and the saved cache. They cannot prevent redistribution by a recipient.

## Every stable application release

1. Check the tag, source commit, CI results and published checksums for
   Windows x64, Linux AppImage and Linux deb. On the owner’s Windows account
   use PowerShell 7.4+, Node and authenticated GitHub CLI. Keep the protected
   signing file outside the checkout. The key is bound to the Windows profile.
   Back up the signing identity and its recovery material securely. A copied
   DPAPI file alone cannot be used by a new profile.
2. Sign the published tag locally. For example, run
   `./scripts/sign-release-index.ps1 -Tag v1.1.11 -AuthorityFile $protectedKey -OutFile $index`.
   Both paths are absolute. The command checks the pinned public key, tag,
   three exact asset URLs, sizes and GitHub SHA-256 digests. The output
   contains only public information. It expires after 180 days. Refresh
   before expiry even if the current release has not changed.
3. Verify with `signedRelease` from desktop/app-updater.cjs for all three
   formats. Under the deployment and pack locks back up the last JSON,
   upload the new index privately and atomically rename it into the host's
   eoz-channel/release-index.json with mode 0600. Verify the public
   [index](https://eqlwiki.com/Special:Dataset/releases) against the release
   pin. Restore the previous valid index if publication fails. Plan key
   rotation with overlapping pins before retiring a key.
4. No wiki credentials are needed for application checks. EOZ validates
   the signed index on check and on reopening a staged installer, and
   checks the installer hash again before use. An invalid or expired index
   leaves the installed app usable. Manual downloads remain available.

## Before any future change in access

Leave repository visibility and both feeds alone until separately approved.
Give integrators a transition period and verify the direct endpoint against
the public files. Review aggregate counts and hosting capacity. If the
source repository will become private, first publish identical installers
and checksums on Maergoth/EQL-EOZ-Releases, check them and sign with
`-Repository Maergoth/EQL-EOZ-Releases`. Set the optional Actions variable
`EQL_PUBLIC_BOOTSTRAP_MANIFEST` to a frozen public manifest with its adjacent
gzip before changing visibility. Only already-public snapshots belong in
this variable or builds. Never put a token or a gated archive there.
Rerun catalog relevance and package checks. Distribute the updated desktop
to old GitHub-only clients first. Update public links and review all CI
dependencies before a switch. None of these future actions are automatic.
For rollback, resume both feeds, verify their bytes and keep the last
working signed index in place.
