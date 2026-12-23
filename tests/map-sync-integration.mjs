import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { EQLogParser } from '../app/parser.js';
import { createCrawlMode } from '../app/crawl-mode.js';
import { formatWorldLocationForGameMap, formatWorldLocationForPlayer, wikiLocationToWorld, waypointCommandForWorldLocation } from '../app/coordinate-system.js';
import { resolveZoneRecord, viewerZoneName,viewerZoneTarget,loggedZoneName } from '../app/zone-identity.js';
import {locationPollDelay} from '../app/movement-tracking.js';
import {frameLogLines} from '../app/log-line-buffer.js';
import {collectDropObservation} from '../app/drop-observations.js';
import {createWikiResolver} from '../app/wiki-identity.js';
import {featureEnabled as registryEnabled,needsLog} from '../app/feature-registry.js';

const source = readFileSync(new URL('../app/app.js', import.meta.url), 'utf8');
const wrapper = readFileSync(new URL('../app/zoneviewer/viewer.html', import.meta.url), 'utf8');
function between(source, start, end) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    assert(from >= 0 && to > from, `Missing tested source boundary: ${start}`);
    return source.slice(from, to);
}

const zones = [
    { name:'Mistmoore Castle', viewerName:'Mistmoore Castle', aliases:['mistmoore'] },
    { name:'Befallen', viewerName:'Befallen', aliases:['befallen'] },
    { name:'North Ro', viewerName:'North Ro', aliases:['nro'] },
    { name:'The Temple of Cazic Thule', aliases:['cazicthule'] },
    { name:'The Temple of Cazic Thule (revamped)', aliases:['cazicthule_revamp'] }
];
assert.equal(resolveZoneRecord(zones, 'The Castle of Mistmoore').name, 'Mistmoore Castle');
assert.equal(resolveZoneRecord(zones, 'The Castle of Mistmoore 1595 (mistmoore)').name, 'Mistmoore Castle');
assert.equal(viewerZoneName('The Castle of Mistmoore'), 'Mistmoore Castle');
assert.equal(resolveZoneRecord(zones, 'The Northern Desert of Ro').name, 'North Ro');
assert.equal(resolveZoneRecord(zones, 'The Temple of Cazic Thule').name, 'The Temple of Cazic Thule');
assert.equal(resolveZoneRecord(zones, 'cazicthule_revamp').name, 'The Temple of Cazic Thule (revamped)');
assert.equal(resolveZoneRecord(zones, 'Temple of Cazic'), null, 'Ambiguous partial names cannot select a historical variant');
assert.equal(resolveZoneRecord(zones, 'Unknown Zone'), null);

function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

function harness() {
    const features = {};
    const parser = new EQLogParser();
    parser.setCharacterFromFilename('eqlog_Synthetic_example.txt');
    const nodes = new Map();
    const node = selector => {
        if (!nodes.has(selector)) nodes.set(selector, { textContent:'', title:'', className:'', disabled:false });
        return nodes.get(selector);
    };
    const viewer = {
        zone:'', loadResult:{ ok:true }, calls:[], locations:[], clears:0,
        status() { return { zone:this.zone }; },
        async loadZone(name) { this.calls.push(name); if (this.loadResult.ok) this.zone = name; return this.loadResult; },
        syncLocation(location) { this.locations.push({ ...location }); return { ok:true, mode:'top' }; },
        clearPlayerLocation() { this.clears++; return {ok:true}; }
    };
    const operations = [];
    const context = vm.createContext({
        features,needsLog,featureEnabled:id=>registryEnabled(features,id),embeddedViewerNeeded:()=>registryEnabled(features,'map'),mapFeatureEpoch:0,recordAppLog(){},
        parser, crawlMode:createCrawlMode(),crawlContext:()=>({zone:parser.zone}),pack:{ zones }, normalizedZoneKeys:new Map(), resolveZoneRecord,viewerZoneTarget,loggedZoneName, formatWorldLocationForPlayer,
        settings:{ mapMode:'top' }, bridgeInfo:{ eqRootExists:true, logExists:true,eqRootPath:'synthetic-root-a',logPath:'eqlog_Synthetic_example.txt' },mapDataRevision:0,
        viewerFolderStatus:'ready', viewerZoneState:{ zone:'', status:'idle', message:'' },
        partialLine:'', discardingOversizedLogLine:false,frameLogLines,activeRoute:null, renderedRareViewerKey:'', pendingViewerLocation:null,latestLocationSync:null,
        overlaySession:{ inputs:[], requests:0, consume(event, context) { this.inputs.push({ event, context }); }, flush() {}, requestPublish(){this.requests++;} },
        wikiDiscovery:{consume() {}},cancelDiscoveryChecks(){},
        discoveryContributionFlow:{cancelled:0,cancelWhere(){this.cancelled++;return Promise.resolve();}},
        observationPreference:false,sessionDraining:false,
        observedLogCursor:0,captureWorkspace:{cancelled:0,consumeLog() {},cancelSource(){this.cancelled++;}},
        $:node, state:() => parser.snapshot(), viewerApi:() => viewer,
        waitForViewerApi:async () => viewer, ensureViewerFolderConnected:async () => true,
        queueViewerSync:operation => { const pending = operation(); operations.push(pending); return pending; },
        queueLatestLocationSync:location => { operations.push(context.syncLocationToViewer(false, location)); },
        scheduleRouteRefresh() {}, syncRareMobsToViewer() {}, showNotice() {},
        clearActiveRoute() {}, focusIntelForConsider() {}, setActiveMapMode() {}, applyRouteGuidance() {}
    });
    const code = [
        between(source, 'function mapSourceContext(', 'async function pollLog('),
        between(source, 'function zoneRecord(', 'function npcNameKey('),
        between(source, 'function consumeText(', 'function state('),
        between(source, 'function renderMapReadiness(', 'function renderViewPanel('),
        between(source, 'function mapReadinessMessage(', 'function queueViewerSync('),
        between(source, 'async function syncZoneToViewer(', 'function setActiveMapMode(')
    ].join('\n');
    vm.runInContext(code, context);
    return { context, parser, viewer, node, async consume(text) {
        context.consumeText(`${text}\n`);
        while (operations.length) await operations.shift();
        context.renderMapReadiness();
    } };
}

