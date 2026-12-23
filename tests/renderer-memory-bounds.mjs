import {drawRecaps} from '../app/combat-review.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {frameLogLines,MAX_LOG_LINE_LENGTH} from '../app/log-line-buffer.js';
import {EQLogParser} from '../app/parser.js';
const {JSDOM}=createRequire(import.meta.url)('jsdom');
const source=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
function between(start,end){const from=source.indexOf(start),to=source.indexOf(end,from+start.length);assert(from>=0&&to>from);return source.slice(from,to);}

let framed=frameLogLines('A normal split');assert.equal(framed.partial,'A normal split');
framed=frameLogLines(' line\r\nNext\r',{partial:framed.partial});assert.deepEqual(framed.lines,['A normal split line']);
framed=frameLogLines('\n',framed);assert.deepEqual(framed.lines,['Next'],'Split CRLF lines retain their normal content');
framed=frameLogLines('x'.repeat(MAX_LOG_LINE_LENGTH));assert.equal(framed.partial.length,MAX_LOG_LINE_LENGTH);
framed=frameLogLines('\n',framed);assert.equal(framed.lines[0].length,MAX_LOG_LINE_LENGTH,'The native supported limit is accepted');
framed=frameLogLines('x'.repeat(MAX_LOG_LINE_LENGTH)+'\r');assert.equal(framed.partial.length,MAX_LOG_LINE_LENGTH+1);assert.equal(framed.discarding,false);
framed=frameLogLines('\n',framed);assert.equal(framed.lines[0].length,MAX_LOG_LINE_LENGTH,'A CRLF split after an exact-limit line is accepted');
framed=frameLogLines('x'.repeat(MAX_LOG_LINE_LENGTH)+'\r');framed=frameLogLines('extra\nGood next line\n',framed);assert.deepEqual(framed.lines,['Good next line'],'A pending CR cannot admit extra content beyond the line limit');
framed=frameLogLines('x'.repeat(MAX_LOG_LINE_LENGTH+1)+'\nGood line\n');assert.deepEqual(framed.lines,['Good line']);assert.equal(framed.dropped,1);
let buffer={};for(let chunk=0;chunk<16;chunk++){buffer=frameLogLines('x'.repeat(2*1024*1024),buffer);assert(buffer.partial.length<=MAX_LOG_LINE_LENGTH);assert.equal(buffer.lines.length,0);}
assert.equal(buffer.discarding,true);
buffer=frameLogLines('You hit a synthetic rat for 999 points of damage.\nA complete next line\n',buffer);
assert.deepEqual(buffer.lines,['A complete next line'],'Discarding an oversized line includes its later chunks through the newline');assert.equal(buffer.discarding,false);
assert.deepEqual(frameLogLines('A new source\n').lines,['A new source'],'A reset source starts with an empty framing state');

const intakeParser=new EQLogParser();intakeParser.character='Synthetic';
const delivered=[],appEvents=[];
const intake=vm.createContext({frameLogLines,partialLine:'',discardingOversizedLogLine:false,parser:intakeParser,featureEnabled:id=>id==='combat',embeddedViewerNeeded:()=>false,bridgeInfo:null,observedLogCursor:0,
    overlaySession:{consume:(_event,context)=>delivered.push(context.text),flush(){},requestPublish(){}},recordAppLog:event=>appEvents.push(event),Date});
vm.runInContext(between('function consumeText(','function state('),intake);
for(let chunk=0;chunk<8;chunk++)intake.consumeText('x'.repeat(2*1024*1024));
assert.equal(intake.partialLine,'');assert.equal(intake.discardingOversizedLogLine,true);
assert.deepEqual(appEvents,['log.line-too-long'],'Oversized-line discard is recorded without logging the raw content or one event per later chunk');
const valid='[Sat Nov 28 12:00:00 2026] You hit a synthetic rat for 7 points of damage.';
intake.consumeText('You hit a synthetic rat for 999 points of damage.\n'+valid+'\n');
assert.equal(intakeParser.totalDamage,7,'Actual renderer intake cannot interpret an oversized line suffix as a separate event');
assert.deepEqual(delivered,[valid]);

const parser=new EQLogParser();parser.character='Synthetic';parser.zone='Synthetic Test Zone';
for(let index=0;index<30000;index++){parser.currentLineAt=1800000000000+Math.floor(index/200)*1000;parser.noteDamage('Synthetic Training Dummy',index+1,'hit','melee');}
const snapshot=parser.snapshot(),original=snapshot.encounters[0],total=30000*30001/2;
assert.equal(original.events.length,30000);assert.equal(snapshot.totalDamage,total);
const eventText=vm.runInNewContext(between('function eventText(', 'function renderEvents(')+'\neventText');
const taken={type:'taken',attacker:'Vault Keeper',target:'Rowan',source:'Claws',amount:144};
assert.equal(eventText(taken),'Vault Keeper → Rowan · Claws');
assert.equal(eventText(taken,true),'Vault Keeper · Claws','The table already has a target and amount column');
assert.equal(eventText({...taken,attackerKnown:false}),'Unknown attacker → Rowan · Claws');
const effect=new EQLogParser().parse('Your Scorch spell has worn off of Vault Keeper.');
assert.equal(eventText(effect),'Scorch wore off Vault Keeper');

const dom=new JSDOM('<div id="combat-encounters"></div><h2 id="encounter-detail-title"></h2><div id="death-recap"></div><div id="combat-events"></div>');
try{
    const document=dom.window.document,escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
    const context=vm.createContext({$:selector=>document.querySelector(selector),drawRecaps,selectedEncounterId:'',formatNum:value=>Number(value).toLocaleString('en-US'),encounterLabel:value=>value.name,eventText:value=>value.source,esc:escape,state:()=>snapshot});
    vm.runInContext(between('function renderEncounters(','function renderDropLog('),context);context.renderEncounters(snapshot);
    const host=document.querySelector('#combat-events'),amount=()=>host.querySelector('.combat-line span:last-child').textContent;
    assert.equal(host.querySelectorAll('.combat-line').length,200,'A long encounter has a fixed DOM row budget');assert.equal(amount(),'30,000');
    assert.match(host.querySelector('[role="status"]').textContent,/latest 200 of 30,000 events/);
    host.querySelector('[data-combat-events-older]').click();assert.equal(host.querySelectorAll('.combat-line').length,200);assert.equal(amount(),'29,800');
    assert.equal(host.dataset.eventPage,'1');context.renderEncounters(snapshot);assert.equal(host.dataset.eventPage,'1','Routine redraws preserve the page being reviewed');
    host.querySelector('[data-combat-events-newer]').click();assert.equal(amount(),'30,000');
    host.dataset.eventPage='149';context.renderEncounters(snapshot);assert.equal(amount(),'200');assert.equal(host.querySelector('[data-combat-events-older]').disabled,true,'The oldest event details remain accessible');
    const second={...snapshot,encounters:[{...original,id:'synthetic-second-encounter',events:original.events.slice(0,3)}]};context.selectedEncounterId='synthetic-second-encounter';context.renderEncounters(second);
    assert.equal(host.dataset.eventPage,'0');assert.equal(host.querySelectorAll('.combat-line').length,3,'Changing encounter resets to its newest page');
    assert.equal(original.events.length,30000);assert.equal(parser.totalDamage,total);assert.equal(parser.encounters[0].events.length,30000,'Display paging does not truncate retained analyses or aggregates');
}finally{dom.window.close();}
console.log('Renderer memory bounds: oversized line recovery, split CRLF, real intake safety, bounded combat DOM, older-event paging and preserved analyses passed.');
