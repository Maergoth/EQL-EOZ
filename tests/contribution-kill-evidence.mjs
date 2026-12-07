import assert from 'node:assert/strict';
import {EQLogParser} from '../app/parser.js';
import {createContributionQueue} from '../app/contribution-queue.js';
import {CONTRIBUTION_QUEUE_KEY,contributionLogLine} from '../app/contribution-evidence.js';
import {collectDropObservation} from '../app/drop-observations.js';
import {buildContributionDraft} from '../app/contribution-model.js';

let clock=Date.UTC(2026,9,24,12),cursor=0;
const pack={meta:{wikiEntitiesComplete:true},wikiEntities:{items:[],npcs:[],titles:['Synthetic Vale']},items:[],npcs:[],zones:[{name:'Synthetic Vale'}]};
const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)},options={storage,getPack:()=>pack,now:()=>clock};
let queue=createContributionQueue(options);const parser=new EQLogParser();parser.setCharacterFromFilename('C:/Synthetic/eqlog_SyntheticHero_server.txt');
const feed=text=>{clock+=1000;const logLine=`[${new Date(clock).toISOString()}] ${text}`,event=parser.parse(logLine),context={live:true,at:clock,cursor:++cursor,zone:parser.zone,logId:'C:/Synthetic/eqlog_SyntheticHero_server.txt',logLine,playerNames:[parser.character,...parser.knownPlayerNames]};return {event,context,result:queue.consumeLog(event,context)};};
feed('You have entered Synthetic Vale.');
for(const text of ['NearbyPlayer begins to cast a spell.','NearbyPlayer begins casting Synthetic Ward.','NearbyPlayer healed SyntheticHero for 100 hit points by Synthetic Light.','You begin casting Synthetic Ward.','You hit a synthetic watcher for 30 points of fire damage by Synthetic Flare.'])assert.equal(feed(text).result.candidate,null,`${text} creates no contribution`);
const considered=feed('a synthetic watcher regards you indifferently (Lvl: 42)');assert.equal(considered.event.type,'consider');assert.equal(considered.result.candidate,null);assert(parser.snapshot().observed.some(npc=>npc.name==='a synthetic watcher'&&npc.level===42),'Intel still receives considers');
assert.equal(queue.snapshot().length,0,'Cast, damage and consider activity creates neither monster nor population reviews');
feed('[50 CLR/MAG/ENC] NearbyPlayer (Human) <Synthetic> ZONE: Synthetic Vale 1595 (synthetic)');
assert.equal(parser.character,'SyntheticHero','A /who row for someone else does not replace the current character');
for(const name of ['NearbyPlayer','SyntheticHero','You']){
    const death=feed(`${name} has been slain by a synthetic watcher!`);assert.equal(death.event.type,'kill');assert.equal(death.event.victimIsPlayer,true);assert.equal(death.result.candidate,null,'A known player death never creates a monster');
}
assert.equal(feed('Gtik has been slain by SyntheticHero!').result.candidate,null,'The exact generated-pet filter still applies');
for(const name of ['A loathling lich pet',"a synthetic lich's pet"]){
    const killedPet=feed(`${name} has been slain by SyntheticHero!`);assert.equal(killedPet.event.isPet,true);assert.equal(killedPet.result.candidate,null);assert.equal(killedPet.result.prompt,null,'NPC-owned pets never request spawn locations');
    assert.equal(parser.snapshot().observed.some(npc=>npc.name===name),false,'NPC-owned pets never enter found NPCs');
}
const killed=feed('a synthetic watcher has been slain by NearbyPlayer!');assert.equal(killed.result.candidate.kind,'npc');assert(killed.result.prompt);assert.equal(killed.result.candidate.evidence.at(-1).logLine,killed.context.logLine);assert.equal(killed.result.candidate.evidence.at(-1).event,'kill');
assert(queue.snapshot().some(candidate=>candidate.kind==='zone'&&candidate.fields.knownNPCs?.value.includes('a synthetic watcher')),'A real nearby monster death can supply a population proposal');
const loot=feed("You looted a Synthetic <Gem> from a synthetic watcher's corpse and sold it for free.");assert.equal(loot.event.type,'loot');assert.equal(loot.result.candidate.name,'Synthetic <Gem>');assert.equal(loot.result.candidate.evidence.at(-1).logLine,loot.context.logLine);assert(!JSON.stringify(loot.result.candidate).includes('C:/Synthetic'));
const prior=queue.snapshot(),restarted=createContributionQueue(options);assert.deepEqual(restarted.snapshot(),prior,'Triggering evidence persists across restart');queue=restarted;
const oldConsider={id:'old-consider',kind:'game-log',owner:'contribution',subject:{kind:'monster',name:'a replayed passive watcher'},input:{event:'consider',zone:'Synthetic Vale'},fields:[{key:'level',value:40}],relations:[{type:'mob-zone',name:'a replayed passive watcher',zone:'Synthetic Vale',evidence:'consider'}]};assert.equal(queue.consume(oldConsider),null,'A journal replay cannot bypass the kill gate');assert(!queue.snapshot().some(candidate=>candidate.name==='a replayed passive watcher'));
assert.equal(queue.consume({...oldConsider,id:'old-zone-consider',subject:{kind:'zone',name:'Synthetic Vale'},relations:[{type:'zone-population',name:'a replayed passive watcher',zone:'Synthetic Vale',evidence:'consider'}]}),null,'A legacy zone record cannot replay considered population either');
const privateLine='[Sat Oct 24 12:00:00 2026] You have slain Synthetic <private evidence>!';
assert.equal(contributionLogLine(privateLine+'\nA private surrounding chat line.'),privateLine);assert.equal(contributionLogLine('a'.repeat(3000)).length,2048);
const telemetry=collectDropObservation(killed.event,{...killed.context,pack,sessionId:'synthetic-session'},{now:clock});assert(telemetry);assert.doesNotMatch(JSON.stringify(telemetry),/logLine|has been slain|C:\/Synthetic|NearbyPlayer/,'The minimal hourly outbox still excludes raw evidence and player names');
const blueprint={revision:1,entries:{item:{text:'<onlyinclude>{{Itempage\n|itemname=ITEM_NAME\n|statsblock=\n}}</onlyinclude>'}}};
const draft=buildContributionDraft({kind:'item',name:'Synthetic Gem',title:'Synthetic Gem',fields:{},sources:[],evidence:[{kind:'game-log',event:'loot',logLine:privateLine}]},blueprint);assert(draft.text);assert.doesNotMatch(draft.text,/private evidence|has been slain|logLine/,'Triggering log evidence is never item-page wikicode');