// Switching character/log/root invalidates positions even when the next
// character happens to be in the same zone. Run the real source owners and
// location sync across the preparation awaits instead of copying their guards.
function sourceOwners(h){
    const polls=[];
    h.node('#setup-overlay').hidden=true;
    h.node('#player-tour').hidden=true;
    Object.assign(h.context,{logOffset:0,pollInFlight:false,pollPending:false,logCatchupBurst:0,nativeMapVisible:false,viewerFolderPath:'synthetic-root-a',
        whatsNew:{refresh(){}},mapDataLoader:{invalidations:0,invalidate(){this.invalidations++;}},
        document:{body:{classList:{contains(){return false;}}}},
        locationPollDelay:()=>100,schedulePoll:delay=>polls.push(delay),renderAll(){},renderLiveLocation(){},updateViewerFolderStatus(){}});
    vm.runInContext(between(source,'async function pollLog(', 'function consumeText(')+between(source,'function syncGameSetup(', 'async function chooseEqFolder('),h.context);
    return polls;
}

// Interrupt a real renderer poll after its first delivery. The retry reuses
// that observation ID, while the next identical line still counts separately.
{
    const h=harness(),observations=[];
    sourceOwners(h);
    const stamp='['+new Date().toISOString()+'] ';
    const loot=stamp+'You have looted a Mana Robe from the corpse of a synthetic keeper!\r\n';
    const replay={logPath:h.context.bridgeInfo.logPath,logExists:true,startOffset:250,
        text:loot.slice(9)+loot+'[pending ',newOffset:250+loot.length*2};
    Object.assign(h.context,{
        logOffset:250,partialLine:loot.slice(0,9),observationSession:'synthetic-session',
        observationPreference:true,observationPending:[],observationPack:null,observationResolver:null,
        observationIncludeCharacterName:false,observationCharacterNameSupported:false,
        window:{eyeOfZommObservations:{}},createWikiResolver,collectDropObservation,api:async()=>replay,
        queueObservation:observation=>observations.push(observation)
    });
    h.parser.parse(stamp+'You have entered The Ruins of Sebilis - Group.');
    h.parser.parse(stamp+'[50 WAR] Synthetic (Human) ZONE: Old Sebilis 55 (sebilis)');
    h.context.captureWorkspace.consumeLog=()=>{throw Error('Interrupted after collecting the first line');};
    await h.context.pollLog();
    assert.equal(observations.length,1);
    assert.equal(h.context.logOffset,250);
    assert.equal(h.context.partialLine,loot.slice(0,9));
    h.context.captureWorkspace.consumeLog=()=>{};
    await h.context.pollLog();
    assert.equal(observations.length,3);
    assert.deepEqual(observations[0],observations[1],'An interrupted window uses the original outbox key and payload');
    assert.notEqual(observations[1].id,observations[2].id,'Two identical lines in one second retain their distinct sequence');
    assert.equal(observations[0].zoneTitle,'Old Sebilis');
    assert.equal(observations[0].zone,'The Ruins of Sebilis - Group');
    await h.context.pollLog();
    assert.equal(observations.length,3,'A stale window cannot be counted again');
}
{
    const h=harness();h.context.features.map=false;
    await h.consume('You have entered The Castle of Mistmoore.');
    await h.consume('Your Location is 1, 2, 3');
    assert.equal(h.parser.zone,'Mistmoore Castle','Map availability does not discard logged zone identity');
    assert.deepEqual([h.parser.location.x,h.parser.location.y,h.parser.location.z],[2,1,3]);
    assert.equal(await h.context.syncZoneToViewer(false),false);assert.equal(await h.context.syncLocationToViewer(false),false);
    assert.deepEqual(h.viewer.calls,[],'Disabled Map never starts a viewer zone load');
    assert.deepEqual(h.viewer.locations,[],'Disabled Map never synchronizes logged positions');
}
// A batch requests one newest native position. Timestamp-only duplicates leave
// the one-second heartbeat in charge rather than rebuilding every native panel.
{
    const h=harness();h.context.logCatchupBurst=0;
    await h.consume('Your Location is 1, 2, 3');assert.equal(h.context.overlaySession.requests,1);
    await h.consume(Array.from({length:100},()=> 'Your Location is 1, 2, 3').join('\n'));assert.equal(h.context.overlaySession.requests,1);
    await h.consume('Your Location is 4, 5, 6\nYour Location is 7, 8, 9');assert.equal(h.context.overlaySession.requests,2);
    assert.deepEqual([h.parser.location.x,h.parser.location.y,h.parser.location.z],[8,7,9]);
    await h.consume('You have entered Befallen.');assert.equal(h.context.overlaySession.requests,3,'Zoning promptly clears the old native marker even without a new /loc');
}
{
    const h=harness(),polls=sourceOwners(h);let calls=0;const blocked=deferred();
    h.context.api=()=>{calls++;return blocked.promise;};
    const first=h.context.pollLog();await h.context.pollLog();assert.equal(calls,1,'Only one renderer log request may be in flight');
    blocked.resolve({logPath:h.context.bridgeInfo.logPath,logExists:true,text:'',newOffset:1,length:1,startOffset:1});await first;
    assert.equal(polls.at(-1),0,'A request arriving during a read gets one trailing poll');
    assert.equal(h.context.pollInFlight,false);assert.equal(h.context.pollPending,false);
}
{
    const h=harness(),polls=sourceOwners(h);h.context.nativeMapVisible=true;h.context.locationPollDelay=locationPollDelay;
    let offset=100;
    h.context.api=async()=>({logPath:h.context.bridgeInfo.logPath,logExists:true,text:'',startOffset:offset,newOffset:++offset,length:200});
    for(let index=0;index<8;index++)await h.context.pollLog();
    assert.deepEqual(polls,[25,25,25,250,25,25,25,250],'Known unread tails use bounded three-read bursts with ordinary cadence yields');
    h.context.api=async()=>({logPath:h.context.bridgeInfo.logPath,logExists:true,text:'',startOffset:offset,newOffset:offset,length:offset});await h.context.pollLog();
    assert.equal(polls.at(-1),250);assert.equal(h.context.logCatchupBurst,0,'Catching up never changes subsequent empty-file cadence');
    h.context.api=async()=>({logPath:h.context.bridgeInfo.logPath,logExists:true,text:'',startOffset:offset,newOffset:offset,length:offset+1});await h.context.pollLog();
    assert.equal(polls.at(-1),250,'No-progress reads never spin on an unread tail');
}
// Initial getState restores the map's cadence. A later event wins over an old
// initial promise, so hiding the panel cannot be undone by stale visibility.
for(const changed of [false,true]){
    const initial=deferred();let listener;
    const context=vm.createContext({nativeMapVisible:false,nativeMap3D:false,activeRoute:null,appearanceGeneration:0,appearancePending:false,appearanceDraft:false,acceptAppearance(){},
        window:{eyeOfZommOverlays:{onState(fn){listener=fn;},getState(){return initial.promise;}}}});
    vm.runInContext(between(source,'let initialOverlayStateCurrent = true;','const overlayController ='),context);
    if(changed)listener({panels:{map:{visible:false}}});
    initial.resolve({panels:{map:{visible:true}}});for(let index=0;index<10;index++)await Promise.resolve();
    assert.equal(context.nativeMapVisible,!changed,'Restored visibility respects newer native state events');
    let loads=0,releases=0;
    Object.assign(context,{activeRoute:{},document:{body:{classList:{contains:()=>false}}},
        embeddedViewerNeeded:()=>context.nativeMap3D,queueCurrentViewerSync:()=>loads++,unmountEmbeddedViewer:()=>releases++});
    listener({panels:{map:{visible:true}},nativeMap3D:true});
    listener({panels:{map:{visible:true}},nativeMap3D:true});
    listener({panels:{map:{visible:false}},nativeMap3D:false});
    assert.equal(loads,1);assert.equal(releases,1);
}
for(const field of ['logPath','eqRootPath','mapDataRevision'])for(const phase of ['api','zone']){
    const h=harness(),blocked=deferred(),arrived=deferred();
    h.parser.zone='Mistmoore Castle';h.parser.location={x:12,y:34,z:56};h.viewer.zone='Mistmoore Castle';
    h.context.viewerZoneState={zone:'mistmoore castle',status:phase==='zone'?'idle':'ready'};
    if(phase==='api')h.context.waitForViewerApi=()=>{arrived.resolve();return blocked.promise;};
    else h.context.syncZoneToViewer=()=>{arrived.resolve();return blocked.promise;};
    const syncing=h.context.syncLocationToViewer(false,{...h.parser.location});await arrived.promise;
    if(field==='mapDataRevision')h.context.mapDataRevision++;
    else h.context.bridgeInfo[field]+='-changed';
    blocked.resolve(phase==='api'?h.viewer:true);
    assert.equal(await syncing,false,`${phase}/${field}: an old source sample is rejected in the same zone`);
    assert.equal(h.viewer.locations.length,0);
}
for(const boundary of ['same-path-reset','same-zone-entry']){
    const h=harness(),blocked=deferred(),arrived=deferred();sourceOwners(h);
    h.parser.zone='Mistmoore Castle';h.parser.location={x:12,y:34,z:56};h.viewer.zone='Mistmoore Castle';h.context.logOffset=100;
    h.context.viewerZoneState={zone:'mistmoore castle',status:'ready'};
    h.context.waitForViewerApi=()=>{arrived.resolve();return blocked.promise;};
    const syncing=h.context.syncLocationToViewer(false,{...h.parser.location});await arrived.promise;
    const oldRevision=h.context.mapDataRevision;
    if(boundary==='same-path-reset'){
        h.context.api=async()=>({logPath:h.context.bridgeInfo.logPath,logExists:true,reset:true,startOffset:0,newOffset:50,length:50,text:'You have entered The Castle of Mistmoore.\n'});
        await h.context.pollLog();
    }else h.context.consumeText('You have entered The Castle of Mistmoore.\n');
    assert(h.context.mapDataRevision>oldRevision,'A '+boundary+' retires the awaited map sample even though zone/path names match');
    blocked.resolve(h.viewer);assert.equal(await syncing,false);assert.equal(h.viewer.locations.length,0);assert.equal(h.parser.location,null);
}
for(const change of ['log','root','both','mode-only']){
    const h=harness();sourceOwners(h);
    h.parser.zone='Mistmoore Castle';h.parser.location={x:12,y:34,z:56};h.context.pendingViewerLocation={x:12,y:34,z:56};
    const next={...h.context.bridgeInfo,logSelection:'manual'};
    if(change==='log'||change==='both')next.logPath='eqlog_Another_example.txt';
    if(change==='root'||change==='both')next.eqRootPath='synthetic-root-b';
    await h.context.applyLogSelection(next);
    const changed=change!=='mode-only';
    assert.equal(h.parser.location===null,changed,`${change}: only an actual source change clears coordinates`);
    assert.equal(h.context.pendingViewerLocation===null,changed);
    assert.equal(h.viewer.clears,changed?1:0);
    assert.equal(h.context.captureWorkspace.cancelled,changed?1:0,'a real log/root replacement cancels the old armed spawn location');
    assert.equal(h.context.discoveryContributionFlow.cancelled,changed?1:0,'a real source replacement cancels pinned discovery requests');
    assert.equal(h.context.mapDataRevision,changed?1:0,'one source change invalidates the map generation once');
    assert.equal(h.context.mapDataLoader.invalidations,change==='root'||change==='both'?1:0);
}
{
    const h=harness();sourceOwners(h);h.context.logOffset=100;h.parser.location={x:12,y:34,z:56};h.context.pendingViewerLocation={...h.parser.location};h.context.partialLine='Old source fragment';
    h.context.discardingOversizedLogLine=true;
    h.context.api=async()=>({logPath:'eqlog_Another_example.txt',logExists:true,reset:true,startOffset:0,text:'',newOffset:20});await h.context.pollLog();
    assert.equal(h.parser.character,'Another');assert.equal(h.parser.location,null);assert.equal(h.context.pendingViewerLocation,null);assert.equal(h.context.partialLine,'');assert.equal(h.context.mapDataRevision,1);assert.equal(h.viewer.clears,1,'automatic newest-log following clears the displayed player');
    assert.equal(h.context.discardingOversizedLogLine,false,'Replacing the source clears the old oversized-line discard state');
}
{
    const h=harness();sourceOwners(h);h.context.features.map=false;
    h.context.api=async()=>({logPath:h.context.bridgeInfo.logPath,logExists:true,reset:true,startOffset:100,text:'An initial mid-line fragment without a newline',newOffset:150,length:150});
    await h.context.pollLog();assert.equal(h.context.discardingOversizedLogLine,true,'A reset tail without a newline keeps discarding its first partial record across later reads');
    h.context.api=async()=>({logPath:h.context.bridgeInfo.logPath,logExists:true,startOffset:150,text:'You hit a synthetic rat for 999 points of damage.\nYou hit a synthetic rat for 7 points of damage.\n',newOffset:250,length:250});
    await h.context.pollLog();assert.equal(h.parser.totalDamage,7,'The later suffix of an initial partial record cannot become a fabricated event');assert.equal(h.context.discardingOversizedLogLine,false);
}
{
    const h=harness(),blocked=deferred();const polls=sourceOwners(h);
    h.context.api=()=>blocked.promise;const polling=h.context.pollLog();
    await h.context.applyLogSelection({...h.context.bridgeInfo,logPath:'eqlog_Another_example.txt'});
    blocked.resolve({logPath:'eqlog_Synthetic_example.txt',logExists:true,text:'Your Location is 1.00, 2.00, 3.00\n',newOffset:99});await polling;
    assert.equal(h.context.bridgeInfo.logPath,'eqlog_Another_example.txt','an old poll cannot revert a manual log selection');assert.equal(h.parser.location,null);assert.equal(h.context.logOffset,0);assert.equal(polls.at(-1),0,'a stale poll schedules a fresh read without advancing its offset');
}
{
    const h=harness(),blocked=deferred();const polls=sourceOwners(h);h.context.api=()=>blocked.promise;
    const polling=h.context.pollLog();await h.context.applyLogSelection({...h.context.bridgeInfo,logPath:'eqlog_Another_example.txt'});h.node('#bridge-status').textContent='Fresh source ready';
    blocked.reject(Error('Retired source failed'));await polling;assert.equal(h.node('#bridge-status').textContent,'Fresh source ready','a retired request failure cannot replace current-source feedback');assert.equal(polls.at(-1),0);
}
{
    const h=harness(),queued=[];let loads=0;
    h.context.queueViewerSync=operation=>{queued.push(operation);return Promise.resolve();};h.context.syncZoneToViewer=async()=>{loads++;return true;};
    h.context.consumeText('You have entered The Castle of Mistmoore.\nYour Location is 1.00, 2.00, 3.00\n');
    h.context.bridgeInfo.logPath='eqlog_Another_example.txt';h.context.clearSourceLocation();
    assert.equal(await queued.shift()(),false,'an old queued zone-and-location batch cannot gain the replacement source identity when it finally starts');assert.equal(loads,0);assert.equal(h.viewer.locations.length,0);
}
{
    const h=harness(),queued=[];h.parser.zone='Mistmoore Castle';h.viewer.zone='Mistmoore Castle';h.context.viewerZoneState={zone:'mistmoore castle',status:'ready'};
    h.context.queueViewerSync=operation=>{const gate=deferred();queued.push({operation,gate});return gate.promise;};
    vm.runInContext(between(source,'function queueLatestLocationSync(', 'async function waitForViewerApi('),h.context);
    const older=h.context.queueLatestLocationSync({x:1,y:2,z:3});h.context.bridgeInfo.logPath='eqlog_Another_example.txt';h.context.clearSourceLocation();
    assert.equal(h.parser.zone,'','A replacement source cannot inherit the old character zone');h.parser.zone='Mistmoore Castle';
    h.parser.location={x:10,y:20,z:30};h.context.queueLatestLocationSync(h.parser.location);
    const retired=queued.shift();assert.equal(await retired.operation(),false);retired.gate.resolve(false);await older;
    const current=queued.shift();assert.ok(current,'the replacement pending sample is requeued under the current source');assert.equal(await current.operation(),true);current.gate.resolve(true);await Promise.resolve();
    assert.equal(h.viewer.locations.length,1);assert.deepEqual(h.viewer.locations[0],{x:10,y:20,z:30});
}

