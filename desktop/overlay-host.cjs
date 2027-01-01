'use strict';

const path = require('node:path');
const {allowMapRequest}=require('./overlay-map-policy.cjs');
const {normalizeAppearance}=require('./appearance.cjs');
const {snapOverlayBounds,applyOverlayDock,normalizeOverlayDocks}=require('./overlay-docking.cjs');

const DEFAULT_PANELS = Object.freeze(['parse', 'map', 'intel', 'timers']);
const PANEL_IDS = Object.freeze([...DEFAULT_PANELS,'todo']);
const PANEL_NAMES = Object.freeze({ parse:'Combat parse', map:'Map & intel', intel:'Zone intel', timers:'Triggers', todo:'To-do list' });
const IPC_MAIN = 'eye-of-zomm:overlays';
const IPC_OVERLAY = 'eye-of-zomm:overlay';
const RECOVERY_SHORTCUT = 'CommandOrControl+Shift+O';
const MAX_SNAPSHOT_BYTES = 2 * 1024 * 1024;
const MAX_COMMAND_BYTES = 16 * 1024;
const MAX_REPLY_BYTES = 8 * 1024 * 1024;
const SESSION_ACTIONS = new Set([
    'session:todo',
    'session:open', 'session:new-session', 'session:route', 'session:copy-waypoint', 'session:class-filter', 'session:item-tier', 'session:crawl-mode', 'session:wiki',
    'session:map-data', 'session:map-focus', 'session:save-item', 'session:intel-drops', 'session:select-npc', 'session:cancel-route',
    'timer:fire-definition', 'timer:save-definition', 'timer:remove-definition', 'timer:start', 'timer:pause', 'timer:resume',
    'timer:reset', 'timer:cancel', 'timer:delete', 'timer:create-spawn', 'timer:reset-swing',
    'timer:set-zone', 'timer:cancel-all', 'timer:set-swing-enabled', 'timer:set-swing-delay'
]);
const SIZES = { parse:[420, 220], map:[520, 380], intel:[520, 420], timers:[420, 64], todo:[390, 320] };
// A small gold eye is embedded so the packaged tray never depends on build resources.
const TRAY_ICON = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAATklEQVR4nGNgGAWjgObg6saw//gwTQwl2zJcGjkEpLFikiwixlBi5LBaQo5riVFHtAWkBN3gtIDiIKJ5JNMlmRJj0YDkarIMHQWjgCQAAOw009RU8GzvAAAAAElFTkSuQmCC';

function clamp(value, minimum, maximum) { return Math.min(maximum, Math.max(minimum, value)); }
function finite(value, fallback) { return typeof value === 'number' && Number.isFinite(value) ? value : fallback; }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function panelId(value) { return PANEL_IDS.includes(value) ? value : null; }
// The main owner resolves mixed preferences once. Hidden takes precedence;
// otherwise any unlocked known panel makes the next global step Lock.
function globalOverlayMode(panels = {}) {
    if (!PANEL_IDS.some(id => panels[id]?.visible === true)) return 'hidden';
    return PANEL_IDS.some(id => (id!=='todo'||panels[id]?.visible)&&panels[id]?.locked === false) ? 'unlocked' : 'locked';
}
function boundsArea(bounds,displays){let best=null,largest=0;for(const display of displays){const area=display.workArea;if(!area)continue;const overlap=Math.max(0,Math.min(bounds.x+bounds.width,area.x+area.width)-Math.max(bounds.x,area.x))*Math.max(0,Math.min(bounds.y+bounds.height,area.y+area.height)-Math.max(bounds.y,area.y));if(overlap>largest){largest=overlap;best=area;}}return best;}
const displayKey=area=>area?JSON.stringify([area.x,area.y,area.width,area.height]):null;
function fittedDocks(panels,relations,{includeHidden=false,todoOptedIn=false}={}){
    // A globally hidden group restores together. An unrequested private
    // window has no footprint, even if its default bounds overlap a dock.
    const geometry=includeHidden?panels.map(panel=>({...panel,visible:panel.id!=='todo'||todoOptedIn})):panels;
    const fitted=normalizeOverlayDocks(geometry,relations);
    for(const [id,relation]of Object.entries(fitted)){
        const owner=geometry.find(panel=>panel.id===id),target=geometry.find(panel=>panel.id===relation.targetId);
        const aligned=applyOverlayDock({...owner,targetBounds:target.bounds,relation,targets:geometry,relations:fitted});
        if(!aligned||Object.keys(aligned).some(key=>aligned[key]!==owner.bounds[key]))delete fitted[id];
    }
    return fitted;
}
// Magnet only near the current Parse rectangle on the same work area. Returning
// the original bounds avoids a snap that would cross a monitor boundary.
function snapTriggersBounds(bounds,target,displays,{resizing=false}={}){
    if(!target)return {...bounds};const area=boundsArea(bounds,displays);
    return snapOverlayBounds({id:'timers',bounds,displayId:displayKey(area),workArea:area,targets:[{id:'parse',bounds:target,visible:true,displayId:displayKey(boundsArea(target,displays))}]}).bounds;
}

function clampBounds(input, displays, fallback = { x:40, y:40, width:380, height:320 }, minimumHeight = 160) {
    const areas = displays.map(display => display.workArea).filter(area => area && area.width > 0 && area.height > 0);
    if (!areas.length) areas.push({ x:0, y:0, width:1280, height:720 });
    const requested = {
        x:Math.round(finite(input?.x, fallback.x)), y:Math.round(finite(input?.y, fallback.y)),
        width:Math.round(finite(input?.width, fallback.width)), height:Math.round(finite(input?.height, fallback.height))
    };
    // Choose the screen with the greatest surviving intersection, or the primary
    // work area after a monitor has been unplugged. Coordinates are Electron DIPs.
    let best = areas[0], largest = 0;
    for (const area of areas) {
        const overlap = Math.max(0, Math.min(requested.x + requested.width, area.x + area.width) - Math.max(requested.x, area.x)) *
            Math.max(0, Math.min(requested.y + requested.height, area.y + area.height) - Math.max(requested.y, area.y));
        if (overlap > largest) { largest = overlap; best = area; }
    }
    const width = clamp(requested.width, Math.min(260, best.width), Math.min(1200, best.width));
    const height = clamp(requested.height, Math.min(minimumHeight, best.height), Math.min(1200, best.height));
    return { x:clamp(requested.x, best.x, best.x + best.width - width),
        y:clamp(requested.y, best.y, best.y + best.height - height), width, height };
}

