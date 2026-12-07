// Build-only compatibility patch for the pinned node-gyp header downloader.
// tar 8 removes writable extraction streams. Preserve gyp's existing pipeline,
// full compressed-response checksum and temporary-directory/rollback behavior.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const originalHash='f0a0017fec48692a8eb8922b6eaff8d12f4a4eb1af4e42f23efa3e8797dff2c3';
const before=`              tar.extract({
                strip: 1,
                cwd: tarExtractDir,
                filter: isValid,
                onwarn
              })`;
const after=`              async input => {
                const chunks = input[Symbol.asyncIterator]()
                await tar.extract({
                  // tar 8 may stop at archive end. Do not close the checksum
                  // input early; pipeline still owns teardown on any failure.
                  input: { [Symbol.asyncIterator]: () => ({ next: () => chunks.next() }) },
                  strip: 1,
                  cwd: tarExtractDir,
                  filter: isValid,
                  onwarn
                })
                // Hash the complete response, including trailing archive data.
                while (!(await chunks.next()).done) {}
              }`;
const digest=value=>createHash('sha256').update(value).digest('hex');

export function patchInstallSource(source,{nodeGypVersion,tarVersion}){
    if(nodeGypVersion!=='12.4.0'||tarVersion!=='8.1.5')throw Error('Review the node-gyp/tar compatibility patch before changing either pinned version.');
    const normalized=source.replaceAll('\r\n','\n');
    if(normalized.includes(after)){
        if(digest(normalized.replace(after,before))!==originalHash)throw Error('The patched node-gyp source differs from its reviewed upstream bytes.');
        return source;
    }
    if(digest(normalized)!==originalHash||normalized.split(before).length!==2)throw Error('The node-gyp source differs from the reviewed 12.4.0 download pipeline.');
    const patched=normalized.replace(before,after);
    return source.includes('\r\n')?patched.replaceAll('\n','\r\n'):patched;
}

export function patchNodeGypTar(){
    if(Number(process.versions.node.split('.')[0])<22)throw Error('The pinned tar build tool requires Node.js 22 or later.');
    const require=createRequire(new URL('../package.json',import.meta.url));
    const metadataPath=require.resolve('node-gyp/package.json'),gypRequire=createRequire(metadataPath);
    const nodeGypVersion=JSON.parse(readFileSync(metadataPath,'utf8')).version;
    const tarVersion=gypRequire('tar/package.json').version;
    const file=resolve(dirname(metadataPath),'lib/install.js'),source=readFileSync(file,'utf8');
    const patched=patchInstallSource(source,{nodeGypVersion,tarVersion});
    if(patched!==source)writeFileSync(file,patched);
    return patched!==source;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
    console.log(patchNodeGypTar()?'Applied reviewed node-gyp 12.4.0 / tar 8.1.5 download compatibility patch.':'Reviewed node-gyp / tar compatibility patch is already applied.');
}