{
    const h = harness();
    const fresh = new Date().toUTCString();
    const stale = new Date(Date.now() - 60000).toUTCString();
    h.context.consumeText(`[${fresh}] You hit a synthetic rat for 11 points of damage.\n`);
    h.context.consumeText(`[${stale}] You hit a synthetic rat for 12 points of damage.\n`);
    h.context.consumeText('You hit a synthetic rat for 13 points of damage.\n');
    h.context.consumeText(`[${fresh}] You hit a synthetic rat for 14 points of damage.\n`, false);
    assert.deepEqual(h.context.overlaySession.inputs.map(input => input.context.live), [true, false, false, false],
        'Only fresh original timestamps in an appended live batch can drive timers; stale, missing timestamp and initial-tail events cannot.');
    assert.equal(h.parser.snapshot().totalDamage, 50, 'Timer freshness never discards normal parse history.');
}

{
    const h = harness();
    await h.consume('You have entered The Castle of Mistmoore.');
    assert.equal(h.parser.zone, 'Mistmoore Castle', 'Normal zoning selects the same catalog as the /who short name');
    assert.deepEqual(h.viewer.calls, ['Mistmoore Castle']);
    assert.equal(h.node('[data-readiness="zone"]').className, 'is-ready');
    assert.equal(h.node('[data-readiness="location"]').className, 'is-waiting');
    await h.consume('Your Location is -330.00, 120.00, -178.13');
    assert.equal(h.node('[data-readiness="location"]').className, 'is-ready');
    assert.equal(h.viewer.locations.length, 1);
    assert.equal(h.node('#map-subtitle').textContent, 'Synced to /loc -330.0, 120.0, -178.1 in Mistmoore Castle.',
        'Shell sync text uses the game display order instead of internal axes');
    await h.consume('[26 MNK/SHM/BER] Synthetic (Iksar) <Guild> ZONE: The Castle of Mistmoore 1595 (mistmoore)');
    assert.ok(h.parser.location, 'A confirming /who for the same zone retains its valid location');
    await h.consume('You have entered Befallen.');
    assert.equal(h.parser.location, null, 'Actual zoning invalidates coordinates from the previous map');
    assert.equal(h.node('[data-readiness="location"]').className, 'is-waiting');
    await h.consume('Your Location is -30.00, -961.00, -66.00');
    assert.equal(h.viewer.locations.at(-1).z, -66);
}