const relation=(name,evidence)=>({type:'zone-population',name,zone:'Synthetic Vale',evidence,confirmed:false});
const base={kind:'npc',name:'a passive watcher',title:'a passive watcher',zone:'Synthetic Vale',fields:{level:{value:40,confirmed:false}},sources:[],relations:[relation('a passive watcher','consider')],evidence:[{kind:'game-log',event:'consider',id:'old',text:'Log consider: a passive watcher'}],status:'needs-review'};
const preserved=[{id:'killed',relations:[...base.relations,relation('a passive watcher','kill')],evidence:[{kind:'game-log',event:'kill'}]},{id:'corpse',relations:[relation('a passive watcher','explicit-corpse')]},{id:'ocr',evidence:[{kind:'ocr',text:'Explicit screenshot'}]},{id:'manual',manual:true},{id:'edited',fields:{level:{value:41,edited:true}}},{id:'partial',status:'partial',planId:'saved-plan'},{id:'confirmed',matchesReviewed:true},{id:'ambiguous-legacy',evidence:[{kind:'game-log',text:'Observed monster: a passive watcher'}]}].map((patch,index)=>({...structuredClone(base),name:`a preserved watcher ${index}`,title:`a preserved watcher ${index}`,...patch}));
const zone={id:'zone',kind:'zone',name:'Synthetic Vale',title:'Synthetic Vale',zone:'Synthetic Vale',status:'needs-review',fields:{knownNPCs:{value:['a passive watcher','a killed watcher'],confirmed:false},knownLoot:{value:['Synthetic Gem'],confirmed:false}},sources:[],relations:[relation('a passive watcher','consider'),relation('a killed watcher','consider'),relation('a killed watcher','kill'),{type:'zone-loot',name:'Synthetic Gem',zone:'Synthetic Vale',evidence:'loot'}],evidence:[{kind:'game-log',event:'zone',text:'A legitimate visit'},{kind:'game-log',event:'loot',text:'A legitimate loot observation'}]};
const legacy=[{...base,id:'passive'},zone,...preserved],disk=new Map([[CONTRIBUTION_QUEUE_KEY,JSON.stringify({schemaVersion:1,candidates:legacy})]]);let fail=false;
const legacyStorage={getItem:key=>disk.get(key),setItem:(key,value)=>{if(fail)throw Error('Synthetic disk failure');disk.set(key,value);}},legacyOptions={...options,storage:legacyStorage,autoReconcile:false};
let migration=createContributionQueue(legacyOptions);const before=disk.get(CONTRIBUTION_QUEUE_KEY),dry=migration.reconcile();assert.equal(disk.get(CONTRIBUTION_QUEUE_KEY),before);assert.equal(dry.rows.find(row=>row.id==='passive').action,'archive');assert.equal(dry.rows.find(row=>row.id==='zone').action,'prune-passive-observations');for(const candidate of preserved)assert.equal(dry.rows.find(row=>row.id===candidate.id).action,'keep');
fail=true;assert.equal(migration.reconcile({apply:true}).applied,false);assert.equal(disk.get(CONTRIBUTION_QUEUE_KEY),before);assert.equal(migration.snapshot().length,legacy.length);assert.equal(migration.archived().length,0,'Failed persistence retains every original active record');fail=false;
assert.equal(migration.reconcile({apply:true}).applied,true);assert(!migration.snapshot().some(candidate=>candidate.id==='passive'));assert.deepEqual(migration.snapshot().find(candidate=>candidate.id==='zone').fields.knownNPCs.value,['a killed watcher']);assert.equal(migration.snapshot().find(candidate=>candidate.id==='zone').fields.knownLoot.value[0],'Synthetic Gem');assert.equal(migration.archived().length,2);assert.deepEqual(migration.archived().find(candidate=>candidate.id==='zone').fields.knownNPCs.value,zone.fields.knownNPCs.value,'Original zone population evidence remains in the archive');
const once=disk.get(CONTRIBUTION_QUEUE_KEY);migration=createContributionQueue({...legacyOptions,autoReconcile:true});assert.equal(migration.reconcile({apply:true}).changed,false);assert.equal(disk.get(CONTRIBUTION_QUEUE_KEY),once,'The safe cleanup is restart-idempotent');
parser.resetSourceContext();assert.equal(parser.knownPlayerNames.size,0,'Changing the log source clears the old source’s /who player roster');

