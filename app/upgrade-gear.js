import { CHARACTER_SLOTS, characterBaseItemName, characterSlotKinds } from './character-model.js';
import { parseCharacterClasses } from './character-class-picker.js';
import { defaultBrowseEra } from './contribution-era.js';
import { itemMatchesClasses } from './item-browse.js';
import { scaledItemStats } from './item-scaling.js';
import { itemExportBaseIdentity, normalizeWikiIdentity } from './wiki-identity.js';

const positions=CHARACTER_SLOTS.filter(slot=>slot.id!=='ammo');
const eras=['Classic','Kunark','Velious','Luclin','Planes of Power','Legacy of Ykesha','Lost Dungeons of Norrath','Gates of Discord','Omens of War'];
const eraIndex=era=>eras.indexOf(String(era||'').trim().replace(/ Era$/,''));
const list=value=>Array.isArray(value)?value:[];
const key=name=>normalizeWikiIdentity(characterBaseItemName(name));
const token=value=>String(value||'').toUpperCase().replace(/[\s_-]/g,'');
const races={HUMAN:'HUM',BARBARIAN:'BAR',ERUDITE:'ERU',WOODELF:'ELF',HIGHELF:'HIE',DARKELF:'DEF',HALFELF:'HEF',DWARF:'DWF',TROLL:'TRL',OGRE:'OGR',HALFLING:'HFL',GNOME:'GNM',IKSAR:'IKS',VAHSHIR:'VAH',FROGLOK:'FRG',DRAKKIN:'DRK'};
const raceCode=value=>races[token(value)]||token(value);

function raceAllowed(rule,race){
    if(!rule||/^all$/i.test(rule))return true;
    if(!race||/^none$/i.test(rule))return false;
    const except=/^all\s+except\b/i.test(rule);
    const codes=rule.replace(/^all\s+except\b/i,'').replace(/\b(wood|high|half|dark)\s+elf\b|\bvah\s+shir\b/gi,raceCode)
        .split(/[\s,;|/]+/).filter(Boolean).map(raceCode);
    return codes.length>0&&(except?!codes.includes(race):codes.includes(race));
}

// Some legacy catalogs retain these stats only in literal card rows.
// Only accept fully numeric stat lines. Never infer an effect from lore,
// spell descriptions or upgraded examine text.
function combatStats(stats,lines){
    const labels={attack:'ATK',atk:'ATK',accuracy:'ACCURACY',avoidance:'AVOIDANCE',haste:'HASTE'};
    const extra=new Map();
    for(const line of lines){
        if(!/\b(?:attack|atk|accuracy|avoidance|haste|sv\.\s*(?:magic|cold|disease|fire|poison)):/i.test(line))continue;
        if(!/^(?:(?:str|sta|agi|dex|wis|int|cha|hp|ac|mana|hp regen|sv (?:magic|cold|disease|fire|poison|void)|attack|atk|accuracy|avoidance|haste|sv\.\s*(?:magic|cold|disease|fire|poison)):\s*[+-]?\d+(?:\.\d+)?%?(?:\s+|$))+$/i.test(line))continue;
        for(const [,name,n] of line.matchAll(/\b(attack|atk|accuracy|avoidance|haste|sv\.\s*(?:magic|cold|disease|fire|poison)):\s*([+-]?\d+(?:\.\d+)?)/gi)){
            const k=labels[name.toLowerCase()]||name.toUpperCase().replace(/^SV\.\s*/,'SV_');
            extra.set(k,extra.has(k)&&extra.get(k)!==Number(n)?null:Number(n));
        }
    }
    for(const [k,v] of extra)if(!Object.hasOwn(stats,k)&&v!==null)stats[k]=v;
}

