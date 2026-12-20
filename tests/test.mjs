import { EQLogParser } from '../app/parser.js';
import { conForLevel, grayCeilingForPlayerLevel, greenCeilingForPlayerLevel } from '../app/con-colors.js';
import { scaledItemStats } from '../app/item-scaling.js';
import { itemHasClassStats } from '../app/item-browse.js';
import { itemHasZoneSource, scoreItemForBrowse } from '../app/item-browse.js';
import { LocationHeadingTracker, locationPollDelay } from '../app/movement-tracking.js';
import { routeDistanceLabel, routeGuidance } from '../app/route-guidance.js';
import { buildDiagnosticSnapshot } from '../app/diagnostics.js';
import {
    clientMapToViewer,
    formatWorldLocationForGameMap,
    formatWorldLocationForPlayer,
    loggedLocationToWorld,
    waypointCommandForWorldLocation,
    wikiLocationToWorld,
    worldToClientMap,
    worldToGameMapReadout,
    worldToViewer
} from '../app/coordinate-system.js';
import {
    MAX_NAVIGATION_CLIMB_Z,
    canTraverseElevation,
    canUseDropSurface,
    configureViewerMovement
} from '../app/navigation-policy.js';

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

const p = new EQLogParser();
p.setCharacterFromFilename('C:\\EverQuest\\Logs\\eqlog_Maergoth_rivervale.2026.08.23.txt');
assert(p.character === 'Maergoth', 'character filename parse');

p.parse('[Thu Aug 20 03:10:19 2026] You have entered East Freeport.');
p.parse('[Thu Aug 20 03:10:23 2026] [50 MNK/ROG/BER] Maergoth (Iksar) <Reverb> ZONE: East Freeport (freporte)');
p.parse('[Thu Aug 20 03:10:58 2026] Guard Wytiffin glares at you threateningly -- looks like quite a gamble. (Lvl: 50)');
p.parse('[Thu Aug 20 03:12:52 2026] You backstab a thunder spirit princess for 284 points of damage.');
p.parse('[Thu Aug 20 03:12:56 2026] A thunder spirit princess has taken 1588 damage from Envenomed Bolt VI by Miley. (Critical)');
p.parse('[Thu Aug 20 03:12:56 2026] You strike a thunder spirit princess for 88 points of damage.');
p.parse('[Thu Aug 20 03:12:56 2026] Your Location is 10.5, -20.25, 4.0, Heading 128');

const s = p.snapshot();
assert(s.zone === 'East Freeport', 'zone');
assert(s.level === 50, 'level');
assert(s.classes.join('/') === 'MNK/ROG/BER', 'classes');
assert(s.observed.some(npc => npc.name === 'Guard Wytiffin' && npc.level === 50), 'considered NPC');
assert(s.totalDamage === 372, 'outgoing damage only');
assert(s.location.x === -20.25 && s.location.y === 10.5 && s.location.z === 4, 'normalized map location');
assert(s.location.logX === -20.25 && s.location.logY === 10.5, 'raw /loc axes retained');

const whoZone = new EQLogParser();
whoZone.setCharacterFromFilename('C:\\EverQuest Legends\\Logs\\eqlog_Maergoth_eql.txt');
const otherWhoPlayer = whoZone.parse('[Thu Sep 03 00:00:00 2026] [29 SHD/MIZ/ENC] Gorbs (Iksar) <Reverb> ZONE: The Castle of Mistmoore 1595 (mistmoore)');
assert(otherWhoPlayer === null, '/who does not adopt another listed player as the current character');
const whoZoneEvent = whoZone.parse('[Thu Sep 03 00:00:01 2026] [26 MNK/SHM/BER] Maergoth (Iksar) <Reverb> ZONE: The Castle of Mistmoore 1595 (mistmoore)');
assert(whoZoneEvent?.type === 'zone' && whoZoneEvent.source === 'who', 'Legends /who self row emits a zone event');
assert(whoZoneEvent.zone === 'The Castle of Mistmoore', '/who strips the volatile instance number from the zone display name');
assert(whoZoneEvent.zoneShortName === 'mistmoore', '/who retains the stable zone short name for catalog and archive matching');
assert(whoZone.snapshot().zone === 'The Castle of Mistmoore', '/who updates parser zone state without a zoning line');
const repeatedWhoZone = whoZone.parse('[Thu Sep 03 00:00:02 2026] [26 MNK/SHM/BER] Maergoth (Iksar) <Reverb> ZONE: The Castle of Mistmoore 1595 (mistmoore)');
assert(repeatedWhoZone?.type === 'profile', 'repeated /who rows do not churn the active zone');

