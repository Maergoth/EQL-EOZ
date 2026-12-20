import {itemKey} from './gear-comparison.js';

// Verified turn-ins and recipe ingredients. Titles link to their source articles.
// Each ingredient is an independent requirement, never a claim of full coverage.
const reviewed=[
    ['Bone Chips (Kaladim)','Bone Chips',4],
    ['Crushbone Belts','Crushbone Belt',1],
    ['Deathfist Slashed Belts','Deathfist Slashed Belt',2],
    ['Bandit Sashes','Bandit Sash',1],
    ['Silk Swatch','Spider Silk',2,'recipe'],
    ['Silk Thread','Spiderling Silk',2,'recipe'],
    ['Leather Padding','Silk Thread',1,'recipe'],
    ['Leather Padding','Low Quality Wolf Skin',1,'recipe'],
    ['Leather Padding','Low Quality Cat Pelt',1,'recipe'],
    ['Banded Mail','Sheet Metal',3,'recipe'],
    ['Banded Mail','Mail Sectional Mold',1,'recipe'],
    ['Banded Mail','Water Flask',1,'recipe'],
    ['Heady Kiola','Bottle',1,'recipe'],
    ['Heady Kiola','Packet of Kiola Sap',2,'recipe'],
    ['Heady Kiola','Water Flask',1,'recipe']
];

export function planningCatalog(pack) {
    const uses=new Map(),grades=[];
    function add(title,name,count,kind='quest') {
        if(!['quest','recipe'].includes(kind)||typeof title!=='string'||!title.trim()||typeof name!=='string'||
           !Number.isSafeInteger(count)||count<=0)return;
        const key=itemKey(name),id=JSON.stringify([kind,title,key]);
        if(!uses.has(key))uses.set(key,[]);
        const list=uses.get(key);
        if(!list.some(x=>x.id===id))list.push({title,count,kind,key,id});
    }
    for(const row of Array.isArray(pack.itemUses)?pack.itemUses:[])if(row?.confirmed===true)add(row.title,row.item,row.count,row.kind);
    for(const row of reviewed)add(...row);
    for(const item of pack.items||[]){
        for(const row of Array.isArray(item.uses)?item.uses:[])if(row?.confirmed===true)add(row.title,item.name,row.count,row.kind);
        const family=item.name?.match(/^(Mote|Fragment) of (?:\w+ )?Potential$/i)?.[1];
        if(!family)continue;
        const read=field=>Number(item.displayLines?.find(line=>line.startsWith(field+':'))?.split(':')[1]);
        const points=read('Item Upgrade'),max=read('Item Max Tier');
        if(Number.isInteger(points)&&points>0&&Number.isInteger(max)&&max>0&&max<=10)
            grades.push({name:item.name,key:itemKey(item.name),family,points,max});
    }
    return {uses,grades:grades.sort((a,b)=>a.max-b.max||a.points-b.points)};
}

export const trackedNeeds=(catalog,key,plans)=>(catalog.uses.get(key)||[]).filter(u=>plans.get().goals.includes(u.id)
    && (!plans.complete || (plans.owned(key)?.total||0)<u.count));

export function reportCounts(pack,source,item,zoneKey) {
    const raids=source.raidInstance || source.instanceType==='raid';
    const rows=pack.observedDrops?.[source.name];
    if(!Array.isArray(rows))return [];
    return rows.filter(row=>row.instance===(raids?'raid':'normal')&&zoneKey(row.zone)===zoneKey(source.zone))
        .flatMap(row=>(row.items||[]).filter(x=>itemKey(x.item)===itemKey(item.name)&&Number.isSafeInteger(x.reports)&&x.reports>0)
            .map(x=>[row.difficulty,x.reports+' report'+(x.reports===1?'':'s')].filter(Boolean).join(' · ')));
}

// An item consumes a grade only while below its ceiling. Carry surplus into
// subsequent steps. Reserve the last half of +11 for the required red fragment.
export function upgradeBudget(grades,from,to,stock,progress=0) {
    const start=Math.max(0,Math.min(10,Math.floor(from||0))),goal=Math.min(11,Math.floor(to||0));
    const cost=Math.max(0,2**goal-2**start-Math.max(0,Math.min(2**start-1,Math.floor(progress||0))));
    const count=key=>Math.min(1e9,Math.max(0,Math.floor(Number(stock(key))||0)));
    let spent=0,missing=0;
    const used=[];
    const need=Math.min(cost,Math.max(0,cost-(goal===11?1024:0)));
    for(const grade of grades){
        const available=count(grade.key),limit=Math.max(0,need-Math.max(0,2**Math.min(goal,10)-2**grade.max));
        const quantity=Math.min(available,Math.max(0,Math.ceil((limit-spent)/grade.points)));
        if(quantity){used.push({name:grade.name,quantity});spent+=quantity*grade.points;}
    }
    missing=Math.max(0,need-spent);
    const final=goal===11?Math.min(cost,Math.max(0,cost-Math.max(need,spent))):0;
    return {cost,used,missing,potential:final>512&&!count('void-touched potential')?1:0,
        fragment:final>0&&!count('void fragment of the beyond')?1:0};
}
