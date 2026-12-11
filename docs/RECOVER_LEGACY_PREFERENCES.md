# Recover preferences from an older loopback port

Use this offline support command when an older desktop release saved settings
on a previous fallback port and the automatic migration did not find them.
It finds first-party Eye of Zomm records under `http://127.0.0.1` in a copied
Chromium Local Storage LevelDB. The original port can be unknown or occupied.

1. Quit Eye of Zomm fully, including the tray. Make a private backup of the
   app profile. The command needs only `Local Storage/leveldb/` in that copy,
   with the complete folder contents and both directory names preserved.
   Keep any existing `eye-of-zomm-preferences.json` as a separate backup.
2. In the source checkout, install the optional reader into the ignored
   support-tools directory. The Windows x64 package includes its native binary.

   ```sh
   npm install --prefix .local/preference-recovery --no-save --package-lock=false --ignore-scripts --no-audit --no-fund classic-level@3.0.0
   ```

3. Choose or create a private output folder outside the backup. Pass the profile
   copy and output folder to the command. This example uses Windows paths.

   ```powershell
   node scripts/recover-legacy-preferences.mjs "D:\Private\Profile Copy" "D:\Private\Preference Exports"
   ```

The command opens a temporary copy of the database and reads the latest live
records for the six supported preference keys. These cover UI preferences,
timers and triggers, discovery ignores, OCR areas, contribution filters, and
release history. Each run writes a new `eoz-recovered-*` folder. Each
`port-*/eye-of-zomm-preferences.json` inside it is a separate candidate in
the desktop preference file format. Existing files are preserved. The command
reports excluded malformed records and keys with different values across ports.

Review the candidates locally. If there is already a native preferences file,
start with a **copy of that file** and replace only the entries under `values`
you intend to recover. Each entry is the complete saved string for that key.
For example, choosing an earlier timers entry restores its entire set of timers
and triggers. Retain the other candidate files if they contain useful data.
With the app closed and the current file backed up, place the reviewed
`eye-of-zomm-preferences.json` in the profile and restart. Keep the backup
until the recovered data is verified. The database copies and exports can
contain private player data and should stay off public issues and Git.

For a synthetic check of this tool, run
`node scripts/test-recover-legacy-preferences.mjs` with the checkout's Electron
dependency and the optional reader installed. It creates a disposable profile.