{
    const h = harness();
    await h.consume('You have entered The Castle of Mistmoore.');
    await h.consume('Your Location is -330.00, 120.00, -178.13');
    const previousCalls = h.viewer.locations.length;
    const pending = h.context.syncLocationToViewer(false, { ...h.parser.location });
    h.parser.zone = 'Befallen';
    h.parser.location = null;
    assert.equal(await pending, false, 'An awaited old-zone sample cannot win after a zone change');
    assert.equal(h.viewer.locations.length, previousCalls);
}

{
    const h = harness();
    h.viewer.zone = 'Befallen';
    h.viewer.loadResult = { ok:false, reason:'zone-not-found' };
    await h.consume('You have entered Unknown Zone.');
    await h.consume('Your Location is -5.00, 6.00, 7.00');
    assert.equal(h.node('[data-readiness="zone"]').className, 'is-waiting', 'A failed zone load cannot appear ready');
    assert.equal(h.node('[data-readiness="location"]').className, 'is-blocked', 'A fresh /loc cannot bypass a failed zone load');
    assert.equal(h.node('#sync-zone').disabled, false, 'Retry stays available after a failed load');
    assert.equal(h.viewer.locations.length, 0, 'A previous map may not accept the new zone location');
    assert.match(h.context.mapReadinessMessage(), /could not match Unknown Zone/);
}