function normalizePreferences(raw, displays) {
    const primary = displays[0]?.workArea || { x:0, y:0, width:1280, height:720 };
    const panels = {};
    // The retired Consider panel becomes Map on upgrade. Transfer only its
    // enabled state; Map needs its own defaults and any explicit choice wins.
    const legacyMapVisible = !Object.hasOwn(raw?.panels || {}, 'map') && raw?.panels?.consider?.visible === true;
    const margin = 24;
    const columnWidth = Math.max(260, Math.floor((primary.width - 3 * margin) / 2));
    const rowHeight = Math.max(160, Math.floor((primary.height - 3 * margin) / 2));
    PANEL_IDS.forEach(id => {
        const saved = raw?.panels?.[id] || {};
        const width = Math.min(SIZES[id][0], columnWidth);
        const height = Math.min(SIZES[id][1], rowHeight);
        const right = id === 'intel' || id === 'map';
        const bottom = id === 'timers' || id === 'intel';
        // Fresh layouts keep the center clear. Each panel gets one corner;
        // saved positions are used directly and only clamped to live screens.
        const fallback = { x:primary.x + (right ? primary.width - margin - width : margin),
            y:primary.y + (bottom ? primary.height - margin - height : margin), width, height };
        if (id === 'timers') fallback.y = primary.y + margin + Math.min(SIZES.parse[1], rowHeight) + 6;
        if (id === 'todo') fallback.y=primary.y+primary.height-margin-height;
        panels[id] = {
            visible:saved.visible === true || (id === 'map' && legacyMapVisible), locked:saved.locked !== false,
            passThrough:saved.passThrough === true,
            backgroundOpacity:clamp(finite(saved.backgroundOpacity, 0.9), 0.15, 1),
            fontScale:clamp(finite(saved.fontScale, 1), 0.75, 1.75),
            bounds:clampBounds(saved.bounds, displays, fallback, id === 'timers' ? 36 : 160)
        };
        if(id==='timers')panels[id].manualHeight=saved.manualHeight===true;
        if(id==='todo')panels[id].optedIn=saved.optedIn===true||saved.visible===true;
    });
    const geometry=PANEL_IDS.map(id=>{const workArea=boundsArea(panels[id].bounds,displays);return{id,bounds:panels[id].bounds,visible:panels[id].visible,displayId:displayKey(workArea),workArea};});
    const docks=fittedDocks(geometry,Object.fromEntries(PANEL_IDS.flatMap(id=>raw?.panels?.[id]?.dock?[[id,raw.panels[id].dock]]:[])),{includeHidden:!geometry.some(panel=>panel.visible),todoOptedIn:panels.todo.optedIn});
    for(const [id,dock]of Object.entries(docks))panels[id].dock=dock;
    return { schemaVersion:1, appearance:normalizeAppearance(raw?.appearance), panels };
}

function jsonObject(value, maxBytes) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Overlay payload must be an object.');
    let encoded;
    try { encoded = JSON.stringify(value); } catch { throw new Error('Overlay payload must be JSON.'); }
    if (Buffer.byteLength(encoded || '') > maxBytes) throw new Error('Overlay payload is too large.');
    return JSON.parse(encoded);
}

function sessionCommand(action, payload) {
    if (!SESSION_ACTIONS.has(action)) throw new Error('Unknown overlay session action.');
    const value = jsonObject(payload || {}, MAX_COMMAND_BYTES);
    if (action === 'session:new-session' && Object.keys(value).length) throw new Error('New session does not accept options.');
    if (action === 'session:open' && !['map', 'items', 'npcs', 'combat', 'timers','todo', 'settings'].includes(value.view)) throw new Error('Unknown application view.');
    if(action==='session:todo'){
        const edit=value.command==='complete';
        if(!['list','refresh','complete'].includes(value.command)||
            Object.keys(value).some(k=>!(edit?['command','index','revision','done']:['command']).includes(k))||
            edit&&(!Number.isSafeInteger(value.revision)||!Number.isInteger(value.index)||value.index<0||value.index>=100||
                typeof value.done!=='boolean'))throw Error('Invalid to-do action.');
    }
    if (action === 'session:open' && ['npc', 'item'].some(key => value[key] !== undefined &&
        (typeof value[key] !== 'string' || value[key].length > 240))) throw new Error('Invalid application selection.');
    if(action==='session:save-item' && (typeof value.item!=='string'||!value.item.trim()||value.item.length>240||!Number.isSafeInteger(value.revision)))throw new Error('Invalid item selection.');
    if (['session:save-item', 'session:route', 'session:copy-waypoint', 'session:wiki', 'session:intel-drops', 'session:select-npc', 'session:map-focus'].includes(action) &&
        (typeof value.npc !== 'string' || !value.npc.trim() || value.npc.length > 240 ||
        (value.zone !== undefined && (typeof value.zone !== 'string' || value.zone.length > 160)))) throw new Error('Invalid NPC action.');
    if (value.raidInstance !== undefined && typeof value.raidInstance !== 'boolean') throw new Error('Invalid NPC variant.');
    if(value.id!==undefined&&(typeof value.id!=='string'||value.id.length>512))throw new Error('Invalid NPC identity.');
    if (action === 'session:map-data' && (typeof value.zone !== 'string' || value.zone.length > 160)) throw new Error('Invalid map zone.');
    if (action === 'session:class-filter' && (value.panel !== 'intel' || typeof value.enabled !== 'boolean')) throw new Error('Invalid class filter.');
    if(action==='session:item-tier'&&(!Number.isInteger(value.tier)||value.tier<0||value.tier>11||value.amplified!==undefined&&(value.tier!==11||typeof value.amplified!=='boolean')))throw new Error('Invalid item tier.');
    if(action==='session:crawl-mode'&&(typeof value.enabled!=='boolean'||Object.keys(value).some(key=>key!=='enabled')))throw new Error('Invalid Crawl mode.');
    return value;
}

