import {contributionTemplates,contributionTitle} from './contribution-model.js';
import {itemBaseIdentity} from './wiki-identity.js';
import {ITEM_CONTRIBUTION_STATS,wikiNumericField,wikiNumericLabel,itemFlagList,formatItemFlags} from './item-contribution-stats.js';
import {tierZeroRecoveryNoteMatches} from './contribution-tier-zero.js';

// Only the typed reader fields can propose values. In particular, never parse
// a second number from a conflict, an effect description or an OCR fallback.
export function examinedItem(observation){
    if(observation?.parser?.name!=='item-examine'||observation.subject?.kind!=='item'||!Array.isArray(observation.fields))return null;
    const name=observation.subject.name,fields=Object.fromEntries(observation.fields.map(f=>[f.key,f]));
    if(typeof name!=='string'||name.length<3||name.length>230||/[\x00-\x1f|#\[\]{}<>]/.test(name)||fields.name?.value!==name)return null;
    const base=itemBaseIdentity(name);
    let title;
    try{title=contributionTitle(base.name);}catch{return null;}
    if(!ITEM_CONTRIBUTION_STATS.some(({field})=>Number.isFinite(fields[field]?.value))&&
        !['slots','classes','races','size','noTrade','effects'].some(k=>fields[k]))return null;
    const ranked=base.tier>0||fields.tier?.value>0||/\+\d+\s*$/.test(title);
    const modified=fields.modified?.value||fields.augmented?.value||fields.augments?.value?.length||fields.augmentNames?.value?.length;
    return {name,title,fields,ranked,modified:Boolean(modified)};
}

const trade=/\b(?:NO ?DROP|NO TRADE)\b/i;
const lore=/\bLORE (?:ITEM|EQUIPPED)\b/i;
export function observedItemFlags(item){
    const raw=String(item.fields.rawStatBlock?.value||'').split('\n\nAdditional observed stat OCR:')[0];
    const line=raw.split('\n').find(text=>itemFlagList(text)&&(trade.test(text)||lore.test(text)))||'';
    return [...(lore.test(line)?['Lore Equipped']:[]),...(item.fields.noTrade?.value===true&&trade.test(line)?['No Trade']:[])];
}
const labelPattern=/\b([A-Za-z][A-Za-z._ -]{0,39}?)\s*[:=]\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))(?=\s|%|$)/g;
const metadata={slots:'Slot',classes:'Class',races:'Race',size:'Size'};
const norm=value=>String(value).trim().toUpperCase().split(/[\s,/]+/).filter(Boolean).sort().join(' ');
const shown=value=>Array.isArray(value)?value.join(' '):String(value);
const sameCase=value=>value.replace(/\s+/g,' ').toLowerCase();

