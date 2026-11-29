import {readFile,writeFile} from 'node:fs/promises';
import {viewerInflatePfsBlock} from '../app/viewer-archive-budget.js';

const file=new URL('../app/zoneviewer/zone-parser.worker.js',import.meta.url);
let source=await readFile(file,'utf8');
for(const [alias,marker] of [['ra','PFS'],['bp','FILENAMES']]){
    const start=`(/*EOZ_${marker}_INFLATE_BUDGET_V1*/`,end=`)(l,c,${alias})`;
    const replacement=start+viewerInflatePfsBlock.toString().replace(/\r\n/g,'\n')+end;
    if(source.includes(start)){
        const at=source.indexOf(start),to=source.indexOf(end,at);
        if(to<0||source.indexOf(start,at+start.length)>=0)throw Error('Conflicting PFS inflate budget markers.');
        source=source.slice(0,at)+replacement+source.slice(to+end.length);
    }else{
        const original=`(0,${alias}.inflate)(l)`;
        if(source.split(original).length!==2)throw Error('The pinned PFS inflate budget seam changed.');
        source=source.replace(original,replacement);
    }
}
await writeFile(file,source);
console.log('PFS decoder: bounded actual inflation for archive entries and filename blocks.');