const areaRules = new EQLogParser();
for (const rule of [
    'You have entered an area where Bind Affinity is allowed.',
    'You have entered an area where levitation effects do not function.'
]) {
    assert(areaRules.parse(`[Thu Sep 03 00:00:00 2026] ${rule}`) === null, 'area-rule notice is not a zoning event before a zone is known');
    assert(areaRules.zone === '' && areaRules.zoneShortName === '', 'area-rule notice cannot establish an unknown zone');
}
areaRules.character = 'Synthetic';
areaRules.parse('[Thu Sep 03 00:00:01 2026] [26 MNK/SHM/BER] Synthetic (Iksar) ZONE: The Castle of Mistmoore 1595 (mistmoore)');
areaRules.parse('[Thu Sep 03 00:00:02 2026] Your Location is 10, 20, 30');
areaRules.parse('[Thu Sep 03 00:00:03 2026] You have slain a synthetic guardian!');
const beforeAreaRule = { zone:areaRules.zone, zoneShortName:areaRules.zoneShortName, location:areaRules.location, lastKill:areaRules.lastKill };
for (const rule of [
    'You have entered an area where Bind Affinity is allowed.',
    'You have entered an area where levitation effects do not function.',
    'YOU HAVE ENTERED AN AREA WHERE other spell rules apply',
    'You have entered an   area where Bind Affinity is not allowed.'
]) {
    assert(areaRules.parse(`[Thu Sep 03 00:00:04 2026] ${rule}`) === null, 'area-rule notices never emit false zone events');
    assert(areaRules.zone === beforeAreaRule.zone && areaRules.zoneShortName === beforeAreaRule.zoneShortName && areaRules.location === beforeAreaRule.location && areaRules.lastKill === beforeAreaRule.lastKill,
        'area-rule notices preserve the known zone, short name, location and recent-kill source');
}
const lootAfterRule = areaRules.parse('[Thu Sep 03 00:00:05 2026] You have looted a Synthetic Token from the corpse of a synthetic guardian.');
assert(lootAfterRule.zone === 'The Castle of Mistmoore', 'loot following an area-rule notice retains its real zone');
const genuineZoneAfterRule = areaRules.parse('[Thu Sep 03 00:00:06 2026] You have entered Synthetic Uncatalogued Zone.');
assert(genuineZoneAfterRule?.type === 'zone' && genuineZoneAfterRule.zone === 'Synthetic Uncatalogued Zone', 'genuine uncatalogued zoning messages still work');

