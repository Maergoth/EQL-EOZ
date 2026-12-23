import {zoneLinks} from './zone-links.js';
import {esc} from './plan-markup.js';

// Spell names and destinations follow the corresponding EQLWiki spell pages.
// A known class and sufficient level are necessary but never evidence of ownership.
const spells=[
    ['Ring of Toxxulia','DRU',17,'Toxxulia Forest'],
    ['Ring of Commons','DRU',19,'West Commonlands'],
    ['Fay Gate','WIZ',20,'Greater Faydark / Kelethin'],
    ['Nek Gate','WIZ',24,'Nektulos Forest'],
    ['West Gate','WIZ',24,'West Karana'],
    ['Egress','DRU',52],['Abscond','WIZ',52]
];
// Only exits with a named adjacent zone in the wiki zone's Succor entry.
const succorExits=new Map([
    ['The Overthere','Frontier Mountains'],['West Commonlands','East Commonlands'],
    ['Lower Guk','Upper Guk'],['City of Mist','Emerald Jungle'],
    ['Emerald Jungle','Field of Bone'],["Trakanon's Teeth",'Emerald Jungle']
]);
const adjacent=new Map();
function add(from,to,type){
    if(!adjacent.has(from))adjacent.set(from,[]);
    adjacent.get(from).push({from,to,type});
}
for(const [a,b,type,oneWay] of zoneLinks){add(a,b,type);if(!oneWay)add(b,a,type);}
const zones=[...new Set(zoneLinks.flatMap(([a,b])=>[a,b]))].sort();
const eligible=profile=>spells.filter(([,code,lvl])=>profile?.classes?.includes(code)&&profile.level>=lvl);

export function zoneJourney(from,to,profile={},known=[]) {
    const available=eligible(profile).filter(([name])=>known.includes(name));
    const queue=[{zone:from,legs:[]}],seen=new Set([from]);
    for(const {zone,legs} of queue) {
        if(zone===to)return legs;
        // Prefer ordinary travel when the number of transitions ties.
        const steps=[...(adjacent.get(zone)||[])];
        if(zone===from)for(const [name,,,destination] of available)if(destination)
            steps.push({from,to:destination,type:'spell',spell:name});
        for(const step of steps){
            if(seen.has(step.to))continue;
            seen.add(step.to);
            const evac=step.type==='land'&&succorExits.get(zone)===step.to?
                available.find(spell=>!spell[3])?.[0]??null:null;
            queue.push({zone:step.to,legs:[...legs,{...step,evac}]});
        }
    }
    return null;
}

export function mountTravel({root,plans,zoneKey,profile}) {
    let previous='',origin='',character='',destination='';
    const names=new Map(zones.map(zone=>[zoneKey(zone),zone]));
    const leg=step=>(step.spell||({land:'Travel',water:'Boat or translocator',portal:'Portal',teleport:'Teleport'}[step.type]))+
        ' → '+step.to+(step.evac?' · '+step.evac+' to exit':'');
    root.innerHTML=`<div class="plan-line"><input type="search" list="travel-zones" aria-label="Destination zone" placeholder="Destination zone" autocomplete="off">
        <datalist id="travel-zones">${zones.map(z=>`<option value="${esc(z)}"></option>`).join('')}</datalist>
        <button type="button" class="text-button">Clear</button></div><div data-legs role="status"></div><div data-spells></div>`;
    const search=root.querySelector('input'),legs=root.querySelector('[data-legs]'),spellHost=root.querySelector('[data-spells]');
    function draw(zone=origin) {
        origin=zone;
        if(plans.id!==character){destination='';search.value='';character=plans.id;}
        const characterInfo=profile();
        const allowed=plans.id?eligible(characterInfo):[];
        const options=allowed.map(([name])=>`<label><input type="checkbox" data-plan="spell" data-value="${esc(name)}" ${plans.get().spells.includes(name)?'checked':''}> ${esc(name)}</label>`).join('');
        if(options!==previous){
            const open=spellHost.firstElementChild?.open;
            spellHost.innerHTML=options?`<details ${open?'open':''}><summary>Spells I can use</summary><div class="plan-line">${options}</div></details>`:'';
            previous=options;
        }
        const from=names.get(zoneKey(zone)),to=names.get(zoneKey(destination));
        const steps=from&&to?zoneJourney(from,to,characterInfo,plans.get().spells):null;
        const markup=!destination?'':!from?'Waiting for a known starting zone.':!to?'Choose a listed zone.':
            !steps?'No known connections.':!steps.length?'You are here.':
            steps.length>1?`<details><summary>All ${steps.length} steps</summary><ol>${steps.map(step=>`<li>${esc(leg(step))}</li>`).join('')}</ol></details>`:'';
        if(legs._markup!==markup){legs.innerHTML=markup;legs._markup=markup;}
        root.parentElement.querySelector('summary').textContent=steps?.length?'Next · '+leg(steps[0]):'Zone travel';
    }
    search.oninput=()=>{destination=search.value.trim();draw();};
    root.querySelector('button').onclick=()=>{search.value='';destination='';draw();};
    return draw;
}
