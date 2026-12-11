// Optional offline support tool. The desktop app never loads classic-level.
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, relative, resolve, isAbsolute, sep, basename} from 'node:path';
import {tmpdir} from 'node:os';
import {PREFERENCE_KEYS, checkedValues} from '../desktop/profile-preferences.cjs';

const prefix = Buffer.from('_http://127.0.0.1:');
const end = Buffer.from('_http://127.0.0.1;');
const maxKeyBytes = 1 + 2 * Math.max(...PREFERENCE_KEYS.map(key => key.length));

function decodeString(bytes) {
    if (bytes[0] === 1) return bytes.toString('latin1', 1);
    if (bytes[0] === 0 && bytes.length % 2 === 1) return bytes.toString('utf16le', 1);
    throw Error('Unsupported Chromium string encoding.');
}

function parseKey(bytes) {
    const split = bytes.indexOf(0, prefix.length);
    if (split < 0 || split > prefix.length + 5 || bytes.length - split - 1 > maxKeyBytes) return;
    const port = bytes.toString('latin1', prefix.length, split);
    if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) return;
    const suffix = bytes.subarray(split + 1);
    if (suffix[0] !== 1 && (suffix[0] !== 0 || suffix.length % 2 !== 1)) return;
    const key = decodeString(suffix);
    if (PREFERENCE_KEYS.includes(key)) return {port, key};
}

async function copyDatabase(source, scratch) {
    // LevelDB may replay journals and create logs when opened. Give it only a
    // disposable copy of the closed database's manifest, journals and tables.
    const files = await fs.readdir(source, {withFileTypes:true});
    for (const entry of files) {
        if (!/^(?:CURRENT|MANIFEST-\d+|\d+\.(?:log|ldb|sst))$/.test(entry.name)) continue;
        if (!entry.isFile()) throw Error('Expected regular LevelDB files in the profile backup.');
        await fs.copyFile(join(source, entry.name), join(scratch, entry.name));
    }
    const manifest = await fs.readFile(join(scratch, 'CURRENT'), 'utf8');
    if (!/^MANIFEST-\d+\n$/.test(manifest)) throw Error('Invalid LevelDB manifest pointer.');
}

async function exportPorts(db, output) {
    const version = await db.get(Buffer.from('VERSION'));
    if (version?.toString() !== '1') throw Error('Unsupported Chromium localStorage database version.');

    const variants = new Map();
    let ports = 0, previousPort, values = {}, skipped = new Set();
    async function finishPort() {
        if (!previousPort) return;
        if (skipped.size) console.warn(`Port ${previousPort}: skipped unreadable or ambiguous records: ${[...skipped].join(', ')}.`);
        const keys = Object.keys(values);
        if (!keys.length) return;
        const folder = join(output, 'port-' + previousPort);
        await fs.mkdir(folder, {mode:0o700});
        await fs.writeFile(join(folder, 'eye-of-zomm-preferences.json'),
            JSON.stringify({schemaVersion:1, values}), {flag:'wx', mode:0o600});
        for (const key of keys) {
            if (!variants.has(key)) variants.set(key, new Set());
            variants.get(key).add(createHash('sha256').update(values[key], 'utf16le').digest('hex'));
        }
        console.log(`Port ${previousPort}: recovered ${keys.length} preference records.`);
        ports++;
    }

    // The sorted data-key prefix contains the first-party origin, a NUL and a
    // tagged Chromium string. Look up values only for exact app-owned keys.
    for await (const rawKey of db.keys({gte:prefix, lt:end})) {
        const item = parseKey(rawKey);
        if (!item) continue;
        const {key, port} = item;
        if (port !== previousPort) {
            await finishPort();
            previousPort = port;
            values = {};
            skipped = new Set();
        }
        if (skipped.has(key)) continue;
        const bytes = await db.get(rawKey);
        try {
            const value = decodeString(bytes);
            checkedValues({[key]:value});
            if (Object.hasOwn(values, key) && values[key] !== value) throw Error('Conflicting strings.');
            values[key] = value;
        } catch {
            delete values[key];
            skipped.add(key);
        }
    }
    await finishPort();
    const conflicts = [...variants].filter(([,hashes]) => hashes.size > 1).map(([key]) => key);
    if (conflicts.length) console.log('Different values across ports for ' + conflicts.join(', ') + '. Review the separate candidates.');
    return ports;
}

async function main() {
    const [profile, destination] = process.argv.slice(2);
    if (!profile || !destination || process.argv.length !== 4)
        throw Error('Usage: node scripts/recover-legacy-preferences.mjs <closed-profile-copy> <existing-private-output-directory>');
    const profilePath = await fs.realpath(resolve(profile));
    const outputParent = await fs.realpath(resolve(destination));
    const within = relative(profilePath, outputParent);
    if (!within || (!isAbsolute(within) && within !== '..' && !within.startsWith('..' + sep)))
        throw Error('Choose an output directory outside the profile backup.');
    const require = createRequire(new URL('../.local/preference-recovery/package.json', import.meta.url));
    let ClassicLevel;
    try { ({ClassicLevel} = require('classic-level')); }
    catch { throw Error('Install the optional reader as described in docs/RECOVER_LEGACY_PREFERENCES.md.'); }

    const scratch = await fs.mkdtemp(join(tmpdir(), 'eoz-recovery-db-'));
    let output, db;
    try {
        await copyDatabase(join(profilePath, 'Local Storage', 'leveldb'), scratch);
        db = new ClassicLevel(scratch, {createIfMissing:false, keyEncoding:'buffer', valueEncoding:'buffer'});
        await db.open();
        output = await fs.mkdtemp(join(outputParent, 'eoz-recovered-'));
        const ports = await exportPorts(db, output);
        await db.close();
        console.log(ports ? `Saved ${ports} port candidates under ${basename(output)}.` : 'No recoverable Eye of Zomm preference records found.');
        if (!ports) await fs.rmdir(output);
    } catch (error) {
        if (output) await fs.rm(output, {recursive:true, force:true});
        throw error;
    } finally {
        try { await db?.close(); }
        finally { await fs.rm(scratch, {recursive:true, force:true}); }
    }
}

main().catch(error => {
    console.error('Recovery failed. ' + (error.code ? String(error.code) : error.message));
    process.exitCode = 1;
});
