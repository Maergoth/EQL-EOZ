import assert from 'node:assert/strict';
import {access, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import preferences from '../desktop/profile-preferences.cjs';

const {ProfilePreferences} = preferences;
const parent = resolve(tmpdir()), directory = await mkdtemp(join(parent, 'eoz-profile-preferences-'));
const file = join(directory, 'eye-of-zomm-preferences.json');
const prefs = 'eql-eye-of-zomm-prefs-v1', timers = 'eql-eye-of-zomm-timers-v1';
const areas = 'eql-eye-of-zomm-ocr-areas-v1', filters = 'eql-eye-of-zomm-contribution-filters-v1';
const seed = {
    [prefs]:'{ "mapMode" : "top" }',
    [timers]:'{"schemaVersion":1,"definitions":[{"label":"Synthetic reminder"}]}',
    'eql-eye-of-zomm-wiki-discovery-ignored-v1':'{"ignored":["item|example"]}',
    [areas]:'[]', [filters]:'["npc"]',
    'eql-eye-of-zomm-release-seen-v1':'{"schemaVersion":1,"seen":["1.0.22"]}'
};
let reads = 0;
const store = new ProfilePreferences({directory, async readLegacy() {
    if (++reads === 1) throw Error('Synthetic migration interruption.');
    return [{...seed}];
}});

try {
    await assert.rejects(store.read(), /interruption/);
    await assert.rejects(access(file), {code:'ENOENT'});
    await assert.rejects(store.update({[prefs]:'{}'}), /before saving/);
    const [first, second] = await Promise.all([store.read(), store.read()]);
    assert.equal(reads, 2, 'Only the successful migration creates an authoritative file');
    assert.deepEqual(first, {values:seed});
    assert.deepEqual(second.values, seed);
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), {schemaVersion:1, values:seed});

    const changes = {[prefs]:'{"mapMode":"map"}'};
    const saved = store.update(changes);
    changes[prefs] = '{}';
    const receipts = await Promise.all([saved, store.update({[timers]:null}), store.update({[areas]:'[{"key":"new"}]'})]);
    assert.deepEqual(receipts, [{ok:true}, {ok:true}, {ok:true}]);
    const merged = {...seed, [prefs]:'{"mapMode":"map"}', [timers]:null, [areas]:'[{"key":"new"}]'};
    const reopened = new ProfilePreferences({directory, readLegacy() { throw Error('Unexpected reseed.'); }});
    assert.deepEqual((await reopened.read()).values, merged, 'A restart preserves raw values and explicit deletions');

    const durable = await readFile(file, 'utf8');
    for (const patch of [
        {'unrelated-site-data':'{}'}, {[prefs]:'{broken'}, {[prefs]:'[]'}, {[areas]:'{}'},
        {[prefs]:'x'.repeat(5 * 1024 * 1024 + 1)}, {[timers]:{}}, [], null
    ]) {
        await assert.rejects(store.update(patch));
        assert.equal(await readFile(file, 'utf8'), durable);
    }
    for (const invalid of [
        '{broken', JSON.stringify({schemaVersion:2, values:seed}),
        JSON.stringify({schemaVersion:1, values:{unrelated:'{}'}}),
        JSON.stringify({schemaVersion:1, values:{[timers]:'unreadable'}})
    ]) {
        await writeFile(file, invalid);
        await assert.rejects(reopened.read());
        await assert.rejects(reopened.update({[prefs]:'{}'}));
        assert.equal(await readFile(file, 'utf8'), invalid, 'Unreadable native data survives subsequent writes');
    }
    const damagedText = Buffer.from(durable);
    damagedText[damagedText.indexOf('mapMode')] = 0xff;
    await writeFile(file, damagedText);
    await assert.rejects(reopened.update({[prefs]:'{}'}), /Unreadable/);
    assert.deepEqual(await readFile(file), damagedText, 'Invalid UTF-8 cannot be silently replaced on the next write');
    await writeFile(file, durable);
    assert.deepEqual((await reopened.read()).values, merged, 'A corrected file is readable after failed operations');
    await rm(file);
    await assert.rejects(reopened.update({[prefs]:'{}'}), /missing/);
    await assert.rejects(reopened.read(), /missing/);
    const fresh = new ProfilePreferences({directory, readLegacy:async () => [{}]});
    assert.deepEqual(await fresh.read(), {values:{}});
    assert.deepEqual(await new ProfilePreferences({directory, readLegacy() { throw Error('Unexpected reseed.'); }}).read(), {values:{}});

    const expected = {...seed};
    delete expected[timers];
    const oversized = '{"label":"' + 'x'.repeat(5 * 1024 * 1024) + '"}';
    for (const damaged of ['{bad','[]',oversized]) {
        const folder = await mkdtemp(join(directory,'partial-'));
        const original = Object.freeze({...seed, [timers]:damaged});
        const migrated = new ProfilePreferences({directory:folder, readLegacy:async () => [original]});
        assert.deepEqual(await migrated.read(), {values:expected, skippedLegacy:true}, 'One invalid group leaves the other five available');
        assert.equal(original[timers],damaged);
        assert.deepEqual(await migrated.update({[timers]:seed[timers]}), {ok:true});
        assert.deepEqual(await migrated.read(), {values:seed}, 'A new timer can be saved without repeating the migration warning');
    }

    const fallbackFolder = await mkdtemp(join(directory,'alternate-'));
    const migration = Promise.withResolvers();
    const fallback = new ProfilePreferences({directory:fallbackFolder, readLegacy:() => migration.promise});
    const loading = fallback.read();
    const edit = {[areas]:'[{"key":"synthetic-region"}]'};
    const saving = fallback.update(edit);
    let drained = false;
    const idle = fallback.idle().then(() => {drained = true;});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(drained,false,'Shutdown waits for an in-flight migration and queued writes');
    migration.resolve([{...seed, [timers]:'invalid'}, {[prefs]:'{}', [timers]:seed[timers]}]);
    await idle;
    assert.deepEqual(await loading, {values:seed, skippedLegacy:true}, 'Use the active copy for a damaged preferred group, and retain valid preferred groups');
    assert.deepEqual(JSON.parse(await readFile(join(fallbackFolder,'eye-of-zomm-preferences.json'),'utf8')).values,{...seed, ...edit});
    assert.deepEqual(await saving,{ok:true});

    const invalidFolder = await mkdtemp(join(directory,'foreign-'));
    const invalid = new ProfilePreferences({directory:invalidFolder,readLegacy:async () => [seed, {'unrecognized-site-key':'{bad'}]});
    await assert.rejects(invalid.read(),/Unknown desktop preference/);
    await invalid.idle();
    await assert.rejects(access(join(invalidFolder,'eye-of-zomm-preferences.json')),{code:'ENOENT'});
} finally {
    assert.equal(dirname(resolve(directory)), parent);
    assert(basename(directory).startsWith('eoz-profile-preferences-'));
    await rm(directory, {recursive:true, force:true});
}

console.log('Desktop profile preferences passed migration, restart, concurrent writes and preservation on failure.');
