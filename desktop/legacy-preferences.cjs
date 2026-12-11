'use strict';

// Chromium gives this static document the storage origin of its base URL.
// No request is sent to a previous port, which another program might now own.
const documentUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(
    '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'">'
);

async function readLegacyPreferences({electron, preferredPort, currentPort = preferredPort, keys}) {
    const ports = [...new Set([preferredPort, currentPort])];
    for (const port of ports) {
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid legacy preferences port.');
    }

    // Use the main UI's session, without a window, preload, or native bridge.
    const view = new electron.WebContentsView({webPreferences:{
        session:electron.session.defaultSession, sandbox:true, contextIsolation:true, nodeIntegration:false
    }});
    const contents = view.webContents;
    let timer;
    async function read() {
        const sources = [];
        for (const port of ports) {
            const origin = `http://127.0.0.1:${port}`;
            await contents.loadURL(documentUrl, {baseURLForDataURL:origin + '/'});
            const entries = await contents.executeJavaScript(`(() => {
                if (self.origin !== ${JSON.stringify(origin)}) throw Error('Unexpected preferences origin.');
                return ${JSON.stringify([...keys])}.map(key => [key, localStorage.getItem(key)]);
            })()`);
            sources.push(Object.fromEntries(entries.filter(([,value]) => value !== null)));
        }
        return sources;
    }

    try {
        return await Promise.race([
            read(),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(Error('Legacy preferences could not be read in time.')), 15000);
            })
        ]);
    } finally {
        clearTimeout(timer);
        if (!contents.isDestroyed()) contents.close();
    }
}

module.exports = {readLegacyPreferences};
