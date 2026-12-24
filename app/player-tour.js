import {FEATURE_CATALOG, needsLog} from './feature-registry.js';
import {RELEASE_HISTORY} from './release-history.js';

const featureLabels = new Map(FEATURE_CATALOG.map(({id, label}) => [id, label]));
const examples = new Map(RELEASE_HISTORY.flatMap(release =>
    release.steps.filter(step => step.image).map(step => [step.image, step])));

// Map, Character and Contribute can start expensive work or an opted-in reader.
// Point to those tools beside an actual example without activating them.
function tourSections(enabled) {
    return [
        {id:'basics', name:'Getting started', pages:[
            {id:'overview', view:'overview', target:'.overview-hero', title:'Start in your zone',
                copy:'Type /log on and then /who in EverQuest. Look for your zone here. You can skip any section and replay the tour from Settings.'},
            {id:'setup', view:'settings', target:'#game-settings', title:'Check the active log',
                copy:'Use Change folder to select your EverQuest folder. Choose log follows a specific character. Live log at the top confirms the connection.'}
        ]},
        {id:'npcIntel', pages:[
            {id:'nearby', view:'overview', target:'#overview-npcs', title:'Pick a nearby NPC',
                copy:'Choose a name to see its known drops. If your zone is missing, type /who in game. View all opens the NPC browser.'},
            {id:'sources', view:'npcs', target:'#npc-search', title:'Check the source',
                copy:()=>'Search by name and check the zone and Raid label. For a known location in your zone, ' +
                    (enabled('map') ? 'request a path to copy a /waypoint and open Live Map.' : 'use Copy /waypoint and paste it in game.')}
        ]},
        {id:'map', pages:[
            {id:'location', view:'overview', target:'[data-view="map"]', title:'Find yourself on the 3D map',
                copy:'Open Live Map when you’re ready. Type /loc in game to place the cyan marker. Its arrow estimates movement between logged positions.',
                example:'0.9.15/map-player-arrow'},
            {id:'route', view:'overview', target:'[data-go-view="map"]', title:'Plot a route',
                copy:'In Live Map, choose a destination and select Find path. Turning it off stops 3D, the minimap and routes. Known locations still support Copy /waypoint.'}
        ]},
        {id:'items', pages:[
            {id:'items', view:'items', target:'#item-list', title:'Find a drop',
                sample: {unless:'#item-list .plan-item', image:'1.1.0/ring', requires:'character',
                    copy:'Here the same ring adds HP but costs AC. In Items, clear the search or change Filters to find a drop. Open a name to check its sources.'},
                copy:()=>enabled('character')
                    ? 'Open an item name to see its sources. A matching character import adds worn gear comparisons. Use the star when available to save a drop.'
                    : 'Open an item name to check its sources. Use Filters to narrow the list by class, slot or era.'},
            {id:'tier', view:'items', target:'#item-tier', title:'Preview an upgrade',
                copy:'Move Item tier to see stats and mote costs. Check Amplified for a filled +11 slot. Open a weapon and choose Compare amplification to see donors for your classes.'}
        ]},
        {id:'character', pages:[
            {id:'profile', view:'overview', target:'[data-view="character"]', title:'Set your class combination',
                copy:()=>enabled('items')
                    ? 'In Character details, enter your in-game name and server. Check two or three classes for gear and donor comparisons, then choose Continue to game exports.'
                    : 'Enter your in-game name and server in Character details. Check two or three classes, then choose Continue to game exports.',
                example:'1.0.7/character-class-checkboxes'},
            {id:'inventory', view:'overview', target:'[data-view="character"]', title:'Import equipment and achievements',
                copy:'Keep your gear on. Run /outputfile inventory and /outputfile achievements in game, then choose Import files. Refresh the import after moving gear.',
                example:'1.0.12/inventory-keyring-import'}
        ]},
        {id:'drops', pages:[
            {id:'loot', view:'drops', target:'#drop-log', title:'See what you looted',
                sample: {unless:'#drop-log .drop-row', image:'1.0.26/sebilis-drops',
                    copy:'No drops yet. This example shows how to read the item tier, source and zone. Your own loot appears here as the game logs it.'},
                copy:'Recent drops shows loot from this session. Check the item tier, source and zone. If the list is empty, loot an item with logging on.'},
            {id:'rates', view:'drops', target:'#drop-count', title:'Read a drop rate',
                copy:'A stack adds every item to Items looted. For the observed rate it counts once, and all tiers from the same source and zone count together.'}
        ]},
        {id:'combat', pages:[
            {id:'encounters', view:'combat', target:'#combat-encounters', title:'Review a fight',
                copy:'Select a fight to see its latest hits and heals. A fight appears after combat reaches your log.'},
            {id:'recap', view:'combat', target:'#combat-events', title:'Trace a killing blow',
                sample: {unless:'#death-recap summary', image:'1.1.0/recap',
                    copy:'The last hit here dealt 144 damage. Expand Death recap to see recent hits and heals. Disabling combat ends the current fight.'},
                copy:'Expand Death recap to see the last hits and heals. Taken shows incoming damage. Disabling combat ends the current fight.'}
        ]},
        {id:'triggers', pages:[
            {id:'triggers', view:'timers', target:'[data-timer-tab="triggers"]', title:'Test a log trigger',
                copy:'In Triggers, enter the text you want to catch. Paste a sample line and choose Test match before saving a reminder.'},
            {id:'timers', view:'timers', target:'[data-timer-tab="running"]', title:'Start a countdown',
                copy:'Under Running countdowns, select Start a one-time countdown. Turning off this feature pauses active timers. Resume them manually later.'}
        ]},
        {id:'overlays', pages:[
            {id:'panels', view:'settings', target:'#overlay-controller', title:'Choose floating panels',
                copy:'Under Native overlays, check Show for the panels you want beside the game. Unlock them to move or resize. Restore mouse input reverses Ignore mouse.'},
            {id:'overlays', view:'settings', target:'#open-native-overlays', title:'Manage all panels',
                copy:()=>enabled('combat')
                    ? 'Overlays cycles through Unlocked, Locked and Hidden. In Parse, select a name or number to inspect Damage, Healing or Taken.'
                    : 'The Overlays button cycles through Unlocked, Locked and Hidden. Locking keeps menus usable. Turning off Overlay windows hides every panel.'}
        ]},
        {id:'screenReading', pages:[
            {id:'permission', view:'settings', target:'#capture-settings', title:'Choose what Eye of Zomm can read',
                copy:'Screen reading starts off. If you enable it, choose a game window or display. Text recognition runs locally. The tour never grants permission.'},
            {id:'check', view:'settings', target:'[data-check-now]', title:'Check one item',
                copy:'With permission on, choose Check open item to compare an examine window with the wiki. Disabling the tool keeps your permission setting.'}
        ]},
        {id:'contributions', pages:[
            {id:'queue', view:'overview', target:'[data-view="contribute"]', title:'Review a discovery',
                copy:'Contribute to Wiki keeps possible discoveries locally. Choose Check live wiki to see if the article still needs a fact.',
                example:'1.0.22/offline-discovery-review'},
            {id:'review', view:'overview', target:'[data-view="contribute"]', title:'Check the instance before publishing',
                copy:'If a source is unclear, confirm Normal zone or Raid instance. Use Preview to review the destination and changes before you publish.',
                example:'1.0.27/check-source'}
        ]},
        {id:'dropObservations', pages:[
            {id:'reports', view:'settings', target:'#observation-settings', title:'Choose whether to share reports',
                copy:'Collect and sync drop observations is separate from personal loot history. When enabled, it saves kills and loot for upload while signed in.'},
            {id:'visits', view:'settings', target:'#observation-settings', title:'Label a zone visit',
                copy:'On supported wikis, kills and loot sync automatically. Choose Normal or Raid for a visit, or use Unsure and add details later in Contribute.'}
        ]},
        {id:'tools', name:'More tools', pages:[
            {id:'search', view:'overview', target:'.global-search-box', title:'Look something up',
                copy:'Press Ctrl+K to search EQLWiki from any view. Enter a zone, monster or item name.'},
            {id:'settings', view:'settings', target:'#feature-settings', title:'Your tour is complete',
                copy:'Use Settings → Features to bring tools back. Replay tour is under Help and support. Select Next Page to return to where you started.'}
        ]}
    ].filter(section => section.name || enabled(section.id));
}