class OverlayHost {
    constructor({ electron, origin, getMainWindow, showMain, openAppLogs, readPreferences, writePreferences, trayIcon, now = Date.now, warn = console.warn, platform = process.platform, isPanelEnabled=()=>true, getFeatureState=()=>({}) }) {
        this.electron = electron;this.isPanelEnabled=isPanelEnabled;this.getFeatureState=getFeatureState;this.featureSuspended=new Set();
        this.platform = platform;
        this.origin = origin.replace(/\/$/, '');
        this.getMainWindow = getMainWindow;
        this.showMain = showMain;
        this.openAppLogs = openAppLogs;
        this.readPreferences = readPreferences;
        this.writePreferences = writePreferences;
        this.trayIcon = trayIcon;
        this.now = now;
        this.warn = warn;
        this.windows = new Map();
        this.pendingReplies = new Map();
        this.nextRequestId = 0;
        this.ready = new Set();
        this.crashed = new Set();
        this.preferences = null;
        this.snapshot = null;
        this.snapshotAt = 0;
        this.sessionAvailable = false;
        this.sessionRestartCount = 0;
        this.disposed = false;
        this.writeQueue = Promise.resolve();
        this.saveTimer = null;
        this.tray = null;
        this.recoveryShortcutRegistered = false;
        this.dockingSync=false;
        this.docksSuspended=false;
        this.moveGestures=new Map();
        this.nativeMoveTimers=new Map();
        this.onDisplaysChanged = () => this.restoreBounds();
    }