function baseGear(item){
    const name=characterBaseItemName(item?.name||item?.wikiTitle);
    if(!name||/\(Exaltation\)$/i.test(name)||item.itemRole==='exaltation')return null;
    const lines=list(item.displayLines).filter(line=>typeof line==='string').map(line=>line.trim());
    const details=list(item.details);
    const detail=label=>details.find(row=>row?.label?.toLowerCase()===label)?.value;
    const flags=lines.filter(line=>!line.includes(':')).concat(detail('flags')||'').join(' ');
    if(/\b(?:AUGMENTATION|CONSUMABLE|FOOD|DRINK)\b/i.test(flags))return null;
    const slots=characterSlotKinds(item.slots);
    const classes=list(item.classes).map(token);
    const skill=String(item.skill||detail('skill')||lines.find(line=>/^Skill:/i.test(line))||'')
        .replace(/^Skill:\s*/i,'').replace(/\s+(?:Atk\s+|Attack\s+)?Delay:.*/i,'').trim();
    const twoHanded=item.twoHanded===true||/^(?:2H\b|(?:two|2)[ -]?hand)/i.test(skill);
    const lore=item.lore===true||item.loreEquipped===true||/\bLORE\b/i.test(flags);
    const raceRule=String(list(item.races).join(' ')||detail('race')||lines.find(line=>/^Race:/i.test(line))||'').replace(/^Race:\s*/i,'').trim();
    // Requirements embedded in click, proc and spell lines govern that effect only.
    const levelText=item.requiredLevel??detail('required level')??lines.find(line=>/^Required level\b/i.test(line));
    const requiredLevel=levelText==null?0:Number(String(levelText).replace(/^Required level(?:\s+of)?\s*:?\s*/i,'').replace(/\.$/,''));
    const stats=scaledItemStats(item,0,{fraction:0,amplified:false});
    combatStats(stats,lines);
    if(!Object.keys(stats).some(stat=>stat!=='WT'&&Number.isFinite(stats[stat])))return null;
    if((stats.DMG>0)!==(stats.DELAY>0))return null;
    const availability=/\bGM[ -]event\b/i.test(item.notes||'')&&!/\bpossibly\b/i.test(item.notes)?'event':
        item.available===false||item.unavailable===true||/^(?:This item )?(?:no longer (?:obtainable|available|drops)|unobtainable)(?:[.!]|$)/i.test(item.notes||'')?'legacy':'';
    const wikiTitle=item.wikiTitle||name;
    // Catalog rows may repeat the same effect in both representations.
    const hasEffect=item.hasEffect===true||lines.some(line=>/^(?:[\w -]+ )?Effect\s*:\s*(?!none\b)\S/i.test(line))||
        details.some(row=>/^(?:[\w -]+ )?Effect$/i.test(row?.label||'')&&/^(?!none\b)\S/i.test(String(row.value||'').trim()));
    return {item,name,wikiTitle,key:key(wikiTitle),classes,slots,stats,skill,twoHanded,lore,raceRule,requiredLevel,availability,hasEffect};
}

// Cache catalog facts only. Each comparison reads the active character anew.
const cache=new WeakMap();
function indexFor(pack){
    const items=list(pack?.items),version=pack?.meta?.manifestVersion||pack?.meta?.version;
    const prior=cache.get(items);
    if(prior&&prior.length===items.length&&prior.version===version)return prior;
    const records=[],byName=new Map(),titles=new Map();
    for(const item of items){
        if(!item||!list(item.slots).length||item.tier>0||/\+(?:[1-9]|1[01])\s*$/.test(item.name))continue;
        const gear=baseGear(item);
        if(!gear)continue;
        // Match exact names and declared aliases only. Never choose between
        // competing articles based on a fuzzy match or iteration order.
        for(const value of [gear.name,gear.wikiTitle,...list(item.aliases)]){
            const alias=key(value);
            if(!alias)continue;
            if(byName.has(alias)&&byName.get(alias)?.wikiTitle!==gear.wikiTitle)byName.set(alias,null);
            else byName.set(alias,gear);
        }
        titles.set(gear.wikiTitle,gear);
        records.push(gear);
    }
    const index={records,byName,titles,version,length:items.length};
    cache.set(items,index);
    return index;
}

function equippedGear(card,index){
    const identity=card?.catalogIdentity;
    if(!card||identity?.ambiguousWeapon||card.ambiguousWeapon||identity?.match==='fuzzy'||card.wikiMatch==='suggested')return null;
    const title=identity?.wikiTitle||card.wikiTitle;
    const name=characterBaseItemName(title||card.name||card.inventoryOrigin?.baseName);
    if(identity?.match!=='manual'&&index.byName.has(key(name+' (final)'))&&index.byName.get(key(name))?.stats.DMG)return null;
    if(title&&index.titles.has(title))return index.titles.get(title);
    if(index.byName.has(key(name)))return index.byName.get(key(name));
    if(/[^*]\*$/.test(name))return index.byName.get(key(itemExportBaseIdentity(name)))||null;
    // A saved catalog base remains usable when a new pack lacks this article.
    // Never reverse a slider preview, subtract sockets or scale an observed total.
    const measuredBase=(card.observedTier??card.tier)===0&&card.augmentStatus==='none'
        &&!card.augments?.length&&card.observedStatsComplete===true
        &&![card.name,card.observedName].some(name=>/\+(?:[1-9]|1[01])\s*$/.test(name));
    const stats=card.baseStatsComplete===true?card.baseStats:measuredBase?card.observedStats:null;
    return stats?baseGear({...card,stats,displayLines:[],details:[],cardDetails:[]}):null;
}