// Each run has a stable itinerary. Turning off a feature must not renumber
// completed sections, reset the tour or skip the following section.
export function mountPlayerTour({document=globalThis.document, featureEnabled, navigate, disableFeature, onActiveChange=()=>{}}) {
    const $ = selector => document.querySelector(selector);
    const guide = $('#player-tour'), content = $('main.content'), sidebar = $('.sidebar');
    const forward = $('[data-tour-forward]'), jump = $('[data-tour-skip-section]'), skip = $('[data-tour-skip]');
    const choice = $('.player-tour-choice'), checkbox = $('[data-tour-disable]'), status = $('[data-tour-status]');
    const example = $('#player-tour-example'), picture = example.querySelector('img');
    const currentView = () => $('.nav-button.is-active')?.dataset.view || 'overview';
    const usesLog = () => needsLog(Object.fromEntries(FEATURE_CATALOG.map(({id}) => [id, featureEnabled(id)])));
    const listeners = [];
    let session = null, target = null;
    function listen(el, type, fn) {
        el.addEventListener(type, fn);
        listeners.push(() => el.removeEventListener(type, fn));
    }

    function message(text, error=false) {
        status.textContent = text;
        status.hidden = !text;
        status.classList.toggle('is-error', error);
    }
    function saving(busy) {
        session.saving = busy;
        checkbox.disabled = forward.disabled = jump.disabled = busy;
        guide.setAttribute('aria-busy', String(busy));
    }
    function illustrate(key) {
        const capture = examples.get(key);
        example.hidden = !capture;
        if (!capture) {
            picture.removeAttribute('src');
            return;
        }
        example.querySelector('figcaption').textContent = 'Example with sample data · Eye of Zomm ' + key.split('/')[0];
        picture.alt = capture.alt;
        picture.src = './assets/whats-new/' + key + '.png';
    }
    function reveal() {
        if (!target) return;
        const rect = target.getBoundingClientRect();
        if (sidebar.contains(target)) {
            const bounds = sidebar.getBoundingClientRect();
            if (rect.top < bounds.top + 6) sidebar.scrollTop += rect.top - bounds.top - 6;
            else if (rect.bottom > bounds.bottom - 6) sidebar.scrollTop += rect.bottom - bounds.bottom + 6;
        } else if (content.contains(target)) {
            const top = guide.getBoundingClientRect().bottom + 16;
            const bottom = content.getBoundingClientRect().bottom - 12;
            if (rect.top < top || rect.bottom > bottom) content.scrollTop += rect.top - top;
        }
    }
    function show(index, page=0, {moveFocus=true, notice='', refresh=false}={}) {
        const {sections} = session;
        while (index < sections.length && !sections[index].name && !featureEnabled(sections[index].id)) {
            index++;
            page = 0;
        }
        if (index >= sections.length) return close();
        const section = sections[index], step = section.pages[page];
        const samePage = refresh && session.step === step;
        const label = featureLabels.get(section.id);
        Object.assign(session, {index, page, step});
        if (currentView() !== step.view) navigate(step.view);
        target?.removeAttribute('data-tour-target');
        target = $(step.target) || (step.id === 'check' ? $('#capture-settings') : null);
        let copy = typeof step.copy === 'function' ? step.copy() : step.copy;
        const useSample = step.sample && !$(step.sample.unless) && (!step.sample.requires || featureEnabled(step.sample.requires));
        if (useSample) {
            target = example;
            copy = step.sample.copy;
        }
        if (section.id === 'basics' && !usesLog()) {
            copy = page === 0 ? 'Log tracking is paused because the tools that use it are off. You can still search the wiki and change your settings.'
                : 'Choose a game folder and log here. Tracking resumes when you turn on a tool that uses the log in Settings → Features.';
        }
        if (section.id === 'overlays' && (!['map','combat','npcIntel','triggers'].some(featureEnabled) || target?.hidden)) {
            target = $('#feature-settings');
            copy = page === 0 ? 'No floating panels are available. Enable a tool with a panel in Features to use its overlay.'
                : 'Overlay windows controls all floating panels together. You can change this choice later in Settings → Features.';
        }
        if (target?.closest('[data-settings-filtered]')) {
            target = $('#settings-search');
            copy = 'Clear Find a setting to see this control. ' + copy;
        }
        target?.setAttribute('data-tour-target','');
        guide.hidden = false;
        guide.dataset.step = step.id;
        guide.dataset.section = section.id;
        $('[data-tour-section]').textContent = 'Section '+(index+1)+' of '+sections.length+' · '+(section.name || label);
        $('[data-tour-page]').textContent = 'Page '+(page+1)+' of '+section.pages.length;
        $('#player-tour-title').textContent = step.title;
        $('#player-tour-instruction').textContent = copy;
        choice.hidden = !label || page !== section.pages.length-1;
        if (!samePage) checkbox.checked = false;
        $('[data-tour-choice-label]').textContent = choice.hidden ? '' : 'Disable '+label+' when I select Next Page';
        if (!samePage) message(notice);
        illustrate(useSample ? step.sample.image : step.example);
        if (samePage) return;
        guide.scrollTop = content.scrollTop = 0;
        reveal();
        if (moveFocus) forward.focus({preventScroll:true});
    }

    function close(restore=true) {
        if (!session) return;
        const saved = session;
        session = null;
        observer.disconnect();
        guide.hidden = true;
        delete guide.dataset.step;
        delete guide.dataset.section;
        choice.hidden = true;
        checkbox.checked = false;
        target?.removeAttribute('data-tour-target');
        target = null;
        illustrate(null);
        onActiveChange(false);
        if (restore) {
            if (currentView() !== saved.view) navigate(saved.view);
            content.scrollTop = saved.scroll;
            sidebar.scrollTop = saved.sidebarScroll;
            const button = saved.button.closest('[hidden], [data-settings-filtered]') ? $('.nav-button.is-active') : saved.button;
            button.focus({preventScroll:true});
        }
    }
    function begin(event) {
        if (session) return;
        const setup = event.currentTarget.id === 'setup-player-tour';
        session = {view:setup ? 'overview' : currentView(), scroll:setup ? 0 : content.scrollTop, sidebarScroll:sidebar.scrollTop,
            button:event.currentTarget, sections:tourSections(featureEnabled)};
        guide.hidden = false;
        onActiveChange(true);
        saving(false);
        show(0);
        observer.observe(sidebar, {subtree:true, attributes:true, attributeFilter:['class']});
    }
    async function advance(skipSection=false) {
        if (!session || session.saving) return;
        const active = session, {index, page, sections} = active, section = sections[index];
        if (skipSection) return show(index+1);
        if (page+1 < section.pages.length) return show(index, page+1);
        if (choice.hidden || !checkbox.checked) return show(index+1);

        const label = featureLabels.get(section.id);
        saving(true);
        message('Turning off '+label+'…');
        try {
            await disableFeature(section.id);
        } catch { /* Keep the choice available for retry. */ }
        // Closing, replaying or navigating away while the host flushes must
        // never advance the new tour or steal focus from another tool.
        if (session !== active) return;
        saving(false);
        // The same tool may have changed independently while saving. The
        // acknowledged Settings state determines whether a retry is needed.
        if (featureEnabled(section.id)) {
            message('Could not turn off '+label+'. Try again, or uncheck the box to continue.', true);
            checkbox.focus();
            return;
        }
        show(index+1, 0, {notice:label+' is off. Restore it in Settings → Features.'});
    }

    const observer = new document.defaultView.MutationObserver(() => {
        if (!session || session.step.view === currentView()) return;
        const section = session.sections[session.index];
        // Disabling the current view falls back to Overview before the reply.
        if (session.saving && currentView() === 'overview' && !featureEnabled(section.id)) return;
        if (session.step.id === 'nearby' && currentView() === 'npcs') show(session.index, 1, {moveFocus:false});
        else close(false);
    });
    listen($('#start-player-tour'), 'click', begin);
    listen($('#setup-player-tour'), 'click', begin);
    listen($('#replay-player-tour'), 'click', begin);
    listen(checkbox, 'change', () => {
        if (!checkbox.checked && status.classList.contains('is-error')) message('');
    });
    listen(forward, 'click', () => advance());
    listen(jump, 'click', () => advance(true));
    listen(skip, 'click', () => close());
    listen(document, 'keydown', event => {
        if (!session || event.defaultPrevented || event.target.closest?.('dialog[open]')) return;
        if (event.key === 'Escape') { event.preventDefault(); close(); }
        // Only explicit activation of Next Page may submit a checked choice.
        else if (event.key === 'ArrowRight' && event.target === forward && !checkbox.checked &&
            !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
            event.preventDefault();
            void advance();
        }
    });
    return {
        refresh() {
            if (!session || session.saving) return;
            const {index, page} = session;
            show(index, page, {moveFocus:guide.contains(document.activeElement), refresh:true});
        },
        dispose() { close(false); listeners.forEach(remove => remove()); }
    };
}
