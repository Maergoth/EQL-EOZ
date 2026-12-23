'use strict';

// The main process owns the key and SQLite handle. No plaintext catalog,
// filenames, item names or credentials in SQLite, its journal or temp files.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createCipheriv, createDecipheriv } = require('node:crypto');
const { setImmediate: yieldTurn } = require('node:timers/promises');
const LINUX_KEYRINGS = new Set(['gnome_libsecret','kwallet','kwallet5','kwallet6']);
const MAX_FIELDS = 256, BATCH = 2048;

function canPersist(safe, platform = process.platform) {
    try {
        return safe?.isEncryptionAvailable() === true &&
            (platform !== 'linux' || LINUX_KEYRINGS.has(safe.getSelectedStorageBackend?.()));
    } catch { return false; }
}
function seal(key, slot, value) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('eoz.catalog.1/' + slot));
    const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]);
}
function open(key, slot, blob) {
    if (!blob || blob.length < 29) throw Error('Missing encrypted catalog record.');
    const decipher = createDecipheriv('aes-256-gcm', key, blob.subarray(0,12));
    decipher.setAAD(Buffer.from('eoz.catalog.1/' + slot));
    decipher.setAuthTag(blob.subarray(12,28));
    return JSON.parse(Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()]).toString('utf8'));
}
function connect(file, readOnly = true) {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(file, {readOnly,allowExtension:false});
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY;');
    return db;
}
function read(db,key,slot) {
    return open(key,slot,db.prepare('SELECT value FROM records WHERE slot=?').get(slot)?.value);
}
function close(state) {
    if (!state) return;
    state.key.fill(0);
    state.db.close();
}

class DatasetVault {
    #active;
    #pending;
    constructor({directory,safeStorage,platform = process.platform}) {
        this.file = path.join(directory,'catalog-v1.sqlite');
        this.safe = safeStorage;
        this.platform = platform;
        this.locked = false;
        if (!fs.existsSync(this.file)) return;
        let db,key;
        try {
            if (!canPersist(this.safe, platform)) throw Error('System keyring unavailable.');
            if (!fs.lstatSync(this.file).isFile()) throw Error('Invalid catalog path.');
            db = connect(this.file);
            const wrapped = db.prepare('SELECT value FROM records WHERE slot=-1').get()?.value;
            key = Buffer.from(this.safe.decryptString(Buffer.from(wrapped)), 'base64');
            if (key.length !== 32) throw Error('Invalid catalog key.');
            const index = read(db,key,0);
            this.#active = {db,key,index,persistent:true};
        } catch {
            key?.fill(0);
            db?.close();
            // Preserve the original cache on a locked keyring. New reads can
            // use a session-only database without replacing the on-disk copy.
            this.locked = true;
        }
    }
    get persistent() { return !this.locked && canPersist(this.safe,this.platform); }
    get stored() { return this.#active?.persistent === true; }
    get verifiedHash() { return this.#active?.index.verifiedHash || ''; }
    get revision() { return this.#active?.unreadable ? '' : this.#active?.index.revision || ''; }
    get version() { return this.#active?.index.version || ''; }
    descriptor() {
        const index = this.#active?.index;
        if (!index || !this.revision) return null;
        return {revision:index.revision, fields:index.fields.map(({name,count,array})=>({name,count,array}))};
    }
    part(revision,name,part) {
        const state = this.#active;
        if (!state || revision !== state.index.revision) throw Error('Catalog changed. Retry this read.');
        const field = state.index.fields.find(f=>f.name===name);
        if (!field || !Number.isInteger(part) || part < 0 || part >= field.count) throw Error('Unknown catalog record.');
        try { return read(state.db,state.key,field.slot+part); }
        catch (error) {
            // A failed integrity check must not suppress a same-version repair.
            state.unreadable=true;
            throw error;
        }
    }
    async snapshot() {
        const index = this.descriptor();
        if (!index) return null;
        const result = Object.create(null);
        for (const {name,count,array} of index.fields) {
            if (array) result[name]=[];
            for(let i=0;i<count;i++) {
                const piece=this.part(index.revision,name,i);
                if(array) result[name].push(...piece);
                else result[name]=piece;
                await yieldTurn();
            }
        }
        return result;
    }
    save(catalog, verifiedHash = '') {
        if(this.#pending) throw Error('Catalog write in progress.');
        this.#pending=this.#save(catalog,verifiedHash).finally(()=>{this.#pending=null;});
        return this.#pending;
    }
    async #save(catalog,verifiedHash) {
        let persistent=this.persistent;
        const revision=randomBytes(16).toString('hex');
        const key=randomBytes(32);
        let wrapped;
        if (persistent) {
            try {
                wrapped=this.safe.encryptString(key.toString('base64'));
                if (this.safe.decryptString(wrapped)!==key.toString('base64')) throw Error('System keyring check failed.');
            } catch {
                // A keyring can lock between the availability check and first use.
                persistent=false;
            }
        }
        const filename=persistent ? this.file+'.'+revision+'.tmp' : ':memory:';
        const index={revision,verifiedHash,version:String(catalog.meta.manifestVersion || catalog.meta.version || ''),fields:[]};
        let db,committed=false;
        try {
            if (persistent) {
                fs.mkdirSync(path.dirname(this.file),{recursive:true,mode:0o700});
                fs.closeSync(fs.openSync(filename,'wx',0o600));
            }
            db=connect(filename,false);
            db.exec('PRAGMA journal_mode=MEMORY; PRAGMA synchronous=FULL; BEGIN; CREATE TABLE records(slot INTEGER PRIMARY KEY,value BLOB NOT NULL);');
            const insert=db.prepare('INSERT INTO records VALUES(?,?)');
            if (persistent) insert.run(-1,wrapped);
            let slot=1;
            for (const [name,value] of Object.entries(catalog)) {
                if (index.fields.length>=MAX_FIELDS || name.length>120 || name==='__proto__') throw Error('Invalid catalog field.');
                const array=Array.isArray(value), count=array ? Math.ceil(value.length/BATCH) : 1;
                index.fields.push({name,slot,count,array});
                for (let part=0;part<count;part++) {
                    const chunk=array ? value.slice(part*BATCH,(part+1)*BATCH) : value;
                    insert.run(slot,seal(key,slot,chunk));
                    slot++;
                    await yieldTurn();
                }
            }
            insert.run(0,seal(key,0,index));
            db.exec('COMMIT');
            if (read(db,key,0).revision!==revision || db.prepare('PRAGMA quick_check').get().quick_check!=='ok') {
                throw Error('Could not verify the new catalog.');
            }
            if (persistent) {
                db.close(); db=null;
                // Windows requires the previous handles to be closed before rename.
                const old=this.#active;
                if(old?.persistent)old.db.close();
                try { fs.renameSync(filename,this.file); }
                catch (error) {
                    if (old?.persistent) old.db=connect(this.file);
                    throw error;
                }
                if(old && !old.persistent)old.db.close();
                old?.key.fill(0);
                this.#active=null;
                db=connect(this.file);
            } else close(this.#active);
            this.#active={db,key,index,persistent};
            committed=true;
            return {revision,persistent};
        } finally {
            if (!committed) {
                db?.close();
                key.fill(0);
                if (persistent) fs.rmSync(filename,{force:true});
            }
        }
    }
    async dispose() {
        await this.#pending?.catch(()=>{});
        close(this.#active);
        this.#active=null;
    }
}
module.exports={DatasetVault,canPersist};
