import {esc} from './plan-markup.js';

// Only a literal scroll title is loot. A spell effect, an NPC description
// or an entry in the level index alone can never establish a drop.
export function isSpellScroll(title) {
    return typeof title === 'string' && title.length <= 240 && /^Spell: \S/.test(title)
        && title === title.trim() && !/[\x00-\x1f<>\[\]{}|]/.test(title);
}

export function spellLevel({min,max}) {
    return min ? 'Level '+(min === max ? min : min+'-'+max) : '';
}

export function groupSpellLoot(npc, drops, observations, levels) {
    const items = [], scrolls = new Map();
    function add(name, item, observed = false) {
        if (!isSpellScroll(name)) return;
        const entry = levels?.[name];
        const min = entry?.min, max = entry?.max;
        const valid = Number.isInteger(min) && Number.isInteger(max) && min > 0 && max >= min && max <= 255;
        const wikiTitle = typeof entry?.wikiTitle === 'string' ? entry.wikiTitle.trim() : '';
        // Only the verified effect article can establish an alias. Insertion
        // order gives a rich card priority over authored and reported rows.
        const identity = wikiTitle ? 'wiki:'+wikiTitle : 'name:'+name;
        if (!scrolls.has(identity)) scrolls.set(identity, {name, item, observed, wikiTitle, ...(valid ? {min,max} : {})});
    }
    for (const item of drops) {
        if (isSpellScroll(item.name)) add(item.name, item);
        else items.push(item);
    }
    if (Array.isArray(npc.spellLoot)) for (const name of npc.spellLoot) add(name);
    // Observation buckets can include other zones, unknown instances and
    // similarly named mobs. Never merge them into the catalog or item sources.
    const reports = observations?.[npc.name];
    const instance = npc.raidInstance === true ? 'raid' : npc.instanceType || 'normal';
    if (npc.zone && (instance === 'normal' || instance === 'raid') && Array.isArray(reports)) for (const report of reports) {
        if (report?.zone !== npc.zone || report.instance !== instance || !Array.isArray(report.items)) continue;
        for (const row of report.items) {
            if (Number.isSafeInteger(row?.reports) && row.reports > 0) add(row.item, undefined, true);
        }
    }
    const spells = [...scrolls.values()].sort((a,b) => (a.min ?? Infinity) - (b.min ?? Infinity) || a.name.localeCompare(b.name));
    let min = Infinity, max = 0;
    for (const row of spells) if (row.min) {
        min = Math.min(min,row.min);
        max = Math.max(max,row.max);
    }
    const label = max ? spellLevel({min,max})+' Spells' : 'Spells';
    return {items, spells, label:spells.length ? label : ''};
}

// The owner transfers rich scroll cards through the existing lazy item broker.
// Their indices follow the regular items so that hover, save and open still
// refer to the same card. No observation is turned into a synthetic item.
export function intelLootResponse(items, spells, summary) {
    const cards = items.map(summary);
    const rows = spells.map(({name, item, observed, min, max}) => {
        if (!item) return {name, observed, min, max};
        const itemIndex = cards.length;
        cards.push({...summary(item),spellLevel:spellLevel({min,max}) || 'Spell scroll'});
        return {itemIndex};
    });
    return {items:cards, total:items.length, spells:rows};
}

export function spellRows(spells, renderCard, renderLink) {
    return spells.map(row => {
        if (row.item || Number.isInteger(row.itemIndex)) return renderCard(row);
        const level = row.min ? `<span class="spell-level">L${esc(row.min)}${row.max !== row.min ? '–'+esc(row.max) : ''}</span>` : '';
        const observed = row.observed ? '<small>Observed</small>' : '';
        return `<div class="spell-row">${renderLink(row, esc(row.name.slice(7)))}${level}${observed}</div>`;
    }).join('');
}
