import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {mountPlayerTour} from '../app/player-tour.js';
import {mountFeatureControls} from '../app/feature-controls.js';
import {featureEnabled, featureForView, FEATURE_CATALOG, FEATURE_IDS, normalizeFeatures} from '../app/feature-registry.js';

const dom = new JSDOM(readFileSync(new URL('../app/index.html',import.meta.url),'utf8'));
const {document, KeyboardEvent} = dom.window;
const $ = selector => document.querySelector(selector);
$('#timer-settings').innerHTML = '<button data-timer-tab="triggers"></button><button data-timer-tab="running"></button>';
const features = normalizeFeatures({}), writes = [], visited = [];
let revision=0, notify, failure=false, blocked, prepared=0, changes=0;
function navigate(view) {
    assert(featureEnabled(features, featureForView(view)));
    assert(!['map','contribute','character'].includes(view),'Do not open a viewer, reader or import');
    visited.push(view);
    for (const button of document.querySelectorAll('.nav-button')) button.classList.toggle('is-active',button.dataset.view===view);
    for (const panel of document.querySelectorAll('[data-view-panel]')) panel.classList.toggle('is-active',panel.dataset.viewPanel===view);
}
const view = () => $('.nav-button.is-active').dataset.view;
const controls = mountFeatureControls({
    root:$('#feature-settings'),
    api:{
        onChanged(callback) { notify=callback; },
        async set(patch) {
            writes.push(patch);
            if (blocked) await blocked;
            if (failure) throw Error('Simulated disk failure');
            const next={schemaVersion:1,revision:++revision,features:{...features,...patch}};
            notify(next);
            return next;
        }
    },
    beforeChange:async () => { prepared++; },
    onChange:next => {
        changes++;
        Object.assign(features,next.features);
        if (!featureEnabled(features,featureForView(view()))) navigate('overview');
        tour.refresh();
    }
});
const tour = mountPlayerTour({document,navigate,featureEnabled:id=>featureEnabled(features,id),
    disableFeature:id=>controls.change({[id]:false})});
const guide=$('#player-tour'), start=$('#start-player-tour'), replay=$('#replay-player-tour');
const next=$('[data-tour-forward]'), jump=$('[data-tour-skip-section]'), skip=$('[data-tour-skip]');
const choice=$('.player-tour-choice'), box=$('[data-tour-disable]'), status=$('[data-tour-status]');
const key=name=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true}));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const setFeatures=patch=>notify({schemaVersion:1,revision:++revision,features:{...features,...patch}});
const order=['basics','npcIntel','map','items','character','drops','combat','triggers','overlays','screenReading','contributions','dropObservations','tools'];
assert.deepEqual(order.slice(1,-1).sort(),[...FEATURE_IDS].sort(),'Every optional tool needs a tour section');
function checkPage(id, page, index, length) {
    assert(!guide.hidden);
    assert.equal(guide.dataset.section,id);
    assert.equal(document.querySelectorAll('[data-tour-target]').length,1,guide.dataset.step);
    assert.deepEqual([...guide.querySelectorAll('button')].map(button=>button.textContent),['Next Page','Skip Section','Skip tutorial']);
    assert($('[data-tour-section]').textContent.startsWith('Section '+(index+1)+' of '+length+' · '));
    assert.equal($('[data-tour-page]').textContent,'Page '+page+' of 2');
    const feature=FEATURE_CATALOG.find(entry=>entry.id===id);
    assert.equal(!choice.hidden,Boolean(feature)&&page===2);
    assert.equal(box.checked,false);
    if (!choice.hidden) assert(choice.textContent.includes(feature.label));
    if (!$('#player-tour-example').hidden) {
        const img=$('#player-tour-example img');
        assert(img.alt && existsSync(new URL('../app/'+img.getAttribute('src'),import.meta.url)));
    }
}
function run(expected) {
    for (const [index,id] of expected.entries()) {
        checkPage(id,1,index,expected.length);
        next.click();
        checkPage(id,2,index,expected.length);
        next.click();
    }
    assert(guide.hidden);
    assert.equal(guide.dataset.step,undefined);
    assert.equal(guide.dataset.section,undefined);
    assert.equal($('[data-tour-target]'),null);
    assert($('#player-tour-example').hidden);
}
assert(guide.hidden);
assert.deepEqual(visited,[]);
$('.content').scrollTop=62;
start.click();
assert.equal(document.activeElement,next);
run(order);
assert.equal(view(),'overview');
assert.equal(document.activeElement,start);
assert.equal($('.content').scrollTop,62);
assert.equal($('#zone-viewer').hasAttribute('src'),false);
assert.deepEqual(writes,[]);