const befallenLocation = new EQLogParser();
befallenLocation.parse('[Thu Sep 03 00:00:00 2026] Your Location is -961, -30, -66');
const befallenState = befallenLocation.snapshot();
assert(
    befallenState.location.x === -30 && befallenState.location.y === -961 && befallenState.location.z === -66,
    'Befallen /loc normalizes from displayed Y/X to world X/Y'
);
const befallenMapAnchor = worldToClientMap(befallenState.location);
assert(
    befallenMapAnchor.x === 30 && befallenMapAnchor.y === 961 && befallenMapAnchor.z === -66,
    'Befallen /loc converts to client-map -X/-Y without swapping axes'
);
const befallenViewerFromWorld = worldToViewer(befallenState.location);
const befallenViewerFromMap = clientMapToViewer(befallenMapAnchor);
assert(
    befallenViewerFromWorld.x === befallenViewerFromMap.x &&
    befallenViewerFromWorld.y === befallenViewerFromMap.y &&
    befallenViewerFromWorld.z === befallenViewerFromMap.z,
    'world and client-map adapters meet at the same Befallen viewer anchor'
);
assert(
    JSON.stringify(wikiLocationToWorld([-80, -45])) === JSON.stringify([-45, -80]),
    'wiki Y/X NPC locations normalize to world X/Y before distance and routing'
);
for (const missingZ of [null, undefined, '', ' ', false, NaN]) {
    assert(wikiLocationToWorld([-80, -45, missingZ]).length === 2, 'missing wiki Z remains unknown across map slices');
}
assert(wikiLocationToWorld([-80, -45, 0])[2] === 0, 'an explicit zero wiki Z is a known floor');
assert(
    waypointCommandForWorldLocation(befallenState.location) === '/waypoint -961, -30, -66',
    'waypoint copy converts canonical world X/Y back to EverQuest Y/X/Z order'
);
assert(
    waypointCommandForWorldLocation([-45, -80]) === '/waypoint -80, -45',
    'two-axis wiki destinations produce a paste-ready waypoint command'
);
assert(waypointCommandForWorldLocation([NaN, -80]) === '', 'invalid coordinates cannot produce a waypoint command');

const mistmooreLocation = loggedLocationToWorld(-330, 120, -178.13);
assert(
    formatWorldLocationForPlayer(mistmooreLocation) === '/loc -330.00, 120.00, -178.13',
    'Mistmoore sync readout matches the exact coordinate order shown in game'
);
const mistmooreMapAnchor = worldToClientMap(mistmooreLocation);
assert(
    mistmooreMapAnchor.x === -120 && mistmooreMapAnchor.y === 330 && mistmooreMapAnchor.z === -178.13,
    'Mistmoore /loc lands on the real map Succor anchor instead of the rotated opposite point'
);
assert(
    JSON.stringify(worldToViewer(mistmooreLocation)) === JSON.stringify(clientMapToViewer(mistmooreMapAnchor)),
    'Mistmoore world and client-map coordinates resolve to the same viewer point'
);
const mistmooreWikiLocation = wikiLocationToWorld([-330, 120, -178.13]);
assert(
    JSON.stringify(mistmooreWikiLocation) === JSON.stringify([120, -330, -178.13]) &&
    JSON.stringify(worldToViewer({ x:mistmooreWikiLocation[0], y:mistmooreWikiLocation[1], z:mistmooreWikiLocation[2] })) ===
        JSON.stringify(clientMapToViewer(mistmooreMapAnchor)),
    'Mistmoore wiki rare-mob locations share the player and local-map anchor'
);
const befallenSuccorWorld = loggedLocationToWorld(-82, 35, 0.0029);
assert(
    JSON.stringify(worldToClientMap(befallenSuccorWorld)) === JSON.stringify({ x:-35, y:82, z:0.0029 }),
    'Befallen /loc matches the real client-map Succor anchor'
);
assert(formatWorldLocationForPlayer({ x:NaN, y:1, z:2 }) === '', 'invalid world positions cannot produce a /loc readout');

// Live acceptance fixture captured side-by-side in Mistmoore. The game Map
// window showed X -223 / Y 126 / Z -154 while the log retained decimals.
const mistmooreLiveCapture = loggedLocationToWorld(-222.75, 125.50, -154.10);
assert(
    JSON.stringify(worldToGameMapReadout(mistmooreLiveCapture)) ===
        JSON.stringify({ x:-222.75, y:125.5, z:-154.1 }),
    'Mistmoore game-map X/Y labels preserve the live client readout order'
);
assert(
    formatWorldLocationForGameMap(mistmooreLiveCapture) === 'X -222.75  Y 125.50  Z -154.10',
    'Mistmoore HUD matches the side-by-side in-game Map coordinates'
);
const mistmooreLiveMapAnchor = worldToClientMap(mistmooreLiveCapture);
assert(
    JSON.stringify(mistmooreLiveMapAnchor) === JSON.stringify({ x:-125.5, y:222.75, z:-154.1 }),
    'Mistmoore live position converts to the client map-file anchor without swapping map axes'
);
assert(
    JSON.stringify(worldToViewer(mistmooreLiveCapture)) ===
        JSON.stringify(clientMapToViewer(mistmooreLiveMapAnchor)),
    'Mistmoore live marker and local map geometry converge at one viewer point'
);

