// The wiki and desktop share the version 1 userjs-eql-todo-v1 format.
// Keep unedited fields (in particular rich notes) intact across desktop updates.
const invalid=()=>{throw Error('This list could not be read safely. Check it on the wiki.');};
function field(value,max=255,required=false) {
    if(typeof value!=='string'||value.length>max||/[\x00-\x1f\x7f]/.test(value)||required&&!value.trim())invalid();
    try{encodeURIComponent(value);}catch{invalid();}
    return value;
}
function gearFields(value) {
    const {slot,character,percent,points,icon,drops,source}=value;
    if(!Array.isArray(drops)||drops.length>8||!([percent,points].every(n=>n===null||Number.isFinite(n)))||
        icon&&!/^\/images\/[a-f\d]\/[a-f\d]{2}\/Item_\d{1,8}\.png$/.test(icon))invalid();
    return {slot:field(slot,128,true),character:field(character,128),percent,points,
        equipped:value.equipped===true,best:value.best===true,icon:field(icon,64),
        drops:drops.map(text=>field(text,255,true)),more:value.more===true,source:field(source,180)};
}
function key(entry) {
    const title=encodeURIComponent(entry.title);
    if(entry.gear)return 'gear:'+title+'#'+encodeURIComponent(entry.gear.slot)+'#'+encodeURIComponent(entry.gear.character);
    if(entry.task)return 'task:'+title;
    return title+'#'+encodeURIComponent(entry.section??'');
}
export function readList(raw) {
    if(raw==='')return {version:1,items:[]};
    if(typeof raw!=='string'||raw.length>60000)invalid();
    let list;
    try{list=JSON.parse(raw);}catch{invalid();}
    if(list?.version!==1||!Array.isArray(list.items)||list.items.length>100)invalid();
    const seen=new Set();
    for(const entry of list.items){
        field(entry?.title,255,true);
        field(entry.section??'',1024);field(entry.sectionTitle??'',512);
        if(entry.gear!==undefined){if(!entry.gear||entry.task)invalid();gearFields(entry.gear);}
        if(entry.notes!==undefined&&(typeof entry.notes!=='string'||entry.notes.length>16000))invalid();
        if(entry.progress!==undefined&&(!Number.isFinite(entry.progress)||entry.progress<0||entry.progress>100))invalid();
        if(['slider','done','collapsed','task'].some(k=>entry[k]!==undefined&&typeof entry[k]!=='boolean'))invalid();
        const id=key(entry);
        if(seen.has(id)||entry.id!==undefined&&entry.id!==id)invalid();
        seen.add(id);
    }
    serialize(list);
    return list;
}
function serialize(list) {
    const text=JSON.stringify(list);
    if(new TextEncoder().encode(text).length>60000||list.items.length>100)throw Error('This list is full. Remove an entry or shorten a note.');
    return text;
}
// Only send the fields the UI uses. No raw HTML, account options or cookie state.
export function visibleItems(raw) {
    return readList(raw).items.map(item=>({
        id:key(item),title:item.title,task:item.task===true,section:item.section||'',sectionTitle:item.sectionTitle||'',
        progress:item.progress??(item.done?100:0),hasNotes:Boolean(item.notes),gear:item.gear?gearFields(item.gear):null
    }));
}
export function changeList(raw,change) {
    const list=readList(raw);
    if(change?.action==='add'){
        const title=field(change.title,255,true).replace(/_/g,' ').trim();
        if(!title)invalid();
        const item={title,progress:0,done:false};
        if(change.gear)item.gear=gearFields(change.gear);
        else if(change.task===true)item.task=true;
        else if(change.section){
            item.section=field(change.section,1024);item.sectionTitle=field(change.sectionTitle,512);
        }
        item.id=key(item);
        if(list.items.some(e=>key(e)===item.id))return raw;
        list.items.push(item);
    }else{
        const entry=list.items.find(e=>key(e)===change?.id);
        if(!entry)throw Error('The item is no longer on the list. Refresh and try again.');
        if(change.action==='complete'&&typeof change.done==='boolean'){
            entry.done=change.done;entry.progress=change.done?100:0;
        }else if(change.action==='remove'){
            if(entry.notes)throw Error('Remove entries with notes on the wiki.');
            list.items.splice(list.items.indexOf(entry),1);
        }else invalid();
    }
    return serialize(list);
}
export function ordered(items) {
    return [...items].sort((a,b)=>{
        const x=a.gear,y=b.gear;
        return (a.progress===100)-(b.progress===100)||Boolean(y)-Boolean(x)||
            (x&&y&&((x.percent===null)-(y.percent===null)||y.percent-x.percent||
                (x.points===null)-(y.points===null)||y.points-x.points))||a.title.localeCompare(b.title);
    });
}
export function gearGain(gear) {
    if(gear.equipped)return 'Equipped';
    const n=gear.percent??gear.points;
    if(n===null)return '—';
    return (n>0?'+':n<0?'−':'')+(n&&Math.abs(n)<0.1?'<0.1':Number(Math.abs(n).toFixed(1)))+(gear.percent===null?' pts':'%');
}
export function questIndex(items) {
    const quests=new Map();
    for(const item of items||[])for(const src of item.acquisitionSources||[]){
        const title=src.wikiTitle?.trim();
        if(src.kind!=='related'||!title||title==='Related quests'||title.length>255||/[\x00-\x1f<>[\]{}|]/.test(title))continue;
        const name=title.replace(/_/g,' '),id=name.toLowerCase();
        if(!quests.has(id))quests.set(id,{title:name,items:new Set()});
        quests.get(id).items.add(item.wikiTitle||item.name);
    }
    return [...quests.values()].map(row=>({title:row.title,items:[...row.items].sort()})).sort((a,b)=>a.title.localeCompare(b.title));
}
