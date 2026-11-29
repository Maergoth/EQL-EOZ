'use strict';
const {safeMapFile}=require('./overlay-map-policy.cjs');
const viewerOrigin=port=>`http://localhost:${port}`;
const viewerHost=(value,port)=>String(value||'').toLowerCase()===`localhost:${port}`;
function allowViewerRequest(url,method){
    if(!['GET','HEAD'].includes(method))return false;
    const path=url.pathname;
    if(path==='/api/eq-files')return method==='GET'&&!url.search;
    if(path==='/api/eq-file')return method==='GET'&&url.searchParams.get('surface')==='overlay-map'&&safeMapFile(url.searchParams.get('path'))&&[...url.searchParams.keys()].length===2;
    if(path==='/zoneviewer/viewer.html')return url.search==='?isolated=1';
    if(url.search||path.includes('..')||path.includes('%'))return false;
    return /^\/[a-z0-9_.-]+\.(?:js|css)$/i.test(path)||/^\/(?:zoneviewer|workers)\/[a-z0-9_.-]+\.(?:js|css|wasm|json|png|gif|jpe?g|webp|svg|woff2?)$/i.test(path);
}
function viewerHeaders(parentOrigin){
    return {'X-Frame-Options':null,'Content-Security-Policy':`default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; frame-src 'none'; frame-ancestors ${parentOrigin}; object-src 'none'; base-uri 'none'; form-action 'none'`};
}
module.exports={viewerOrigin,viewerHost,allowViewerRequest,viewerHeaders};