// Keep byte locations in the original statsblock. Unrecognized prose, links,
// effects and the rest of the article are never reconstructed from the OCR.
function scanBlock(block){
    const found=new Map(),flags=[];
    const add=(field,entry)=>found.set(field,[...(found.get(field)||[]),entry]);
    let insertion=block.valueStart+block.value.trimEnd().length,complex=false;
    for(const match of block.value.matchAll(/(?:^|<br\s*\/?>|\n)([^\n]*?)(?=<br\s*\/?>|\n|$)/gi)){
        const raw=match[1],line=raw.trim(),start=block.valueStart+match.index+match[0].length-raw.length+raw.indexOf(line);
        if(!line)continue;
        if(/^(?:(?:Click|Proc|Focus|Worn|Combat)\s+)?Effect\s*:|Exaltation\s*:/i.test(line))continue;
        const tokens=itemFlagList(line);
        if(tokens){
            flags.push({start,text:line,tokens});
            continue;
        }
        if(/^(?:WT|Weight|Size|Class|Race)\s*:/i.test(line))insertion=Math.min(insertion,start);
        if(/[<>{}[\]|]/.test(line)){complex=true;continue;}
        const detail=line.match(/^(Slot|Class|Race|Size)\s*:\s*(.+)$/i);
        if(detail&&/^[a-z][a-z /,-]{0,159}$/i.test(detail[2])){
            const key=Object.keys(metadata).find(k=>metadata[k].toLowerCase()===detail[1].toLowerCase());
            add(key,{start:start+line.length-detail[2].length,text:detail[2]});
            continue;
        }
        const size=line.match(/\s+Size\s*:\s*([a-z]+)\s*$/i);
        // Combined skill/delay rows and WT/size rows are part of the item blueprint.
        const prefix=line.match(/^(?:Skill\s*:\s*.*?(?=(?:Atk )?Delay\s*:)|Size\s*:\s*\w+\s+(?=(?:WT|Weight)\s*:))/i)?.[0]||'';
        const body=line.slice(prefix.length,size?.index);
        const parts=[];
        if(size)parts.push(['size',{start:start+line.lastIndexOf(size[1]),text:size[1]}]);
        if(/^Size/i.test(prefix))parts.push(['size',{start:start+prefix.indexOf(prefix.split(':')[1].trim()),text:prefix.split(':')[1].trim()}]);
        let end=0;
        for(const atom of body.matchAll(labelPattern)){
            const label=atom[1].trim(),field=wikiNumericField(label);
            if(!field||body.slice(end,atom.index).trim().replace(/^%$/,''))break;
            const labelStart=start+prefix.length+atom.index;
            parts.push([field,{start:labelStart+atom[0].length-atom[2].length,text:atom[2],labelStart,label}]);
            end=atom.index+atom[0].length;
        }
        // If any of the line is uncertain (e.g. a bonus expression), keep the
        // entire row out of the edit set, including its leading numeric token.
        if(body.slice(end).trim().replace(/^%/,'').trim()){
            if(!/^Skill\s*:/i.test(line)||prefix)complex=true;
            continue;
        }
        for(const [key,part] of parts)add(key,part);
    }
    return {found,flags,insertion,complex};
}