// Late failures, including exceptions during preparation and retry, cannot
// overwrite the successful newer zone's readiness or its visible status.
for (const phase of ['api', 'folder', 'load', 'retry-folder', 'retry-load']) {
for (const outcome of ['failure', 'exception']) {
    const h = harness();
    const blocked = deferred();
    const arrived = deferred();
    let folderCalls = 0, loadCalls = 0, apiCalls = 0;
    h.context.waitForViewerApi = async () => {
        if (phase === 'api' && ++apiCalls === 1) { arrived.resolve(); return blocked.promise; }
        return h.viewer;
    };
    h.context.ensureViewerFolderConnected = async () => {
        folderCalls += 1;
        if (phase === 'folder' && folderCalls === 1 || phase === 'retry-folder' && folderCalls === 2) {
            arrived.resolve(); return blocked.promise;
        }
        return true;
    };
    h.viewer.loadZone = async name => {
        loadCalls += 1;
        if (phase.startsWith('retry-') && loadCalls === 1) return { ok:false, reason:'select-eq-folder-first' };
        if (phase === 'load' && loadCalls === 1 || phase === 'retry-load' && loadCalls === 2) {
            arrived.resolve(); return blocked.promise;
        }
        h.viewer.zone = name;
        return { ok:true };
    };
    h.parser.zone = 'Mistmoore Castle';
    const older = h.context.syncZoneToViewer(false);
    await arrived.promise;
    h.parser.zone = 'Befallen';
    assert.equal(await h.context.syncZoneToViewer(false), true);
    const newestState = h.context.viewerZoneState;
    const newestMessage = h.node('#map-subtitle').textContent;
    if (outcome === 'exception') blocked.reject(new Error('Synthetic late failure'));
    else blocked.resolve(phase === 'api' ? null : phase.includes('folder') ? false : { ok:false, reason:'load-failed' });
    assert.equal(await older, false, `${phase}/${outcome}: stale preparation exits`);
    assert.equal(h.context.viewerZoneState, newestState, `${phase}/${outcome}: newer request retains state ownership`);
    assert.equal(h.context.viewerZoneState.status, 'ready');
    assert.equal(h.node('#map-subtitle').textContent, newestMessage);
}
}

