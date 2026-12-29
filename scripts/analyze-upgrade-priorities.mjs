// Offline maintainer tool. Only aggregate coefficients go into the app.
// Input and reproducibility notes are in docs/UPGRADE_PRIORITIES.md.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {scaledItemStats} from '../app/item-scaling.js';
import {characterBaseItemName} from '../app/character-model.js';

// Role assumptions in HP-equivalent points. Zero means the class has no
// direct use for the stat in this model, even if another class does.
const columns='AC MP END STR STA AGI DEX WIS INT CHA HASTE RATIO HP_REGEN MANA_REGEN ATK ACCURACY AVOIDANCE'.split(' ');
const roles={
    //  AC    MP   END   STR  STA  AGI  DEX  WIS  INT  CHA  haste ratio HP+ MP+ ATK acc  avo
    WAR:[5.0, 0,   0.65, 1.6, 2.4, 1.5, 1.4, 0,   0,   0.1, 3.2, 305,  12,  0, 1.7, 2.0, 3.5],
    PAL:[4.6, 0.5, 0.45, 1.3, 2.1, 1.4, 1.1, 0.9, 0,   0.2, 2.6, 245,  11, 12, 1.3, 1.7, 3.2],
    SHD:[4.6, 0.5, 0.45, 1.5, 2.1, 1.4, 1.1, 0,   0.9, 0.1, 2.8, 260,  11, 12, 1.4, 1.8, 3.2],
    RNG:[3.3, 0.4, 0.55, 1.6, 1.7, 1.3, 2.1, 0.8, 0,   0.1, 3.4, 345,   9, 10, 2.0, 2.6, 2.2],
    BRD:[3.3, 0.2, 0.45, 1.1, 1.7, 1.3, 1.8, 0,   0.3, 1.0, 2.7, 250,  10,  4, 1.2, 1.6, 2.4],
    ROG:[3.0, 0,   0.65, 2.1, 1.6, 1.5, 1.9, 0,   0,   0.1, 3.8, 390,   9,  0, 2.3, 2.7, 2.0],
    MNK:[3.4, 0,   0.65, 1.9, 1.7, 1.8, 1.7, 0,   0,   0.1, 3.7, 380,   9,  0, 2.1, 2.5, 2.7],
    BER:[3.1, 0,   0.75, 2.2, 1.8, 1.2, 1.8, 0,   0,   0.1, 3.9, 410,  10,  0, 2.3, 2.6, 2.0],
    BST:[3.2, 0.6, 0.45, 1.4, 1.6, 1.5, 1.6, 1.0, 0,   0.1, 3.0, 290,  10, 14, 1.7, 2.0, 2.2],
    CLR:[3.5, 1.0, 0.1,  0.4, 1.6, 0.8, 0.3, 1.4, 0,   0.2, 0.5,  50,   9, 23, 0.3, 0.4, 1.8],
    DRU:[2.6, 0.9, 0.1,  0.4, 1.4, 0.8, 0.3, 1.3, 0,   0.3, 0.4,  40,   9, 20, 0.2, 0.3, 1.6],
    SHM:[3.0, 0.8, 0.2,  0.6, 1.8, 0.9, 0.5, 1.2, 0,   0.2, 0.8,  85,  16, 18, 0.5, 0.6, 1.9],
    NEC:[2.4, 0.8, 0.1,  0.3, 1.6, 0.7, 0.2, 0,   1.2, 0.2, 0.3,  35,  15, 17, 0.2, 0.3, 1.6],
    WIZ:[2.3, 1.0, 0.1,  0.3, 1.4, 0.7, 0.2, 0,   1.5, 0.1, 0.2,  25,   8, 24, 0.1, 0.2, 1.5],
    MAG:[2.4, 0.9, 0.1,  0.3, 1.4, 0.7, 0.2, 0,   1.3, 0.1, 0.3,  30,   8, 21, 0.2, 0.3, 1.5],
    ENC:[2.6, 0.9, 0.1,  0.3, 1.5, 0.8, 0.3, 0,   1.2, 1.2, 0.3,  30,   9, 21, 0.2, 0.3, 1.8]
};
function prior(code){
    assert.equal(roles[code].length,columns.length);
    return {HP:1,...Object.fromEntries(columns.map((k,i)=>[k,roles[code][i]])),
        SV_MAGIC:1.6,SV_FIRE:1.35,SV_COLD:1.25,SV_DISEASE:1.1,SV_POISON:1.1,SV_CORRUPTION:1.4,
        BACKSTAB_DMG:code==='ROG'?8:0,END_REGEN:roles[code][2]*10};
}
const keys=Object.keys(prior('WAR'));
const entries=fn=>Object.fromEntries(keys.map(key=>[key,fn(key)]));
const mean=values=>values.reduce((sum,x)=>sum+x,0)/values.length;
const budget=entries(key=>mean(Object.keys(roles).map(code=>prior(code)[key])));
const read=file=>{const data=readFileSync(file);return JSON.parse(file.endsWith('.gz')?gunzipSync(data):data);};
const [path,directory,date]=process.argv.slice(2);
assert(path&&directory&&/^\d{4}-\d\d-\d\d$/.test(date),'Expected catalog path, private Player List data directory and capture date');
const pack=read(path);
assert.equal(pack.meta.sample,false);
const nameKey=value=>characterBaseItemName(value).replaceAll('_',' ').toLowerCase();
const catalog=[],byName=new Map();
for(const item of pack.items){
    if(!item.slots?.length||!item.classes?.length||item.classes.includes('NONE')
        ||!['Classic','Kunark'].includes(item.era)||item.displayLines?.some(line=>/\bARTIFACT\b/.test(line)))continue;
    const stats=scaledItemStats(item,0,{fraction:0,amplified:false});
    if(stats.DMG>0&&stats.DELAY>0)stats.RATIO=stats.DMG/stats.DELAY;
    stats.HASTE??=stats.ATTACK_SPEED;
    const values=entries(key=>Number.isFinite(stats[key])?stats[key]:0);
    const quality=keys.reduce((sum,key)=>sum+Math.max(0,values[key])*budget[key],0);
    if(!quality)continue;
    const kind=stats.RATIO?item.displayLines?.some(line=>/\b2H\b/i.test(line))?'two':'weapon':'other';
    const record={item,values,quality,kind};
    catalog.push(record);
    for(const alias of new Set([item.name,item.wikiTitle].filter(Boolean).map(nameKey))){
        byName.set(alias,byName.has(alias)?null:record);
    }
}
const scale=entries(key=>{
    const values=catalog.map(r=>r.values[key]).filter(n=>n>0).sort((a,b)=>a-b);
    return values[Math.floor(values.length*0.75)]||1;
});
const scaled=(row,key)=>Math.max(-2,Math.min(2,row.values[key]/scale[key]));
const canWear=(row,classes,slot)=>row.item.slots.includes(slot)&&row.item.classes.some(c=>c==='ALL'||classes.includes(c));
const seen=new Set(),profiles=[];
let equipped=0,universal=0,excluded=0,items=0;
for(let page=0,idx=0;;page++){
    const list=read(join(directory,'list'+page+'.json')).eqlplayers;
    for(const person of list.players){
        const detail=read(join(directory,'detail'+idx+'.json')).eqlplayers.detail;
        idx++;
        assert(detail.id===person.id&&detail.snapshotToken===person.snapshotToken&&detail.revision===person.pageRevision,'Public snapshot changed during collection');
        if(seen.has(person.id)||person.snapshotConflict)continue;
        seen.add(person.id);
        const classes=[...new Set(person.classes)];
        if(!classes.length||classes.some(code=>!Object.hasOwn(roles,code)))continue;
        const own=entries(()=>0),expected=entries(()=>0);
        let matched=0;
        for(const {slot:label,item} of detail.equipment){
            if(!item)continue;
            equipped++;
            if(/^Any [12]$/.test(label)){universal++;continue;}
            const slot=label.replace(/^(Left|Right) /,'').toUpperCase();
            const selected=byName.get(nameKey(item.title));
            if(!selected||!canWear(selected,classes,slot)){excluded++;continue;}
            const distance=r=>Math.abs(r.quality-selected.quality);
            const peers=catalog.filter(r=>r!==selected&&r.kind===selected.kind&&canWear(r,classes,slot))
                .sort((a,b)=>distance(a)-distance(b)).slice(0,12);
            if(peers.length<3){excluded++;continue;}
            matched++;
            for(const key of keys){
                own[key]+=scaled(selected,key);
                expected[key]+=mean(peers.map(peer=>scaled(peer,key)));
            }
        }
        if(!matched)continue;
        items+=matched;
        const signal=entries(key=>(own[key]-expected[key])/(Math.abs(own[key])+Math.abs(expected[key])+2));
        profiles.push({classes,signal});
    }
    if(!list.continue)break;
}
assert(profiles.length);
const all=entries(key=>mean(profiles.map(p=>p.signal[key])));
const counts={},weights={};
for(const code of Object.keys(roles)){
    const observed=profiles.filter(p=>p.classes.includes(code));
    counts[code]=observed.length;
    const anchor=prior(code);
    weights[code]=entries(key=>{
        if(key==='HP')return 1;
        // Six pooled profiles damp the very small class samples.
        const residual=(observed.reduce((sum,p)=>sum+p.signal[key],0)+6*all[key])/(observed.length+6);
        return Number((anchor[key]*(1+0.4*residual)).toFixed(3));
    });
    weights[code].ATTACK_SPEED=weights[code].HASTE;
}
const evidence={url:'https://eqlwiki.com/Player_List',date,catalog:pack.meta.version,profiles:profiles.length,equipped,universal,excluded,items,classes:counts};
console.log('// Derived offline from public Player List gear and class-role assumptions.');
console.log('// See docs/UPGRADE_PRIORITIES.md and scripts/analyze-upgrade-priorities.mjs.');
console.log('export const UPGRADE_EVIDENCE=Object.freeze('+JSON.stringify(evidence,null,4)+');');
console.log('export const UPGRADE_PRIORITIES=Object.freeze({');
for(const [code,row] of Object.entries(weights)){
    console.log('    '+code+':Object.freeze({');
    const fields=Object.entries(row);
    for(let i=0;i<fields.length;i+=7)console.log('        '+fields.slice(i,i+7).map(([k,v])=>k+':'+v).join(', ')+',');
    console.log('    }),');
}
console.log('});');
