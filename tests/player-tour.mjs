import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {mountPlayerTour} from '../app/player-tour.js';
import {featureEnabled,featureForView,FEATURE_IDS} from '../app/feature-registry.js';

const dom=new JSDOM(readFileSync(new URL('../app/index.html',import.meta.url),'utf8'));
const {document,KeyboardEvent}=dom.window;
const $=selector=>document.querySelector(selector);
const features={},visited=[];
function navigate(view){
    assert(featureEnabled(features,featureForView(view)));
    assert.notEqual(view,'map','Tour must never mount the 3D map');
    visited.push(view);
    for(const button of document.querySelectorAll('.nav-button'))button.classList.toggle('is-active',button.dataset.view===view);
    for(const panel of document.querySelectorAll('[data-view-panel]'))panel.classList.toggle('is-active',panel.dataset.viewPanel===view);
}
const api=mountPlayerTour({document,navigate,featureEnabled:id=>featureEnabled(features,id)});
const tour=$('#player-tour'),start=$('#start-player-tour'),replay=$('#replay-player-tour');
const next=$('[data-tour-forward]'),jump=$('[data-tour-skip-section]'),skip=$('[data-tour-skip]');
const key=name=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true}));
const view=()=>$('.nav-button.is-active').dataset.view;
const labels=['Next Page','Skip Section','Skip tutorial'];
const run=expected=>{
    const groups=Object.entries(expected);
    for(const [i,[section,pages]] of groups.entries()){
        assert(pages.length>1);
        for(const [j,id] of pages.entries()){
            assert.equal(tour.hidden,false);
            assert.equal(document.querySelectorAll('[data-tour-target]').length,1);
            assert.deepEqual([...tour.querySelectorAll('button')].map(button=>button.textContent),labels);
            assert.equal(tour.dataset.section,section);
            assert.equal(tour.dataset.step,id);
            assert($('[data-tour-section]').textContent.startsWith('Section '+(i+1)+' of '+groups.length+' · '));
            assert.equal($('[data-tour-page]').textContent,'Page '+(j+1)+' of '+pages.length);
            next.click();
        }
    }
    assert(tour.hidden,'Next Page must end the tutorial on the last page');
    assert.equal(tour.dataset.step,undefined);
    assert.equal(tour.dataset.section,undefined);
    assert.equal($('[data-tour-target]'),null);
};
const basics=['overview','setup'],targets=['nearby','sources'],tools=['features','settings'];
assert.equal(tour.hidden,true);
assert.deepEqual(visited,[]);
$('.content').scrollTop=62;
start.click();
assert.equal(document.activeElement,next);
run({basics,targets,items:['items','gear'],combat:['encounters','parse'],tools});
assert.equal(view(),'overview');
assert.equal(document.activeElement,start);
assert.equal($('.content').scrollTop,62);
assert.equal($('#zone-viewer').hasAttribute('src'),false);

navigate('settings');
$('.content').scrollTop=850;
replay.click();
jump.click();assert.equal(tour.dataset.step,'nearby');
navigate('npcs'); // A real NPC click activates the NPC view.
await Promise.resolve();
assert.equal(tour.dataset.step,'sources');
assert.equal($('[data-tour-page]').textContent,'Page 2 of 2');
jump.click();assert.equal(view(),'items');assert.equal(tour.dataset.step,'items');
jump.click();assert.equal(view(),'combat');assert.equal(tour.dataset.step,'encounters');
jump.click();assert.equal(tour.dataset.step,'features');
jump.click();assert(tour.hidden,'Skipping the last section ends the tutorial');
assert.equal(document.activeElement,replay);
assert.equal(view(),'settings');
assert.equal($('.content').scrollTop,850);
replay.click();key('ArrowRight');assert.equal(tour.dataset.step,'setup');
key('Escape');assert(tour.hidden);assert.equal(document.activeElement,replay);
replay.click();jump.click();skip.click();assert(tour.hidden);assert.equal(view(),'settings');

features.npcIntel=false;
features.character=false;
features.overlays=false;
replay.click();
run({basics,items:['items','tier'],combat:['encounters','events'],tools});
replay.click();jump.click();assert.equal(tour.dataset.step,'items');
features.items=false;
api.refresh();
assert.equal(view(),'overview');
run({basics,combat:['encounters','events'],tools});

for(const id of FEATURE_IDS)features[id]=false;
replay.click();
run({basics,tools});
features.drops=true;
replay.click();
navigate('drops');
await Promise.resolve();
assert.equal(tour.hidden,true);
assert.equal(view(),'drops','Keep the player on a deliberately chosen tool');
navigate('overview');start.click();api.dispose();
assert(tour.hidden);assert.equal($('[data-tour-target]'),null);
start.click();assert(tour.hidden);
dom.window.close();
console.log('Player tutorial passed three controls, page and section progress, skip, replay, keyboard, focus and scroll restoration, disabled tools and cleanup.');