export function upgradeGear({pack,snapshot,classes=snapshot?.metadata?.classes,race=snapshot?.metadata?.race,
    level=snapshot?.metadata?.level,era=pack?.meta?.currentEra,eraAllowed,emptySlots=[]}={}){
    const index=indexFor(pack),selected=parseCharacterClasses(classes).codes.slice(0,3);
    const currentLevel=Number(level)>0?Number(level):null,currentRace=raceCode(race);
    const limit=eraIndex(era)>=0?eraIndex(era):eraIndex(defaultBrowseEra(pack?.meta?.currentEra));
    const equipment=snapshot?.equipment||{},pending=snapshot?.pendingEquipment||{},inventory=snapshot?.inventoryExport;
    const cards=new Map(list(snapshot?.candidates).map(card=>[card.id,card]));
    const imported=Object.keys(equipment).filter(id=>id!=='charm'&&equipment[id]).length;
    const verifiedEmpty=inventory?.importedAt!=null&&inventory.emptyEquipmentCount===23-imported;
    const worn=new Set();
    for(const id of Object.values(equipment)){
        const card=cards.get(id);
        if(card)worn.add(key(card.wikiTitle||card.name));
    }
    const slots=positions.map(slot=>{
        const id=equipment[slot.id]||pending[slot.id],card=cards.get(id);
        const base=equipment[slot.id]?equippedGear(card,index):null;
        // A retained duplicate (e.g. two matching rings) is a different copy.
        const current=base?{...base,slotId:slot.id}:null;
        if(current)worn.add(current.key);
        return {...slot,current,equipped:Boolean(id),empty:!id&&(verifiedEmpty&&slot.id!=='charm'||emptySlots.includes(slot.id)),
            unresolved:id&&!current?card?.name||'Unknown item':'',options:[]};
    });
    const primary=slots.find(slot=>slot.id==='primary'),secondary=slots.find(slot=>slot.id==='secondary');
    const byKind=new Map(),universal=slots.filter(slot=>slot.universal);
    for(const slot of slots){
        if(!byKind.has(slot.kind))byKind.set(slot.kind,[]);
        byKind.get(slot.kind).push(slot);
    }
    const seen=new Set(),eligible=new Set();
    if(selected.length)for(const gear of index.records){
        const {item,classes,slots:kinds}=gear;
        if(gear.availability||!classes.length||classes.includes('NONE'))continue;
        if(!classes.includes('ALL')&&!selected.some(code=>classes.includes(code)))continue;
        if(!itemMatchesClasses(item,selected)||!raceAllowed(gear.raceRule,currentRace))continue;
        if(!Number.isFinite(gear.requiredLevel)||gear.requiredLevel>(currentLevel??0))continue;
        const eraPosition=eraIndex(item.era);
        if(item.era&&(eraPosition<0||eraPosition>limit||eraAllowed&&!eraAllowed(item.era)))continue;
        if(item.consumable||/^Throwing/i.test(gear.skill)||kinds.every(kind=>kind==='AMMO'))continue;
        if(worn.has(gear.key))eligible.add(gear);
        if(seen.has(gear.key)||gear.lore&&worn.has(gear.key))continue;
        seen.add(gear.key);
        const targets=kinds.includes('ANY')?slots:[...kinds.flatMap(kind=>byKind.get(kind)||[]),...universal];
        for(const slot of targets){
            if(slot.unresolved||slot.current?.key===gear.key)continue;
            // The two Any slots retain passive equipment stats. Equipping a
            // two-hander there never occupies Primary or Secondary.
            if(slot.universal){slot.options.push(gear);continue;}
            if(gear.twoHanded&&slot.id!=='primary')continue;
            if(slot===secondary&&primary.unresolved)continue;
            const other=gear.twoHanded?secondary:slot===secondary&&primary.current?.twoHanded?primary:null;
            // A worn two-hander already accounts for both hands. Otherwise
            // require an actual offhand baseline or a verified empty slot.
            if(other?.unresolved)continue;
            if(other&&!other.current&&!other.empty&&!primary.current?.twoHanded)continue;
            slot.options.push(other?.current?{...gear,displaced:[other.current],displacedSlots:[other.id]}:gear);
        }
    }
    // A table may also display the currently worn piece. It can only be
    // best in slot when this build could select it as a candidate.
    for(const slot of slots){
        if(slot.current)slot.currentEligible=eligible.has(index.titles.get(slot.current.wikiTitle))&&
            (slot.universal||slot.current.slots.includes(slot.kind)||slot.current.slots.includes('ANY'));
    }
    return {slots,classes:selected,race:currentRace,level:currentLevel};
}
