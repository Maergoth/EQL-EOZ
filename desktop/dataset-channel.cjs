'use strict';
const crypto = require('node:crypto');
const keys = require('./update-keys.cjs');
const BASE = 'https://eqlwiki.com/Special:Dataset/';
const VERSION = /^\d{8}T\d{6}Z-[a-f0-9]{12}$/;
function datasetURL(url) {
    if (typeof url!=='string' || !url.startsWith(BASE)) return false;
    const route=url.slice(BASE.length);
    return route==='manifest' || (route.startsWith('download/') && VERSION.test(route.slice(9)));
}
function verifyDataset(m,key=keys.dataset) {
    if (!m || m.schemaVersion!==1 || m.pack!=='eqlwiki-eye-of-zomm-data.json.gz' || m.encoding!=='gzip' ||
        typeof m.version!=='string' || !VERSION.test(m.version) || !/^[a-f0-9]{64}$/.test(m.sha256) ||
        !Number.isSafeInteger(m.bytes) || m.bytes<1 || m.bytes>64*1024*1024 ||
        typeof m.generatedAt!=='string' || !Number.isFinite(Date.parse(m.generatedAt)) ||
        typeof m.signature!=='string' || m.signature.length>128 ||
        !crypto.verify('sha256',Buffer.from(['EQL-DATASET-1',m.version,m.sha256,m.bytes,m.generatedAt].join('\n')),
            key,Buffer.from(m.signature,'base64'))) {
        throw Error('The EQLWiki dataset signature could not be verified. Keeping the installed data.');
    }
    // No remote redirect or supplied URL chooses where to send a profile proof.
    return BASE+'download/'+m.version;
}
function sourceFor(wikiHost,publicURL,publicFetch) {
    const device=wikiHost?.device;
    if(!device?.hasVerifiedLink?.())return {authenticated:false,url:publicURL,transport:publicFetch};
    const revision=device.sessionRevision;
    return {
        authenticated:true,url:BASE+'manifest',
        async transport(url,options) {
            if(!datasetURL(url)||device.sessionRevision!==revision)throw Error('Wiki login changed. Retry sync.');
            return wikiHost.client.publicFetch(url,{...options,redirect:'error',credentials:'omit',useSessionCookies:false});
        }
    };
}
module.exports={datasetURL,verifyDataset,sourceFor,BASE};