export function compareExaminedItem(item,page){
    const {fields}=item,rows=[],warnings=[],patches=new Map();
    const templates=contributionTemplates(page.content,'Itempage');
    const blocks=templates[0]?.fields.filter(f=>f.name.toLowerCase()==='statsblock')||[];
    if(templates.length!==1||blocks.length!==1||blocks[0].value.length>32000)
        throw Error('This article needs a single Itempage with a readable statsblock. Review it on the wiki.');
    const block=blocks[0],{found,flags,insertion,complex}=scanBlock(block);
    const guarded=/<!--|<(?:nowiki|pre|source|syntaxhighlight)\b/i.test(block.value)||tierZeroRecoveryNoteMatches(page.content).length>0;
    const readOnly=guarded||item.ranked||item.modified||!/<onlyinclude>[\s\S]*<\/onlyinclude>/i.test(page.content);
    if(item.ranked||item.modified)warnings.push('Ranked or modified item. These are displayed values. Check an unmodified base copy before editing.');
    if(guarded)warnings.push('This page has protected text or inferred base stats. Use the wiki editor or the tier 0 verification workflow.');
    if(!readOnly&&complex)warnings.push('Some wiki rows have custom markup. Check those on the article. Missing rows cannot be added here.');
    if(readOnly&&!warnings.length)warnings.push('This page needs manual review in the wiki editor.');
    function row(id,label,wiki,game,kind,patch=null,confidence=null){
        if(!readOnly&&patch)patches.set(id,patch);
        rows.push({id,label,wiki,game,kind,selectable:patches.has(id),confidence:Number.isFinite(confidence)?Math.round(confidence):null});
    }
    function insert(text){
        if(complex)return null;
        const before=page.content.slice(block.valueStart,insertion).trimEnd();
        const prefix=before&&!/<br\s*\/?>$/i.test(before)?'<br>'+'\n':'';
        return {start:insertion,length:0,text:text+'<br>\n',prefix};
    }
    const raw=String(fields.rawStatBlock?.value||'').split('\n\nAdditional observed stat OCR:')[0];
    const observed=observedItemFlags(item),flag=flags[0],before=flag?.text||'';
    const existing=[...(lore.test(before)?['Lore Equipped']:[]),...(trade.test(before)?['No Trade']:[])];
    const missing=observed.filter(value=>!existing.includes(value));
    const proposed=formatItemFlags([...(flag?.tokens||[]),...missing]);
    if(flags.length>1||proposed===null)row('flags','Item flags',flags.map(v=>v.text).join(' / '),'Review manually','Ambiguous');
    else if(existing.length||observed.length){
        const unread=existing.some(value=>!observed.includes(value));
        const kind=unread?'Check in game':missing.length?'Missing':proposed===before?'Match':'Formatting';
        const patch=unread||kind==='Match'?null:flag?{start:flag.start,length:before.length,text:proposed}:
            !complex?{start:block.valueStart,length:0,text:proposed+'<br>\n'}:null;
        row('flags','Item flags',before||'Missing',observed.join(', ')||'Unread',kind,patch,fields.rawStatBlock?.confidence);
    }
    for(const {field} of [...ITEM_CONTRIBUTION_STATS,...Object.keys(metadata).map(field=>({field}))]){
        const entries=found.get(field)||[],observed=fields[field],numeric=!metadata[field],label=metadata[field]||wikiNumericLabel(field);
        const actual=observed?.value,valid=numeric?Number.isFinite(actual)&&Math.abs(actual)<1e7:
            (typeof actual==='string'||Array.isArray(actual))&&/^[a-z][a-z /,-]{0,159}$/i.test(shown(actual));
        if(!entries.length&&!valid)continue;
        if(entries.length>1){row(field,label,entries.map(v=>v.text).join(' / '),valid?shown(actual):'Unread','Ambiguous');continue;}
        const entry=entries[0];
        if(!valid){row(field,label,entry.text,'Unread','Check in game');continue;}
        const game=shown(actual),equal=entry&&(numeric?Number(entry.text)===actual:norm(entry.text)===norm(actual));
        const replacement=numeric&&actual>0&&entry?.text.startsWith('+')?'+'+game:game;
        const patch=entry?{start:entry.start,length:entry.text.length,text:replacement}:insert(label+': '+game);
        row(field,label,entry?.text||'Missing',game,!entry?'Missing':equal?'Match':'Changed',equal?null:patch,observed.confidence);
        if(numeric&&entry&&['delay','weight','damage','backstabDamage','damageBonus'].includes(field)&&sameCase(entry.label)!==sameCase(label))
            row(field+'-label',label+' label',entry.label,label,'Formatting',{start:entry.labelStart,length:entry.label.length,text:label});
    }
    return {rows,warnings,patches,raw:raw.slice(0,4096),wikiBlock:block.value.trim()};
}

export function applyItemCorrections(source,patches,selected){
    if(!Array.isArray(selected)||!selected.length||selected.length>100||new Set(selected).size!==selected.length||
        selected.some(key=>!patches.has(key)))throw Error('Select changes from the current comparison.');
    const choices=[...patches].filter(([key])=>selected.includes(key)).map(([,patch])=>patch);
    // Apply from the end so retained text and every unaffected span stay exact.
    let text=source,limit=source.length;
    const ordered=choices.reverse().sort((a,b)=>b.start-a.start||b.length-a.length);
    for(const [index,patch] of ordered.entries()){
        if(patch.start+patch.length>limit)throw Error('Overlapping item fields require manual review.');
        const value=(patch.prefix&&ordered[index+1]?.start!==patch.start?patch.prefix:'')+patch.text;
        text=text.slice(0,patch.start)+value+text.slice(patch.start+patch.length);
        limit=patch.start;
    }
    return text;
}