const legendsRareConsider = new EQLogParser();
const legendsRareConsiderEvent = legendsRareConsider.parse(
    '[Thu Sep 03 00:01:00 2026] Soldier of V Zher - a rare creature - scowls at you, ready to attack -- looks like quite a gamble. (Lvl: 26)'
);
assert(legendsRareConsiderEvent?.type === 'consider', 'Legends rare-creature consider line is recognized');
assert(legendsRareConsiderEvent?.target?.name === 'Soldier of V Zher', 'consider descriptor is excluded from NPC name');
assert(legendsRareConsiderEvent?.target?.level === 26, 'Legends consider level is retained');

assert(MAX_NAVIGATION_CLIMB_Z === 6, 'navigation climb matches the Legends jump height');
assert(canTraverseElevation(-66, -60), 'a six-unit upward move is traversable');
assert(!canTraverseElevation(-66, -59.99), 'an upward move over six units is rejected');
assert(canTraverseElevation(500, -5000), 'downward movement is intentionally unlimited');
assert(canUseDropSurface(100, -100, [{ y:-100 }]), 'an exposed long drop is traversable');
assert(!canUseDropSurface(100, -100, [{ y:100 }, { y:-100 }]), 'routing cannot fall through an overlapping upper floor');
const movementController = { maxStepUp:8, gravity:55, jumpHeight:10, jumpVelocity:0 };
configureViewerMovement(movementController);
assert(movementController.maxStepUp === 6, 'viewer step height cannot exceed navigation climb height');
assert(movementController.jumpHeight === 6, 'viewer movement and route jump heights agree');

// Modern EQ bands: blue, light blue, green, then gray below player level.
assert(grayCeilingForPlayerLevel(15) === 9, 'L15 gray ceiling');
assert(grayCeilingForPlayerLevel(50) === 32, 'L50 gray ceiling');
assert(greenCeilingForPlayerLevel(50) === 36, 'L50 green ceiling');
assert(conForLevel(52,50).key === 'yellow', 'yellow con');
assert(conForLevel(53,50).key === 'yellow', '+3 remains yellow');
assert(conForLevel(54,50).key === 'red', '+4 begins red');
assert(conForLevel(50,50).key === 'white', 'white con');
assert(conForLevel(49,50).key === 'blue', 'blue con');
assert(conForLevel(45,50).key === 'blue', 'L50 blue floor');
assert(conForLevel(44,50).key === 'light-blue', 'L50 light-blue ceiling');
assert(conForLevel(37,50).key === 'light-blue', 'L50 light-blue floor');
assert(conForLevel(36,50).key === 'green', 'L50 green ceiling');
assert(conForLevel(33,50).key === 'green', 'L50 green floor');
assert(conForLevel(32,50).key === 'gray', 'L50 gray begins');
assert(conForLevel(35,50).key === 'green', 'green con');
assert(conForLevel(30,50).key === 'gray', 'gray con');
assert(conForLevel(10,15).key === 'blue', 'low levels have no light-blue band');

const item = {
    slots:['AMMO'],
    stats:{ DMG:11, COLD_DMG:4, RANGE:150, STR:-5, STA:-50, WT:0.1 }
};
const scaled = scaledItemStats(item, 1);
assert(scaled.DMG === 12, 'standalone dmg');
assert(scaled.COLD_DMG === 4, 'cold dmg static');
assert(scaled.RANGE === 160, 'ammo range');
assert(scaled.STR === -4, 'negative stat at least one point');
assert(scaled.STA === -45, 'large negative stat improves ten percent');
assert(scaledItemStats(item, 10).STA === 0, 'negative stat reaches zero by tier 10');
assert(itemHasClassStats({ stats:{ AC:5, WT:1 } }), 'class loot accepts an item with gameplay stats');
assert(!itemHasClassStats({ stats:{ WT:1 } }), 'class loot rejects weight-only items');
assert(!itemHasClassStats({ stats:{} }), 'class loot rejects statless items');
assert(!itemHasClassStats({ stats:{ AC:0, WT:1 } }), 'class loot rejects zero-value placeholders');

