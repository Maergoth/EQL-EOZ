// Renderer models need synchronous reads. Keep one native save in flight and
// retain edits made during that save until the main process acknowledges them.
export async function openProfilePreferences({api, browserStorage, onWarning}) {
    if (!api) return {storage:browserStorage, flush:async () => true};

    let values;
    try {
        const result = await api.read();
        values = result.values;
        if (result.skippedLegacy) {
            onWarning('Some settings from an earlier version could not be read. Their originals are still in the profile. Other saved preferences are available.');
        }
    } catch {
        onWarning('Temporary settings are in use. Changes to settings and timers will last only until you close this window. Reopen Eye of Zomm to retry your saved preferences.');
        const temporary = new Map();
        return {
            storage:{
                getItem:key => temporary.has(key) ? temporary.get(key) : browserStorage.getItem(key),
                setItem:(key, value) => temporary.set(key, value),
                removeItem:key => temporary.set(key, null)
            },
            flush:async () => true
        };
    }

    const dirty = new Map();
    let saving = null, warned = false;
    async function save() {
        try {
            while (dirty.size) {
                const patch = Object.fromEntries(dirty);
                if ((await api.update(patch))?.ok !== true) throw Error('Save unconfirmed');
                for (const [key, value] of Object.entries(patch)) {
                    if (dirty.get(key) === value) dirty.delete(key);
                }
                warned = false;
            }
            return true;
        } catch {
            if (!warned) onWarning('Preferences could not be saved. Keep Eye of Zomm open and check available disk space. Your next edit or close attempt will retry.');
            warned = true;
            return false;
        } finally {
            saving = null;
        }
    }
    function flush() {
        if (!saving && dirty.size) {
            saving = Promise.resolve().then(save);
        }
        return saving ?? Promise.resolve(true);
    }
    function setItem(key, value) {
        if (values[key] !== value) {
            values[key] = value;
            dirty.set(key, value);
        }
        void flush();
    }
    return {storage:{getItem:key => values[key] ?? null, setItem, removeItem:key => setItem(key, null)}, flush};
}
