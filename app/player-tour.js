// A guide beside the real views. Never simulate a click, start a viewer,
// change a filter, open an overlay or store tour progress on the player's behalf.
export function mountPlayerTour({document=globalThis.document,featureEnabled,navigate}) {
    const $=selector=>document.querySelector(selector);
    const guide=$('#player-tour'),content=$('main.content');
    const forward=$('[data-tour-forward]'),jump=$('[data-tour-skip-section]'),skip=$('[data-tour-skip]');
    const currentView=()=>$('.nav-button.is-active')?.dataset.view || 'overview';
    const listeners=[];
    function listen(el,type,fn){
        el.addEventListener(type,fn);
        listeners.push(()=>el.removeEventListener(type,fn));
    }

    function steps(){
        const sections=[];
        function section(id,name,...pages){sections.push({id,name,pages});}
        const gear=featureEnabled('character');
        section('basics','Getting started',
            {view:'overview',id:'overview',target:'.overview-hero',title:'Start in your zone',
                copy:'Overview follows your current zone. Open the zone wiki for maps, landmarks and places to hunt.'},
            {view:'overview',id:'setup',target:'#bridge-status',title:'Check your connection',
                copy:'Look for Live log at the top. If your zone is missing, check Game setup in Settings and type /log on in EverQuest.'});
        if(featureEnabled('npcIntel')){
            const route=featureEnabled('map')
                ? 'Request a route to draw the path and copy a /waypoint for the game.'
                : 'Choose Copy /waypoint to get the command for the game.';
            section('targets','NPCs and routes',
                {view:'overview',id:'nearby',target:'#overview-npcs',title:'Pick a nearby NPC',
                    copy:'Choose a name under NPCs near your level to see its drops. Next Page opens the NPC list.'},
                {view:'npcs',id:'sources',target:'#npc-search',title:'Find your target',
                    copy:'Search by name and check the zone and raid status. '+route});
        }
        if(featureEnabled('items')){
            section('items','Items',
                {view:'items',id:'items',target:'#item-list',title:gear?'Compare a drop':'Explore local drops',
                    copy:gear?'Open an item name to compare it with worn gear. Select the star to save it for this character.':
                        'Open an item name to check its sources. Use Filters to narrow the list by slot, class or era.'},
                gear?{view:'items',id:'gear',target:'[data-view="character"]',title:'Check your bank',
                    copy:'Import inventory in Character to see what you own. Select a bank count in Items to find the exact slot.'}:
                    {view:'items',id:'tier',target:'#item-tier',title:'Preview an upgrade',
                        copy:'Move the tier slider to preview an upgrade. Open the budget below the filters to check the cost.'});
        }
        if(featureEnabled('combat')){
            section('combat','Combat',
                {view:'combat',id:'encounters',target:'#combat-encounters',title:'Review a fight',
                    copy:'Select a recent encounter to see its events. If you died, expand Death recap to check the final hits and heals.'},
                featureEnabled('overlays')?{view:'combat',id:'parse',target:'#open-native-overlays',title:'Inspect a combatant',
                    copy:'Open Parse from Overlays. Select a name or number in Overview, then switch between Damage, Healing and Taken.'}:
                    {view:'combat',id:'events',target:'#combat-events',title:'Read the event log',
                        copy:'Look for Taken to find hits against you. Compare nearby heals and attacks in the selected encounter.'});
        }
        section('tools','More tools',
            {view:'overview',id:'features',target:'#wiki-search',title:'Look something up',
                copy:'Press Ctrl+K to search EQLWiki from any view. Search for a zone, monster or item by name.'},
            {view:'overview',id:'settings',target:'[data-view="settings"]',title:'Choose your tools',
                copy:'In Settings, use Features to keep the tools you want. Replay this tutorial under Help and support.'});
        return sections.flatMap((group,i)=>group.pages.map((page,j)=>({
            ...page,section:group.id,sectionLabel:'Section '+(i+1)+' of '+sections.length+' · '+group.name,
            pageLabel:'Page '+(j+1)+' of '+group.pages.length
        })));
    }

    let start=null,step=null,focus=null;
    const observer=new document.defaultView.MutationObserver(()=>{
        if(!start||step.view===currentView())return;
        // Follow deliberate navigation, including the click on a nearby NPC.
        // If the player chooses another tool, leave them there.
        const next=steps().find(s=>s.view===currentView());
        if(next)show(next.id,false);else close(false);
    });

    function show(id,moveFocus=true){
        const list=steps();
        step=list.find(entry=>entry.id===id)||list[0];
        if(currentView()!==step.view)navigate(step.view);
        focus?.removeAttribute('data-tour-target');
        focus=$(step.target);
        focus?.setAttribute('data-tour-target','');
        guide.hidden=false;
        guide.dataset.step=step.id;
        guide.dataset.section=step.section;
        $('[data-tour-section]').textContent=step.sectionLabel;
        $('[data-tour-page]').textContent=step.pageLabel;
        $('#player-tour-title').textContent=step.title;
        $('#player-tour-instruction').textContent=step.copy;
        content.scrollTop=0;
        if(focus&&content.contains(focus)){
            const area=content.getBoundingClientRect(),anchor=focus.getBoundingClientRect();
            const top=guide.getBoundingClientRect().bottom+16;
            if(anchor.top>area.bottom-96)content.scrollTop=Math.max(0,anchor.top-top);
        }
        if(moveFocus)forward.focus({preventScroll:true});
    }
    function close(restore=true){
        if(!start)return;
        const saved=start;
        start=step=null;
        observer.disconnect();
        guide.hidden=true;
        delete guide.dataset.step;
        delete guide.dataset.section;
        focus?.removeAttribute('data-tour-target');
        focus=null;
        if(restore){
            if(currentView()!==saved.view)navigate(saved.view);
            content.scrollTop=saved.scroll;
            saved.button.focus({preventScroll:true});
        }
    }
    function begin(event){
        if(start)return;
        start={view:currentView(),scroll:content.scrollTop,button:event.currentTarget};
        show('overview');
        observer.observe($('.sidebar'),{subtree:true,attributes:true,attributeFilter:['class']});
    }
    function advance(skipSection=false){
        if(!start)return;
        const list=steps(),index=list.findIndex(entry=>entry.id===step.id);
        const remaining=list.slice(index+1);
        const next=skipSection?remaining.find(page=>page.section!==step.section):remaining[0];
        if(next)show(next.id);else close();
    }
    listen($('#start-player-tour'),'click',begin);
    listen($('#replay-player-tour'),'click',begin);
    listen(forward,'click',()=>advance());
    listen(jump,'click',()=>advance(true));
    listen(skip,'click',()=>close());
    listen(document,'keydown',event=>{
        if(!start||event.defaultPrevented||event.target.closest?.('dialog[open]'))return;
        if(event.key==='Escape'){event.preventDefault();close();}
        else if(guide.contains(event.target)&&event.key==='ArrowRight'){event.preventDefault();advance();}
    });
    return {
        refresh(){if(start)show(step.id,guide.contains(document.activeElement));},
        dispose(){close(false);listeners.forEach(remove=>remove());}
    };
}