const zoneGear = {
    name:'Pristine Studded Leather Tunic', classes:['MNK'], slots:['CHEST'], stats:{ AC:25, AGI:10, WT:1.4 },
    dropSources:[{ name:'Baron Telyx V`Zher', zone:'Befallen' }]
};
const globalPotion = {
    name:'10 Dose Adrenaline Tap', classes:['ALL'], slots:[], stats:{ WT:.4 },
    displayLines:['EXPENDABLE Charges: 10'], dropSources:[]
};
assert(itemHasZoneSource(zoneGear, 'Befallen'), 'current-zone item source matches');
assert(!itemHasZoneSource(globalPotion, 'Befallen'), 'global consumable is excluded from current-zone defaults');
assert(scoreItemForBrowse(zoneGear, { zone:'Befallen' }) > scoreItemForBrowse(globalPotion, { zone:'Befallen' }), 'equippable current-zone loot outranks generic consumables');

const heading = new LocationHeadingTracker({ minStep:.75, teleportDistance:100, maxSamples:5 });
assert(!heading.push({ x:0, y:0, z:0 }, 0).moved, 'first /loc establishes position without inventing a heading');
const east = heading.push({ x:4, y:0, z:0 }, 100);
assert(east.moved && east.heading.x > .99 && Math.abs(east.heading.y) < .01, 'movement samples establish heading');
const duplicate = heading.push({ x:4.2, y:.1, z:0 }, 200);
assert(!duplicate.moved && duplicate.heading.x > .99, 'sub-unit /loc jitter preserves the stable heading');
heading.push({ x:2, y:0, z:0 }, 300);
const west = heading.push({ x:-2, y:0, z:0 }, 400);
assert(west.heading.x < -.5, 'recent movement changes heading promptly after a turn');
const teleported = heading.push({ x:500, y:500, z:0 }, 500);
assert(teleported.teleported && teleported.heading.x < -.5, 'a zone-scale jump does not invent a facing');
assert(locationPollDelay({ mapVisible:true }) === 250, 'live map uses responsive log polling');
assert(locationPollDelay({ routeActive:true }) === 100, 'active navigation uses the fastest log polling');

const straightGuidance = routeGuidance(
    [{ x:0, y:0, z:0 }, { x:100, y:0, z:0 }],
    { x:25, y:0, z:0 },
    { x:1, y:0, z:0 }
);
assert(straightGuidance.active && straightGuidance.remainingDistance === 75, 'route guidance reports remaining distance from the nearest projection');
assert(straightGuidance.cueKind === 'continue', 'a straight aligned route yields a continue cue');
const rightTurnGuidance = routeGuidance(
    [{ x:0, y:0, z:0 }, { x:50, y:0, z:0 }, { x:50, y:0, z:50 }],
    { x:10, y:0, z:0 },
    { x:1, y:0, z:0 }
);
assert(rightTurnGuidance.turnDirection === 'right' && rightTurnGuidance.distanceToTurn === 40, 'route guidance identifies the next right turn');
assert(routeGuidance([{ x:0, y:0, z:0 }, { x:100, y:0, z:0 }], { x:20, y:0, z:0 }, { x:-1, y:0, z:0 }).cue === 'Turn around', 'opposite facing yields a turn-around cue');
assert(routeGuidance([{ x:0, y:0, z:0 }, { x:100, y:0, z:0 }], { x:20, y:0, z:40 }, { x:1, y:0, z:0 }).cueKind === 'off-route', 'large route deviation yields a return cue');
assert(routeGuidance([{ x:0, y:0, z:0 }, { x:100, y:0, z:0 }], { x:95, y:0, z:0 }, { x:1, y:0, z:0 }).cueKind === 'arrival', 'near destination yields an arrival cue');
assert(!routeGuidance([], { x:0, y:0, z:0 }, { x:1, y:0, z:0 }).active, 'missing path does not invent guidance');
assert(routeDistanceLabel(7.2) === '7', 'nearby route distance stays precise');
assert(routeDistanceLabel(86) === '85', 'mid-range route distance is calmly quantized');
assert(routeDistanceLabel(842) === '850', 'long route distance avoids noisy single-unit churn');