navigate('settings');
$('.content').scrollTop=850;
$('.sidebar').scrollTop=45;
replay.click();
jump.click();
navigate('npcs');
await tick();
assert.equal(guide.dataset.step,'sources');
box.click();
jump.click();
assert.equal(guide.dataset.step,'location');
next.click();
assert.match($('#player-tour-instruction').textContent,/minimap/);
box.click();
skip.click();
assert.equal(document.activeElement,replay);
assert.equal(view(),'settings');
assert.equal($('.content').scrollTop,850);
assert.equal($('.sidebar').scrollTop,45);
assert.deepEqual(writes,[],'Skip Section and Skip tutorial discard unchecked or pending choices');
replay.click(); key('ArrowRight'); assert.equal(guide.dataset.step,'setup');
key('Escape'); assert(guide.hidden); assert.equal(document.activeElement,replay);
replay.click(); navigate('drops'); await tick();
assert(guide.hidden); assert.equal(view(),'drops','Do not override deliberate navigation');

navigate('overview');
start.click();jump.click();jump.click();next.click();box.click();
failure=true;next.click();next.click();key('ArrowRight');await tick();
assert.equal(guide.dataset.step,'route');
assert.equal(features.map,true);
assert.match(status.textContent,/Could not turn off Live Map/);
assert(box.checked&&!box.disabled&&document.activeElement===box);
assert.deepEqual(writes,[{map:false}]);
failure=false;
let release;
blocked=new Promise(resolve=>{release=resolve;});
next.click();await tick();
assert(next.disabled && jump.disabled && box.disabled && !skip.disabled);
assert.equal(guide.dataset.step,'route');
release();await tick();blocked=null;
assert.equal(features.map,false);
assert.equal(guide.dataset.step,'items');
assert.equal(changes,1,'Host notification and reply must only apply once');
assert.equal(prepared,2,'The tour uses the Settings save hook even on a retry');
assert.match(status.textContent,/Live Map is off/);
assert.equal($('[data-feature-setting="map"]').checked,false);
skip.click();
start.click();jump.click();next.click();
assert.match($('#player-tour-instruction').textContent,/Copy \/waypoint/);
jump.click();assert.equal(guide.dataset.section,'items','Replay omits disabled tools');
setFeatures({items:false});
assert.equal(guide.dataset.section,'character','An external disable must not reset the tour');
skip.click();

// A late save can update the underlying setting, but cannot advance a replay.
start.click();jump.click();next.click();box.click();
blocked=new Promise(resolve=>{release=resolve;});
next.click();await tick();skip.click();start.click();
release();await tick();blocked=null;
assert.equal(guide.dataset.step,'overview');
assert(!features.npcIntel && !next.disabled);
skip.click();

setFeatures(normalizeFeatures({}));
const before=writes.length;
start.click();jump.click();
for (const [index,id] of order.entries()) {
    if (!FEATURE_IDS.includes(id)) continue;
    checkPage(id,1,index,order.length);
    next.click();
    checkPage(id,2,index,order.length);
    box.click();next.click();await tick();
    assert.equal(features[id],false);
    assert.deepEqual(writes.at(-1),{[id]:false});
    assert.equal(guide.dataset.section,order[index+1]);
    assert.equal(document.activeElement,next);
}
assert.equal(writes.length-before,FEATURE_IDS.length);
jump.click();assert(guide.hidden);
start.click();
assert.match($('#player-tour-instruction').textContent,/paused/);
run(['basics','tools']);
setFeatures({overlays:true,items:true});
start.click();jump.click();
assert(!$('#player-tour-instruction').textContent.includes('star'));
jump.click();assert.equal($('[data-tour-target]').id,'feature-settings');
skip.click();
$('#feature-settings').setAttribute('data-settings-filtered','');
start.click();jump.click();jump.click();
assert.equal($('[data-tour-target]').id,'settings-search');
tour.dispose();controls.dispose();
assert(guide.hidden);assert.equal($('[data-tour-target]'),null);
start.click();assert(guide.hidden);
dom.window.close();
console.log('Player tour passed all 11 opt-outs, skip/replay, duplicate and late replies, failure recovery, consent boundaries, focus and feature filtering.');
