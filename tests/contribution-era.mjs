import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONTRIBUTION_ERA_CUTOVER_AT,getCurrentContributionEra,publicationEraAtTime,contributionEraForCandidate,defaultBrowseEra} from '../app/contribution-era.js';
import {createContributionQueue} from '../app/contribution-queue.js';
import {CONTRIBUTION_QUEUE_KEY,logContributionObservation} from '../app/contribution-evidence.js';
import {normalizeContributionCandidate,buildContributionDraft,extractContributionBlueprints,patchContributionPrimary} from '../app/contribution-model.js';

const cutoff=Date.parse(CONTRIBUTION_ERA_CUTOVER_AT),before=cutoff-1,after=cutoff+1;
assert.equal(CONTRIBUTION_ERA_CUTOVER_AT,'2026-12-08T00:01:38Z');
assert.equal(getCurrentContributionEra(before),'Classic Era');assert.equal(getCurrentContributionEra(cutoff),'Kunark Era');assert.equal(getCurrentContributionEra(after),'Kunark Era');
assert.equal(defaultBrowseEra('Classic',before),'Classic');assert.equal(defaultBrowseEra('Classic',after),'Kunark');assert.equal(defaultBrowseEra(undefined,after),'Kunark');assert.equal(defaultBrowseEra('Kunark Era',after),'Kunark');assert.equal(defaultBrowseEra('Velious',after),'Velious');
assert.equal(contributionEraForCandidate({},{now:after}),'Kunark Era');
assert.equal(contributionEraForCandidate({era:'Classic Era',createdAt:new Date(after).toISOString()},{now:after}),'Classic Era','An authored era takes precedence over the default');
assert.equal(contributionEraForCandidate({fields:{era:{value:'Velious Era',confirmed:true}}},{now:after}),'Velious Era');
assert.equal(contributionEraForCandidate({id:'legacy',era:'',evidence:[{at:new Date(after).toISOString()}]},{now:after,legacy:true}),'Classic Era','Fresh evidence cannot redetermine an undated legacy draft');
assert.equal(contributionEraForCandidate({id:'new',createdAt:new Date(cutoff).toISOString()},{now:after,legacy:true}),'Kunark Era');
assert.equal(contributionEraForCandidate({capturedAt:new Date(before).toISOString()},{now:after}),'Classic Era');
assert.equal(contributionEraForCandidate({evidence:[{at:new Date(after).toISOString()},{capturedAt:new Date(before).toISOString()}]},{now:after}),'Classic Era','Undated new proposals use their earliest immutable evidence');
for(const kind of ['item','npc','zone','spell']){
    assert.equal(normalizeContributionCandidate({kind,name:'Synthetic '+kind,createdAt:new Date(after).toISOString()}).era,'Kunark Era');
    assert.equal(normalizeContributionCandidate({id:'legacy-'+kind,kind,name:'Synthetic '+kind,era:''}).era,'Classic Era');
}

const pack={meta:{wikiEntitiesComplete:true,currentEra:'Classic'},wikiEntities:{items:[],npcs:[],titles:[]},items:[],npcs:[],zones:[]};
let clock=before;const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
const options={storage,getPack:()=>pack,now:()=>clock,autoReconcile:false};let queue=createContributionQueue(options);
const first=queue.add({kind:'item',name:'Synthetic Earlier Token'},true);assert.equal(first.era,'Classic Era');assert.equal(first.createdAt,new Date(before).toISOString());
clock=after;
const fresh=queue.add({kind:'item',name:'Synthetic New Token',browseEra:'Classic'},true);assert.equal(fresh.era,'Kunark Era','New manual work is independent of a stale catalog or Classic browse filter');
assert.equal(fresh.createdAt,new Date(after).toISOString());assert.equal(JSON.parse(values.get(CONTRIBUTION_QUEUE_KEY)).candidates.find(candidate=>candidate.id===fresh.id).era,'Kunark Era','The era is persisted at creation');
assert.equal(queue.add({kind:'item',name:'Synthetic Authored Token',era:'Velious Era'},true).era,'Velious Era');