const diagnostic = buildDiagnosticSnapshot({
    version:'0.8.0',
    pack:{ meta:{ version:'2026-09-03', schemaVersion:3 } },
    parserState:{ character:'Maergoth', zone:'Befallen', level:50, classes:['MNK'], location:{ x:-961, y:-30, z:-66 } },
    settings:{ mapMode:'top', itemTier:4, manualClasses:['MNK'], dangerousFuturePath:'C:\\EverQuest\\Secrets' },
    bridgeInfo:{ eqRootExists:true, logExists:true, eqRootPath:'C:\\EverQuest', logPath:'C:\\EverQuest\\Logs\\eqlog_Maergoth_server.txt', logSelection:'manual' },
    viewerStatus:{
        mounted:true,
        directorySelected:true,
        zone:'Befallen',
        mode:'top',
        floors:'all',
        textures:{ available:42, materials:28, resolved:24 },
        navigation:{ ok:true, routed:true, source:'wiki-location', distance:100, guidance:straightGuidance },
        spatial:{
            established:{ status:'rejected', reason:'validation-failed', violationCount:2,
                detail:'Private established failure', path:[{ x:-961, y:-30, z:-66 }], target:'Private established target',
                location:{ x:-961, y:-30, z:-66 }, localPath:'Private established local path' },
            collision:{ status:'ready', zone:'befallen', format:'s3d', buildMs:18, sourceMeshes:7, vertices:900, triangles:300, skippedTriangles:2, localPath:'C:\\EverQuest\\befallen.s3d' },
            candidate:{ status:'fallback', reason:'validation-failed', engine:'recast-navigation', engineVersion:'0.43.1', fallbackAvailable:true, cropMs:5, sourceTriangles:300, selectedTriangles:120, corridorMargin:96, generationMs:20, queryMs:2, totalMs:27, violationCount:1, detail:'Maergoth at -961,-30,-66', path:[{ x:-961, y:-30, z:-66 }], target:'Maergoth' }
        },
        message:'C:\\EverQuest\\befallen.s3d'
    },
    activeRoute:{ name:'Maergoth', zone:'Befallen', status:'ready', lastRoutedLocation:{ x:-961, y:-30, z:-66 }, guidance:straightGuidance },
    now:Date.UTC(2026, 8, 3)
});
const diagnosticText = JSON.stringify(diagnostic);
assert(diagnostic.schema === 'eye-of-zomm-diagnostics-v2', 'diagnostics identify the aggregate spatial schema');
assert(diagnostic.session.characterDetected && !('character' in diagnostic.session), 'diagnostics retain character detection without identity');
assert(diagnostic.session.locationDetected && !('location' in diagnostic.session), 'diagnostics retain location readiness without coordinates');
assert(diagnostic.route.lastRoutedLocationDetected && !('lastRoutedLocation' in diagnostic.route), 'diagnostics retain reroute readiness without coordinates');
assert(diagnostic.viewer.textures.available === 42 && diagnostic.viewer.textures.resolved === 24, 'diagnostics retain aggregate texture resolution evidence');
assert(JSON.stringify(diagnostic.viewer.spatial.established) === JSON.stringify({ status:'rejected', reason:'validation-failed', violationCount:2 }),
    'established diagnostics retain only status, reason, and finite aggregate violation count');