{
    const at=Date.UTC(2026,11,7,12),p=new EQLogParser(),q=createContributionQueue({storage:null,getPack:()=>pack,now:()=>at});
    p.setCharacterFromFilename('eqlog_SyntheticObserver_test.txt');
    p.parse(`[${new Date(at).toISOString()}] You have entered Synthetic Vale.`);
    let lineCursor=0;
    for(const [name,message]of [['SyntheticGuildmate',"SyntheticGuildmate tells the guild, 'Synthetic message.'"],['SyntheticGroupmate',"SyntheticGroupmate tells the group, 'Synthetic message.'"],['SyntheticRaidmate',"SyntheticRaidmate tells the raid, 'Synthetic message.'"],['SyntheticJoined','SyntheticJoined has joined the group.']]){
        assert.equal(p.parse(`[${new Date(at).toISOString()}] ${message}`,{recordSession:false}),null,'A historical context read can establish identity without creating a session event');
        assert(p.knownPlayerNames.has(name.toLowerCase()));
        p.parse(`[${new Date(at).toISOString()}] ${name} regards you indifferently (Lvl: 50)`);
        const event=p.parse(`[${new Date(at).toISOString()}] ${name} has been slain by a synthetic keeper!`),context={live:true,at,cursor:++lineCursor,zone:p.zone,logId:'synthetic-player-channel',playerNames:[p.character,...p.knownPlayerNames],pack};
        assert.equal(event.victimIsPlayer,true);
        assert(!p.snapshot().observed.some(npc=>npc.name===name),'A known player consider or death never adds an NPC Intel record');
        assert.equal(q.consumeLog(event,context).candidate,null,'A player-channel speaker never becomes a monster contribution');
        assert.equal(collectDropObservation(event,context,{now:at}),null,'A player-channel speaker never enters the public NPC death outbox');
        const lootEvent=p.parse(`[${new Date(at).toISOString()}] You looted a Synthetic Recovery Token from ${name}'s corpse.`);
        const observation=collectDropObservation(lootEvent,{...context,cursor:++lineCursor},{now:at});
        assert.equal(observation.npc,'');assert.equal(observation.sourceKind,'unknown','A known player corpse does not become an NPC loot source');
    }
    for(const name of ['SyntheticObserver','You']){
        p.parse(`[${new Date(at).toISOString()}] ${name} regards you indifferently (Lvl: 50)`);
        p.parse(`[${new Date(at).toISOString()}] ${name} has been slain by a synthetic keeper!`);
        assert(!p.snapshot().observed.some(npc=>npc.name===name),'Self identity never adds an NPC Intel record');
    }
    p.rememberNpc('SyntheticPrior',{level:20});const prior=structuredClone(p.observed.get('synthetic vale|syntheticprior'));
    p.parse(`[${new Date(at).toISOString()}] SyntheticPrior has joined the group.`);
    p.parse(`[${new Date(at).toISOString()}] You hit SyntheticPrior for 3 points of damage.`);
    assert.deepEqual(p.observed.get('synthetic vale|syntheticprior'),prior,'Learning identity does not purge or rewrite a prior NPC observation');
    assert.equal(p.totalDamage,3,'Player identity filtering does not discard measured combat damage');
    for(const text of ["SyntheticSpeaker says, 'ForgedGuildmate tells the guild, 'Synthetic message.''","SyntheticSpeaker says, 'ForgedJoined has joined the group.'","SyntheticKeeper tells you, 'Synthetic message.'","SyntheticGeneral tells General:1, 'Synthetic message.'","SyntheticShouter shouts, 'Synthetic message.'","SyntheticOoc says out of character, 'Synthetic message.'","Two Tokens tells the guild, 'Synthetic message.'","Two Tokens has joined the group.","SyntheticMalformed tells the group, 'Unclosed message.",'SyntheticIncomplete has joined the group','SyntheticUnsupported has joined the raid.']){
        const before=[...p.knownPlayerNames];p.parse(`[${new Date(at).toISOString()}] ${text}`);assert.deepEqual([...p.knownPlayerNames],before,'Other/quoted/malformed speech cannot establish player identity');
    }
    for(let index=0;index<205;index++){
        const name='Synthetic'+String.fromCharCode(65+Math.floor(index/26))+String.fromCharCode(65+index%26);
        p.parse(`[${new Date(at).toISOString()}] ${name} tells the group, 'Synthetic message.'`);
    }
    assert.equal(p.knownPlayerNames.size,200,'Player-channel identity stays bounded');
    p.resetSourceContext();assert.equal(p.knownPlayerNames.size,0,'A new log source clears player-channel identities');
}
console.log('Contribution kill evidence: real parser spell/consider exclusions, known-player deaths/pets, monster kills, bounded original line, privacy/restart and protected passive-fact archival passed.');

{
    const p=new EQLogParser();p.character='SyntheticObserver';
    for(const text of ["SyntheticSpeaker says, 'Synthetic Victim has been slain by Synthetic Killer!'","SyntheticSpeaker tells the guild, 'Synthetic Victim has been slain by Synthetic Killer!'","You tell the group, 'Synthetic Victim has been slain by Synthetic Killer!'",'Synthetic Victim has been slain by Synthetic Killer! Unrelated trailing prose'])assert.equal(p.parse(`[2026-12-07T12:00:00Z] ${text}`),null,'Quoted or partial death text cannot establish a kill or public NPC observation');
    assert.equal(p.killCounts.size,0);assert.equal(p.observed.size,0);
    assert.equal(p.parse('[2026-12-07T12:00:00Z] Synthetic Victim has been slain by Synthetic Killer!').type,'kill');
}
