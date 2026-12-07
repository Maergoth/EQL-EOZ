import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {GENERATED_PET_SOURCES,listGeneratedPetNames,isGeneratedPetName,classifyNpcEvidence} from '../app/generated-pets.js';
import {collectDropObservation} from '../app/drop-observations.js';
import {EQLogParser} from '../app/parser.js';
import {createContributionQueue} from '../app/contribution-queue.js';
import {createWikiResolver} from '../app/wiki-identity.js';

// Independent enumeration of every upstream RNG input and each possible
// replacement branch. Model the C++ assignments, rather than filtering names
// with the implementation's predicate. Public source commits are in metadata.
const first=['G','J','K','L','V','X','Z'],second=[null,'ab','ar','as','eb','en','ib','ob','on'],third=[null,'an','ar','ek','ob'],fourth=['er','ab','n','tik'];
function reference(filtered){
    const names=new Set();
    for(let input=0;input<1260;input++){
        let choice=input;
        const a=first[choice%7];choice=Math.floor(choice/7);
        const b=second[choice%9];choice=Math.floor(choice/9);
        const c=third[choice%5];choice=Math.floor(choice/5);
        let endings=[fourth[choice%4]];
        if(b===null&&c===null)endings=['tik'];
        if(filtered&&c==='ek'&&endings.includes('tik'))endings=['er','ab','n'];
        if(filtered&&a==='L'&&b==='as'&&c===null&&endings.includes('er'))endings=['ab','n'];
        for(const end of endings)names.add(a+(b??'')+(c??'')+end);
    }
    return names;
}
const modern=reference(true),original=reference(false),tableOnly=['Gobaber','Gotik','Jebarar','Jonnarn','Lasik','Vanikk','Venar'];
assert.equal(modern.size,1119);assert.equal(original.size,1183);
assert([...modern].every(name=>original.has(name)),'The original algorithm contains every modern output');
assert(tableOnly.every(name=>!original.has(name)),'Only the seven published table exceptions extend the algorithm');
const expected=[...new Set([...modern,...original,...tableOnly])].sort(),actual=listGeneratedPetNames();
assert.equal(expected.length,1190);assert.deepEqual(actual,expected,'Every upstream result is included and no extra name is invented');
assert.deepEqual(GENERATED_PET_SOURCES.map(source=>source.count),[559,1183,1119]);
for(const name of expected){
    assert(isGeneratedPetName(name));assert(isGeneratedPetName(name.toUpperCase()));
    assert.equal(isGeneratedPetName('a '+name),false);assert.equal(isGeneratedPetName(name+' Guardian'),false);assert.equal(isGeneratedPetName(name+'2'),false);
}
for(const name of ['Gektik','Laser',...tableOnly])assert(isGeneratedPetName(name),'Historical outputs remain protected after upstream stops generating them');
for(const name of ['Ger','Gn','Abertik','SyntheticObserver','X','Gtik!'])assert.equal(isGeneratedPetName(name),false,'Unrelated names and invalid short outputs are not guessed');
assert.equal(classifyNpcEvidence('Gektik',{membership:'missing'}).eligible,false);
assert.equal(classifyNpcEvidence('Gektik',{membership:'present'}).eligible,true,'A positively resolved real wiki NPC retains its identity');
assert.equal(classifyNpcEvidence('Gektik',{membership:'ambiguous'}).eligible,true,'Ambiguous identities retain their separate review path');
const changed=listGeneratedPetNames();changed.pop();assert.equal(listGeneratedPetNames().length,1190,'A caller cannot mutate the shared classification set');

const at=Date.UTC(2026,11,7,12),pack={meta:{wikiEntitiesComplete:true},wikiEntities:{items:[],npcs:[],titles:['Synthetic Vale']},zones:[{name:'Synthetic Vale'}]},parser=new EQLogParser(),queue=createContributionQueue({storage:null,getPack:()=>pack,now:()=>at});
const parse=body=>parser.parse(`[${new Date(at).toISOString()}] ${body}`);
parse('You have entered Synthetic Vale.');
const death=parse('Gektik has been slain by a synthetic keeper!'),context={live:true,at,cursor:1,zone:parser.zone,logId:'synthetic-historical-pet',pack};
assert.equal(queue.consumeLog(death,context).candidate,null,'Historical generated deaths do not create monster drafts');
assert.equal(collectDropObservation(death,context,{now:at}),null,'Historical generated deaths do not enter the public NPC outbox');
const loot=parse("You looted a Synthetic Recovery Token from Gektik's corpse."),observation=collectDropObservation(loot,{...context,cursor:2},{now:at});
assert.equal(observation.npc,'');assert.equal(observation.sourceKind,'unknown');assert.equal(observation.item,'Synthetic Recovery Token','Dropping an uncertain pet source preserves the item observation');