assert(!diagnosticText.includes('Private established'), 'established diagnostics exclude raw failures and target identities');
const invalidEstablishedMetric = buildDiagnosticSnapshot({ viewerStatus:{ spatial:{ established:{ status:'idle', violationCount:Infinity } } } });
assert(invalidEstablishedMetric.viewer.spatial.established.violationCount === null, 'established diagnostics reject non-finite violation counts');
assert(diagnostic.viewer.spatial.candidate.engine === 'recast-navigation' && diagnostic.viewer.spatial.candidate.violationCount === 1, 'diagnostics retain aggregate candidate evidence');
assert(diagnostic.viewer.navigation.guidance.distanceToTurn === null, 'diagnostics do not turn missing metrics into measured zeroes');
for (const secret of ['Maergoth', 'C:\\\\EverQuest', 'eqlog_', '"path"', '"detail"', '"target"', '-961']) assert(!diagnosticText.includes(secret), `diagnostics redact ${secret}`);

const session = new EQLogParser();
session.setCharacterFromFilename('C:\\EverQuest\\Logs\\eqlog_Maergoth_rivervale.txt');
session.setEncounterGapSeconds(10);
session.parse('[Thu Aug 20 03:10:00 2026] You have entered East Freeport.');
session.parse('[Thu Aug 20 03:10:01 2026] You strike a sewer rat for 20 points of damage.');
session.parse('[Thu Aug 20 03:10:03 2026] You have slain a sewer rat!');
session.parse('[Thu Aug 20 03:10:04 2026] You have looted \\aITEM 123 0:Rat Whiskers\\/a from the corpse of a sewer rat!');
session.parse("[Thu Aug 20 03:10:05 2026] --You have looted 2 Bone Chips from a sewer rat's corpse.--");
session.parse('[Thu Aug 20 03:10:20 2026] You strike Guard Wytiffin for 40 points of damage.');
session.parse("[Thu Aug 20 03:10:21 2026] A sewer rat has been slain by Miley!");
session.parse("[Thu Aug 20 03:10:22 2026] You looted a Rusty Dagger from a sewer rat's corpse and stored it in your Dragon Hoard");

const grouped = session.snapshot();
assert(grouped.encounters.length === 2, 'combat separated into encounters by configurable gap');
assert(grouped.encounters[0].name === 'Guard Wytiffin', 'newest encounter uses first attacked NPC');
assert(grouped.encounters[1].name === 'a sewer rat', 'older encounter uses first attacked NPC');
assert(grouped.lootLog.length === 3, 'all supported loot lines parsed');
assert(grouped.lootLog[0].item === 'Rusty Dagger', 'stored-loot item parsed');
assert(grouped.lootLog[0].source === 'a sewer rat', 'stored-loot source normalized');
assert(grouped.lootLog[1].item === 'Bone Chips' && grouped.lootLog[1].quantity === 2, 'decorated quantity loot parsed');
assert(grouped.lootLog[2].item === 'Rat Whiskers', 'linked item name normalized');
assert(grouped.lootLog[2].source === 'a sewer rat', 'loot source parsed');
assert(grouped.lootLog[0].killsObserved === 2, 'nearby group kills count toward drop observations');
assert(grouped.lootLog[0].estimatedRate === 50, 'observed drop rate calculated');
assert(grouped.encounters[0].name === 'Guard Wytiffin', 'group kill does not rename the player encounter');

const duplicateLoot = new EQLogParser();
duplicateLoot.parse('[Thu Aug 20 03:10:00 2026] You have entered East Freeport.');
duplicateLoot.parse('[Thu Aug 20 03:10:01 2026] You have slain a sewer rat!');
duplicateLoot.parse("[Thu Aug 20 03:10:02 2026] You have looted a Rat Ear from a sewer rat's corpse.");
duplicateLoot.parse("[Thu Aug 20 03:10:03 2026] You have looted a Rat Ear from a sewer rat's corpse.");
assert(duplicateLoot.snapshot().lootLog[0].estimatedRate === 100, 'observed chance never exceeds 100 percent');