    displays() { return this.electron.screen.getAllDisplays(); }
    async initialize() {
        this.preferences = normalizePreferences(await this.readPreferences(), this.displays());
        for(const id of PANEL_IDS)if(!this.isPanelEnabled(id))this.featureSuspended.add(id);
        this.docksSuspended=!this.hasVisiblePanels()&&PANEL_IDS.some(id=>this.preferences.panels[id].dock);
        this.electron.ipcMain.handle(IPC_MAIN, (event, action, value) => this.handleMainRequest(event, action, value));
        this.electron.ipcMain.handle(IPC_OVERLAY, (event, action, payload) => this.handleOverlayRequest(event, action, payload));
        for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) this.electron.screen.on(event, this.onDisplaysChanged);
        this.createTray();
        try {
            this.recoveryShortcutRegistered = this.electron.globalShortcut.register(RECOVERY_SHORTCUT, () => {
                void this.control('restore-mouse').then(() => this.control('unlock-all')).then(() => this.showMain()).catch(this.warn);
            }) === true;
        } catch { this.recoveryShortcutRegistered = false; }
        if (!this.hasRecoveryControl()) {
            for (const id of PANEL_IDS) this.preferences.panels[id].passThrough = false;
            this.warn('[Eye of Zomm] overlay tray and recovery shortcut are unavailable; click-through is disabled.');
        }
        for (const id of PANEL_IDS) if (this.preferences.panels[id].visible) this.createPanel(id);
        return this.getState();
    }

    isMain(event) {
        const main = this.getMainWindow();
        return Boolean(main && !main.isDestroyed() && event.sender === main.webContents &&
            event.senderFrame === main.webContents.mainFrame && event.senderFrame?.url === `${this.origin}/`);
    }
    overlaySender(event) {
        for (const [id, win] of this.windows) {
            if (!win.isDestroyed() && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame &&
                event.senderFrame?.url === this.panelUrl(id)) return id;
        }
        return null;
    }
    featuresChanged(){
        for(const id of PANEL_IDS)if(!this.isPanelEnabled(id))this.featureSuspended.add(id);
        for(const[id,win]of this.windows)if(!this.isPanelEnabled(id)){this.cancelPanelMove(id);win.destroy();}
        for(const[key,pending]of this.pendingReplies)if(!this.isPanelEnabled(pending.panel)){
            clearTimeout(pending.timeout);pending.reject(Error('This feature is disabled in Settings.'));this.pendingReplies.delete(key);
        }
        if(!PANEL_IDS.some(id=>this.isPanelEnabled(id))){this.snapshot=null;this.markSessionUnavailable();}
        else this.broadcast();
    }
    panelUrl(id) { return `${this.origin}/${id==='map'?'overlay-map.html':'overlay.html'}?panel=${id}`; }
    getState(id = null) {
        const panels=Object.fromEntries(PANEL_IDS.map(key=>[key,{...this.preferences.panels[key],disabled:!this.isPanelEnabled(key),visible:this.isPanelEnabled(key)&&!this.featureSuspended.has(key)&&this.preferences.panels[key].visible}]));
        const common = { features:this.getFeatureState(), globalMode:globalOverlayMode(panels), appearance:this.preferences.appearance, snapshot:this.snapshot, sessionAvailable:this.sessionAvailable,
            lastSnapshotAt:this.snapshotAt, sessionRestartCount:this.sessionRestartCount, recoveryShortcut:RECOVERY_SHORTCUT,
            recoveryShortcutRegistered:this.recoveryShortcutRegistered };
        return clone(id ? { panel:id, preferences:panels[id], ...common } :
            { panels, nativeMap3D:panels.map.visible && this.map3D===true, ...common });
    }

    async handleMainRequest(event, action, value) {
        if (!this.isMain(event)) throw new Error('Overlay control is unavailable.');
        if (action === 'get-state') return this.getState();
        if (action === 'reply') {
            const pending = this.pendingReplies.get(value?.requestId);
            if (!pending) return { ok:false };
            this.pendingReplies.delete(value.requestId); clearTimeout(pending.timeout);
            if (value.error) pending.reject(new Error(String(value.error).slice(0, 240)));
            else {
                try { pending.resolve(jsonObject(value.result || {}, MAX_REPLY_BYTES)); }
                catch (error) { pending.reject(error); }
            }
            return { ok:true };
        }
        if (action === 'publish') {
            if(!PANEL_IDS.some(id=>this.isPanelEnabled(id)))return {ok:false,disabled:true};
            const snapshot = jsonObject(value, MAX_SNAPSHOT_BYTES);
            if (snapshot.schemaVersion !== 1 || !snapshot.session || typeof snapshot.session !== 'object') throw new Error('Invalid overlay snapshot.');
            this.snapshot = snapshot;
            this.fitTimerWindow();
            this.snapshotAt = this.now();
            this.sessionAvailable = true;
            // Expire apparently live numbers after a renderer crash. An idle
            // or disabled session has no stale-data clock.
            if(!this.staleTimer){
                this.staleTimer=setInterval(()=>{if(this.now()-this.snapshotAt>10000)this.markSessionUnavailable();},2500);
                this.staleTimer.unref?.();
            }
            this.broadcast(false);
            return { ok:true };
        }
        if (action === 'control' && value && typeof value === 'object') return this.control(value.action, value.panel, value.value);
        throw new Error('Unknown overlay control.');
    }

    async handleOverlayRequest(event, action, payload) {
        const id = this.overlaySender(event);
        if (!id||!this.isPanelEnabled(id)) throw new Error('Overlay request is unavailable.');
        if (action === 'get-state') return this.getState(id);
        if(action==='map-view'){
            if(id!=='map'||typeof payload!=='boolean')throw Error('Invalid map view.');
            this.map3D=payload;
            this.broadcast();
            return {ok:true};
        }
        if(['session:route','session:map-data','session:map-focus','session:cancel-route'].includes(action)&&!this.isPanelEnabled('map'))throw Error('Live Map is disabled in Settings.');
        if(['move-start','move','move-end'].includes(action)){
            if(action==='move-end')return this.finishPanelMove(id,{cancel:payload?.cancel===true});
            const prefs=this.preferences.panels[id];
            if(!prefs.visible||prefs.locked||prefs.passThrough)throw new Error('Unlock and show this panel before moving it.');
            if(action==='move-start')return this.beginPanelMove(id);
            if(!payload||typeof payload!=='object'||Array.isArray(payload)||!Number.isFinite(payload.deltaX)||!Number.isFinite(payload.deltaY)||Math.abs(payload.deltaX)>20000||Math.abs(payload.deltaY)>20000)throw new Error('Invalid overlay movement.');
            return this.movePanel(id,payload.deltaX,payload.deltaY);
        }
        if(action==='resize'){
            const prefs=this.preferences.panels[id];
            if(!prefs.visible||prefs.locked||prefs.passThrough)throw new Error('Unlock and show this panel before resizing it.');
            if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Invalid overlay size.');
            const edge=payload.edge??'se';if(!['n','ne','e','se','s','sw','w','nw'].includes(edge))throw new Error('Invalid resize edge.');
            const win=this.windows.get(id);if(!win||win.isDestroyed())throw new Error('This overlay is unavailable.');
            this.cancelPanelMove(id);
            const current=win.getBounds(),delta=Object.hasOwn(payload,'deltaWidth')||Object.hasOwn(payload,'deltaHeight');
            if(delta&&(!Number.isFinite(payload.deltaWidth)||!Number.isFinite(payload.deltaHeight)||Math.abs(payload.deltaWidth)>4000||Math.abs(payload.deltaHeight)>4000))throw new Error('Invalid overlay size.');
            const width=delta?current.width+payload.deltaWidth:payload.width,height=delta?current.height+payload.deltaHeight:payload.height;
            if(!Number.isFinite(width)||!Number.isFinite(height)||!delta&&(width<1||height<1||width>4000||height>4000))throw new Error('Invalid overlay size.');
            const displays=this.displays();let bounds=clampBounds({...current,width:Math.round(width),height:Math.round(height)},displays,prefs.bounds,id==='timers'?36:160);
            bounds=clampBounds({...bounds,x:edge.includes('w')?current.x+current.width-bounds.width:current.x,y:edge.includes('n')?current.y+current.height-bounds.height:current.y},displays,prefs.bounds,id==='timers'?36:160);
            if(id==='timers'&&height!==current.height)prefs.manualHeight=true;
            this.updateDocking(id,bounds);this.scheduleSave();return{ok:true,bounds:clone(prefs.bounds)};
        }
        if (action === 'content-height') {
            if (id !== 'timers' || typeof payload !== 'number' || !Number.isFinite(payload) || payload < 36 || payload > 2400) throw new Error('Invalid timer content height.');
            this.timerContentHeight = Math.min(1200,Math.ceil(payload)); this.fitTimerWindow(); return {ok:true};
        }
        if (action === 'show-main') { this.showMain(); return { ok:true }; }
        if (['hide', 'lock', 'pass-through', 'opacity', 'font-scale'].includes(action)) {
            await this.control(action, id, payload);
            return this.getState(id);
        }
        const value = sessionCommand(action, payload);
        if(action==='session:todo'&&(id!=='todo'||!this.preferences.panels.todo.visible))throw Error('Open the To-do overlay.');
        if(action==='session:copy-waypoint'&&id!=='intel')throw Error('Copy a waypoint from Zone & loot.');
        if(action==='session:crawl-mode'&&!['map','intel'].includes(id))throw new Error('Crawl mode is available in Map and Zone & loot.');
        const main = this.getMainWindow();
        if (!this.sessionAvailable || !main || main.isDestroyed()) throw new Error('The application session is unavailable. Open Eye of Zomm to reconnect.');
        if (['session:map-data', 'session:intel-drops','session:todo'].includes(action)) {
            if (this.pendingReplies.size >= 8) throw new Error('Please wait for the current overlay request.');
            const requestId = `overlay-request-${++this.nextRequestId}`;
            return new Promise((resolve, reject) => {
                const timeout = setTimeout(() => { this.pendingReplies.delete(requestId); reject(new Error('Overlay data request timed out. Retry from the panel.')); }, 10000);
                timeout.unref?.();
                this.pendingReplies.set(requestId, { resolve, reject, timeout, panel:id });
                main.webContents.send('eye-of-zomm:overlay-command', { panel:id, action, payload:value, requestId });
            });
        }
        main.webContents.send('eye-of-zomm:overlay-command', { panel:id, action, payload:value });
        if (action === 'session:open') this.showMain();
        return { ok:true };
    }

    createPanel(id) {
        if(!this.isPanelEnabled(id)||this.featureSuspended.has(id))return null;
        if (this.windows.has(id)) return this.windows.get(id);
        const prefs = this.preferences.panels[id];
        const win = new this.electron.BrowserWindow({
            ...prefs.bounds, minWidth:260, minHeight:id === 'timers' ? 36 : 160, maxWidth:1200, maxHeight:1200,
            title:`Eye of Zomm — ${PANEL_NAMES[id]}`, frame:false, transparent:true,
            backgroundColor:'#00000000', autoHideMenuBar:true, show:false,
            skipTaskbar:true, alwaysOnTop:true, hasShadow:false,
            // Transparent windows cannot rely on platform resize borders.
            // Explicit renderer hit regions resize through authenticated IPC.
            thickFrame:false,resizable:false, movable:!prefs.locked, focusable:!prefs.passThrough,
            maximizable:false, minimizable:false, fullscreenable:false,
            webPreferences:{ preload:path.join(__dirname, 'overlay-preload.cjs'), sandbox:true,
                contextIsolation:true, nodeIntegration:false, webSecurity:true, backgroundThrottling:false,
                // Separate memory-only sessions prevent a view from reading
                // the owner's persisted storage or another panel's storage.
                partition:`eoz-overlay-${id}` }
        });
        this.windows.set(id, win);
        if(id==='map')win.webContents.session.webRequest.onBeforeRequest({urls:['<all_urls>']},(details,callback)=>callback({cancel:!allowMapRequest(details,this.origin)}));
        win.setAlwaysOnTop(true, 'screen-saver');
        win.setIgnoreMouseEvents(prefs.passThrough, { forward:true });
        win.webContents.setWindowOpenHandler(() => ({ action:'deny' }));
        win.webContents.on('will-navigate', (event, url) => { if (url !== this.panelUrl(id)) event.preventDefault(); });
        win.webContents.on('will-attach-webview', event => event.preventDefault());
        win.webContents.on('did-finish-load', () => {
            this.crashed.delete(id);
            this.ready.add(id);
            if (prefs.visible) win.showInactive();
            const resetView=id==='map'&&this.map3D;
            if(id==='map')this.map3D=false;
            this.broadcast(Boolean(resetView));
        });
        win.webContents.on('render-process-gone', () => {
            this.cancelPanelMove(id);this.ready.delete(id); this.crashed.add(id);
            if(id==='map'&&this.map3D){this.map3D=false;this.broadcast();}
        });
        win.on('will-move', event => {
            if(prefs.locked||prefs.passThrough||!prefs.visible){event.preventDefault();return;}
            if(!this.dockingSync&&!this.moveGestures.has(id))this.beginPanelMove(id,{native:true});
        });
        win.on('moved',()=>{if(this.moveGestures.get(id)?.native)this.finishPanelMove(id,{cancel:true});});
        // Electron emits will-resize for native user gestures, not setBounds.
        // Generic resize events also include auto-fit and native DIP rounding.
        win.on('will-resize', (event,bounds) => {
            if (prefs.locked) { event.preventDefault();return; }
            if(id==='timers'&&Number.isFinite(bounds?.height)&&bounds.height!==win.getBounds().height)prefs.manualHeight=true;
        });
        const saveBounds = (resizing=false) => {
            if (win.isDestroyed() || this.disposed || this.dockingSync || this.docksSuspended) return;
            const current=win.getBounds(),displays=this.displays();
            const gesture=this.moveGestures.get(id),positionChanged=current.x!==prefs.bounds.x||current.y!==prefs.bounds.y;
            const sameSize=current.width===prefs.bounds.width&&current.height===prefs.bounds.height;
            if(gesture&&!gesture.native)return;
            if(gesture?.native||positionChanged&&(!resizing||sameSize)){
                if(prefs.visible&&!prefs.locked&&!prefs.passThrough){
                    if(!gesture)this.beginPanelMove(id,{native:true});
                    const initial=this.moveGestures.get(id).bounds;
                    this.movePanel(id,current.x-initial.x,current.y-initial.y);
                    clearTimeout(this.nativeMoveTimers.get(id));
                    const timer=setTimeout(()=>{this.nativeMoveTimers.delete(id);this.finishPanelMove(id,{cancel:true});},250);
                    timer.unref?.();this.nativeMoveTimers.set(id,timer);
                }else{prefs.bounds=clampBounds(current,displays,prefs.bounds,id==='timers'?36:160);this.scheduleSave();}
                return;
            }
            // Native move/resize notifications can be duplicated. A same-size
            // resize is not a request to magnet back to the previous dock.
            if(sameSize)return;
            let bounds=clampBounds(current,displays,prefs.bounds,id==='timers'?36:160);
            this.updateDocking(id,bounds,{snap:!prefs.locked&&!prefs.passThrough});
            this.scheduleSave();
        };
        win.on('move',()=>saveBounds(false));
        win.on('resize',()=>saveBounds(true));
        win.on('close', event => {
            if (this.disposed) return;
            event.preventDefault();
            void this.control('hide', id).catch(this.warn);
        });
        win.on('closed', () => { this.cancelPanelMove(id);this.windows.delete(id); this.ready.delete(id); this.crashed.delete(id); });
        void win.loadURL(this.panelUrl(id)).catch(error => this.warn('[Eye of Zomm] overlay load unavailable:', error?.message));
        return win;
    }

    recoverPanel(id) {
        const win = this.windows.get(id);
        if (!this.crashed.has(id) || !win || win.isDestroyed() || this.disposed) return;
        // Explicit Show is the recovery boundary. Clock ticks, monitor changes,
        // and preference updates must not cause a renderer crash/reload loop.
        this.crashed.delete(id);
        void win.loadURL(this.panelUrl(id)).catch(error => {
            if (!this.disposed && this.windows.get(id) === win && !win.isDestroyed()) this.crashed.add(id);
            this.warn('[Eye of Zomm] overlay recovery unavailable:', error?.message);
        });
    }
    snapTimers(bounds,resizing=false,displays=this.displays()){
        const parse=this.windows.get('parse');
        return this.preferences.panels.parse.visible&&parse&&!parse.isDestroyed()?snapTriggersBounds(bounds,parse.getBounds(),displays,{resizing}):bounds;
    }
    dockingPanels(){const displays=this.displays();return PANEL_IDS.map(id=>{const prefs=this.preferences.panels[id],workArea=boundsArea(prefs.bounds,displays);return{id,bounds:clone(prefs.bounds),visible:prefs.visible,displayId:displayKey(workArea),workArea};});}
    cancelPanelMove(id){clearTimeout(this.nativeMoveTimers.get(id));this.nativeMoveTimers.delete(id);this.moveGestures.delete(id);}
    beginPanelMove(id,{native=false}={}){
        const win=this.windows.get(id);if(!win||win.isDestroyed()||this.disposed)throw new Error('This overlay is unavailable.');
        const group=new Set([id]);
        for(let n=0;n<PANEL_IDS.length;n++)for(const member of PANEL_IDS){const target=this.preferences.panels[member].dock?.targetId;if(target&&(group.has(member)||group.has(target))){group.add(member);group.add(target);}}
        this.cancelPanelMove(id);
        for(const member of PANEL_IDS)if(member===id||this.preferences.panels[member].dock?.targetId===id)delete this.preferences.panels[member].dock;
        const bounds=win.getBounds();this.preferences.panels[id].bounds=clone(bounds);
        this.moveGestures.set(id,{bounds:clone(bounds),excluded:group,native});this.scheduleSave();
        return{ok:true,bounds:clone(bounds)};
    }
    movePanel(id,deltaX,deltaY){
        const gesture=this.moveGestures.get(id);if(!gesture)throw new Error('Start moving this overlay first.');
        const requested={...gesture.bounds,x:Math.round(gesture.bounds.x+deltaX),y:Math.round(gesture.bounds.y+deltaY)};
        const area=boundsArea(requested,this.displays())||this.displays()[0]?.workArea||{x:0,y:0,width:1280,height:720};
        // Translation preserves size, including at mixed-size monitor edges.
        const bounds={...requested,x:clamp(requested.x,area.x,Math.max(area.x,area.x+area.width-requested.width)),y:clamp(requested.y,area.y,Math.max(area.y,area.y+area.height-requested.height))};
        this.preferences.panels[id].bounds=bounds;this.apply(id);this.scheduleSave();
        return{ok:true,bounds:clone(bounds)};
    }
    finishPanelMove(id,{cancel=false}={}){
        const gesture=this.moveGestures.get(id),prefs=this.preferences.panels[id];
        this.cancelPanelMove(id);
        if(gesture&&!cancel&&!gesture.native&&prefs.visible&&!prefs.locked&&!prefs.passThrough&&!this.disposed){
            const panels=this.dockingPanels(),owner=panels.find(panel=>panel.id===id),relations=Object.fromEntries(PANEL_IDS.flatMap(member=>this.preferences.panels[member].dock?[[member,this.preferences.panels[member].dock]]:[]));
            const targets=panels.filter(panel=>panel.id!==id&&!gesture.excluded.has(panel.id)&&!this.moveGestures.has(panel.id));
            const result=snapOverlayBounds({...owner,targets,relations,threshold:8});
            if(result.relation){
                const target=panels.find(panel=>panel.id===result.relation.targetId);
                const aligned=applyOverlayDock({...owner,relation:result.relation,targetBounds:target.bounds,targets:panels,relations});
                if(aligned){prefs.bounds=aligned;prefs.dock=result.relation;this.apply(id);}
            }
        }
        this.scheduleSave();return{ok:true,bounds:clone(prefs.bounds)};
    }
    pruneDocks({includeHidden=false}={}){
        const {panels}=this.preferences;
        const relations=fittedDocks(this.dockingPanels(),Object.fromEntries(PANEL_IDS.flatMap(id=>panels[id].dock?[[id,panels[id].dock]]:[])),
            {includeHidden,todoOptedIn:panels.todo.optedIn});
        for(const id of PANEL_IDS){if(relations[id])panels[id].dock=relations[id];else delete panels[id].dock;}
        return relations;
    }
    updateDocking(id,bounds,{snap=true,maintain=false}={}){
        if(this.dockingSync||this.docksSuspended)return;
        const original=this.dockingPanels(),panels=original.map(panel=>({...panel,bounds:clone(panel.bounds)})),owner=panels.find(panel=>panel.id===id);
        owner.bounds=clone(bounds);owner.workArea=boundsArea(bounds,this.displays());owner.displayId=displayKey(owner.workArea);
        const relations=normalizeOverlayDocks(panels,Object.fromEntries(PANEL_IDS.flatMap(panel=>this.preferences.panels[panel].dock?[[panel,this.preferences.panels[panel].dock]]:[])));
        const descendants=parent=>{const result=new Set();for(let n=0;n<PANEL_IDS.length;n++)for(const [child,relation]of Object.entries(relations))if(relation.targetId===parent||result.has(relation.targetId))result.add(child);return result;};
        const moving=new Set([id,...descendants(id)]),targets=()=>panels.filter(panel=>!moving.has(panel.id));
        if(maintain&&relations[id]){const target=panels.find(panel=>panel.id===relations[id].targetId),aligned=applyOverlayDock({...owner,targetBounds:target?.bounds,relation:relations[id],targets:targets(),relations});if(aligned)owner.bounds=aligned;else delete relations[id];}
        else if(snap&&owner.visible){const result=snapOverlayBounds({...owner,targets:targets(),relations});owner.bounds=result.bounds;if(result.relation)relations[id]=result.relation;else delete relations[id];}
        const queue=[id],visited=new Set();let valid=true;
        while(queue.length&&valid){const parent=queue.shift();if(visited.has(parent))continue;visited.add(parent);for(const childId of PANEL_IDS.filter(child=>relations[child]?.targetId===parent)){
            const child=panels.find(panel=>panel.id===childId),target=panels.find(panel=>panel.id===parent),next=applyOverlayDock({...child,targetBounds:target.bounds,relation:relations[childId],targets:panels.filter(panel=>!moving.has(panel.id)||panel.id===parent),relations});
            if(!next){valid=false;break;}child.bounds=next;queue.push(childId);
        }}
        // Validate the completed group together; stale intermediate rectangles
        // must not make one dependent collide with a sibling which also moves.
        if(valid)for(const panel of panels.filter(panel=>moving.has(panel.id)&&relations[panel.id])){const target=panels.find(item=>item.id===relations[panel.id].targetId);if(!applyOverlayDock({...panel,targetBounds:target.bounds,relation:relations[panel.id],targets:panels,relations})){valid=false;break;}}
        this.dockingSync=true;
        try{
            if(valid)for(const panel of panels){const prefs=this.preferences.panels[panel.id];prefs.bounds=panel.bounds;if(relations[panel.id])prefs.dock=relations[panel.id];else delete prefs.dock;}
            for(const panel of panels)this.apply(panel.id);
        }finally{this.dockingSync=false;}
    }

    async control(action, panel, value) {
        if (this.disposed) throw new Error('Overlays have closed.');
        const all = ['cycle-all', 'show-all', 'hide-all', 'unlock-all', 'restore-mouse', 'reset-layout'];
        if (action === 'show-main') { this.showMain(); return this.getState(); }
        if (action === 'appearance') {
            if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid appearance settings.');
            this.preferences.appearance = normalizeAppearance(value);
            this.timerContentHeight = null; this.fitTimerWindow();
        } else if (all.includes(action)) {
            for(const id of PANEL_IDS)this.cancelPanelMove(id);
            const defaults = normalizePreferences({}, this.displays());
            const cycleMode=action==='cycle-all'?globalOverlayMode(this.getState().panels):null;
            if(action==='hide-all'||cycleMode==='locked')this.docksSuspended=true;
            if(action==='show-all'||cycleMode==='hidden')this.docksSuspended=false;
            if(action==='reset-layout')this.docksSuspended=false;
            for (const id of PANEL_IDS) {
                if(!this.isPanelEnabled(id))continue;
                const prefs = this.preferences.panels[id];
                // The global hotkey must never opt a player into sharing a private list on screen.
                if(id==='todo'&&!prefs.optedIn&&(cycleMode||action==='show-all'))continue;
                if(action==='show-all'||cycleMode)this.featureSuspended.delete(id);
                if (cycleMode) {
                    prefs.visible=cycleMode!=='locked';
                    if (cycleMode!=='locked') prefs.locked=cycleMode==='unlocked';
                    if (cycleMode==='hidden') prefs.passThrough=false;
                }
                if (action === 'show-all') prefs.visible = true;
                if (action === 'hide-all') prefs.visible = false;
                if (action === 'unlock-all') prefs.locked = false;
                if (action === 'restore-mouse') prefs.passThrough = false;
                if (action === 'reset-layout') { prefs.bounds = defaults.panels[id].bounds; prefs.locked = false; prefs.passThrough = false;delete prefs.dock;if(id==='timers')prefs.manualHeight=false; }
                if (action === 'show-all' || cycleMode && prefs.visible) this.recoverPanel(id);
                this.apply(id);
            }
        } else {
            const id = panelId(panel);
            if (!id) throw new Error('Unknown overlay panel.');
            if(!this.isPanelEnabled(id))throw Error('This feature is disabled in Settings.');
            const prefs = this.preferences.panels[id];
            if(['show','toggle'].includes(action)){if(this.featureSuspended.has(id)&&action==='toggle')prefs.visible=false;this.featureSuspended.delete(id);}
            if(['show','hide','toggle'].includes(action))this.docksSuspended=false;
            if (action === 'show') prefs.visible = true;
            else if (action === 'hide') prefs.visible = false;
            else if (action === 'toggle') prefs.visible = !prefs.visible;
            else if (action === 'lock' && typeof value === 'boolean') prefs.locked = value;
            else if (action === 'pass-through' && typeof value === 'boolean') {
                if (value && !this.hasRecoveryControl()) throw new Error('Click-through needs a working tray or recovery shortcut.');
                prefs.passThrough = value;
            }
            else if (action === 'opacity' && typeof value === 'number' && Number.isFinite(value)) prefs.backgroundOpacity = clamp(value, 0.15, 1);
            else if (action === 'font-scale' && typeof value === 'number' && Number.isFinite(value)) prefs.fontScale = clamp(value, 0.75, 1.75);
            else throw new Error('Unknown overlay action or invalid value.');
            if(id==='todo'&&['show','hide','toggle'].includes(action))prefs.optedIn=prefs.visible;
            if(!prefs.visible||prefs.locked||prefs.passThrough)this.cancelPanelMove(id);
            if (prefs.visible && (action === 'show' || action === 'toggle')) this.recoverPanel(id);
            this.apply(id);
        }
        this.pruneDocks({includeHidden:this.docksSuspended});
        this.broadcast();
        await this.save();
        return this.getState();
    }

    apply(id) {
        if(!this.isPanelEnabled(id)||this.featureSuspended.has(id)){const win=this.windows.get(id);if(win&&!win.isDestroyed())win.destroy();return;}
        const prefs = this.preferences.panels[id];
        let win = this.windows.get(id);
        if (!win && prefs.visible) win = this.createPanel(id);
        if (!win || win.isDestroyed()) return;
        // Layout lock affects native movement and resizing only. Tab/menu mouse
        // interaction stays available until click-through is explicitly enabled.
        win.setResizable(false);
        win.setMovable(!prefs.locked);
        win.setFocusable(!prefs.passThrough);
        if (this.platform === 'linux' && prefs.passThrough && win.isFocused?.()) win.blur?.();
        win.setIgnoreMouseEvents(prefs.passThrough, { forward:true });
        const current = win.getBounds();
        if (Object.keys(prefs.bounds).some(key => current[key] !== prefs.bounds[key])) {const wasSync=this.dockingSync;this.dockingSync=true;try{win.setBounds(prefs.bounds);}finally{this.dockingSync=wasSync;}}
        if (!prefs.visible) win.hide();
        else if (this.ready.has(id)) win.showInactive();
    }

    fitTimerWindow() {
        const prefs = this.preferences?.panels.timers;
        if (!prefs || !this.isPanelEnabled('timers')||this.featureSuspended.has('timers')||this.docksSuspended || this.moveGestures.size) return;
        const timers = this.snapshot?.session?.timers || {};
        const count = Math.min(8, (timers.timers || []).filter(timer => timer.visible !== false).length);
        const swingHeight = timers.swing?.enabled === false ? 0 : 22;
        const notificationsHeight = Math.min(4,timers.notifications?.length || 0) * 24 + (timers.matchingStatus ? 22 : 0);
        const discoveryHeight = Math.min(4,this.snapshot?.session?.discovery?.length || 0) * 90;
        const scale = prefs.fontScale * this.preferences.appearance.fontSize / 13;
        const height = prefs.manualHeight?prefs.bounds.height:this.timerContentHeight || Math.max(36, Math.ceil(10 + count * (30 * scale + 3) + (swingHeight + notificationsHeight + discoveryHeight) * scale));
        const bounds=clampBounds({ ...prefs.bounds, height }, this.displays(), prefs.bounds, 36);
        this.updateDocking('timers',bounds,{snap:false,maintain:true});
    }

    hasVisiblePanels() { return Boolean(this.preferences && PANEL_IDS.some(id => this.isPanelEnabled(id)&&!this.featureSuspended.has(id)&&this.preferences.panels[id].visible)); }
    hasRecoveryControl() { return Boolean(this.tray || this.recoveryShortcutRegistered); }
    markSessionUnavailable() {
        clearInterval(this.staleTimer);this.staleTimer=null;
        this.sessionAvailable = false;
        for (const pending of this.pendingReplies.values()) { clearTimeout(pending.timeout); pending.reject(new Error('The shared session is unavailable. Retry after reconnecting.')); }
        this.pendingReplies.clear();
        if (this.preferences) this.broadcast();
    }
    noteSessionRestart() { this.sessionRestartCount += 1; this.markSessionUnavailable(); }
    restoreBounds() {
        if (!this.preferences || this.disposed) return;
        for(const id of PANEL_IDS)this.cancelPanelMove(id);
        for (const id of PANEL_IDS) {
            const prefs = this.preferences.panels[id];
            prefs.bounds = clampBounds(prefs.bounds, this.displays(), prefs.bounds, id === 'timers' ? 36 : 160);
            this.apply(id);
        }
        this.pruneDocks({includeHidden:this.docksSuspended});
        this.broadcast();
        this.scheduleSave();
    }
    broadcast(includeMain = true) {
        for (const [id, win] of this.windows) if (!win.isDestroyed() && this.ready.has(id)) win.webContents.send('eye-of-zomm:overlay-state', this.getState(id));
        const main = this.getMainWindow();
        if (includeMain && main && !main.isDestroyed()) main.webContents.send('eye-of-zomm:overlays-state', this.getState());
        if (includeMain) this.updateTray();
    }
    scheduleSave() {
        clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => { void this.save().catch(this.warn); }, 300);
        this.saveTimer.unref?.();
    }
    save() {
        clearTimeout(this.saveTimer);
        const preferences = clone(this.preferences);
        this.writeQueue = this.writeQueue.catch(() => {}).then(() => this.writePreferences(preferences));
        return this.writeQueue;
    }

    createTray() {
        try {
            const icon = this.trayIcon || this.electron.nativeImage.createFromDataURL(TRAY_ICON);
            this.tray = new this.electron.Tray(icon);
            this.tray.setToolTip('Eye of Zomm overlays');
            this.tray.on('double-click', () => this.showMain());
            this.updateTray();
        } catch (error) {
            // Construction can succeed before tooltip/menu initialization
            // fails. A partial tray cannot serve as a recovery control.
            const failedTray=this.tray;this.tray=null;
            try { failedTray?.destroy(); } catch {}
            this.warn('[Eye of Zomm] overlay tray unavailable:', error?.message);
        }
    }
    updateTray() {
        if (!this.tray || this.disposed) return;
        const action = (name, id) => () => { void this.control(name, id).catch(this.warn); };
        const panels=PANEL_IDS.filter(id=>this.isPanelEnabled(id));this.tray.setToolTip(panels.length?'Eye of Zomm overlays':'Eye of Zomm');
        this.tray.setContextMenu(this.electron.Menu.buildFromTemplate([
            { label:'Open Eye of Zomm', click:() => this.showMain() },
            ...(this.openAppLogs?[{label:'Open app logs',click:()=>void this.openAppLogs()}]:[]), { type:'separator' },
            ...panels.map(id => ({ label:PANEL_NAMES[id], type:'checkbox', checked:this.isPanelEnabled(id)&&!this.featureSuspended.has(id)&&this.preferences.panels[id].visible, enabled:this.isPanelEnabled(id), click:action('toggle', id) })),
            ...(panels.length?[{ type:'separator' }, { label:'Show all overlays', click:action('show-all') }, { label:'Hide all overlays', click:action('hide-all') },
            { label:'Unlock all overlays', click:action('unlock-all') }, { label:'Restore overlay mouse interaction', click:action('restore-mouse') },
            { label:'Reset overlay positions', click:action('reset-layout') }]:[]), { type:'separator' },
            { label:'Quit Eye of Zomm', click:() => this.electron.app.quit() }
        ]));
    }
    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        for(const id of PANEL_IDS)this.cancelPanelMove(id);
        this.markSessionUnavailable();
        clearTimeout(this.saveTimer);
        void this.save().catch(this.warn);
        this.electron.ipcMain.removeHandler(IPC_MAIN);
        this.electron.ipcMain.removeHandler(IPC_OVERLAY);
        if (this.recoveryShortcutRegistered) this.electron.globalShortcut.unregister(RECOVERY_SHORTCUT);
        for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) this.electron.screen.removeListener(event, this.onDisplaysChanged);
        this.tray?.destroy();
        for (const win of this.windows.values()) if (!win.isDestroyed()) win.destroy();
        this.windows.clear();
        this.crashed.clear();
    }
}

module.exports = { OverlayHost, PANEL_IDS, DEFAULT_PANELS, IPC_MAIN, IPC_OVERLAY, RECOVERY_SHORTCUT,
    clampBounds, normalizePreferences, sessionCommand, globalOverlayMode, snapTriggersBounds };