// Three competing view and position requests must share one decode.
{
    const h=harness();
    h.parser.zone='Mistmoore Castle';
    const loads=await Promise.all([false,true,false].map(y=>h.context.syncZoneToViewer(y)));
    assert(loads.every(Boolean));assert.equal(h.viewer.calls.length,1);
    assert(await h.context.syncZoneToViewer(false));assert.equal(h.viewer.calls.length,1);
}

// Route ownership, copy-on-click, and projection-first updates.
{
    const clipboard=[],notices=[],jobs=[],draws=[];
    const snapshot={zone:'Unrest',location:{x:1,y:2,z:3}};
    const map={status:()=>({zone:'Unrest'}),pathTo:async(...args)=>{
        draws.push(args);
        return {ok:true,routed:true,distance:30,guidance:{active:true,offRouteDistance:0}};
    }};
    let allowed=false,broken=false;
    const c=vm.createContext({
        activeRoute:null,routeRequestSerial:0,routeRefreshTimer:null,ROUTE_REFRESH_DISTANCE:6,nativeMap3D:false,
        document:{body:{classList:{contains:()=>allowed}}},pack:{meta:{schemaVersion:3}},
        state:()=>snapshot,zoneKey:value=>value.toLowerCase(),settings:{mapMode:'first'},
        npcRecordForName:(name,zone,raid)=>({loc:raid?[66,2,0]:[44,12]}),
        wikiLocationToWorld,waypointCommandForWorldLocation,featureEnabled:()=>allowed,
        viewerZoneState:{zone:'unrest',status:'ready'},overlaySession:{requestPublish(){}},
        viewerApi:()=>map,embeddedViewerNeeded:()=>allowed,waitForViewerApi:async()=>map,
        syncLocationToViewer:async()=>true,routeDistanceLabel:String,applyRouteGuidance:g=>{c.activeRoute.guidance=g;},
        setActiveMapMode(){},renderMapRoutePlanner(){},setRouteDestinationValue(){},
        clearTimeout(){},setTimeout:fn=>jobs.push(fn),showNotice:message=>notices.push(message),
        writeClipboardText:async value=>{if(broken)throw Error('busy');clipboard.push(value);return true;}
    });
    vm.runInContext(between(source,'async function copyWaypoint(', 'function bindWaypointButtons(')+
        between(source,'function locationDistance(', 'function runWikiSearch('),c);
    await c.pathToNpc('Keeper',{raidInstance:false});
    assert.deepEqual(clipboard,['/waypoint 44, 12']);assert.equal(c.activeRoute,null);
    allowed=true;
    await c.pathToNpc('Keeper',{raidInstance:true});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(clipboard,['/waypoint 44, 12','/waypoint 66, 2, 0']);
    assert.equal(draws.length,1);assert.deepEqual(draws[0][1],[2,66,0]);assert(draws[0][2].exact);
    snapshot.location.x=65;c.scheduleRouteRefresh(snapshot.location);
    assert.equal(jobs.length,0,'Travel along the route uses guidance, without another search');
    c.activeRoute.guidance.offRouteDistance=30;
    for(let i=0;i<10;i++)c.scheduleRouteRefresh(snapshot.location);
    assert.equal(jobs.length,1,'Only one pending reroute');
    jobs.shift()();await new Promise(resolve=>setImmediate(resolve));
    assert.equal(draws.length,2);assert.equal(clipboard.length,2,'Refreshing cannot overwrite clipboard');
    broken=true;
    await c.pathToNpc('Keeper',{raidInstance:false});await new Promise(resolve=>setImmediate(resolve));
    assert.match(notices.at(-1),/Couldn’t copy.*44, 12/);assert.equal(draws.length,3,'Clipboard failure cannot prevent drawing');
    broken=false;
    c.npcRecordForName=()=>null;
    map.resolveMapDestination=async()=>({ok:true,label:'Vault Keeper',destination:[23,46,0]});
    map.pathTo=async()=>({ok:true,label:'Vault Keeper',routed:false,source:'map-label'});
    await c.pathToNpc('Vault');await new Promise(resolve=>setImmediate(resolve));
    assert.equal(clipboard.at(-1),'/waypoint 46, 23, 0');
    assert.equal(c.activeRoute.status,'marked');
    const receive=vm.runInContext('(event=>{'+between(source,
        'if (!activeRoute || npcNameKey(event.data.name)',"} else if (event.data?.type === 'eoz-route-cancelled'")+'})',c);
    c.npcNameKey=value=>value.toLowerCase();
    receive({data:{name:'Other target',distance:4}});
    assert.equal(c.activeRoute.status,'marked');
    const earlierX=c.activeRoute.lastRoutedLocation.x;
    snapshot.location.x+=40;
    map.pathTo=async()=>({ok:true,routed:false,searchPending:true});
    await c.calculateActiveRoute({automatic:true});
    assert.equal(c.activeRoute.lastRoutedLocation.x,earlierX,'Sharing an older search must preserve its /loc');
    receive({data:{name:'Vault Keeper',distance:39,guidance:{active:true,offRouteDistance:40}}});
    assert.equal(jobs.length,1,'Finishing the older path still queues a reroute if movement stopped');
    receive({data:{name:'Vault Keeper',distance:6,guidance:{active:true,offRouteDistance:0}}});
    assert.equal(c.activeRoute.status,'ready','A partial label accepts the validated path for its resolved destination');
    assert.equal(waypointCommandForWorldLocation([2,null,3]),'');
    assert.equal(wikiLocationToWorld(['',2]),null);
}

