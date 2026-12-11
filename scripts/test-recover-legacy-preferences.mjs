// Optional support fixture. Uses the same isolated classic-level install as
// the recovery command and creates all Chromium data in a disposable profile.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ProfilePreferences} from '../desktop/profile-preferences.cjs';

const root = await fs.mkdtemp(join(tmpdir(), 'eoz-recover-preferences-test-'));
const profile = join(root, 'profile'), output = join(root, 'candidates');
const prefs = 'eql-eye-of-zomm-prefs-v1', timers = 'eql-eye-of-zomm-timers-v1', areas = 'eql-eye-of-zomm-ocr-areas-v1';
const first = JSON.stringify({label:'Montréal'}), second = JSON.stringify({label:'星🌟'});
const writes = [
    ['http://127.0.0.1:54781/', [[prefs, '{}'], [prefs, first], [areas, '[]'], [timers, '{}'], [timers, null], ['unrelated', '{"private":1}']]],
    ['http://127.0.0.1:54782/', [[prefs, second], [areas, 'bad historical record']]],
    ['http://localhost:54783/', [[prefs, '{}']]],
    ['https://example.invalid/', [[prefs, '{}']]]
];

async function seed(directory, writes) {
    const {app, WebContentsView, session} = require('electron');
    app.setPath('userData', directory);
    app.disableHardwareAcceleration();
    await app.whenReady();
    const view = new WebContentsView({webPreferences:{sandbox:true}});
    for (const [origin, values] of writes) {
        await view.webContents.loadURL('data:text/html,<title>fixture</title>', {baseURLForDataURL:origin});
        await view.webContents.executeJavaScript(`for(const [key,value] of ${JSON.stringify(values)}) {
            if(value===null) localStorage.removeItem(key); else localStorage.setItem(key,value);
        }
        localStorage.setItem('synthetic-padding','x'.repeat(2 * 1024 * 1024));`);
        session.defaultSession.flushStorageData();
    }
    session.defaultSession.flushStorageData();
    view.webContents.close();
    app.quit();
}

function run(command, args) {
    const env = {...process.env};
    delete env.ELECTRON_RUN_AS_NODE;
    const result = spawnSync(command, args, {env, windowsHide:true, encoding:'utf8', timeout:30000});
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout + result.stderr;
}
async function hashSource() {
    const db = join(profile, 'Local Storage', 'leveldb'), hash = createHash('sha256');
    for (const file of (await fs.readdir(db)).sort()) hash.update(file).update(await fs.readFile(join(db, file)));
    return hash.digest('hex');
}

try {
    await fs.mkdir(profile);
    await fs.mkdir(output);
    const main = join(root, 'seed.cjs');
    await fs.writeFile(main, `(${seed})(${JSON.stringify(profile)},${JSON.stringify(writes)}).catch(e=>{console.error(e);require('electron').app.exit(1)});`);
    run(createRequire(import.meta.url)('electron'), [main, '--disable-gpu', '--mute-audio']);
    const sourceHash = await hashSource();
    assert((await fs.readdir(join(profile, 'Local Storage', 'leveldb'))).some(name => /\.(ldb|sst)$/.test(name)),
        'Exercise on-disk LevelDB tables as well as the journal');
    const sentinel = join(profile, 'eye-of-zomm-preferences.json');
    await fs.writeFile(sentinel, 'Keep the installed preferences.');
    const script = fileURLToPath(new URL('./recover-legacy-preferences.mjs', import.meta.url));
    const log = run(process.execPath, [script, profile, output]);
    assert(log.includes('Different values across ports') && log.includes('skipped unreadable'));
    const [folder] = await fs.readdir(output), result = join(output, folder);
    assert.deepEqual((await fs.readdir(result)).sort(), ['port-54781','port-54782']);
    for (const [port, expected] of [[54781,{[prefs]:first, [areas]:'[]'}], [54782,{[prefs]:second}]]) {
        const store = new ProfilePreferences({directory:join(result, 'port-' + port), readLegacy:() => assert.fail('Expected a native file.')});
        assert.deepEqual(await store.read(), {values:expected});
    }
    run(process.execPath, [script, profile, output]);
    assert.equal((await fs.readdir(output)).length, 2, 'Repeat exports preserve earlier candidates');
    assert.equal(await hashSource(), sourceHash);
    assert.equal(await fs.readFile(sentinel, 'utf8'), 'Keep the installed preferences.');
    console.log('Recovered two conflicting loopback ports with the native reader, respected updates and deletions, preserved source bytes.');
} finally {
    await fs.rm(root, {recursive:true, force:true, maxRetries:5, retryDelay:100});
}
