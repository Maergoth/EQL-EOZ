// Exact game display names that differ from the wiki/viewer catalog. Keep this
// explicit: broad word removal can merge distinct historical zone versions.
const gameZoneAliases = new Map(Object.entries({
    'the castle of mistmoore':'Mistmoore Castle',
    'the northern desert of ro':'North Ro',
    'northern desert of ro':'North Ro',
    'north ro':'North Ro',
    'the southern desert of ro':'South Ro',
    'southern desert of ro':'South Ro',
    'south ro':'South Ro',
    'the oasis of marr':'Oasis of Marr',
    'oasis of marr':'Oasis of Marr',
    'the plane of sky':'Plane of Sky',
    'plane of sky':'Plane of Sky',
    'new sebilis expedition':'New Sebilis Expedition',
    "nagafen's lair":"Nagafen's Lair (Sol B)",
    'kerraridge':'Kerra Island',
    'oceanoftears':'Ocean of Tears',
    'newsebexp':'New Sebilis Expedition'
}));

function cleanZoneName(value) {
    return String(value || '').replace(/\s+\d+\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
}

// The client reports the same zone under these exact names. A Solo or Group
// suffix describes the visit. It never identifies a different zone or a raid.
export function sebilisZone(value) {
    const label=cleanZoneName(value);
    const match=label.match(/^(?:(?:the )?ruins of sebilis|(?:old )?sebilis)(?:\s*-\s*(solo|group))?$/i);
    return match ? {title:'Old Sebilis',label,mode:match[1]?.toLowerCase()||''} : null;
}
// Exact archive equivalences already present in the pinned viewer's client
// file alias table. Prefer the requested ID whenever its archive is present.
const archiveGroups=[['kerra','kerraridge'],['sky','airplane'],['oot','oceanoftears'],['newsebilis','newsebexp'],['westkarana','qey2hh1'],['northro','nro'],['southro','sro']];
export function viewerArchiveIds(value){const id=cleanZoneName(value).toLowerCase(),group=archiveGroups.find(group=>group.includes(id));return id?[id,...(group||[]).filter(other=>other!==id)]:[];}

export function viewerZoneName(value) {
    const cleaned = cleanZoneName(value);
    return gameZoneAliases.get(cleaned.toLowerCase()) || sebilisZone(cleaned)?.title || cleaned;
}

// A raid boss or an NPC's alternate loot table cannot establish a zone
// instance. Older catalogs can still prove a raid section from a zone table.
const visitIndexes=new WeakMap();
export function visitZoneIndex(pack){
    const zones=pack?.zones,coverage=pack?.wikiRelationshipCoverage;
    if(!Array.isArray(zones)||!zones.length)return null;
    const cached=visitIndexes.get(zones);
    if(cached&&cached.coverage===coverage)return cached.index;
    const index=new Map(),owners=new Map();
    for(const record of zones){
        if(!record?.name)continue;
        const title=record.wikiTitle||record.name;
        const page=coverage?.[title]??coverage?.[record.name];
        const raid=page?.kind!=='zone'?null:(typeof page.hasRaidHeader==='boolean'
            ?page.hasRaidHeader
            :page.schemaVersion===1&&Array.isArray(page.scopes)&&page.scopes.some(s=>s?.instance==='raid'));
        for(const alias of [record.name,title,record.viewerName,record.viewerId,...(Array.isArray(record.aliases)?record.aliases:[])]){
            const key=cleanZoneName(alias).toLowerCase();
            if(!key)continue;
            if(owners.has(key)&&owners.get(key)!==title){index.set(key,null);continue;}
            owners.set(key,title);
            index.set(key,raid);
        }
    }
    visitIndexes.set(zones,{coverage,index});
    return index;
}

// No substring matching. An ambiguous alias must not fall through to a
// compatibility name. Solo and Group labels still resolve to Old Sebilis.
export function zoneRaidStatus(index,zone){
    if(!index)return null;
    const key=cleanZoneName(zone).toLowerCase();
    return index.get(index.has(key)?key:viewerZoneName(zone).toLowerCase())??null;
}
export function zoneHasRaidHeader(index,zone){
    return zoneRaidStatus(index,zone)===true;
}

export function resolveZoneRecord(zones, value, {allowPartial=true}={}) {
    const original = cleanZoneName(value).toLowerCase();
    if (!original) return null;
    const canonical = viewerZoneName(value).toLowerCase();
    const exact = name => zones.find(zone => [zone.name, zone.viewerName, zone.wikiTitle, ...(zone.aliases || [])]
        .some(alias => cleanZoneName(alias).toLowerCase() === name));
    // Pack-specific aliases take precedence over the compatibility table.
    const record = exact(original) || exact(canonical);
    if (record) return record;
    if(!allowPartial)return null;
    const partial = zones.filter(zone => {
        const name = cleanZoneName(zone.name).toLowerCase();
        return name && (name.includes(original) || original.includes(name));
    });
    return partial.length === 1 ? partial[0] : null;
}

// A /who line supplies both a readable zone name and a client short name.
// Prefer a verified catalog identity, retaining the readable name when a new
// zone's archive ID has not reached the catalog yet.
export function loggedZoneName(zones,value,shortName='') {
    const record=(shortName&&resolveZoneRecord(zones,shortName,{allowPartial:false}))||resolveZoneRecord(zones,value,{allowPartial:false});
    return record?.name||sebilisZone(value)?.title||cleanZoneName(value)||cleanZoneName(shortName);
}

// A /who short name identifies the actual client archive. Retain it instead
// of replacing it with a display label shared by multiple historical maps.
// The small optional viewerId is an explicit catalog preference for display-
// only zone lines; it never overrides a verified alternate short name.
export function viewerZoneTarget(zones,value,shortName='') {
    const record=resolveZoneRecord(zones,value);
    if(!record)return shortName?'':viewerZoneName(value);
    const aliases=(record.aliases||[]).map(alias=>cleanZoneName(alias).toLowerCase());
    const owners=alias=>zones.filter(zone=>[zone.name,zone.viewerName,zone.wikiTitle,...(zone.aliases||[])].some(value=>cleanZoneName(value).toLowerCase()===alias));
    const verified=id=>{const direct=owners(id);return /^[a-z0-9][a-z0-9_]*$/.test(id)&&(direct.length===0||direct.length===1&&direct[0]===record)&&viewerArchiveIds(id).some(alias=>aliases.includes(alias)&&owners(alias).length===1&&owners(alias)[0]===record);};
    if(shortName){const id=cleanZoneName(shortName).toLowerCase();return verified(id)?id:'';}
    const observed=cleanZoneName(value).toLowerCase();if(owners(observed).length>1)return '';if(verified(observed))return observed;
    const preferred=String(record.viewerId||'').toLowerCase();if(verified(preferred))return preferred;
    const group=archiveGroups.find(group=>group.some(id=>aliases.includes(id)));if(group&&verified(group[0]))return group[0];
    // Public categorized zones added by the producer have no invented viewer
    // metadata. Their one unambiguous literal /who alias identifies the archive;
    // the viewer still checks the actual local file and zone header before use.
    if(!record.viewerName){
        const ids=[...new Set(aliases.filter(verified))];
        if(ids.length===1)return ids[0];
        if(aliases.some(id=>/^[a-z0-9][a-z0-9_]*$/.test(id)))return '';
    }
    return record.viewerName||record.name||viewerZoneName(value);
}