// Execute the actual route owner across each preparation await. Cancel and
// replacement must abort before clearing/routing and before mutating a newer
// route, including cancellation while the presentation update is pending.
for (const phase of ['api', 'folder', 'zone', 'location', 'path', 'view']) {
const actions = ['cancel', 'replace', 'zone-change'];
if (phase === 'path' || phase === 'view') actions.push('map-release');
for (const action of actions) {
    const blocked = deferred();
    const arrived = deferred();
    const calls = [];
    const route = { name:'Synthetic destination', zone:'Mistmoore Castle' };
    const snapshot = { zone:'Mistmoore Castle', location:{ x:12, y:34, z:56 } };
    const waitAt = async (name, result) => {
        if (phase === name) { arrived.resolve(); await blocked.promise; }
        return result;
    };
    const api = {
        status:() => ({ zone:'Mistmoore Castle' }),
        clearPath() { calls.push('clear'); },
        pathTo:async () => { calls.push('path'); return waitAt('path', { ok:true, routed:true, distance:20 }); },
        setView:async () => waitAt('view', { ok:true })
    };
    const context = vm.createContext({
        activeRoute:route, routeRequestSerial:0, routeRefreshTimer:null, pack:{ meta:{ schemaVersion:3 } },
        viewerZoneState:{zone:'',status:'idle'},overlaySession:{requestPublish(){}},
        settings:{ mapMode:'top' }, state:() => snapshot, embeddedViewerNeeded:() => true,
        zoneKey:value => String(value).toLowerCase(), npcNameKey:value => String(value).toLowerCase(),
        clearTimeout, renderMapRoutePlanner() {}, showNotice() {},
        waitForViewerApi:() => waitAt('api', api),
        ensureViewerFolderConnected:() => waitAt('folder', true),
        syncZoneToViewer:() => waitAt('zone', true),
        syncLocationToViewer:() => waitAt('location', true),
        npcRecordForName:() => ({ loc:[1, 2, 3] }), wikiLocationToWorld:value => value,
        routeDistanceLabel:String, applyRouteGuidance() {},
        setActiveMapMode() { calls.push('active-mode'); }, scheduleRouteRefresh() { calls.push('refresh'); }
    });
    vm.runInContext(between(source, 'async function calculateActiveRoute(', 'async function pathToNpc('), context);
    const pending = context.calculateActiveRoute();
    await arrived.promise;
    const previousCalls = [...calls];
    if (action === 'zone-change') snapshot.zone = 'Befallen';
    else if (action === 'map-release') {
        route.status = 'waiting';
        context.routeRequestSerial += 1;
    }
    else {
        context.activeRoute = action === 'cancel' ? null : { name:'New destination', zone:'Mistmoore Castle', status:'waiting' };
        context.routeRequestSerial += 1;
    }
    if (action === 'map-release') blocked.reject(Error('The Live Map connection closed.'));
    else blocked.resolve();
    assert.equal(await pending, false, `${phase}/${action}: superseded route exits without throwing`);
    assert.deepEqual(calls, previousCalls, `${phase}/${action}: no stale route or presentation effects after cancellation`);
    if (action === 'replace') assert.equal(context.activeRoute.status, 'waiting', 'A previous route cannot mutate the replacement');
    if (action === 'map-release') assert.equal(context.activeRoute.status, 'waiting', 'Leaving Live Map keeps the saved destination');
}
}

