// Actual parser -> compact snapshot -> sandboxed native Parse UI. All log
// records are synthetic; no game, installed profile or wiki requests are used.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),temporary=await mkdtemp(join(tmpdir(),'eoz-log-release-'));
const argument=process.argv.indexOf('--screenshots'),screenshots=argument<0?null:resolve(process.argv[argument+1]);
async function run({root,temporary,screenshots}){
    const {app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
    app.setPath('userData',path.join(temporary,'profile'));app.disableHardwareAcceleration();await app.whenReady();
    const html=(await fs.readFile(path.join(root,'app/overlay.html'),'utf8')).replace('<script type="module" src="./overlay.js"></script>','');
    const server=http.createServer(async(req,res)=>{try{
        const pathname=new URL(req.url,'http://fixture').pathname;
        if(pathname==='/app/overlay.html'){res.setHeader('Content-Type','text/html');res.end(html);return;}
        if(!/^\/app\/[a-zA-Z0-9_./-]+\.(?:js|css|json|png)$/.test(pathname)){res.writeHead(404).end();return;}
        const target=path.resolve(root,'.'+pathname);if(!target.startsWith(path.join(root,'app')+path.sep)){res.writeHead(403).end();return;}
        res.setHeader('Content-Type',pathname.endsWith('.js')?'text/javascript':pathname.endsWith('.css')?'text/css':pathname.endsWith('.png')?'image/png':'application/json');res.end(await fs.readFile(target));
    }catch{res.writeHead(404).end();}});
    await new Promise(done=>server.listen(0,'127.0.0.1',done));const origin=`http://127.0.0.1:${server.address().port}`,errors=[];
    const window=new BrowserWindow({show:false,frame:false,useContentSize:true,width:720,height:450,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}});
    window.webContents.on('console-message',detail=>{if(detail.level==='error')errors.push(detail.message);});
    window.webContents.session.webRequest.onBeforeRequest((details,done)=>done({cancel:!details.url.startsWith(origin+'/')&&!details.url.startsWith('data:')}));
    const execute=async(fn,...args)=>{const result=await window.webContents.executeJavaScript(`(async()=>{try{return{ok:true,value:await (${fn.toString()})(...${JSON.stringify(args)})};}catch(error){return{ok:false,error:String(error?.stack||error)}}})()`);if(!result.ok)throw Error(result.error);return result.value;};
    const capture=async name=>{if(!screenshots)return;window.showInactive();await execute(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));await new Promise(done=>setTimeout(done,150));await fs.mkdir(screenshots,{recursive:true});await fs.writeFile(path.join(screenshots,name+'.png'),(await window.capturePage()).toPNG());window.hide();};
    const watchdog=setTimeout(()=>app.exit(2),20000);
    try{
        await window.loadURL(origin+'/app/overlay.html?panel=parse');
        await execute(async()=>{
            const {EQLogParser}=await import('/app/parser.js'),{compactParseSnapshot}=await import('/app/overlay-session.js');
            const parser=new EQLogParser(),start=Date.UTC(2026,11,7,12);parser.setCharacterFromFilename('eqlog_Synthetic_example.txt');
            const bodies=[
                'You have entered Synthetic Launch Vale.',
                'You slash a synthetic sentinel for 120 points of damage.',
                'a synthetic sentinel is pierced by YOUR thorns for 18 points of non-melee damage.',
                'A synthetic warden, the Sentinel of Dawn is tormented by YOUR frost for 24 points of non-melee damage.',
                'Ally hits a synthetic sentinel for 40 points of damage.',
                'A synthetic warden, the Sentinel of Dawn begins casting Synthetic Flare.',
                'You begin casting Synthetic Rot.',
                'Your Synthetic Rot spell is interrupted.',
                'a synthetic sentinel has taken 19 damage by Synthetic Rot.',
                "YOU are burned by a synthetic sentinel's flames for 9 points of non-melee damage!",
                'You have taken 7 damage from Synthetic Unknown Rot. (Critical)',
                'You healed Yourself for 23 hit points by Synthetic Recovery.',
                'You gain a rune for 25 points of absorption.',
                'You have gained an ability point!'
            ];
            const events=bodies.map((body,index)=>parser.parse(`[${new Date(start+index*1000).toISOString()}] ${body}`));
            Date.now=()=>start+20000;
            window.fixture={parser,events,state:{preferences:{visible:true,locked:true,fontScale:1.15,backgroundOpacity:1},sessionAvailable:true,snapshot:{session:{parse:compactParseSnapshot(parser.snapshot())}}}};
            window.eyeOfZommOverlay={getState:async()=>fixture.state,onState:callback=>{fixture.push=callback;return()=>{};},action:async()=>({})};
            await import('/app/overlay.js');await new Promise(done=>setTimeout(done,40));
            const selector=document.querySelector('#encounter-scope');selector.value='session';selector.dispatchEvent(new Event('change',{bubbles:true}));
            document.querySelector('[data-tab="damage"]').click();
            [...document.querySelectorAll('.combatant-details')].find(node=>node.querySelector('.combatant-name').textContent==='Synthetic').open=true;
        });
        assert.deepEqual(await execute(()=>({damage:fixture.parser.totalDamage,taken:fixture.parser.totalTaken,healing:fixture.parser.totalHealing,runes:fixture.parser.totalRuneCapacity,shields:fixture.events.filter(event=>event?.kind==='damage-shield'&&event.type==='damage').map(event=>event.amount),titledCast:fixture.events[5].type,interrupted:fixture.events[7].type,uncredited:fixture.events[8].actorKnown})),{damage:162,taken:16,healing:23,runes:25,shields:[18,24],titledCast:'combatant-cast-begin',interrupted:'cast-interrupt',uncredited:false});
        assert.match(await execute(()=>document.querySelector('#parse-body').textContent),/Damage shield: frost[\s\S]*24[\s\S]*Damage shield: thorns[\s\S]*18/);
        await capture('logged-shield-damage');
        await execute(()=>{document.querySelector('[data-tab="taken"]').click();[...document.querySelectorAll('.combatant-details')].find(node=>node.querySelector('.combatant-name').textContent==='Synthetic').open=true;});
        assert.match(await execute(()=>[...document.querySelectorAll('.combatant-details')].find(node=>node.open).textContent),/Synthetic16[\s\S]*a synthetic sentinel[\s\S]*9[\s\S]*Unknown attacker[\s\S]*7/);
        await capture('critical-dot-taken');
        window.setContentSize(360,550);
        await execute(()=>{document.querySelector('[data-tab="damage"]').click();const summary=[...document.querySelectorAll('.combatant-details')].find(node=>node.querySelector('.combatant-name').textContent==='Synthetic').querySelector('summary');summary.focus();});
        assert.equal(await execute(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'The current native UI remains bounded at narrow width');
        assert.deepEqual(errors,[]);
        console.log('Release log capture: actual own shields, comma-title cast, interrupted-cast noncredit, critical casterless incoming tick and separate healing/rune totals reach native Parse at normal/narrow sizes. Synthetic only; zero external requests.');
    }finally{clearTimeout(watchdog);window.destroy();await new Promise(done=>server.close(done));app.quit();}
}
try{
    const entry=join(temporary,'main.cjs');await writeFile(entry,`(${run.toString()})(${JSON.stringify({root,temporary,screenshots})}).catch(error=>{console.error(error.stack);require('electron').app.exit(1)});`);
    const electron=createRequire(import.meta.url)('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
    const code=await new Promise((done,reject)=>{const child=spawn(electron,[entry],{env,stdio:'inherit',windowsHide:true});child.once('error',reject);child.once('exit',done);});assert.equal(code,0);
}finally{assert.equal(dirname(resolve(temporary)),resolve(tmpdir()));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
