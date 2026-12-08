import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {auditGameLog,logFamily} from '../scripts/audit-game-log.mjs';

const directory=await mkdtemp(path.join(tmpdir(),'eoz-audit-synthetic-'));
try {
    const file=path.join(directory,'eqlog_Privateobserver_test.txt');
    const bodies=[
        'You have entered Private Synthetic Vale.',
        'Private Keeper glowers at you dubiously -- looks like a reasonably safe opponent. (Lvl: 24)',
        'You have slain Private Keeper!',
        "You have looted a Silver Synthetic Amulet from Private Keeper's corpse.",
        'Private Keeper is pierced by YOUR thorns for 18 points of non-melee damage.',
        "Private Speaker says, 'Welcome to level 99!'",
        'You have gained a level! Welcome to level 24!',
        'Your Location is 10, 20, 30',
        'You gain a rune for 25 points of absorption.',
        'You have gained an ability point!'
    ];
    await writeFile(file,bodies.map((body,index)=>`[${new Date(Date.UTC(2026,11,7,12,0,index)).toISOString()}] ${body}`).join('\r\n')+'\r\n');
    const result=await auditGameLog(file);
    assert.equal(result.lines,10);assert.equal(result.parserErrors,0);assert.equal(result.invalidTimestamps,0);
    assert.equal(result.families.consider.parsed,1);assert.equal(result.considerLevelKills,1);
    assert.equal(result.families['own-damage-shield'].parsed,1);assert.equal(result.totals.damage,18);
    assert.equal(result.families.chat.ignored,1);assert.equal(result.chatNonItemEvents,0);
    assert.equal(result.contributionObservations.kill,1);assert.equal(result.contributionObservations.loot,1);
    assert.equal(result.contributionRelations['drop-source'],1);assert.equal(result.lootSources['explicit-corpse'],1);
    assert.equal(result.dropRecords.kill,1);assert.equal(result.dropRecords.loot,1);
    assert.equal(result.totals.runeCapacity,25);assert.equal(result.totals.aaGained,1);
    const serialized=JSON.stringify(result);assert.doesNotMatch(serialized,/Private|Welcome|thorns|eqlog_|[A-Z]:\\/,'Aggregate output excludes names, raw messages and paths');
    assert.equal(logFamily('LOC: 1, 2, 3'),'location');assert.equal(logFamily('Location = 1 2 3'),'location');
    assert.equal(logFamily('--You have looted a Silver Synthetic Amulet.--'),'own-loot');
    // Integrity counters remain separate from actual parsing coverage. The
    // parser's supported untimestamped mode is not a valid automatic witness.
    await writeFile(file,'[2026-12-07T12:00:02Z] Unknown system message.\n[2026-12-07T12:00:01Z] Another message.\nUntimestamped \ufffd\n'+'x'.repeat(65537)+'\n');
    const malformed=await auditGameLog(file);assert.equal(malformed.lines,4);assert.equal(malformed.invalidTimestamps,1,'Timestamp checks exclude lines already discarded as oversized');assert.equal(malformed.backwardTimestamps,1);assert.equal(malformed.replacementCharacterLines,1);assert.equal(malformed.oversizedLines,1);
    await writeFile(file,"[2026-12-07T12:00:00Z] Private Speaker says, 'Embedded\rcarriage return'\r\n");
    const carriage=await auditGameLog(file);assert.equal(carriage.lines,1,'The actual ingestion boundary is LF, not a bare CR inside a message');assert.equal(carriage.invalidTimestamps,0);
    const unfinished='[2026-12-07T12:00:00Z] You have looted a Synthetic Tail Item.';await writeFile(file,unfinished);
    const pending=await auditGameLog(file);assert.equal(pending.lines,0);assert.equal(pending.totals.lootQuantity,0);assert.equal(pending.pendingTailCharacters,unfinished.length,'Unfinished EOF cannot admit a synthetic contribution before its newline');
    const exclusions=['SyntheticGuildmate has joined the group.','SyntheticGuildmate has been slain by a synthetic keeper!',"a synthetic keeper's pet has been slain by a synthetic keeper!",'Gektik has been slain by a synthetic keeper!'];
    await writeFile(file,exclusions.map(body=>`[2026-12-07T12:00:00Z] ${body}`).join('\n')+'\n');
    const filtered=await auditGameLog(file);assert.deepEqual(filtered.killExclusions,{'known-player':1,'owned-pet':1,'generated-pet':1});assert.equal(filtered.dropRecords.kill,undefined);
    await writeFile(file,'[2026-12-07T12:00:00Z] PrivateRenamedPet has been slain by a synthetic keeper!\n');
    const annotated=await auditGameLog(file,{knownNonNpcNames:['PrivateRenamedPet']});assert.equal(annotated.userConfirmedNonNpcCount,1);assert.equal(annotated.killExclusions['user-confirmed-non-npc'],1);assert.equal(annotated.dropRecords.kill,undefined);assert.equal(annotated.contributionObservations.kill,undefined);assert.doesNotMatch(JSON.stringify(annotated),/PrivateRenamedPet/,'Private annotations change counts without disclosing the supplied identity');
    const annotations=path.join(directory,'private-names.json');await writeFile(annotations,JSON.stringify(['PrivateRenamedPet']));
    const cli=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/audit-game-log.mjs',import.meta.url)),file,'--non-npcs',annotations],{encoding:'utf8'}));assert.equal(cli.userConfirmedNonNpcCount,1);assert.equal(cli.dropRecords.kill,undefined);assert.doesNotMatch(JSON.stringify(cli),/PrivateRenamedPet/,'The optional private annotation flag also works without a catalog argument');
} finally {await rm(directory,{recursive:true,force:true});}
console.log('Offline log audit: independent family coverage, evidence admission counts, integrity counters and aggregate-only privacy passed.');