// A manual session boundary clears only session observations. The live log
// follower and trigger/discovery owners are deliberately not recreated.
const splitSession = new EQLogParser();
splitSession.setCharacterFromFilename('C:\\Synthetic\\eqlog_Fixture_eql.txt');
splitSession.parse('[Wed Oct 21 12:00:00 2026] [50 CLR/ENC] Fixture (Human) ZONE: Plane of Hate (hateplane)');
splitSession.parse('[Wed Oct 21 12:00:01 2026] Your Location is 10, 20, 120');
splitSession.parse('[Wed Oct 21 12:00:02 2026] Synthetic Keeper scowls at you. (Lvl: 50)');
splitSession.parse('[Wed Oct 21 12:00:03 2026] You slash Synthetic Keeper for 90 points of damage.');
splitSession.parse('[Wed Oct 21 12:00:04 2026] You healed Fixture for 40 hit points by Minor Healing.');
splitSession.parse('[Wed Oct 21 12:00:05 2026] You gain a rune for 200 points of absorption.');
splitSession.parse('[Wed Oct 21 12:00:06 2026] Synthetic Keeper hits YOU for 30 points of damage.');
splitSession.parse('[Wed Oct 21 12:00:07 2026] You have slain Synthetic Keeper!');
splitSession.parse('[Wed Oct 21 12:00:08 2026] You have looted a Synthetic Coin from Synthetic Keeper.');
const beforeSplit = splitSession.snapshot();
assert(beforeSplit.totalHealing === 40 && beforeSplit.totalRuneCapacity === 200, 'rune capacity is recorded separately from actual healing');
assert(beforeSplit.totalTaken === 30, 'rune capacity is not incoming damage');
const splitAt = Date.parse('2026-10-21T12:00:10Z');
assert(splitSession.startNewSession(splitAt) === 2, 'manual session identity advances');
const afterSplit = splitSession.snapshot();
for (const key of ['totalDamage','totalHealing','totalRuneCapacity','totalTaken','totalTakenHits','totalKills','totalOwnKills','totalLoot','encounterCount','sessionDps','sessionTakenPerSecond']) {
    assert(afterSplit[key] === 0, `${key} cleared at manual boundary`);
}
assert(afterSplit.sessionStartedAt === splitAt && afterSplit.sessionNumber === 2, 'new session exposes its boundary');
assert(afterSplit.encounters.length === 0 && afterSplit.lootLog.length === 0 && afterSplit.recentEvents.length === 0, 'previous session feeds are cleared');
assert(afterSplit.character === beforeSplit.character && afterSplit.level === beforeSplit.level && afterSplit.classes.join('/') === beforeSplit.classes.join('/'), 'profile survives manual split');
assert(afterSplit.zone === beforeSplit.zone && afterSplit.zoneShortName === beforeSplit.zoneShortName && JSON.stringify(afterSplit.location) === JSON.stringify(beforeSplit.location), 'map context survives manual split');
assert(afterSplit.observed.length === beforeSplit.observed.length && afterSplit.observed[0].damageDone === 0 && !afterSplit.observed[0].killed, 'observed identity/level remains without previous session activity');
assert(splitSession.parse('[Wed Oct 21 12:00:03 2026] You slash Synthetic Keeper for 90 points of damage.', {recordSession:false}) === null, 'a replacement log tail cannot replay prior combat after manual split');
splitSession.parse('[Wed Oct 21 12:00:08 2026] You have looted a Synthetic Coin from Synthetic Keeper.', {recordSession:false});
assert(splitSession.snapshot().totalDamage === 0 && splitSession.snapshot().totalLoot === 0, 'backfill cannot repopulate reset totals');
splitSession.parse('[Wed Oct 21 12:00:11 2026] You slash Synthetic Keeper for 12 points of damage.');
splitSession.parse('[Wed Oct 21 12:00:12 2026] You have looted a New Synthetic Coin.');
assert(splitSession.snapshot().totalDamage === 12 && splitSession.snapshot().totalLoot === 1, 'unread live events start the new session normally');
assert(splitSession.snapshot().lootLog[0].source === 'Synthetic Keeper', 'new live combat supplies the new loot association');
assert(splitSession.snapshot().encounters.every(encounter => !beforeSplit.encounters.some(previous => previous.id === encounter.id)), 'old selected encounter IDs cannot alias new fights');
assert(splitSession.snapshot().recentEvents.every(event => event.type !== 'rune'), 'rune feed does not leak across session boundary');

console.log('All tests passed.');