for (const outcome of ['load-failure', 'same-zone-supersession']) {
    const h = harness();
    const blocked = deferred(), arrived = deferred();
    let loadCalls = 0, refreshCount = 0;
    h.parser.zone = 'Mistmoore Castle';
    h.parser.location = { x:12, y:34, z:56 };
    Object.assign(h.context, {
        activeRoute:{ name:'Synthetic destination', zone:'Mistmoore Castle' },
        routeRequestSerial:0, routeRefreshTimer:null, ROUTE_REFRESH_DISTANCE:8,
        npcNameKey:value => String(value).toLowerCase(),
        clearTimeout() {}, setTimeout() { refreshCount += 1; return refreshCount; },
        renderMapRoutePlanner() {}
    });
    vm.runInContext(between(source, 'function locationDistance(', 'function clearActiveRoute(') +
        between(source, 'function scheduleRouteRefresh(', 'async function pathToNpc('), h.context);
    h.viewer.loadZone = async name => {
        loadCalls += 1;
        if (outcome === 'load-failure') return { ok:false, reason:'load-failed' };
        if (loadCalls === 1) { arrived.resolve(); return blocked.promise; }
        h.viewer.zone = name;
        return { ok:true };
    };
    const pending = h.context.calculateActiveRoute();
    if (outcome === 'same-zone-supersession') {
        await arrived.promise;
        assert.equal(await h.context.syncZoneToViewer(false,true), true);
        blocked.resolve({ ok:true });
    }
    assert.equal(await pending, false);
    assert.equal(h.context.activeRoute.status, 'error', `${outcome}: preparation settles instead of remaining working`);
    assert.match(h.context.activeRoute.message, /destination is still saved/);
    h.context.scheduleRouteRefresh({ x:32, y:34, z:56 });
    assert.equal(refreshCount, 1, `${outcome}: later movement can schedule another route attempt`);
}

{
    // The real wrapper must preserve raw /loc text while the camera uses a
    // nearby grounded surface. Frame, pan, and mode updates call this method.
    const context = vm.createContext({
        app:{ currentZoneRecord:{ id:'synthetic', format:'S3D' }, els:{ coord:{ textContent:'' } },
            updateCoordinateHud() { this.els.coord.textContent = 'Map X -330.00 Y 120.00 Z -181.94'; } },
        lastSyncedLocation:{ x:120, y:-330, z:-178.13 }, loadedZoneIdentity:'synthetic:S3D',
        formatWorldLocationForGameMap
    });
    vm.runInContext(between(wrapper, 'const originalUpdateCoordinateHud =', 'const headingTracker ='), context);
    context.app.updateCoordinateHud(true);
    assert.equal(context.app.els.coord.textContent, 'Map X -330.00  Y 120.00  Z -178.13');
    context.app.currentZoneRecord = { id:'another', format:'S3D' };
    context.app.updateCoordinateHud(true);
    assert.match(context.app.els.coord.textContent, /-181\.94$/, 'An earlier zone cannot override a new zone readout');
}

console.log('Zone matching, map readiness, cross-zone/source location freshness, retired poll/queued-sample rejection and raw /loc HUD checks passed.');