const log=(name,at)=>logContributionObservation({type:'loot',item:name,source:'Unknown',sourceEvidence:{kind:'unknown'}},{live:true,at,cursor:Math.max(1,at-before+1),logId:'synthetic-era',zone:''},{now:at});
const oldObservation=log('Synthetic Delayed Token',before);assert.equal(oldObservation.era,'Classic Era');
assert.equal(queue.consume(oldObservation,{replaying:true}).era,'Classic Era','A pre-cutover capture replayed now remains Classic');
const newObservation=log('Synthetic Live Token',cutoff);assert.equal(newObservation.era,'Kunark Era');assert.equal(queue.consume(newObservation).era,'Kunark Era');
const earlierAgain=log(first.name,after);queue.consume(earlierAgain);assert.equal(queue.snapshot().find(candidate=>candidate.id===first.id).era,'Classic Era','Later log evidence never retcons the first era');
const malformedOrigin=queue.add({kind:'item',name:'Synthetic Old OCR Token',createdAt:'invalid',evidence:{id:'old-ocr',kind:'ocr',capturedAt:new Date(before).toISOString()}},true);assert.equal(malformedOrigin.era,'Classic Era','A valid earlier capture survives an invalid optional creation timestamp');
queue=createContributionQueue(options);assert.equal(queue.snapshot().find(candidate=>candidate.id===fresh.id).era,'Kunark Era');assert.equal(queue.snapshot().find(candidate=>candidate.id===first.id).era,'Classic Era');

const legacy={id:'legacy-blank',kind:'item',name:'Synthetic Legacy Token',title:'Synthetic Legacy Token',era:'',status:'needs-review',fields:{},sources:[],relations:[],evidence:[]};
const legacyDisk=new Map([[CONTRIBUTION_QUEUE_KEY,JSON.stringify({schemaVersion:1,candidates:[legacy]})]]);
const legacyQueue=createContributionQueue({...options,storage:{getItem:key=>legacyDisk.get(key),setItem:(key,value)=>legacyDisk.set(key,value)}});
assert.equal(legacyQueue.snapshot()[0].era,'','Reading a legacy blank does not author a new era');
legacyQueue.consume(log(legacy.name,after));const legacyAfter=legacyQueue.snapshot()[0];assert.equal(legacyAfter.era,'');assert.equal(contributionEraForCandidate(legacyAfter,{legacy:true,now:after}),'Classic Era');

const blueprints={revision:1,entries:{item:{text:'<onlyinclude>{{Itempage\n|itemname=ITEM_NAME\n|statsblock=\n}}</onlyinclude>'}}};
const built=buildContributionDraft({...fresh,fields:{statLines:{value:['AC: 3'],confirmed:true}}},blueprints,{now:after});assert.match(built.text,/^\{\{Kunark Era\}\}/);
assert.equal(publicationEraAtTime(before),'Classic Era');assert.equal(publicationEraAtTime(cutoff),'Kunark Era');
const zoneBlueprint=extractContributionBlueprints(readFileSync(new URL('./fixtures/zone-page-blueprint.wiki',import.meta.url),'utf8'),1).entries.zone;
const allBlueprints={...blueprints,entries:{...blueprints.entries,zone:zoneBlueprint,npc:{text:'{{Namedmobpage|name=?}}'},raid:{text:'{{Namedmobpage|name=?}}'},spell:{text:'{{Spellpage|spellname=?|description=?|classes=?|items_with_effect=?}}'}}};
for(const kind of ['item','npc','zone','spell']){
    const older={id:'older-'+kind,kind,name:'Synthetic Earlier '+kind,era:'Classic Era',createdAt:new Date(before).toISOString(),fields:{...(kind==='zone'?{raidAvailability:{value:'unknown',confirmed:true}}:{})}};
    assert.match(buildContributionDraft(older,allBlueprints).text,/^\{\{Classic Era\}\}/m,'Historical source reconstruction retains its authored era without a publication clock');
    assert.match(buildContributionDraft(older,allBlueprints,{publicationAt:before}).text,/^\{\{Classic Era\}\}/m);
    assert.match(buildContributionDraft(older,allBlueprints,{publicationAt:cutoff}).text,/^\{\{Kunark Era\}\}/m,'Every new page published at the cutover uses Kunark regardless of capture/authored era');
    assert.match(buildContributionDraft({...older,era:'Velious Era'},allBlueprints,{publicationAt:after}).text,/^\{\{Kunark Era\}\}/m,'Private draft overrides cannot change the current publication era');
}
const classic='{{Classic Era}}\n<onlyinclude>{{Itempage\n|itemname=Synthetic Classic Token\n|statsblock=AC: 3\n|dropsfrom=?\n}}</onlyinclude>\n';
const changed=patchContributionPrimary(classic,{kind:'item',name:'Synthetic Classic Token',era:'Kunark Era',instance:'normal',sources:[{npc:'a synthetic keeper',zone:'Synthetic Vale',instance:'normal',confirmed:true}]});
assert.match(changed.text,/^\{\{Classic Era\}\}/);assert.doesNotMatch(changed.text,/\{\{Kunark Era\}\}/,'Updating an existing Classic page never relabels its authored era');
console.log('Contribution era cutover: exact boundary, independent browse default, private manual/log/OCR provenance, strict current-era new-page publication and existing article preservation passed.');