const itemOnly={...pack,items:[{name:'Gektik',wikiTitle:'Gektik'}],wikiEntities:{...pack.wikiEntities,items:['Gektik'],titles:['Synthetic Vale','Gektik']}};
const itemResolution=createWikiResolver(itemOnly).resolve('npc','Gektik');
assert.equal(itemResolution.membership,'present','Generic title presence keeps its existing page-presence meaning');assert.equal(itemResolution.typed,false);
assert.equal(classifyNpcEvidence('Gektik',itemResolution).eligible,false,'An item title cannot establish a generated-name actor as an NPC');
assert.equal(collectDropObservation(death,{...context,pack:itemOnly},{now:at}),null,'An item-only generated-name collision cannot enter the NPC death outbox');
const itemSource=collectDropObservation(loot,{...context,pack:itemOnly,cursor:2},{now:at});assert.equal(itemSource.npc,'');assert.equal(itemSource.sourceKind,'unknown');
const itemQueue=createContributionQueue({storage:null,getPack:()=>itemOnly,now:()=>at});assert.equal(itemQueue.consumeLog(death,context).candidate,null,'An item-only title hit cannot create a generated-name monster draft');
for(const npcPack of [{...itemOnly,wikiEntities:{...itemOnly.wikiEntities,npcs:['Gektik']}},{...itemOnly,npcs:[{name:'Gektik',wikiTitle:'Gektik'}]}]){
    const resolved=createWikiResolver(npcPack).resolve('npc','Gektik');assert.equal(resolved.membership,'present');assert.equal(resolved.typed,true);
    assert.equal(classifyNpcEvidence('Gektik',resolved).eligible,true,'Flat and rich positive NPC records retain the identity exception');
    assert.equal(collectDropObservation(death,{...context,pack:npcPack},{now:at}).npc,'Gektik');
    assert.equal(collectDropObservation(loot,{...context,pack:npcPack,cursor:2},{now:at}).npc,'Gektik');
}
const ambiguousPack={...pack,npcs:[{name:'Gektik',wikiTitle:'Gektik'},{name:'Gektik',wikiTitle:'GEktik'}]};
assert.equal(createWikiResolver(ambiguousPack).resolve('npc','Gektik').membership,'ambiguous');
assert.equal(collectDropObservation(death,{...context,pack:ambiguousPack},{now:at}),null,'An ambiguous generated NPC stays out of new automatic outbox batches');
const ambiguousLoot=collectDropObservation(loot,{...context,pack:ambiguousPack,cursor:2},{now:at});assert.equal(ambiguousLoot.npc,'');assert.equal(ambiguousLoot.sourceKind,'unknown');assert.equal(ambiguousLoot.item,'Synthetic Recovery Token');
const aliasAmbiguous={...pack,npcs:[{name:'Shared Keeper Alias',wikiTitle:'Gektik'},{name:'Shared Keeper Alias',wikiTitle:'Forest Warden'}]};
assert.equal(createWikiResolver(aliasAmbiguous).resolve('npc','Shared Keeper Alias').membership,'ambiguous');
const aliasDeath={type:'kill',victim:'Shared Keeper Alias'},aliasLoot={type:'loot',source:'Shared Keeper Alias',item:'Synthetic Recovery Token',sourceEvidence:{kind:'explicit-corpse'}};
assert.equal(collectDropObservation(aliasDeath,{...context,pack:aliasAmbiguous},{now:at}),null,'A non-generated alias cannot hide a generated ambiguous destination');
const aliasUnknownLoot=collectDropObservation(aliasLoot,{...context,pack:aliasAmbiguous},{now:at});assert.equal(aliasUnknownLoot.npc,'');assert.equal(aliasUnknownLoot.sourceKind,'unknown');
const ownerAlias={...pack,npcs:[{name:'Shared Keeper Alias',wikiTitle:"A synthetic keeper's pet"}]};
assert.equal(collectDropObservation(aliasDeath,{...context,pack:ownerAlias},{now:at}),null,'A canonical owner-labelled pet cannot hide behind an ordinary alias');
const ownerLoot=collectDropObservation(aliasLoot,{...context,pack:ownerAlias},{now:at});assert.equal(ownerLoot.npc,'');assert.equal(ownerLoot.sourceKind,'unknown');assert(!JSON.stringify(ownerLoot).includes("keeper's pet"));
const verifiedAlias={...pack,npcs:[{name:'Shared Keeper Alias',wikiTitle:'Gektik'}]};
assert.equal(collectDropObservation(aliasDeath,{...context,pack:verifiedAlias},{now:at}).npcTitle,'Gektik','A positive typed NPC alias retains the genuine-monster exception');
assert.equal(collectDropObservation(aliasLoot,{...context,pack:verifiedAlias},{now:at}).npcTitle,'Gektik');

const cli=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/list-generated-pet-names.mjs',import.meta.url))],{encoding:'utf8'}));
assert.equal(cli.count,1190);assert.deepEqual(cli.names,expected);assert.deepEqual(cli.sources,GENERATED_PET_SOURCES);
console.log('Generated pets: exhaustive historical/current EQEmu union, exact boundaries, typed NPC exceptions versus generic title collisions, independent CLI and contribution/outbox exclusion passed.');
