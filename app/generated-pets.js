// Exact union of published EQEmu pet-name versions, not an NPC type detector.
// The original algorithm admits endings removed by the later name filters.
// See docs/GENERATED_PET_NAMES.md for pinned sources and exhaustive counts.
import { normalizeWikiIdentity } from './wiki-identity.js';
export const GENERATED_PET_SOURCES = Object.freeze([
    Object.freeze({version:'legacy-table',commit:'876335bb54a5ef0c9f7954a0c4b1d1bc51e27e5c',path:'zone/pets.cpp',symbol:'GetRandPetName',count:559}),
    Object.freeze({version:'original-algorithm',commit:'d59931dc4db8879f55fbf2760c59b17941260c0a',path:'zone/pets.cpp',symbol:'GetRandPetName',count:1183}),
    Object.freeze({version:'filtered-algorithm',commit:'4aceae18b94ffaafc08e2b17bc41cd72c77f795d',path:'zone/pets.cpp',symbol:'GetRandPetName',count:1119})
]);
export const GENERATED_PET_SOURCE = GENERATED_PET_SOURCES.map(source=>source.commit).join('+')+':zone/pets.cpp:GetRandPetName';
const generated = new Set();
for (const first of ['g','j','k','l','v','x','z']) for (const second of ['', 'ab','ar','as','eb','en','ib','ob','on']) for (const third of ['', 'an','ar','ek','ob']) for (const fourth of ['er','ab','n','tik']) {
    // Both algorithm versions force tik when the optional parts are empty.
    // The original version otherwise contains every later algorithm output.
    if (!second && !third && fourth !== 'tik') continue;
    generated.add(first + second + third + fourth);
}
// These seven published table entries cannot be formed by either algorithm.
for(const name of ['Gobaber','Gotik','Jebarar','Jonnarn','Lasik','Vanikk','Venar'])generated.add(normalizeWikiIdentity(name));
export function listGeneratedPetNames(){return [...generated].map(name=>name[0].toUpperCase()+name.slice(1)).sort();}
export function isGeneratedPetName(name) { return generated.has(normalizeWikiIdentity(name)); }
export function isOwnedPetName(name){
    const label=normalizeWikiIdentity(name).replace(/[.!?,;:]+$/,'').replace(/^(?:the )?corpse of /,'').replace(/(?:'s corpse| \(corpse\))$/,'').trim();
    // NPC-controlled pets can be labelled "a loathling lich pet" without a
    // possessive owner. Only the final whole token identifies this explicit
    // label; petal, carpet, Pet Rock and pet-prefixed monster names stay intact.
    return /^[\p{L}\p{N}][\p{L}\p{N}' .-]{0,183} pet$/u.test(label);
}
export function classifyNpcEvidence(name, resolution = {}) {
    // An explicit pet label identifies a pet even if a stale local catalog
    // contains the same display name. The classification contains no owner identity.
    if(isOwnedPetName(name))return {eligible:false,reason:'owned-pet',heuristic:false};
    const generatedName=isGeneratedPetName(name);
    // Generic title presence may describe an item or another page type. Only
    // positive NPC membership can override a finite generated-name match.
    // Existing direct callers with a positive assertion omit typed metadata.
    if (resolution.membership === 'present' && (!generatedName || resolution.typed !== false)) return {eligible:true,reason:'known-npc',heuristic:false};
    if (resolution.membership === 'ambiguous') return {eligible:true,reason:'ambiguous-npc',heuristic:false};
    return generatedName ? {eligible:false,reason:'generated-pet',heuristic:true,source:GENERATED_PET_SOURCE} : {eligible:true,reason:'unclassified-npc',heuristic:false};
}
