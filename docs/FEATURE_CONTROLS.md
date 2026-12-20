# Feature controls and Settings

On first launch, choose your EverQuest folder, **Take a tour**, or choose
**Set up later** to explore without a log for this session. Escape also
dismisses the welcome card. Connect at any time in **Settings → Game setup**.

Open **Settings → Features** to choose which parts of Eye of Zomm are available.
Switching a feature off hides its tools and stops its owned work. Your saved
characters, contribution drafts, trigger definitions and preferences are kept.
Switch it on again to use them.
Disabled features disappear from navigation, Settings cards, overlay menus,
Overview cards and related shortcuts or prompts. Empty Settings topics disappear
too. Only their switches in **Settings → Features** remain, so you can enable
them again. Search shows settings for the tools that are currently available.
Changes wait for local data that must be saved before stopping. If that save
fails, the setting stays on and reports the error.

The tour has two pages per section. On the last page of each available
tool, check the box and select **Next Page** to turn that tool off. You can
press Enter or Space on **Next Page** to confirm. Arrow keys never submit a
choice. If saving fails, try again or clear the box to keep going.
**Skip Section**, **Skip tutorial** and Escape discard a pending choice.
Earlier confirmed choices stay saved. **Settings → Help and support → Replay
tour** skips tools that are already off.

The tour uses labeled examples for Live Map, Character and wiki review so
you can see what these tools do without opening them. Empty views can also
show examples. No example data is written to your history. Taking the tour
never grants screen reading or observation sync permission.

Settings has topic links for Features, Game setup, Appearance and windows, Maps
and combat, Screen reading, Updates and wiki, and Help and support. **Find a
setting** searches the section names, labels and descriptions. Choosing a topic
clears the search and moves keyboard focus to that section.

| Feature | What the switch controls |
| --- | --- |
| Live Map | 3D map, minimap, map-file reading, location display and routes. Explicit requests for a known location can still copy `/waypoint` when Live Map is off. |
| NPC intelligence | NPC browsing, target intelligence and the Intel overlay. |
| Item browser | The Items view and its cached item comparisons. |
| Drop history | Recording and displaying personal loot in the Drops view. |
| Combat parsing | Damage, healing, encounters and the Parse overlay. |
| Triggers and timers | Trigger matching, countdowns, alerts and the Timers overlay. |
| Wiki contributions | Discovery suggestions, contribution review and publishing. |
| Character | Inventory imports, private character sheets, statistics and sharing. |
| Overlay windows | All independent desktop overlay windows. Individual panels also require their own feature. |
| Screen reading | Availability of local OCR and image reading. The separate consent control must also be enabled. |
| Drop observations | Availability of optional observation collection and sync. The separate collection preference must also be enabled. |

All availability switches initially preserve the app's existing behavior.
Screen reading still starts **off** on a new installation. Turning its feature
back on does not grant consent or resume a reader; start reading deliberately.
Drop history and drop observations are independent: one is your local session
list, the other collects minimal observations for optional wiki sync.
Disabling Live Map clears its active route. Disabling Combat parsing ends
the current fight. Disabling Triggers pauses running countdowns until you
resume them. Missed log matches and automatic actions are not replayed.
Respawn estimates need continuous NPC and timer tracking for the same character.
Changing an unrelated setting keeps your current samples.

**Overview** and **Settings** remain available. The common log connection pauses
when the last feature that uses it is off. The local wiki dataset loads and
refreshes when a feature needs it. Screen reading alone can check an open
item without either service. The shortcut waits for a key press and releases
its OCR worker after the read. App updates are independent of the dataset.
Turning off contributions does not prevent an enabled Character tool from
sharing its sheet.

For fonts and overlay layout, use **Appearance and windows**. For the game folder
or log file, use **Game setup**. **Updates and wiki** contains both application
updates and cached dataset status, plus the drop-observation preference.

The [developer guide](../DEVELOPMENT.md) describes the central registry,
persistence, runtime enforcement and how to register future features. User
instructions for each tool are in the [README](../README.md); release changes
belong in the [changelog](../CHANGELOG.md).
