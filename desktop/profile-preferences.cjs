'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createAtomicWriteJson } = require('./atomic-write-json.cjs');

const PREFERENCE_KEYS = Object.freeze([
    'eql-eye-of-zomm-prefs-v1',
    'eql-eye-of-zomm-timers-v1',
    'eql-eye-of-zomm-plans-v1',
    'eql-eye-of-zomm-todo-v1',
    'eql-eye-of-zomm-wiki-discovery-ignored-v1',
    'eql-eye-of-zomm-ocr-areas-v1',
    'eql-eye-of-zomm-contribution-filters-v1',
    'eql-eye-of-zomm-release-seen-v1'
]);
const arrayPreferences = new Set(['eql-eye-of-zomm-ocr-areas-v1', 'eql-eye-of-zomm-contribution-filters-v1']);
const MAX_VALUE_LENGTH = 5 * 1024 * 1024;
// One UTF-16 code unit can take six bytes when escaped in the outer JSON.
const MAX_FILE_BYTES = PREFERENCE_KEYS.length * MAX_VALUE_LENGTH * 6 + 4096;
const writePreferences = createAtomicWriteJson({io:{
    ...fs,
    writeFile: (file, text, options) => fs.writeFile(file, text, {...options, mode:0o600, flush:true})
}});

function isRecord(value) {
    return value !== null && typeof value === 'object' &&
        (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function validValue(key, value) {
    if (value === null) return true;
    if (typeof value !== 'string' || value.length > MAX_VALUE_LENGTH) return false;
    try {
        const parsed = JSON.parse(value);
        return arrayPreferences.has(key) ? Array.isArray(parsed) : isRecord(parsed);
    } catch {
        return false;
    }
}

function checkedValues(values, {skipInvalid = false} = {}) {
    if (!isRecord(values)) throw Error('Invalid desktop preference records.');
    const result = {};
    for (const [key, value] of Object.entries(values)) {
        if (!PREFERENCE_KEYS.includes(key)) throw Error('Unknown desktop preference.');
        if (!validValue(key, value)) {
            if (skipInvalid) continue;
            throw Error('Invalid desktop preference value.');
        }
        // Store the original representation, including fields owned by older releases.
        result[key] = value;
    }
    return result;
}

class ProfilePreferences {
    constructor({directory, readLegacy}) {
        if (!path.isAbsolute(directory) || typeof readLegacy !== 'function') throw Error('Invalid desktop preference storage configuration.');
        this.file = path.join(directory, 'eye-of-zomm-preferences.json');
        this.readLegacy = readLegacy;
        this.queue = Promise.resolve();
        this.initialized = false;
    }

    serialize(operation) {
        const task = this.queue.then(operation);
        this.queue = task.catch(() => {});
        return task;
    }

    idle() {
        return this.queue;
    }

    async readFile() {
        let stat;
        try { stat = await fs.lstat(this.file); }
        catch (error) { if (error.code === 'ENOENT') return null; throw error; }
        if (!stat.isFile() || stat.size > MAX_FILE_BYTES) throw Error('Unsafe desktop preference file.');
        const raw = await fs.readFile(this.file);
        if (raw.length !== stat.size) throw Error('Desktop preferences changed while reading.');
        let data;
        try { data = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(raw)); }
        catch { throw Error('Unreadable desktop preference file.'); }
        if (!isRecord(data) || data.schemaVersion !== 1 || Object.keys(data).length !== 2) throw Error('Unsupported desktop preference file.');
        return checkedValues(data.values);
    }

    read() {
        return this.serialize(async () => {
            let values = await this.readFile();
            let skippedLegacy = false;
            if (values === null) {
                if (this.initialized) throw Error('Desktop preference file is missing.');
                const sources = await this.readLegacy();
                if (!Array.isArray(sources)) throw Error('Invalid legacy preference sources.');
                values = {};
                // The preferred origin wins conflicts. An unreadable copy there
                // must still allow a valid copy from the active port to migrate.
                for (const source of sources) {
                    const valid = checkedValues(source, {skipInvalid:true});
                    skippedLegacy ||= Object.keys(valid).length !== Object.keys(source).length;
                    for (const [key, value] of Object.entries(valid)) {
                        if (!Object.hasOwn(values, key)) values[key] = value;
                    }
                }
                // An empty but successful migration also fixes the native file as authority.
                await writePreferences(this.file, {schemaVersion:1, values});
            }
            this.initialized = true;
            return skippedLegacy ? {values, skippedLegacy:true} : {values};
        });
    }

    async update(patch) {
        const changes = checkedValues(patch);
        return this.serialize(async () => {
            if (!this.initialized) throw Error('Load desktop preferences before saving.');
            const previous = await this.readFile();
            if (previous === null) throw Error('Desktop preference file is missing.');
            await writePreferences(this.file, {schemaVersion:1, values:{...previous, ...changes}});
            return {ok:true};
        });
    }
}

module.exports = {ProfilePreferences, PREFERENCE_KEYS, checkedValues};
