import {normalizeFeatures,featureEnabled} from './feature-registry.js';
import {CONTRIBUTION_QUEUE_KEY,skipContributionItem} from './contribution-evidence.js';
import {contributionEraForCandidate,publicationEraAtTime} from './contribution-era.js';
import { mountContributionChoicePickers, readContributionChoicePicker } from './contribution-choice-picker.js';
import { createContributionQueue } from './contribution-queue.js';
import { createContributionIgnoreMatcher } from './contribution-ignore-identity.js';
import { visitZoneIndex, zoneRaidStatus } from './zone-identity.js';
import { contributionQueueControls, contributionReviewControls } from './contribution-queue-controls.js';
import {createContributionMatchLookup,mountContributionLiveMatches} from './contribution-live-matches.js';
import { createContributionDiscoveryGate, hasRaidChoice, reviewInstance } from './contribution-discovery-gate.js';
import { CHARACTER_SLOTS, weaponAmplificationSlots, createCharacterModel, characterObservationInput, characterSlotCompatibility, characterStatLabel, characterEquipmentEligibility, characterLooseCandidates, characterBaseItemName, safeCharacterIcon } from './character-model.js';
import { createCharacterProfiles } from './character-profiles.js';
import { characterClassPickerMarkup, syncCharacterClassPicker, updateCharacterClassPicker, validateCharacterClasses } from './character-class-picker.js';
import { createCharacterRepositoryClient } from './character-repository-client.js';
import { mountCharacterInventoryPager } from './character-inventory-pager.js';
import { createCharacterWalkthrough, CHARACTER_WALKTHROUGH_STEPS, CHARACTER_ITEM_READ_STEPS } from './character-walkthrough.js';
import { parseItemStatBlock } from './screen-read-parser.js';
import { renderCharacterShare } from './character-share.js';
import { mountCharacterScreenshotPicker } from './character-screenshot-picker.js';
import { buildCharacterWikiSheet } from './character-wiki-sheet.js';
import { characterInspectMarkup } from './character-inspect-view.js';
import { mountCharacterCatalog, resolveCharacterCatalog, resolveInventoryCatalog, inventoryParentKind, searchCharacterCatalog, characterCatalogCard } from './character-catalog.js';
import { characterItemLabel, characterEquipmentMarkup, characterLooseInventoryMarkup, characterExportRowsMarkup, characterLargeRowsMarkup, characterIdentityMarkup, characterStatSummaryMarkup, characterItemTooltipMarkup, characterItemTitleMarkup, characterItemStatBodyMarkup, characterTierControlsMarkup, updateCharacterItemTierMarkup } from './character-inventory-view.js';
import {itemContributionStatSource,itemContributionStatLines} from './item-contribution-stats.js';
import { mountItemBaseReview } from './item-base-review-ui.js';
import { parseInventoryExport } from './inventory-export.js';
import { parseAchievementExport } from './achievement-export.js';
import { readCharacterExports } from './character-export-import.js';
import { characterAchievementsMarkup } from './character-achievements-view.js';
import { buildWikiEntityCatalog } from './wiki-discovery.js';
import { contributionItemEffects } from './contribution-model.js';
import { contributionFieldMarkup, contributionLootMarkup, contributionMatchMarkup, contributionScreenshotMarkup, contributionMatchesMarkup, contributionDestinationHintsMarkup, contributionPublishReceiptMarkup, contributionPublishedPagesMarkup } from './contribution-editor.js';
import { contributionEvidenceMarkup, contributionRelationsMarkup } from './contribution-review-view.js';
import { CONTRIBUTION_FILTERS, contributionQueueInfo, visibleContributionQueue, contributionQueueCounts } from './contribution-presentation.js';
import { normalizeWikiIdentity, itemExaltationBaseIdentity, createWikiResolver } from './wiki-identity.js';
import { contributionUpdateSummary, contributionSourceIncluded } from './contribution-update.js';
import { mountWikiIconFinder } from './icon-finder.js';
import { contributionReaderMatches, contributionReaderTarget } from './contribution-reader.js';
import { mountItemCheck } from './item-check-view.js';
import { createAutomaticItemContribution } from './automatic-item-contribution.js';
import { automaticSourceReceiptKey,automaticSourceDraftKeys,automaticSourceDraftComplete,automaticUnclassifiedReviewKey,automaticUnclassifiedReviewMatches } from './automatic-source-results.js';
import { mountContributionHistory } from './contribution-history.js';
import { TOOLTIP_HOVER_DELAY_MS } from './tooltip-delay.js';
import {zoneCreationFields,zoneCreationMarkup,updateZoneCreationVisibility,ZONE_CREATION_FIELD_KEYS} from './zone-creation-view.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function characterStatPreparationMarkup(uiLayout){
    const layout=uiLayout==='default'||uiLayout==='default_modern'?uiLayout:null;
    const panel=layout==='default'?'Select the Stats tab and keep both stat columns visible.':layout==='default_modern'?'Scroll down to include the full stat panel and Additional Modifiers.':'Default: select the Stats tab. Default Modern: scroll down to include the full stat panel and Additional Modifiers.';
    const detected=layout==='default'?'Default layout detected.':layout==='default_modern'?'Default Modern layout detected.':'Default and Default Modern are detected automatically when you read the visible stat panel.';
    return '<ol class="character-preparation"><li><strong>Open your Inventory.</strong></li><li><strong>Show your full stat panel.</strong><span>'+panel+' Keep the Inventory tabs or heading visible.</span></li><li><strong>Click off your buffs.</strong></li></ol><p>Keep all gear equipped.</p><p class="settings-helper" data-character-layout-status role="status">'+detected+'</p>';
}
const statText=stats=>Object.entries(stats||{}).map(([key,value])=>`${characterStatLabel(key)}: ${value??'?'}`).join('\n');
export function withDefaultItemStatLines(fields={}){
    if(Object.hasOwn(fields,'statLines'))return {...fields};
    const source=itemContributionStatSource(fields);
    return {...fields,statLines:{value:itemContributionStatLines(source.values,source.retained),confirmed:false}};
}
export function contributionItemEvidenceMarkup(candidate,fields=candidate?.fields||{}){
    if(candidate?.kind!=='item')return '';
    return `<section class="contribution-item-evidence" aria-label="Item screenshot and icon">${contributionScreenshotMarkup(candidate)}${contributionFieldMarkup('iconId',fields.iconId||{value:'',confirmed:false},{kind:'item'})}</section>`;
}
export function contributionStorageMessage(status={}){
    if(status.unsaved)return 'Your latest changes are not saved. Keep Eye of Zomm open and select Process queue to retry. Your previously saved drafts are kept.';
    if(status.saving)return 'Saving contribution drafts…';
    if(status.paused&&status.reason==='storage')return 'EoZ cannot save to this device right now. Check that your drive is connected and has free space, then select Process queue to retry. Previously saved drafts are kept.';
    if(status.paused&&status.reason==='quota')return 'Browser storage is full. Clear completed local drafts or remove an unwanted screenshot, then select Process queue to retry. Previously saved drafts are kept.';
    if(status.paused&&status.reason==='sources')return 'This item has many source suggestions. Add further drop sources manually in its draft. Your saved work is kept.';
    if(status.paused)return status.completedHistory>0?'Your saved work fills the discovery queue. Select Clear completed local drafts to make room. New discoveries will resume when there is space.':'Your saved drafts fill the discovery queue. Finish or dismiss an unwanted draft, or remove its screenshot, to resume new discoveries. Existing drafts are saved.';
    if(Number.isSafeInteger(status.evictedDiscoveries)&&status.evictedDiscoveries>0)return `Made room by removing ${status.evictedDiscoveries} older, unedited ${status.evictedDiscoveries===1?'discovery':'discoveries'}. Your drafts are saved.`;
    return 'Your drafts are saved. Older, unedited discoveries are cleared automatically when space is needed.';
}
const OCR_AREA_STORAGE_KEY='eql-eye-of-zomm-ocr-areas-v1',MAX_OCR_AREAS=12;
export function normalizeOcrArea(value){
    if(!value||typeof value!=='object')return null;
    const region=Object.fromEntries(['x','y','width','height'].map(key=>[key,value[key]]));
    return Object.values(region).every(Number.isFinite)&&region.x>=0&&region.x<1&&region.y>=0&&region.y<1&&region.width>0&&region.height>0&&region.x+region.width<=1.000001&&region.y+region.height<=1.000001
        ?{x:region.x,y:region.y,width:Math.min(region.width,1-region.x),height:Math.min(region.height,1-region.y)}:null;
}
const frameSize=value=>value&&Number.isSafeInteger(value.width)&&Number.isSafeInteger(value.height)&&value.width>0&&value.height>0&&value.width<=8192&&value.height<=8192&&value.width*value.height<=16*1024*1024?{width:value.width,height:value.height}:null;
const validAreaProfile=value=>{const region=normalizeOcrArea(value?.region),size=frameSize(value?.referenceSize);return region&&size&&region.width*size.width>=16&&region.height*size.height>=16;};
const areaKey=(source,owner)=>source&&['character','contribution'].includes(owner)&&String(source.label||source.name||'').trim()?JSON.stringify([String(source.label||source.name).slice(0,160),String(source.type||'').slice(0,20),owner]):'';
export function parseEditedStats(text){
    const result={},aliases={MANA:'MP',ENDURANCE:'END',ATTACK:'ATK',STRENGTH:'STR',STAMINA:'STA',AGILITY:'AGI',DEXTERITY:'DEX',WISDOM:'WIS',INTELLIGENCE:'INT',CHARISMA:'CHA',MITIGATION_AC:'AC_MITIGATION',AC_SOFTCAP:'AC_MITIGATION_SOFTCAP',EVASION_AC:'AC_EVASION',OFFENSE:'ATK_OFFENSE',ACCURACY:'ATK_ACCURACY',ACCURACY_BONUS:'ACCURACY',DAMAGE_BONUS:'DMG_BONUS'};
    for(const line of String(text).split('\n').filter(value=>value.trim())){
        const match=line.match(/^\s*([A-Za-z][A-Za-z0-9_ .%]{0,39})\s*:\s*(\?|[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*$/);
        if(!match)throw Error(`Use STAT: number (or ?) on each line: ${line.slice(0,60)}`);
        Object.assign(aliases,{MAGIC_RESIST:'SV_MAGIC',FIRE_RESIST:'SV_FIRE',COLD_RESIST:'SV_COLD',POISON_RESIST:'SV_POISON',DISEASE_RESIST:'SV_DISEASE',VOID_RESIST:'SV_CORRUPTION'});
        const label=match[1].trim().replace(/[.]/g,'').replace(/[ %]+/g,'_').replace(/_+$/,'').toUpperCase(),key=aliases[label]||label,value=match[2]==='?'?null:Number(match[2].replace(/,/g,''));
        if(Object.hasOwn(result,key))throw Error(`Enter ${key} only once in the stat block.`);
        if(value!==null&&(!Number.isFinite(value)||Math.abs(value)>1e9))throw Error(`Review the numeric value for ${key}.`);
        result[key]=value;
    }
    return result;
}

export function mountCaptureWorkspace({document=globalThis.document,storage=globalThis.localStorage,preferenceStorage=storage,characterStorage=storage,
    characterRepository=globalThis.eyeOfZommCharacterRepository,openWikiPage=null,
    capture=globalThis.eyeOfZommCapture,wiki=globalThis.eyeOfZommWiki,share=globalThis.eyeOfZommShare,inventory=globalThis.eyeOfZommInventory,achievements=globalThis.eyeOfZommAchievements,navigate=()=>{},contributionStorage=storage,
    features={},getPack=()=>({}),getBasePack=getPack,getCatalogLoad=()=>null,getProfile=()=>({}),getAppearance=()=>({}),notify=()=>{},onDiscoveryItem=()=>false,onDiscoveryLocation=()=>false,onDiscoveryCapture=()=>{},onReplay=()=>{}}={}){
    const root=document.getElementById('contribution-workspace'),characterRoot=document.getElementById('character-workspace'),settingsRoot=document.getElementById('capture-settings');
    if(!root||!characterRoot||!settingsRoot)return{consumeLog(){},refresh(){},dispose(){},beginDiscoveryContribution:async()=>({ok:false,error:'Contribute is unavailable.'}),cancelDiscoveryContribution:async()=>({ok:true})};
    root.dataset.featureUi='contributions';characterRoot.dataset.featureUi='character';settingsRoot.dataset.featureUi='screenReading';
    let availability=normalizeFeatures(features),featureEpoch=0;const enabled=id=>featureEnabled(availability,id);
    let ignoreEntries=[],ignoreMatcher=null,ignoreMatcherPack=null,ignoreRevision=0,ignoreMatcherRevision=-1;
    let ignoresReady=typeof wiki?.contributionIgnores!=='function',ignoreLoad=null,ignoreLoadEpoch=0;
    function entityIgnored(target){
        if(target.kind==='item'&&skipContributionItem(target.name))return true;
        const pack=getPack();if(!ignoreMatcher||ignoreMatcherPack!==pack||ignoreMatcherRevision!==ignoreRevision){ignoreMatcher=createContributionIgnoreMatcher(ignoreEntries,pack);ignoreMatcherPack=pack;ignoreMatcherRevision=ignoreRevision;}return ignoreMatcher(target);}
    const warning=message=>notify(message,{tone:'warning'}),queue=createContributionQueue({storage:contributionStorage,getPack,onWarning:warning,isIgnored:entityIgnored,
        isDraftInUse:id=>manuallyEditedContributions.has(id)||id===selectedId&&Boolean(document.activeElement?.closest('[data-candidate-form]'))});
    const repositoryClient=typeof characterRepository?.bootstrap==='function'?createCharacterRepositoryClient({api:characterRepository,legacyStorage:storage,onWarning:warning,onChange:repositoryChanged}):null;
    const profiles=repositoryClient?.profiles||createCharacterProfiles({storage:characterStorage,onWarning:warning});
    let contributionResolverCache=null;
    function contributionResolver(){
        const pack=getPack(),key=[pack,pack.items,pack.npcs,pack.zones,pack.wikiEntities,pack.meta?.manifestVersion||pack.meta?.version,pack.meta?.wikiEntitiesComplete,pack.meta?.sample];
        if(!contributionResolverCache||key.some((value,index)=>value!==contributionResolverCache.key[index]))contributionResolverCache={key,value:createWikiResolver(pack)};
        return contributionResolverCache.value;
    }
    const manuallyEditedContributions=new Set(queue.snapshot().filter(candidate=>candidate.playerText||candidate.attachment||candidate.baseRecovery||Object.values(candidate.fields||{}).some(field=>field?.edited===true||field?.confirmed===true)||(candidate.sources||[]).some(source=>source.edited===true||source.confirmed===true)).map(candidate=>candidate.id));
    let character=repositoryClient?.model()||createCharacterModel({storage:profiles.storage,onWarning:warning}),walkthrough=repositoryClient?.walkthrough()||createCharacterWalkthrough({storage:profiles.storage,onWarning:warning});
    let inventoryPager=null,repositoryWasPending=false,repositoryStarted=false,repositoryRefreshQueued=false;
    const $=(selector,base=root)=>base.querySelector(selector),unsubscribers=[];
    let itemBaseUi=null,contributionIcons=null,contributionChoices=null,liveMatchesView=null;
    const liveMatchesLookup=createContributionMatchLookup({lookup:typeof wiki?.matches==='function'?request=>wiki.matches(request):null});
    let disposed=false,busy=false,publishing=false,selectedId=queue.snapshot()[0]?.id||'',selectedCard='',captureState={phase:'disabled'},sources=[],optIn=false,account=null,plan=null,matches=null,lastStats=null,shareImage=null,shareSheet=null,uploadId=null,dragId='',cursor=0;
    let walkthroughStageKey='',walkthroughEpoch=0,baseProposalId='',walkthroughMessage='',sourceStart=null,characterRefreshPending=false,walkthroughSlotsPending=false,sourceListEpoch=0,manualItemRead=null,lastStatsManualRead=null;
    let catalogPackItems=null,catalogVersion='',matchResults=[],matchCardId='';
    let profileSeeded=Boolean(character.snapshot().metadata.name),wikiLoaded=false,reviewEpoch=0,offlineCharacterSessionId='';
    let areaProfiles=[],areaPreview=null,areaDraft=null,areaEpoch=0,areaOpening=false,areaSaving=false,areaDrag=null;
    const filterKey='eql-eye-of-zomm-contribution-filters-v1';
    let enabledGaps=CONTRIBUTION_FILTERS.map(value=>value.key);
    try{const saved=JSON.parse(preferenceStorage?.getItem(filterKey)||'null');if(Array.isArray(saved))enabledGaps=saved.filter(key=>CONTRIBUTION_FILTERS.some(filter=>filter.key===key));}catch{/* Optional browsing preferences never block drafts. */}
    let discoveryUiReady=false,hiddenDraftsChanged=false,spawnPromptEpoch=0,masterEpoch=0,masterPending=null,reviewLease=null,reviewWasStale=false,observationReviewEpoch=0;
    const queuePresentations=new Map(),queueRowViews=new Map();let presentationEpoch=0;
    const discoveryListActive=()=>Boolean(root.closest('.view.is-active')&&root.querySelector('#contribution-discoveries-panel')?.hidden!==true);
    const discoveryChecksActive=()=>enabled('contributions')&&discoveryListActive();
    const discoveryGate=createContributionDiscoveryGate({verify:typeof wiki?.verifyDiscovery==='function'?request=>wiki.verifyDiscovery(request):null,review:request=>wiki?.reviewDiscovery?.(request)??wiki?.verifyDiscovery?.(request),getPack:getBasePack,onChange(covered){
        if(disposed||!discoveryUiReady||publishing)return;
        if(covered)queue.retireCovered(covered);
        const previous=selectedId,rows=queueRows();if(!rows.some(candidate=>candidate.id===selectedId)&&!leasedReviewCandidate()){selectedId=rows[0]?.id||'';matches=null;invalidatePlan();}
        renderQueue();renderReviewState();if(previous!==selectedId||!root.contains(document.activeElement)||$('[data-observation-details]'))renderCandidate({onlyChanged:true});if(characterVisible())renderInventoryGaps();
    }});
    // A display receipt is not publish proof. Incremental log relations may need
    // a new check without withdrawing the identity that was already on screen.
    const hasDiscoveryGap=candidate=>(candidate.reasons||[]).some(reason=>['missing-page','missing-population','missing-source','tier0-verification','catalog-unknown'].includes(reason));
    const presentationIdentity=candidate=>{const pack=getPack();return JSON.stringify([presentationEpoch,pack.meta?.manifestVersion||pack.meta?.version,pack.meta?.schemaVersion,pack.meta?.wikiEntitiesComplete,pack.meta?.sample,candidate.id,candidate.kind,candidate.title||candidate.name,candidate.zone,candidate.instance||'unknown']);};
    function retainPresentation(raw,shown){
        const sourceKey=value=>JSON.stringify([value.npc,value.zone,value.instance]),allowed=new Set(shown.sources.map(sourceKey));
        return {...raw,title:shown.title,membership:shown.membership,intent:shown.intent,reasons:shown.reasons,relations:shown.relations,sources:raw.sources.filter(source=>allowed.has(sourceKey(source)))};
    }
    function queuedPresentation(raw){
        const saved=queuePresentations.get(raw?.id);
        if(!saved||!discoveryListActive()||!hasDiscoveryGap(raw)||saved.identity!==presentationIdentity(raw)||discoveryGate.state(raw)==='covered'){if(raw)queuePresentations.delete(raw.id);return null;}
        return retainPresentation(raw,saved.candidate);
    }
    const visibleQueueCandidates=(drafts=queue.snapshot())=>{
        if(!discoveryListActive())queuePresentations.clear();
        const candidates=drafts.filter(candidate=>candidate.status!=='submitted'&&!entityIgnored({kind:candidate.kind,name:candidate.title||candidate.name})),decisions=queue.sourceDecisionKeys(),resolver=contributionResolver();
        const eligible=candidates.filter(candidate=>!decisions.length||manuallyEditedContributions.has(candidate.id)||!automaticSourceDraftComplete(candidate,decisions,{pack:getPack(),resolver})),ids=new Set(eligible.map(candidate=>candidate.id));
        for(const id of queuePresentations.keys())if(!ids.has(id))queuePresentations.delete(id);
        return eligible.map(candidate=>{
            if(reviewLease?.editingDestination&&reviewLease.id===candidate.id&&presentationIdentity(candidate)===reviewLease.identity)return {...candidate,provisional:true};
            const fresh=discoveryGate.project(candidate,{request:discoveryChecksActive()});
            if(fresh&&discoveryListActive()&&candidate.manual!==true)queuePresentations.set(candidate.id,{identity:presentationIdentity(candidate),candidate:fresh});
            const shown=fresh||queuedPresentation(candidate);
            if(shown)return shown;
            const state=discoveryGate.state(candidate);
            if(discoveryListActive()&&hasDiscoveryGap(candidate)&&state!=='covered')return {...candidate,provisional:true};
            return null;
        }).filter(Boolean);
    };
    let queueSearch='';
    const queueRows=()=>visibleContributionQueue(visibleQueueCandidates(),enabledGaps,queueSearch);
    selectedId=queueRows()[0]?.id||'';
    let inventoryWatchEpoch=0,inventoryMessage='',statsStarting=false,spawnArmedId='',iconPage=0,achievementsViewKey='';
    const discoveryRequests=new Map();let discoveryCapture=null,discoveryStarting=null,discoverySourceId='',discoveryMessage='',captureStatusRevision=0;
    let contributionVisible=false,contributionReaderSuppressed=false,contributionReaderEpoch=0,contributionEnteredAt=0,contributionEvidencePending=false,contributionIconCrop=null,contributionEvidenceEpoch=0,contributionTab='discoveries';
    const dismissedCaptureImages=new Set();
    let automaticContributions=null;
    function cancelAutomaticContribution(){contributionEvidenceEpoch++;automaticContributions?.cancel();}
    function markContributionEdited(){if(selectedId)manuallyEditedContributions.add(selectedId);cancelAutomaticContribution();}
    try{const raw=preferenceStorage?.getItem(OCR_AREA_STORAGE_KEY);if(raw&&raw.length<=24000){const parsed=JSON.parse(raw);if(Array.isArray(parsed))areaProfiles=parsed.slice(-MAX_OCR_AREAS).filter(value=>typeof value?.key==='string'&&value.key.length<=1000&&validAreaProfile(value)).map(value=>({key:value.key,region:normalizeOcrArea(value.region),referenceSize:frameSize(value.referenceSize)}));}}catch{/* A damaged optional calibration must not block ordinary capture. */}
    root.innerHTML=`<header class="capture-toolbar contribution-heading"><div><h2>Contribute</h2><p>Log in for live checks. Admins see your wiki name, app and IP for 24 hours.</p></div><div class="capture-actions contribution-account"><span data-account-status role="status">Not connected</span><button class="secondary-button" data-wiki-login>Log in to wiki</button><button class="text-button" data-wiki-refresh>Refresh account</button></div></header>
        <div class="contribution-layout"><aside class="panel contribution-sidebar"><h3>Discovery queue</h3><fieldset class="contribution-filters"><legend>Show gaps</legend><div data-contribution-filters></div></fieldset><p class="settings-helper" data-contribution-count role="status"></p><p class="settings-helper" data-contribution-storage-status role="status"></p><button class="secondary-button" type="button" data-process-contribution-queue>Process queue</button><p class="settings-helper" data-contribution-process-result role="status" hidden></p><div data-completed-history-controls hidden><button class="text-button" type="button" data-clear-completed-contributions>Clear completed local drafts</button><p class="settings-helper">Removes completed draft copies from this device; keeps unfinished work and wiki pages.</p></div><details class="contribution-manual"><summary>Add a page manually</summary><form data-add-contribution><label>Type<select name="kind"><option value="item">Item</option><option value="npc">Monster</option><option value="zone">Zone</option></select></label><label>Name<input name="name" required maxlength="230" placeholder="ex. Thornstinger"></label><button class="secondary-button">Add for review</button></form></details><div data-contribution-list></div></aside><article class="panel contribution-editor" data-contribution-editor></article></div><div class="panel wiki-review" data-wiki-review hidden></div>`;
    settingsRoot.innerHTML=`<h2>Screen reading</h2><label class="check-control"><input type="checkbox" data-capture-opt-in> Enable screen reading</label><p class="settings-helper">Read item windows and Character stats locally. Uses your selected game window or display. No audio or video recording.</p><details><summary>Supported layouts and privacy</summary><p class="settings-helper">Screen reading uses local OCR to propose text from visible item tooltips, full examine windows and Character statistics. The reader automatically recognizes the Default and Default Modern game layouts. For Character stats, open Inventory’s Stats tab in Default, or scroll down to the full stat panel in Default Modern. Other custom skins may be inaccurate. While enabled, opening Contribute starts item reading automatically, about once per second. A single recommended game window is selected; otherwise choose a source. Automatic reading fills existing items detected from chat or logs. Check an open item works without a log entry. Character stat reading starts from Character and temporarily owns that source. Screenshot files and pasted images use the same local OCR. Audio is never captured, and no video recording is saved.</p></details><p class="screen-reading-master-warning" data-screen-reading-warning>When unchecked, ALL screen reading is disabled: automatic and manual item reading, Character stat reading, screenshot capture and screenshot/clipboard OCR. Active readers stop immediately. Logs, text entry and inventory-file imports continue to work.</p><div class="capture-settings-controls" hidden><label>Source<select data-capture-source aria-label="Capture source"><option value="">Choose a window or display</option></select></label><div class="capture-actions"><button class="secondary-button" data-capture-sources>Choose source</button><button data-feature-ui="contributions" class="primary-button" data-capture-start>Start contribution capture</button><button class="secondary-button" data-capture-pause>Pause</button><button class="secondary-button" data-capture-stop>Stop all capture</button><button class="secondary-button" data-capture-calibrate disabled>Calibrate OCR area</button><button data-feature-ui="contributions" class="text-button" data-capture-import>Read a screenshot</button></div></div><p data-capture-status class="settings-helper" role="status">Screen reading disabled.</p>`;
    characterRoot.innerHTML=`<div class="capture-toolbar panel"><div><label class="character-profile-select">Character Select<select data-character-select aria-label="Character Select"></select></label><p>Import your inventory and achievements, read your displayed stats and share your character. Keep all your gear equipped.</p></div></div>
        <section class="panel character-walkthrough" aria-label="Character capture walkthrough"><ol data-walkthrough-steps></ol><div data-walkthrough-stage></div><p data-walkthrough-status role="status"></p><div class="capture-actions"><button class="text-button" data-walkthrough-back>Back</button><button class="text-button" data-character-stop>Cancel walkthrough</button></div></section><p data-character-status role="status"></p>
        <details class="character-workbench" data-character-workbench open><summary>Character inventory</summary><div class="character-sheet"><aside class="character-profile-panel"><div data-character-identity></div></aside><section class="character-equipment-panel"><div class="panel-heading"><h3>Equipment</h3><button class="text-button" data-character-reimport>Import files</button></div><p class="settings-helper">Equipment comes from your inventory export. You can still adjust your saved layout here.</p><div class="character-slots" data-character-slots aria-label="Equipment slots"></div><div class="capture-actions" data-character-placement-status role="status"></div></section><section class="character-totals-panel"><div class="character-mini-stats" data-character-stat-summary></div><p class="character-estimate-note">Recorded game stats · ? unread. Changing saved items does not recalculate these values.</p></section></div><section class="character-bags"><div class="panel-heading"><h3>Inventory <small data-character-inventory-count></small></h3><div class="capture-actions"><button class="text-button" data-character-add>Add item</button><button class="character-clear-inventory" data-character-clear>Clear inventory</button></div></div><p class="settings-helper">Items from your export stay saved. <span data-feature-ui="contributions">Missing wiki entries can be submitted through Contribute; their exported slots stay empty.</span></p><div class="character-inventory" data-character-inventory data-loose-inventory aria-label="Loose inventory"></div></section><section class="character-selection" data-character-editor aria-label="Selected item"></section>
        <details class="panel"><summary>Search the wiki item catalog</summary><section class="character-catalog" data-character-catalog aria-label="Character item catalog"></section></details>
        <section class="panel" data-feature-ui="contributions" data-character-wiki-gaps></section><details class="panel character-stats"><summary>Review recorded game stats</summary><div data-stat-proposal></div><div data-character-stats></div></details><button class="secondary-button" data-character-preview>Preview current snapshot</button></details>`;
    const dialog=document.createElement('dialog');dialog.className='character-share-dialog';dialog.dataset.featureUi='character';dialog.setAttribute('aria-label','Review character snapshot');dialog.innerHTML='<div class="panel-heading"><h2>Review character inspect</h2><button class="text-button" data-share-close>Close</button></div><p>Your interactive character sheet appears on your wiki user page. Sharing again updates that character’s sheet. Hover or focus gear to inspect it; click an item to open its wiki page.</p><section class="character-screenshot-picker" data-share-photo aria-label="Optional character screenshot"></section><section data-share-inspect></section><details><summary>PNG export preview</summary><img data-share-image alt="Character equipment and total statistics"></details><div class="capture-actions"><button class="primary-button" data-share-copy>Copy PNG</button><button class="secondary-button" data-share-save>Save PNG</button></div><label>Caption<textarea data-share-caption maxlength="1000" rows="2"></textarea></label><button class="secondary-button" data-share-upload>Share on my User page</button><p data-share-status role="status"></p>';document.body.append(dialog);
    const uploadButton=dialog.querySelector('[data-share-upload]');
    let shareComplete=false;
    const screenshotPicker=mountCharacterScreenshotPicker({
        root:dialog.querySelector('[data-share-photo]'),api:wiki,
        getContextKey:()=>{const {name,server}=character.snapshot().metadata;return profiles.activeId()+'\n'+JSON.stringify([name,server]);},
        onBusy:value=>{uploadButton.disabled=value||shareComplete;},
        onChange:()=>{
            // Keep Share disabled until the filename review finishes. Merely
            // viewing a photo should never re-enable a completed submission.
            uploadId=null;shareComplete=false;
            uploadButton.textContent='Share on my User page';
            shareStatus('Review your selection before sharing the updated character sheet.');
        }
    });
    listen(dialog,'close',()=>screenshotPicker.close());
    const areaDialog=document.createElement('dialog');areaDialog.className='ocr-area-dialog';areaDialog.setAttribute('aria-labelledby','ocr-area-title');areaDialog.innerHTML=`<h2 id="ocr-area-title">Calibrate OCR area</h2><p data-area-source></p><p>Select the complete item tooltip, examine window or Inventory/stat pane, including its item name or heading, metadata and footer. Keep it visible until an editable proposal appears. Drag over the pane, or enter its percentages below. Only this area will be read. The preview is the last frame from your selected source; it is never saved.</p><div class="ocr-area-stage" data-area-stage><img data-area-image alt="Last frame from the current capture source" draggable="false"><div class="ocr-area-selection" data-area-selection></div></div><form data-area-form><fieldset><legend>Area as a percentage of the full frame</legend><div class="ocr-area-fields">${[['x','Left'],['y','Top'],['width','Width'],['height','Height']].map(([key,label])=>`<label>${label} (%)<input data-area-percent="${key}" name="${key}" type="number" min="${key==='width'||key==='height'?'0.1':'0'}" max="100" step="0.1" required></label>`).join('')}</div></fieldset><p data-area-status role="status"></p><div class="capture-actions"><button class="primary-button" type="submit" data-area-save>Save area</button><button class="secondary-button" type="button" data-area-full>Full frame</button><button class="text-button" type="button" data-area-cancel>Cancel</button></div></form>`;document.body.append(areaDialog);
    const itemTooltip=document.createElement('aside');itemTooltip.className='character-item-tooltip';itemTooltip.hidden=true;itemTooltip.setAttribute('role','dialog');itemTooltip.setAttribute('aria-label','Item inspect');document.body.append(itemTooltip);
    const augmentDialog=document.createElement('dialog');augmentDialog.className='character-augment-picker';augmentDialog.dataset.featureUi='character';augmentDialog.setAttribute('aria-label','Choose Exaltation');document.body.append(augmentDialog);
    let augmentCatalog=null,tooltipTimer=null,tooltipShowTimer=null,pendingTooltipButton=null,pickerEpoch=0,tooltipCardId='';
    listen(augmentDialog,'close',()=>{if(!augmentDialog.open){pickerEpoch++;augmentDialog.onpaste=null;}});
    const characterCatalog=mountCharacterCatalog({host:$('[data-character-catalog]',characterRoot),getPack,onAdd(input){if(publishing)return{ok:false,error:'Wait until the reviewed wiki action completes.'};const result=character.intake(input);if(result.ok){if(walkthrough.snapshot().active){walkthrough.rememberItem?.(result.candidate);character.autoAssign(result.candidate.id);}selectedCard=result.candidate.id;shareImage=null;renderCharacter();}return result;}});
    function listen(element,event,callback,options){element?.addEventListener(event,callback,options);unsubscribers.push(()=>element?.removeEventListener(event,callback,options));}
    const achievementSection=document.createElement('section');
    achievementSection.className='panel character-achievements-panel';
    achievementSection.dataset.characterAchievements='';
    $('[data-character-editor]',characterRoot).before(achievementSection);
    if(repositoryClient){
        const status=document.createElement('p');status.dataset.characterRepositoryStatus='';status.className='settings-helper';status.setAttribute('role','status');$('[data-character-status]',characterRoot).after(status);
        const retry=document.createElement('button');retry.type='button';retry.className='text-button';retry.dataset.characterRepositoryRetry='';retry.textContent='Reload saved Character';retry.hidden=true;status.after(retry);listen(retry,'click',()=>void act(async()=>{await repositoryClient.retry();catalogPackItems=null;renderCharacter();await inventoryPager.refresh({reset:true});}));
        inventoryPager=mountCharacterInventoryPager({root:characterRoot,autoLoad:false,query:request=>repositoryClient.queryPage(request),getContextKey:()=>repositoryClient.contextKey(),
            onPage(){catalogPackItems=null;renderCharacter({preserveEditor:$('[data-character-editor]',characterRoot).contains(document.activeElement),preserveStats:$('[data-character-stats]',characterRoot).contains(document.activeElement)});},onError:error=>warning(error.message)});
    }
    const discoveryPanel=document.createElement('section');
    discoveryPanel.id='contribution-discoveries-panel';discoveryPanel.dataset.contributionDiscoveries='';discoveryPanel.setAttribute('role','tabpanel');discoveryPanel.setAttribute('aria-labelledby','contribution-discoveries-tab');
    const discoveryLayout=$('.contribution-layout'),reviewPanel=$('[data-wiki-review]');
    discoveryLayout.before(discoveryPanel);discoveryPanel.append(discoveryLayout,reviewPanel);
    const contributionTabs=document.createElement('div');contributionTabs.className='contribution-tabs';contributionTabs.setAttribute('role','tablist');contributionTabs.setAttribute('aria-label','Contribute to Wiki');
    contributionTabs.innerHTML='<button type="button" id="contribution-discoveries-tab" role="tab" aria-selected="true" aria-controls="contribution-discoveries-panel" data-contribution-tab="discoveries">Discoveries</button><button type="button" id="contribution-history-tab" role="tab" aria-selected="false" aria-controls="contribution-history-panel" tabindex="-1" data-contribution-tab="history">Contribution History</button>';
    discoveryPanel.before(contributionTabs);
    const historyPanel=document.createElement('section');historyPanel.id='contribution-history-panel';historyPanel.className='contribution-history';historyPanel.hidden=true;historyPanel.setAttribute('role','tabpanel');historyPanel.setAttribute('aria-labelledby','contribution-history-tab');
    const contributionSection=document.createElement('section');contributionSection.className='panel contribution-section';contributionSection.dataset.contributionSection='';
    const heading=$('.contribution-heading');root.prepend(contributionSection);contributionSection.append(heading,contributionTabs,discoveryPanel,historyPanel);
    const contributionHistory=mountContributionHistory({host:historyPanel,wiki});
    unsubscribers.push(()=>contributionHistory.dispose());
    function setContributionTab(next,{focus=false}={}){
        if(publishing||!['discoveries','history'].includes(next))return;
        if(next!==contributionTab){saveCandidate();cancelAutomaticContribution();}
        contributionTab=next;discoveryPanel.hidden=next!=='discoveries';historyPanel.hidden=next!=='history';
        for(const button of contributionTabs.querySelectorAll('[role="tab"]')){const selected=button.dataset.contributionTab===next;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;if(selected&&focus)button.focus();}
        contributionHistory.setActive(next==='history'&&Boolean(root.closest('.view.is-active')));refreshContributionReader();
    }
    listen(contributionTabs,'click',event=>{const button=event.target.closest('[data-contribution-tab]');if(button)setContributionTab(button.dataset.contributionTab);});
    listen(discoveryPanel,'click',event=>{if(event.target.closest('[data-open-contribution-history]'))setContributionTab('history',{focus:true});});
    listen(contributionTabs,'keydown',event=>{if(!event.target.closest('[role="tab"]')||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();setContributionTab(event.key==='Home'?'discoveries':event.key==='End'?'history':contributionTab==='history'?'discoveries':'history',{focus:true});});
    function shareStatus(message,error=false){const host=dialog.querySelector('[data-share-status]');host.textContent=message;host.classList.toggle('capture-warning',error);}
    function repositoryChanged(next){
        if(disposed)return;
        const status=$('[data-character-repository-status]',characterRoot);
        if(status)status.textContent=next.error?`Character changes were not saved: ${next.error}`:!next.ready?'Opening your private inventory…':next.loading?'Reading inventory…':next.pending?'Saving Character changes…':'Character changes saved on this computer.';
        const retry=$('[data-character-repository-retry]',characterRoot);if(retry)retry.hidden=!next.error;
        const completed=repositoryWasPending&&!next.pending;repositoryWasPending=next.pending;
        if(next.ready&&(!repositoryStarted||completed)){
            repositoryStarted=true;
            if(!repositoryRefreshQueued){repositoryRefreshQueued=true;queueMicrotask(()=>{repositoryRefreshQueued=false;if(disposed)return;
                profileSeeded=Boolean(character.snapshot().metadata.name);renderCharacter({preserveEditor:$('[data-character-editor]',characterRoot).contains(document.activeElement),preserveStats:$('[data-character-stats]',characterRoot).contains(document.activeElement)});
                if(!next.error)void inventoryPager?.refresh({reset:true});
            });}
        }
    }
    async function act(callback){if(disposed||busy)return;busy=true;contributionEvidenceEpoch++;renderCharacterSelect();try{const result=await callback();await repositoryClient?.flush();return result;}catch(error){const message=error.message||'This action could not complete.';if(dialog.open)shareStatus(message,true);else warning(message);}finally{busy=false;if(!disposed)renderCharacterSelect();}}
    function invalidatePlan(){reviewEpoch++;plan=null;$('[data-wiki-review]').hidden=true;}
    function reviewIsCurrent(candidate,epoch){return !disposed&&epoch===reviewEpoch&&selectedId===candidate?.id&&JSON.stringify(selected())===JSON.stringify(candidate);}
    function setPublishing(value){publishing=value;root.inert=value||!enabled('contributions');characterRoot.inert=value||!enabled('character');dialog.inert=value;root.setAttribute('aria-busy',String(value));characterRoot.setAttribute('aria-busy',String(value));updatePublishAvailability();if(!value)contributionHistory.markChanged();}
    function selected(){if(!enabled('contributions')||reviewLease?.editingDestination&&reviewLease.id===selectedId)return null;const candidate=queue.snapshot().find(c=>c.id===selectedId);return candidate&&!entityIgnored({kind:candidate.kind,name:candidate.title||candidate.name})?discoveryGate.project(candidate,{request:discoveryChecksActive()}):null;}
    function leasedReviewCandidate(){
        if(!reviewLease)return null;
        const raw=queue.snapshot().find(candidate=>candidate.id===selectedId),state=raw&&discoveryGate.state(raw);
        if(!raw||raw.id!==reviewLease.id||raw.status==='submitted'||!reviewLease.editingDestination&&!hasDiscoveryGap(raw)||entityIgnored({kind:raw.kind,name:raw.title||raw.name})||
            presentationIdentity(raw)!==reviewLease.identity||!reviewLease.editingDestination&&state==='covered'){
            reviewLease=null;return null;
        }
        return reviewLease.editingDestination?raw:retainPresentation(raw,reviewLease.candidate);
    }
    // Presentation and local editing may retain one previously confirmed draft.
    // selected() remains the fresh-proof path for preview/automatic actions.
    const reviewCandidate=()=>selected()||leasedReviewCandidate();
    function renderReviewState(){
        const candidate=selected(),host=$('[data-contribution-editor]');
        if(candidate&&candidate.manual!==true&&root.closest('.view.is-active')&&contributionTab==='discoveries'&&host.querySelector('[data-candidate-form]')?.dataset.reviewCandidateId===candidate.id){const raw=queue.snapshot().find(value=>value.id===candidate.id);reviewLease={id:candidate.id,identity:presentationIdentity(raw),candidate};}
        const retained=!candidate&&leasedReviewCandidate();
        let status=host.querySelector('[data-contribution-proof-status]');
        if(!status&&host.querySelector('[data-candidate-form]')){status=document.createElement('p');status.dataset.contributionProofStatus='';status.className='settings-helper';status.setAttribute('role','status');host.prepend(status);}
        if(status){
            status.hidden=!retained;
            if(retained){
                const raw=queue.snapshot().find(value=>value.id===retained.id),state=discoveryGate.state(raw);
                const message=reviewLease.editingDestination?'Check your edited destination before previewing or publishing.':state==='checking'?'Checking the live wiki…':state==='unknown'?'Live wiki check unavailable. Your draft is saved.':'Your draft is saved. Check the live wiki again to preview or publish.';
                if(status.firstChild?.nodeValue!==message){
                    const retry=document.createElement('button');retry.type='button';retry.className='text-button';retry.dataset.reviewGap=raw.id;retry.textContent='Check live wiki';
                    status.replaceChildren(document.createTextNode(message),retry);
                }
                status.querySelector('[data-review-gap]').disabled=reviewLease.editingDestination&&!raw.title?.trim();
            }
        }
        const button=$('[data-prepare-contribution]');if(button)button.disabled=publishing||!candidate;
        if(retained&&!reviewWasStale)cancelAutomaticContribution();
        reviewWasStale=Boolean(retained);updatePublishAvailability();
    }

    function saveCandidate({reviewFields=false,destinationField=null,zoneEdited=false}={}){
        const candidate=reviewCandidate(),form=$('[data-candidate-form]');if(!candidate||!form||publishing)return candidate;
        const data=new FormData(form),fields={...candidate.fields},originalCandidate=JSON.parse(form.dataset.originalCandidate||'{}');
        for(const row of form.querySelectorAll('[data-field-key]')){
            const key=row.dataset.fieldKey,input=row.querySelector('[data-field-value]');if(!input)continue;const picker=row.querySelector('[data-choice-picker]');let value=picker?readContributionChoicePicker(picker):input.value;
            if(!picker&&input.dataset.array==='true')value=value.split(input.dataset.lines==='true'||['statLines','knownLoot','knownNPCs'].includes(key)?/\n/:/[,\n]/).map(s=>s.trim()).filter(Boolean);
            else if(input.dataset.type==='boolean')value=value===''?'':value==='true';
            else if(input.dataset.type==='number'&&value.trim()!==''&&Number.isFinite(Number(value)))value=Number(value);
            if(!picker&&value==='?')value='';
            const original=row.dataset.originalField?JSON.parse(row.dataset.originalField):null,unchanged=original&&JSON.stringify(value)===JSON.stringify(original.value);
            if(unchanged&&(!reviewFields||row.closest('[data-additional-contribution]')?.open===false))continue;
            const previous=candidate.fields[key],nonblank=Array.isArray(value)?value.length>0:value!==''&&value!==null;
            fields[key]={value,confirmed:key==='notable'?typeof value==='boolean':reviewFields?nonblank:previous?.confirmed===true,edited:previous?.edited===true||!unchanged,...(key==='notable'&&typeof value==='boolean'?{source:'player'}:{})};
        }
        const itemStatPatch=candidate.kind==='item'?itemBaseUi?.readPatch({...candidate,fields},{reviewed:reviewFields}):null;
        if(itemStatPatch){for(const key of Object.keys(fields))if(!Object.hasOwn(itemStatPatch.fields,key))delete fields[key];Object.assign(fields,itemStatPatch.fields);}
        const sources=candidate.sources.map((source,index)=>{const button=form.querySelector(`[data-source-toggle="${index}"]`);return {...source,confirmed:button?button.getAttribute('aria-pressed')==='true':source.confirmed,...(button&&button.getAttribute('aria-pressed')!==String(contributionSourceIncluded(source))?{edited:true}:{})};});
        const patch={...(itemStatPatch?{baseRecovery:itemStatPatch.baseRecovery}:{}),...Object.fromEntries(['name','title','zone','era','playerText'].map(key=>[key,data.get(key)===String(originalCandidate[key]??'')?candidate[key]:data.get(key)])),intent:data.get('intent')||candidate.intent||'create',instance:form.dataset.newZone==='true'?'normal':form.dataset.instanceEdited==='true'?form.elements.raid.checked?'raid':'normal':candidate.instance||'unknown',matchesReviewed:reviewFields||candidate.matchesReviewed===true,fields,sources};
        if(destinationField)patch[destinationField]=data.get(destinationField);
        // Returning to the original zone is also an edit. The previous
        // keystroke may have selected a different instance section.
        if(zoneEdited)patch.zone=data.get('zone');
        if(candidate.attachment)patch.attachment={...candidate.attachment,caption:String(data.get('attachmentCaption')||'').slice(0,1000),license:data.get('attachmentLicense')||'own-screenshot'};
        if(reviewFields&&patch.fields.lootKinds)patch.fields.lootKinds={...patch.fields.lootKinds,confirmed:true};
        const changed=Object.keys(patch).some(key=>JSON.stringify(patch[key])!==JSON.stringify(candidate[key]));
        if(changed){if(!reviewFields)patch.matchesReviewed=false;patch.planId=null;patch.status='needs-review';invalidatePlan();}
        // A live receipt may expose only a subset of a captured source list.
        // Saving that view must not erase the other observations from storage.
        const raw=queue.snapshot().find(value=>value.id===candidate.id);
        if(raw&&raw.manual!==true){
            const sourceKey=source=>JSON.stringify([source.npc,source.zone,source.instance]);
            const shownSources=new Set(candidate.sources.map(sourceKey));
            patch.sources=[...sources,...raw.sources.filter(source=>!shownSources.has(sourceKey(source)))];
            for(const key of ['knownLoot','knownNPCs'])if(patch.fields[key]?.edited!==true&&Array.isArray(raw.fields[key]?.value))patch.fields[key]={...patch.fields[key],value:[...new Set([...(patch.fields[key]?.value||[]),...raw.fields[key].value])]};
        }
        const updated=queue.update(candidate.id,patch);
        if(updated&&destinationField&&candidate.manual!==true){
            // Keep the user's current form editable while the new spelling has no action proof.
            reviewLease={id:updated.id,identity:presentationIdentity(updated),editingDestination:true};
        }
        renderContributionStorage();const saved=reviewCandidate();if(saved){renderedCandidateSignature=editorSignature(saved);renderReviewState();}return saved;
    }
    function selectContribution(id){
        if(!id||publishing)return false;
        if(!queueRows().some(candidate=>candidate.id===id)){
            if(!queueSearch||!visibleContributionQueue(visibleQueueCandidates(),enabledGaps).some(entry=>entry.id===id))return false;
            queueSearch='';$('[data-queue-search]').value='';
        }
        setContributionTab('discoveries');cancelAutomaticContribution();saveCandidate();selectedId=id;iconPage=0;invalidatePlan();renderQueue();renderCandidate();return true;
    }
    function addManualContribution(input,existingId=null){
        if(input.kind==='item'&&skipContributionItem(input.name)){
            notify('Several items share this name. EoZ skips this item for contributions.');return false;
        }
        const candidate=queue.add(input,true);
        if(!candidate||existingId&&candidate.id!==existingId){renderContributionStorage();return false;}
        if(queueSearch){queueSearch='';$('[data-queue-search]').value='';}
        selectedId=candidate.id;invalidatePlan();renderQueue();renderCandidate();return true;
    }
    function openItemDraft(name,fields){
        if(!enabled('contributions')||publishing||entityIgnored({kind:'item',name}))return false;
        saveCandidate();cancelAutomaticContribution();setContributionTab('discoveries');
        const existing=queue.snapshot().find(entry=>entry.kind==='item'&&normalizeWikiIdentity(entry.name)===normalizeWikiIdentity(name));
        if(existing?.planId||existing?.status==='submitted')return false;
        // Opening a second reading must never overwrite an earlier draft.
        if(!addManualContribution({kind:'item',name,fields:existing?{}:fields}))return false;
        navigate('contribute');loadWiki();return true;
    }
    // An editor can preview the ordinary section of a known, single-scope
    // page. Keep log evidence and saved visit answers untouched.
    function previewPlacement(candidate){
        const index=visitZoneIndex(getPack());
        const instance=candidate.instance==='unknown'&&zoneRaidStatus(index,candidate.zone)===false&&!hasRaidChoice(candidate,index)?'normal':candidate.instance;
        const sources=candidate.sources.map(source=>{
            if(source.instance!=='unknown')return source;
            const placement=reviewInstance(candidate,source,index);
            const ordinary=placement==='normal'&&candidate.instance==='raid'
                ||placement==='unknown'&&zoneRaidStatus(index,source.zone)===false;
            return ordinary?{...source,instance:'normal'}:source;
        });
        return {...candidate,instance,sources};
    }
    function sourceInstanceLabel(source,candidate){
        const instance=reviewInstance(candidate,source,visitZoneIndex(getPack()));
        return instance==='raid'?'Raid Zone':instance==='normal'?'Normal Zone':'Instance unconfirmed';
    }
    function contributionContextMarkup(candidate,{showSpawn=true}={}){
        let text=contributionRelationsMarkup(candidate);
        if(candidate.kind==='npc'&&showSpawn){
            const armed=queue.spawnStatus?.();spawnArmedId=armed?.candidateId||'';
            text+='<section class="contribution-capture"><h3>Spawn location</h3><p>'+(spawnArmedId===candidate.id?'Waiting for your next /loc. Stand at this monster’s spawn point, then type /loc in EverQuest.':candidate.spawnRequest?.status==='captured'?'Spawn location saved below. Correct it if needed.':'Stand at the spawn point, choose Record next /loc, then type /loc in EverQuest.')+'</p><button type="button" class="secondary-button" data-record-spawn>Record next /loc</button></section>';
        }
        return text;
    }
    function renderContributionIcons(candidate,host){
        contributionIcons?.dispose();contributionIcons=mountWikiIconFinder({host,wiki,compact:true,onSelect(icon){if(publishing||selectedId!==candidate.id)return;markContributionEdited();const current=saveCandidate();contributionIconCrop=null;queue.update(candidate.id,{fields:{...current.fields,iconId:{value:icon.iconId,confirmed:true,edited:true}},planId:null,status:'needs-review'});invalidatePlan();renderCandidate();}});
        if(contributionIconCrop?.candidateId===candidate.id&&!candidate.fields.iconId?.edited&&!candidate.fields.iconId?.confirmed)void contributionIcons.readDataUrl(contributionIconCrop.dataUrl);
    }
    function renderContributionStorage(){
        const host=$('[data-contribution-storage-status]');if(!host)return;
        const status=queue.storageStatus({includeBytes:false}),message=contributionStorageMessage(status);
        if(host.textContent!==message)host.textContent=message;
        host.dataset.contributionStorageState=status.unsaved?'unsaved':status.saving?'saving':status.paused?'paused':'saved';
        host.classList.toggle('capture-warning',status.unsaved||status.paused);
        const button=$('[data-process-contribution-queue]');if(button)button.disabled=publishing||busy;
        const completed=$('[data-completed-history-controls]');if(completed)completed.hidden=!(status.completedHistory>0);
        const clear=$('[data-clear-completed-contributions]');if(clear)clear.disabled=publishing||busy;
    }
    function unclassifiedReviewDraft(key,drafts,expectedId){
        if(!key||!enabled('contributions'))return null;
        const resolver=contributionResolver();
        return (drafts||queue.snapshot()).find(candidate=>(!expectedId||candidate.id===expectedId)&&automaticUnclassifiedReviewMatches(candidate,key,{resolver})&&!entityIgnored({kind:'item',name:candidate.title||candidate.name}));
    }
    function renderQueue(){
        const attention=root.querySelector('.contribution-latest-result[data-automatic-review-key]');
        const unclassified=attention?.hasAttribute('data-unclassified-review'),drafts=unclassified?queue.snapshot():undefined;
        const all=visibleQueueCandidates(drafts),candidates=visibleContributionQueue(all,enabledGaps,queueSearch),counts=contributionQueueCounts(all),filters=$('[data-contribution-filters]'),list=$('[data-contribution-list]');
        for(const button of root.querySelectorAll('[data-pages]')){
            const keys=pageFilterKeys(button.dataset.pages);
            button.setAttribute('aria-pressed',String(keys.length===enabledGaps.length&&keys.every(key=>enabledGaps.includes(key))));
        }
        renderContributionStorage();
        if(unclassified){
            const draft=unclassifiedReviewDraft(attention.dataset.automaticReviewKey,drafts,attention.dataset.reviewDraftId);
            if(draft)attention.dataset.reviewDraftId=draft.id;
            attention.hidden=!draft;
        }
        else if(attention&&!all.some(candidate=>automaticSourceDraftKeys(candidate,{resolver:contributionResolver()})?.includes(attention.dataset.automaticReviewKey))){attention.hidden=true;attention.innerHTML='';}
        if(!filters.children.length)filters.innerHTML=CONTRIBUTION_FILTERS.map(filter=>`<label class="check-control"><input type="checkbox" data-gap-filter="${filter.key}">${escape(filter.label)} <span class="contribution-filter-count"></span></label>`).join('');
        for(const input of filters.querySelectorAll('[data-gap-filter]')){input.checked=enabledGaps.includes(input.dataset.gapFilter);const count=input.parentElement.querySelector('.contribution-filter-count'),text=String(counts[input.dataset.gapFilter]);if(count.textContent!==text)count.textContent=text;}
        const count=$('[data-contribution-count]'),countText=`${candidates.length} of ${all.length} entries shown`;if(count.textContent!==countText)count.textContent=countText;
        const focused=document.activeElement,restoreFocus=list.contains(focused),scrolls=[],ids=new Set(candidates.map(candidate=>candidate.id));
        for(let node=list;node;node=node.parentElement)scrolls.push({node,top:node.scrollTop,left:node.scrollLeft});
        for(const [id,view] of queueRowViews)if(!ids.has(id)){view.node.remove();queueRowViews.delete(id);}
        if(candidates.length)list.querySelector(':scope > .empty-state')?.remove();
        let previous=null;
        for(const c of candidates){
            const info=contributionQueueInfo(c),markup=c.provisional
                ? contributionQueueControls(c,{canIgnore:typeof wiki?.ignoreContributionEntity==='function',disabled:publishing})+contributionReviewControls(c,{visitZones:visitZoneIndex(getPack())})
                : `${contributionQueueControls(c,{canIgnore:typeof wiki?.ignoreContributionEntity==='function',disabled:publishing})}<button type="button" class="contribution-row-select" data-candidate-id="${escape(c.id)}"><strong>${escape(c.name)}</strong><small class="contribution-queue-type">${escape(info.kind)} <span aria-hidden="true">›</span> ${info.pageType}</small>${info.labels.length?`<span class="contribution-gap-tags">${info.labels.map(label=>`<span>${escape(label)}</span>`).join('')}</span>`:''}${['submitted','partial','needs-attention'].includes(c.status)?`<small>${escape(c.status==='submitted'?'Submitted':c.status==='partial'?'Partly submitted':'Needs attention')}</small>`:''}</button>${contributionDestinationHintsMarkup(c,{compact:true,pack:getPack()})}`;
            let view=queueRowViews.get(c.id);
            if(!view){const node=document.createElement('article');node.className='contribution-row';node.dataset.contributionRowId=c.id;node.innerHTML=markup;view={node,markup};queueRowViews.set(c.id,view);}
            else if(view.markup!==markup){const next=document.createElement('article');next.innerHTML=markup;syncQueueChildren(view.node,next);view.markup=markup;}
            if(view.node.classList.contains('is-active')!==(c.id===selectedId))view.node.classList.toggle('is-active',c.id===selectedId);
            const before=previous?previous.nextSibling:list.firstChild;if(before!==view.node)list.insertBefore(view.node,before);previous=view.node;
        }
        if(!candidates.length){let empty=list.querySelector(':scope > .empty-state');if(!empty){empty=document.createElement('p');empty.className='empty-state';list.append(empty);}const text=queueSearch?'No matching entries. Try another name, zone or filter.':all.length?'No entries match these filters. Choose All or adjust More filters.':'New discoveries from your game log appear here.';if(empty.textContent!==text)empty.textContent=text;}
        if(restoreFocus&&document.activeElement!==focused){const target=focused.isConnected?focused:queueRowViews.get(selectedId)?.node.querySelector('.contribution-row-select');target?.focus({preventScroll:true});}
        for(const {node,top,left} of scrolls){if(node.scrollTop!==top)node.scrollTop=top;if(node.scrollLeft!==left)node.scrollLeft=left;}
        updateQueueNavigation(candidates);
    }
    function updateQueueNavigation(ordered=queueRows()){
        const label=$('[data-queue-position]');if(!label)return;
        const position=ordered.findIndex(entry=>entry.id===selectedId),text=position<0?ordered.length+' in view':(position+1)+' / '+ordered.length;if(label.textContent!==text)label.textContent=text;
        for(const [selector,direction] of [['[data-candidate-previous]',-1],['[data-candidate-next]',1]]){
            const button=$(selector);button.disabled=!ordered.length||ordered.length===1&&position===0;
            button.onclick=()=>{
                const rows=queueRows(),index=rows.findIndex(entry=>entry.id===selectedId);
                const next=index<0?(direction>0?0:rows.length-1):(index+direction+rows.length)%rows.length;
                selectContribution(rows[next]?.id);
            };
        }
    }
    function syncQueueChildren(current,next){
        const children=[...next.childNodes];
        for(const [index,child] of children.entries()){
            const old=current.childNodes[index];
            if(!old){current.append(child);continue;}
            if(old.nodeType!==child.nodeType||old.nodeName!==child.nodeName){old.replaceWith(child);continue;}
            if(old.nodeType!==1){if(old.nodeValue!==child.nodeValue)old.nodeValue=child.nodeValue;continue;}
            for(const attribute of [...old.attributes])if(!child.hasAttribute(attribute.name))old.removeAttribute(attribute.name);
            for(const attribute of [...child.attributes])if(old.getAttribute(attribute.name)!==attribute.value)old.setAttribute(attribute.name,attribute.value);
            syncQueueChildren(old,child);
        }
        while(current.childNodes.length>children.length)current.lastChild.remove();
    }
    function dismissDiscovery(id){
        if(publishing)return;cancelAutomaticContribution();if(selectedId!==id)saveCandidate();queue.remove(id);manuallyEditedContributions.delete(id);
        if(selectedId===id)selectedId=queueRows()[0]?.id||'';matches=null;invalidatePlan();renderQueue();renderCandidate();
    }
    function applyIgnoreSnapshot(snapshot){
        if(disposed||!enabled('contributions')||!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.entries))return;
        ignoresReady=true;ignoreEntries=snapshot.entries;ignoreRevision++;cancelAutomaticContribution();
        if(selectedId&&!queueRows().some(candidate=>candidate.id===selectedId)){selectedId=queueRows()[0]?.id||'';matches=null;invalidatePlan();renderCandidate();}
        renderQueue();
    }
    function loadContributionIgnores(){
        if(disposed||!enabled('contributions')||!wiki?.contributionIgnores||ignoreLoad)return;
        ignoresReady=false;const epoch=ignoreLoadEpoch;
        ignoreLoad=Promise.resolve().then(()=>{if(disposed||!enabled('contributions')||epoch!==ignoreLoadEpoch)return;return wiki.contributionIgnores();}).then(snapshot=>{
            if(disposed||!enabled('contributions')||epoch!==ignoreLoadEpoch)return;
            if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.entries))throw Error('Invalid device ignore list.');
            applyIgnoreSnapshot(snapshot);
        }).catch(()=>{if(!disposed&&enabled('contributions')&&epoch===ignoreLoadEpoch)warning('Ignored entities could not be loaded. Automatic contributions will wait for the device ignore list.');}).finally(()=>{if(epoch===ignoreLoadEpoch)ignoreLoad=null;});
    }
    async function ignoreForever(id){
        if(publishing)return;const candidate=queue.snapshot().find(entry=>entry.id===id);if(!candidate||!['npc','item'].includes(candidate.kind))return;
        if(typeof wiki?.ignoreContributionEntity!=='function')throw Error('Permanent ignores require the updated desktop app.');
        cancelAutomaticContribution();saveCandidate();
        const snapshot=await wiki.ignoreContributionEntity({kind:candidate.kind,name:candidate.title||candidate.name});
        // Keep saved drafts intact so restoring the entity can reveal them.
        applyIgnoreSnapshot(snapshot);notify(candidate.name+' will be ignored. Restore it in Contribution History.');
    }
    let renderedCandidateSignature='';
    function editorSignature(candidate){const tierReviewState=candidate?.kind==='item'?queue.tierZeroReview?.(candidate.id):null;return JSON.stringify([candidate&&{...candidate,evidence:undefined,tierZeroEvidence:undefined,matches:undefined},candidate&&hasRaidChoice(candidate,visitZoneIndex(getPack())),plan?.id,publishing,contributionIconCrop,tierReviewState?.ok,tierReviewState?.reason]);}
    function renderCandidate({onlyChanged=false}={}){
        renderDiscoveryCapture();if(reviewLease&&reviewLease.id!==selectedId)reviewLease=null;
        const liveCandidate=selected(),raw=queue.snapshot().find(value=>value.id===selectedId),retained=raw&&queuedPresentation(raw);
        if(!liveCandidate&&retained&&!leasedReviewCandidate())reviewLease={id:raw.id,identity:presentationIdentity(raw),candidate:retained};
        const candidate=liveCandidate||leasedReviewCandidate(),host=$('[data-contribution-editor]');
        // Repeated gate receipts and equivalent OCR frames must not tear down
        // the open form, icon finder, focus, expanded sections or scroll state.
        // Provisional observations have navigation and a live check, but no editor.
        const local=!candidate&&raw&&queueRows().find(row=>row.id===raw.id&&row.provisional);
        const details=local&&(contributionReviewControls(local,{details:true,checking:discoveryGate.state(raw)==='checking',visitZones:visitZoneIndex(getPack())})||contributionReviewControls(local));
        const signature=candidate?editorSignature(candidate):details||'observation:'+selectedId;
        if(!liveCandidate&&candidate&&host.querySelector('[data-candidate-form]')?.dataset.reviewCandidateId===candidate.id){renderReviewState();return;}
        if(onlyChanged&&signature===renderedCandidateSignature){renderReviewState();return;}
        renderedCandidateSignature=signature;
        itemBaseUi?.dispose();itemBaseUi=null;contributionIcons?.dispose();contributionIcons=null;contributionChoices?.dispose();contributionChoices=null;
        if(!candidate){
            liveMatchesView?.dispose();liveMatchesView=null;
            if(details){
                host.innerHTML='<div class="capture-actions contribution-iterate"><button type="button" class="text-button" data-candidate-previous>← Previous</button><span data-queue-position></span><button type="button" class="text-button" data-candidate-next>Next →</button></div>'+details;
                updateQueueNavigation();
            }else host.innerHTML='<p class="empty-state">Choose a discovery to review. For an item you were given, use <strong>Add a page manually</strong> and enter its details. Screen Reading fills drafts from loot messages or item links in chat.</p>';
            return;
        }
        const summary=contributionUpdateSummary(candidate),isNewZone=candidate.kind==='zone'&&!summary.updating,candidateEra=contributionEraForCandidate(candidate,{legacy:true}),displayEra=summary.updating?candidateEra:publicationEraAtTime();
        const fields=isNewZone?zoneCreationFields(candidate.fields):candidate.kind==='item'?withDefaultItemStatLines(candidate.fields):{...candidate.fields};
        const keys=candidate.kind==='npc'?['notable','level','race','class','location','respawnTime','AC','HP','special','knownLoot']:candidate.kind==='zone'?['whoName','knownNPCs','knownLoot']:candidate.kind==='spell'?['castTime','duration','effect','mana']:['classes','slots','races','iconId','amplifyNegatives','effectName','effectType','effectCastTime','effectLevel'];
        const effects=contributionItemEffects({fields:Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,{...value,confirmed:true}]))}),effect=effects[0];
        for(const key of keys)if(!fields[key])fields[key]={value:key==='effectName'?effect?.name||'':key==='effectType'?effect?.type||'':key==='effectCastTime'?effect?.castTime||'':key==='effectLevel'?effect?.level||'':['knownLoot','knownNPCs','classes','slots','races'].includes(key)?[]:'',confirmed:false};
        const displayCandidate={...candidate,fields},localMatches=matches?.candidateId===candidate.id?matches.matches:queue.matches(candidate);
        const fieldEntries=Object.entries(fields).filter(([key])=>candidate.kind!=='item'||key!=='iconId'),isUpdate=summary.updating,mainFields=isUpdate?fieldEntries.filter(([key])=>summary.fields.includes(key)):fieldEntries,extraFields=isUpdate?fieldEntries.filter(([key])=>!summary.fields.includes(key)):[];
        const gapSummary=isUpdate?`<section class="contribution-change-summary"><h3>What will be added</h3>${summary.gaps.map(gap=>`<p><strong>${escape(gap.label)}</strong> · ${escape(gap.description)}</p>`).join('')}<div data-contribution-destination-host>${contributionDestinationHintsMarkup(candidate,{pack:getPack(),resolver:contributionResolver()})}</div><p class="settings-helper">Preview shows each page change. Existing content stays in place.</p></section>`:'';
        const fieldMarkup=entries=>entries.filter(([key])=>!isNewZone||!ZONE_CREATION_FIELD_KEYS.includes(key)).map(([key,field])=>contributionFieldMarkup(key,field,{kind:candidate.kind,requireLocation:!isUpdate})).join(''),mainFieldMarkup=fieldMarkup(mainFields);
        const optionalFields=isUpdate?`<details data-additional-contribution><summary>Other optional changes</summary><div class="contribution-fields">${fieldMarkup(extraFields)}</div><label>Description / notes<textarea name="playerText" rows="3" maxlength="12000" placeholder="ex. Summons nearby players.">${escape(candidate.playerText)}</textarea></label>${candidate.kind==='item'?'':contributionScreenshotMarkup(candidate)}</details>`:'';
        liveMatchesView?.dispose();liveMatchesView=null;
        host.innerHTML=`<div class="capture-actions contribution-iterate"><button type="button" class="text-button" data-candidate-previous>← Previous</button><span data-queue-position></span><button type="button" class="text-button" data-candidate-next>Next →</button></div><form data-candidate-form ${isNewZone?'data-new-zone="true"':''}><h2>${escape(candidate.name)}</h2>${contributionItemEvidenceMarkup(candidate,fields)}${contributionMatchMarkup(candidate,localMatches)}<div class="capture-form-grid">${isUpdate?`<input type="hidden" name="name" value="${escape(candidate.name)}">`:`<label>${isNewZone?'Zone name':'Observed name'}<input name="name" value="${escape(candidate.name)}" maxlength="230" required placeholder="${isNewZone?'ex. Forgotten Vale':'ex. A loathing lich'}"></label>`}<label>Destination page<input name="title" value="${escape(candidate.title)}" maxlength="230" required placeholder="${isNewZone?'ex. Forgotten Vale':'ex. A loathing lich'}"></label>${isNewZone?`<input type="hidden" name="zone" value="${escape(candidate.zone)}"><input type="checkbox" name="raid" hidden>`:`<div class="contribution-zone-field" ${isUpdate&&!summary.fields.includes('zone')&&!summary.sections.sources&&!summary.sections.loot?'hidden':''}><label>Zone<input name="zone" value="${escape(candidate.zone)}" maxlength="230" placeholder="ex. Plane of Hate"></label><label class="check-control" data-raid-choice><input type="checkbox" name="raid" ${candidate.instance==='raid'?'checked':''}> Raid Instance${candidate.instance==='unknown'?'<small data-instance-unknown>Instance unconfirmed</small>':''}</label></div>`}${isUpdate?`<input type="hidden" name="era" value="${escape(candidateEra)}">`:`<label>Era<input name="era" value="${escape(displayEra)}" readonly><small>New EoZ pages use ${escape(displayEra)}. Correct the era on the wiki after publication if needed.</small></label>`}</div>${gapSummary}${!isUpdate?`<div data-contribution-destination-host>${contributionDestinationHintsMarkup(candidate,{pack:getPack(),resolver:contributionResolver()})}</div>`:''}${contributionContextMarkup(candidate,{showSpawn:!isUpdate||summary.fields.includes('location')})}${isNewZone?zoneCreationMarkup(candidate,fields):''}${candidate.kind==='item'&&(!isUpdate||summary.sections.stats)?'<section data-item-base-review></section>':''}${mainFieldMarkup?`<section class="contribution-fields"><h3>${isUpdate?'Gap details':'Page details'}</h3>${mainFieldMarkup}</section>`:''}${['npc','zone'].includes(candidate.kind)&&(!isUpdate||summary.sections.loot)?contributionLootMarkup(displayCandidate,{pack:getPack(),resolver:contributionResolver()}):''}${candidate.kind==='item'&&(!isUpdate||summary.sections.sources)?`<section class="contribution-source-editor"><h3>Drop sources</h3>${candidate.sources.map((source,index)=>`<div class="contribution-source-row"><span>${escape(source.npc)} · ${escape(source.zone)} <small data-source-instance> · ${sourceInstanceLabel(source,candidate)}</small></span><button type="button" class="secondary-button" data-source-toggle="${index}" aria-pressed="${contributionSourceIncluded(source)}">${contributionSourceIncluded(source)?'Included':'Include source'}</button></div>`).join('')}<div class="capture-form-grid"><label>Monster<input data-add-source-npc placeholder="ex. A loathing lich" maxlength="230"></label></div><button type="button" class="secondary-button" data-add-source>Add source</button></section>`:''}${isUpdate?optionalFields:isNewZone?contributionScreenshotMarkup(candidate):`<label>Description / notes<textarea name="playerText" rows="4" maxlength="12000" placeholder="ex. Summons nearby players.">${escape(candidate.playerText)}</textarea></label>${candidate.kind==='item'?'':contributionScreenshotMarkup(candidate)}`}${contributionEvidenceMarkup(candidate)}<div class="capture-actions"><button class="primary-button" type="submit" data-prepare-contribution>Preview wiki changes</button>${candidate.planId?'<button class="secondary-button" type="button" data-resume-plan>Resume saved review</button>':''}<button class="text-button" type="button" data-ignore-candidate>Ignore entry</button><a href="https://eqlwiki.com/API_Documentation" target="_blank" rel="noopener">API documentation</a></div></form>`;
        const form=$('[data-candidate-form]');form.dataset.reviewCandidateId=candidate.id;form.elements.raid.indeterminate=candidate.instance==='unknown'&&!isNewZone;contributionChoices=mountContributionChoicePickers({root:form});form.dataset.originalCandidate=JSON.stringify({...Object.fromEntries(['name','title','zone','era','playerText'].map(key=>[key,candidate[key]])),era:displayEra});
        const showRaidChoice=current=>{
            const choice=form.querySelector('[data-raid-choice]');
            if(choice)choice.hidden=current.instance!=='raid'&&!hasRaidChoice(current,visitZoneIndex(getPack()));
        };
        showRaidChoice(candidate);
        const availability=()=>{$('[data-prepare-contribution]').disabled=publishing||!selected();};
        const bindMatches=()=>form.querySelectorAll('[data-use-existing]').forEach(button=>button.onclick=()=>{const current=saveCandidate();matches=null;queue.update(current.id,{title:button.dataset.useExisting,intent:'update',matchesReviewed:false,planId:null});invalidatePlan();renderQueue();renderCandidate();});bindMatches();
        form.oninput=event=>{if(event.target.name==='raid'){form.dataset.instanceEdited='true';form.elements.raid.indeterminate=false;form.querySelector('[data-instance-unknown]')?.remove();}markContributionEdited();const destinationField=['name','title'].includes(event.target.name)?event.target.name:null;if(destinationField)matches=null;const saved=saveCandidate({destinationField,zoneEdited:event.target.name==='zone'});if(!saved){invalidatePlan();renderQueue();renderCandidate();return;}
            if(event.target.closest('[data-field-key="amplifyNegatives"]'))itemBaseUi?.refreshPenalty();
            if(['zone','raid'].includes(event.target.name))showRaidChoice(saved);
            updateZoneCreationVisibility(form);invalidatePlan();availability();if(event.target.name==='raid')form.querySelectorAll('[data-source-instance]').forEach((label,index)=>{const source=saved.sources[index];if(source)label.textContent=' · '+sourceInstanceLabel(source,saved);});if(['name','title','zone','raid','intent'].includes(event.target.name)){form.querySelector('[data-contribution-destination-host]').innerHTML=contributionDestinationHintsMarkup(saved,{pack:getPack(),resolver:contributionResolver()});renderQueue();}if(['name','title'].includes(event.target.name)){$('[data-live-matches-status]').textContent='';$('[data-match-results]').innerHTML=contributionMatchesMarkup(saved,queue.matches(saved));bindMatches();}if(event.target.name==='intent'){matches=null;renderQueue();renderCandidate();}};
        form.addEventListener('click',event=>{if(event.target.closest('[data-source-toggle],[data-add-source],[data-loot-kind],[data-add-loot],[data-remove-attachment],[data-contribution-file],[data-contribution-paste]'))markContributionEdited();},true);
        form.onsubmit=event=>{event.preventDefault();void act(preparePlan);};
        liveMatchesView=mountContributionLiveMatches({form,candidate,lookup:liveMatchesLookup,isActive:()=>!publishing&&contributionTab==='discoveries'&&Boolean(root.closest('.view.is-active')),onResult(result){
            matches={...result,candidateId:candidate.id};form.querySelector('[data-match-results]').innerHTML=contributionMatchesMarkup({...candidate,title:form.elements.title.value},result.matches);bindMatches();
        }});
        if(candidate.kind==='item'&&$('[data-item-base-review]'))itemBaseUi=mountItemBaseReview({host:$('[data-item-base-review]'),getCandidate:()=>reviewCandidate(),onChange(patch){
            if(publishing)return;const current=reviewCandidate();if(!current)return;
            if(JSON.stringify(current.baseRecovery)===JSON.stringify(patch.baseRecovery)&&JSON.stringify(current.fields)===JSON.stringify(patch.fields))return;
            queue.update(current.id,{...patch,planId:null,status:'needs-review'});invalidatePlan();renderedCandidateSignature=editorSignature(reviewCandidate());renderReviewState();
        }});
        const tierReview=queue.tierZeroReview?.(candidate.id);if(tierReview?.evidence){const button=document.createElement('button');button.type='button';button.className='secondary-button';button.textContent='Confirm this unmodified tier 0 reading';button.disabled=!tierReview.ok;button.title=tierReview.reason;button.onclick=()=>{saveCandidate();const result=queue.confirmTierZero(candidate.id,{evidenceId:queue.tierZeroReview(candidate.id)?.evidence?.id,modifiersExcluded:true,reviewed:true});if(result?.ok===false)return warning(result.error);invalidatePlan();renderCandidate();};$('[data-item-base-review]')?.prepend(button);}
        updateQueueNavigation();
        $('[data-record-spawn]')?.addEventListener('click',()=>{saveCandidate();const result=queue.armSpawnLocation(candidate.id);if(!result.ok)return warning(result.error);renderCandidate();notify('Stand at '+candidate.name+'’s spawn and type /loc.',{duration:15000});});
        async function attach(source){const current=saveCandidate(),epoch=reviewEpoch;if(!wiki?.prepareAttachment)throw Error('Screenshot attachments require the updated desktop app.');const result=await wiki.prepareAttachment({candidateId:current.id,kind:current.kind,source});if(disposed||selectedId!==current.id||result.cancelled)return;const latest=selected();queue.update(current.id,{attachment:{...result,caption:latest?.attachment?.caption||'',license:'own-screenshot'},planId:null});invalidatePlan();renderCandidate();}
        $('[data-contribution-file]')?.addEventListener('click',()=>void act(()=>attach('file')));$('[data-contribution-paste]')?.addEventListener('click',()=>void act(()=>attach('clipboard')));
        const drop=$('[data-contribution-dropzone]');drop?.addEventListener('dragover',event=>{event.preventDefault();drop.classList.add('is-dragging');});drop?.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));drop?.addEventListener('drop',event=>{event.preventDefault();drop.classList.remove('is-dragging');warning('Use Select screenshot or paste the image with Ctrl+V.');});
        $('[data-remove-attachment]')?.addEventListener('click',()=>void act(async()=>{const current=saveCandidate();dismissedCaptureImages.add(current.id);if(current.attachment?.attachmentId)await wiki.discardAttachment?.({attachmentId:current.attachment.attachmentId});queue.update(current.id,{attachment:null,planId:null});invalidatePlan();renderCandidate();}));
        form.querySelectorAll('[data-source-toggle]').forEach(button=>button.onclick=()=>{const include=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(include));button.textContent=include?'Included':'Include source';saveCandidate();renderCandidate();});
        $('[data-add-loot]')?.addEventListener('click',()=>{const current=saveCandidate(),name=$('[data-add-loot-name]').value.trim();if(!name)return;queue.update(current.id,{fields:{...current.fields,knownLoot:{value:[...new Set([...(current.fields.knownLoot?.value||[]),name])],confirmed:true,edited:true}},planId:null});invalidatePlan();renderCandidate();});
        $('[data-add-source]')?.addEventListener('click',()=>{
            const current=saveCandidate(),npc=form.querySelector('[data-add-source-npc]').value.trim(),zone=String(current.zone||'').trim(),instance=form.elements.raid.checked?'raid':'normal';
            if(!npc)return warning('Enter the monster that dropped this item.');if(!zone){warning('Enter the Zone above before adding a drop source.');form.elements.zone.focus();return;}
            const sources=[...current.sources],existing=sources.find(source=>normalizeWikiIdentity(source.npc)===normalizeWikiIdentity(npc)&&normalizeWikiIdentity(source.zone)===normalizeWikiIdentity(zone)&&source.instance===instance);
            if(existing){existing.confirmed=true;existing.edited=true;}else sources.push({npc,zone,instance,confirmed:true,edited:true,sourceEvidence:'manual'});
            queue.update(current.id,{sources,planId:null});invalidatePlan();renderCandidate();
        });
        const iconHost=$('[data-contribution-icons]');if(iconHost)renderContributionIcons(candidate,iconHost);
        $('[data-resume-plan]')?.addEventListener('click',()=>void act(async()=>{const current=saveCandidate(),epoch=reviewEpoch,restored=await wiki.getPlan({planId:current.planId});if(!reviewIsCurrent(current,epoch))return;plan=restored;renderPlan();}));
        $('[data-ignore-candidate]').textContent='Dismiss discovery';$('[data-ignore-candidate]').onclick=()=>dismissDiscovery(candidate.id);
        renderedCandidateSignature=editorSignature(reviewCandidate());renderReviewState();
    }
    function applyAccountStatus(next){account=next;$('.contribution-heading p').textContent=account?.authenticated?'Review discoveries or view your saved wiki submissions.':'Log in for live checks. Admins see your wiki name, app and IP for 24 hours.';contributionHistory.setAccount(next);$('[data-account-status]').textContent=account?.authenticated?`Logged in as ${account.user.name}${account.canEdit?'':' · editing unavailable'}`:'Not logged in';$('[data-wiki-login]').textContent=account?.authenticated?'Log out of wiki':'Log in to wiki';}
    async function refreshAccount(){if(!wiki)return;applyAccountStatus(await wiki.status());}
    async function preparePlan(){
        if(!wiki)throw Error('Wiki submission requires the desktop app.');
        // The local catalog can finish while a saved draft is already visible.
        // Resolve its membership before taking the review snapshot. Never wait
        // on a download or silently follow a different draft.
        const loading=getCatalogLoad();
        if(loading){
            const id=selectedId,revision=reviewEpoch;
            await loading;
            if(disposed||id!==selectedId||revision!==reviewEpoch)throw Error('This draft changed while its review was loading. Prepare the updated review again.');
        }
        if(!selected())throw Error('Wait for a fresh live wiki check before previewing this saved draft.');
        const candidate=saveCandidate({reviewFields:true}),epoch=reviewEpoch,relatedPages=[];
        if(!candidate)throw Error('Wait for the live wiki to confirm this discovery before reviewing changes.');
        const preview=previewPlacement(candidate);
        if(preview.kind==='item')for(const source of preview.sources.filter(s=>s.confirmed&&(!contributionUpdateSummary(candidate).updating||candidate.reasons?.includes('missing-source')||!candidate.reasons?.length||s.edited===true)))relatedPages.push({title:source.npc,role:'npc-loot',itemTitle:candidate.title,npcTitle:source.npc,zoneTitle:source.zone,instance:source.instance||'normal'});const prepared=await wiki.preparePlan({candidate:preview,relatedPages,sourceItemHints:queue.sourceItemHints?.(candidate)||[],matchesReviewed:candidate.matchesReviewed===true});if(!reviewIsCurrent(candidate,epoch))throw Error('This draft changed while its review was loading. Prepare the updated review again.');plan=prepared;queue.update(candidate.id,{planId:plan.id});renderPlan();renderCandidate();}
    function updatePublishAvailability(){const host=$('[data-wiki-review]'),button=host.querySelector('[data-publish-plan]');if(!button)return;button.disabled=publishing||!selected()||!plan||!plan.reviewDigest||!plan.pages?.length||plan.status==='submitted'||(plan.blockers||[]).length>0||!host.querySelector('[data-reviewed-plan]')?.checked;}
    function renderPlan(){
        const host=$('[data-wiki-review]');if(!plan){host.hidden=true;return;}host.hidden=false;
        const live=plan.matches||{},link=title=>`<a target="_blank" rel="noopener" href="https://eqlwiki.com/${encodeURIComponent(title)}">${escape(title)}</a>`;
        host.innerHTML=`<h2>Review all wiki changes</h2><p>Blueprint revision ${escape(plan.blueprintRevision)} · account ${escape(plan.expectedUser?.name||'not logged in')}</p>${[...(plan.blockers||[]),...(plan.warnings||[])].map(message=>`<p class="capture-warning">${escape(message)}</p>`).join('')}<section class="capture-proposal"><h3>Fresh live matches and redirects</h3><p>${(live.matches||[]).map(match=>link(match.title)).join(' · ')||'No close live titles were returned.'}</p>${(live.redirects||[]).map(redirect=>`<p>${link(redirect.from)} → ${link(redirect.to)}</p>`).join('')}<p class="settings-helper">Checked ${escape(live.checkedAt||'when this review was prepared')}. Creating an alternate spelling can duplicate an existing page.</p></section>${plan.recoveredLoot?.length?`<section class="capture-proposal" data-recovered-loot><h3>Previously recorded drops</h3><p>These published item pages already list this monster as a source in the selected zone and instance. Their loot entries are included in the changes below.</p><ul>${plan.recoveredLoot.map(item=>`<li>${link(item.title)}${item.revision?` <small>· source revision ${escape(item.revision)}</small>`:''}</li>`).join('')}</ul></section>`:''}${plan.attachment?`<section class="capture-proposal"><h3>Screenshot upload</h3><p>${escape(plan.attachment.filename)} · ${escape(plan.attachment.status||'pending')}</p><p>${escape(plan.attachment.caption||'No caption')} · ${escape(plan.attachment.license||'own-screenshot')}</p><p class="settings-helper">The image uploads first; the reviewed pages below link to this file. Uploads and edits are attributed to this wiki account.</p>${plan.attachment.error?`<p class="capture-warning">${escape(plan.attachment.error)}</p>`:''}</section>`:''}<div>${plan.pages.map(page=>`<details open><summary>${escape(page.title)} · ${escape(page.operation)} · ${escape(page.status)}</summary><div class="wiki-diff"><label>Before<textarea readonly rows="10">${escape(page.beforeText)}</textarea></label><label>After<textarea readonly rows="10">${escape(page.afterText)}</textarea></label></div><button class="text-button" data-copy-page="${escape(page.id)}">Copy proposed wikicode</button>${page.result?`<p>${escape(page.result.message||`Revision ${page.result.revision||''}`)}</p>`:''}</details>`).join('')}</div><label class="check-control"><input type="checkbox" data-reviewed-plan> I reviewed these page changes.</label><button class="primary-button" data-publish-plan disabled>${plan.status==='partial'||plan.status==='needs-attention'?'Retry unfinished pages':plan.status==='submitted'?'Contribution published':'Publish wiki changes'}</button><p data-publish-status role="status">${plan.status==='submitted'?contributionPublishReceiptMarkup(plan):''}</p>${contributionPublishedPagesMarkup(plan)}`;
        host.querySelector('[data-reviewed-plan]').onchange=updatePublishAvailability;
        host.querySelectorAll('[data-copy-page]').forEach(button=>button.onclick=()=>void act(()=>share.copyText(plan.pages.find(page=>page.id===button.dataset.copyPage).afterText)));
        $('[data-publish-plan]').onclick=()=>void act(async()=>{if(publishing||$('[data-publish-plan]').disabled)return;if(!selected()){renderReviewState();throw Error('Wait for a fresh live wiki check before publishing this saved draft.');}const pending=plan;setPublishing(true);try{$('[data-publish-status]').textContent='Publishing the reviewed pages. Please wait for the wiki result.';const result=await wiki.submitPlan({planId:pending.id,reviewDigest:pending.reviewDigest});plan=result;queue.update(selectedId,{status:result.status,planId:result.id});renderPlan();renderQueue();$('[data-publish-status]').innerHTML=contributionPublishReceiptMarkup(result);host.querySelector('.contribution-published-pages')?.scrollIntoView({block:'nearest',behavior:'smooth'});}finally{setPublishing(false);}});
        updatePublishAvailability();host.scrollIntoView({block:'start',behavior:'smooth'});
    }
    function renderCapture(){optIn=enabled('screenReading')&&(masterPending??(captureState.readingEnabled===true));$('[data-capture-opt-in]',settingsRoot).checked=captureState.readingConsent??optIn;$('[data-capture-opt-in]',settingsRoot).disabled=!enabled('screenReading');$('.capture-settings-controls',settingsRoot).hidden=!optIn;const label=captureState.error||`${captureState.phase||'disabled'}${captureState.owner?` · ${captureState.owner}`:''}${captureState.source?` · ${captureState.source.label}`:''}`;$('[data-capture-status]',settingsRoot).textContent=[label,captureState.readWarning,captureState.calibrationWarning,captureState.region?'Calibrated OCR area active.':''].filter(Boolean).join(' · ');$('[data-character-status]',characterRoot).textContent=captureState.owner==='character'?`Character reading ${captureState.phase}. ${captureState.contributionPaused?'Contribution reading is paused.':''}`:'';$('[data-capture-pause]',settingsRoot).textContent=captureState.phase==='paused'?'Resume':'Pause';$('[data-character-stop]',characterRoot).disabled=false;$('[data-capture-calibrate]',settingsRoot).disabled=!captureState.hasPreview||!capture?.preview||!capture?.setRegion||areaOpening;
        walkthrough.syncCapture(captureState,{startedAt:sourceStart?.at});
        renderWalkthrough();
        if(areaPreview&&(!captureState.hasPreview||captureState.source?.id!==areaPreview.sourceId||captureState.sessionId!==areaPreview.sessionId||captureState.owner!==areaPreview.owner||captureState.sourceSize&&JSON.stringify(frameSize(captureState.sourceSize))!==JSON.stringify(areaPreview.sourceSize))){closeArea();warning('The capture source changed. Open calibration again for its current frame.');}
        if(captureState.calibrationWarning){const key=areaKey(captureState.source,captureState.owner);if(areaProfiles.some(profile=>profile.key===key)){areaProfiles=areaProfiles.filter(profile=>profile.key!==key);persistAreas();}}
        renderDiscoveryCapture();
    }
    function persistAreas(){try{preferenceStorage?.setItem(OCR_AREA_STORAGE_KEY,JSON.stringify(areaProfiles.slice(-MAX_OCR_AREAS)));}catch{warning('The OCR area is active, but its preference could not be saved.');}}
    function closeArea(){areaEpoch++;areaOpening=false;areaPreview=null;areaDraft=null;areaDrag=null;const image=areaDialog.querySelector('[data-area-image]');image.removeAttribute('src');areaDialog.querySelector('[data-area-source]').textContent='';areaDialog.querySelector('[data-area-status]').textContent='';if(areaDialog.open)areaDialog.close();}
    function paintArea(updateInputs=true){if(!areaDraft)return;const selection=areaDialog.querySelector('[data-area-selection]');for(const [key,property] of [['x','left'],['y','top'],['width','width'],['height','height']])selection.style[property]=`${areaDraft[key]*100}%`;if(updateInputs){const rounded={x:Math.round(areaDraft.x*1000),y:Math.round(areaDraft.y*1000)};rounded.width=Math.round((areaDraft.x+areaDraft.width)*1000)-rounded.x;rounded.height=Math.round((areaDraft.y+areaDraft.height)*1000)-rounded.y;for(const input of areaDialog.querySelectorAll('[data-area-percent]'))input.value=String(rounded[input.dataset.areaPercent]/10);}}
    function areaFromInputs(){const value=Object.fromEntries([...areaDialog.querySelectorAll('[data-area-percent]')].map(input=>[input.dataset.areaPercent,input.value===''?NaN:input.valueAsNumber/100]));const region=normalizeOcrArea(value);if(!region)throw Error('Choose a non-empty area within the frame: Left + Width and Top + Height must each be at most 100%.');return region;}
    async function openArea(){
        if(disposed||areaOpening||areaDialog.open||!captureState.hasPreview)return;
        const epoch=++areaEpoch;areaOpening=true;renderCapture();
        try{const preview=await capture.preview();if(disposed||epoch!==areaEpoch)return;
            if(!captureState.hasPreview||preview.sourceId!==captureState.source?.id||preview.sessionId!==captureState.sessionId||preview.owner!==captureState.owner)throw Error('The capture source changed. Open calibration again.');
            const size=frameSize(preview.sourceSize);if(!size||typeof preview.dataUrl!=='string'||preview.dataUrl.length>24*1024*1024||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(preview.dataUrl))throw Error('The current frame preview is unavailable. Wait for a fresh frame and try again.');
            areaPreview={sourceId:preview.sourceId,sessionId:preview.sessionId,owner:preview.owner,sourceSize:size,referenceSize:frameSize(preview.referenceSize)||size,key:areaKey(captureState.source,preview.owner)};
            areaDraft=normalizeOcrArea(preview.region)||{x:0,y:0,width:1,height:1};const image=areaDialog.querySelector('[data-area-image]');image.src=preview.dataUrl;
            await image.decode();if(disposed||epoch!==areaEpoch)return;
            areaDialog.querySelector('[data-area-source]').textContent=`${captureState.source.label} · ${preview.owner} · ${size.width} × ${size.height}`;
            paintArea();areaDialog.showModal();areaDialog.querySelector('[data-area-percent="x"]').focus();
        }catch(error){if(epoch===areaEpoch){closeArea();warning(error.message||'The current frame could not be previewed.');}}finally{if(epoch===areaEpoch)areaOpening=false;if(!disposed)renderCapture();}
    }
    async function saveArea(fullFrame=false){if(!areaPreview||areaSaving||disposed)return;const epoch=areaEpoch,preview=areaPreview;try{
        const region=fullFrame?null:areaFromInputs();if(region&&!validAreaProfile({region,referenceSize:preview.sourceSize}))throw Error('Choose an area at least 16 pixels wide and high.');areaSaving=true;areaDialog.inert=true;areaDialog.querySelector('[data-area-status]').textContent='Saving OCR area…';
        const next=await capture.setRegion({region,referenceSize:preview.sourceSize,sourceId:preview.sourceId,sessionId:preview.sessionId});if(disposed||epoch!==areaEpoch)return;
        if(next.source?.id!==preview.sourceId||next.sessionId!==preview.sessionId||next.owner!==preview.owner)throw Error('Capture changed. Open a fresh calibration preview.');
        areaProfiles=areaProfiles.filter(profile=>profile.key!==preview.key);if(region&&preview.key)areaProfiles.push({key:preview.key,region,referenceSize:preview.sourceSize});areaProfiles=areaProfiles.slice(-MAX_OCR_AREAS);persistAreas();captureState=next;closeArea();renderCapture();notify(fullFrame?'OCR will read the full frame.':'OCR area saved for this source and capture mode.',{tone:'success'});
    }catch(error){if(!disposed&&epoch===areaEpoch)areaDialog.querySelector('[data-area-status]').textContent=error.message||'The area could not be saved.';}finally{areaSaving=false;areaDialog.inert=false;}}
    function areaPoint(event){const rect=areaDialog.querySelector('[data-area-stage]').getBoundingClientRect();return{x:Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))};}
    function dragArea(event){if(!areaDrag||event.pointerId!==areaDrag.id)return;const point=areaPoint(event),x=Math.min(areaDrag.start.x,point.x),y=Math.min(areaDrag.start.y,point.y);areaDraft={x,y,width:Math.abs(point.x-areaDrag.start.x),height:Math.abs(point.y-areaDrag.start.y)};paintArea();}
    function selectedSource(){return $('[data-capture-source]',settingsRoot).value;}
    const itemCheck=mountItemCheck({root:settingsRoot,capture,wiki,enabled,openDraft:openItemDraft,source:()=>{
        const sourceId=selectedSource()||captureState.source?.id||'';
        const source=sources.find(entry=>entry.id===sourceId);
        const area=source&&areaProfiles.find(profile=>profile.key===areaKey(source,'contribution'));
        return {sourceId,...(area?{region:area.region,referenceSize:area.referenceSize}:{})};
    }});
    // A drained window closes after native capture has already shut down.
    unsubscribers.push(()=>itemCheck.dispose({drained:replaySuspended}));
    async function chooseSources({recommend=true}={}){if(!capture)throw Error('Screen reading requires the desktop app.');const epoch=++sourceListEpoch;let listed;try{listed=await capture.sources();}catch(error){if(disposed||epoch!==sourceListEpoch)return;throw error;}if(disposed||epoch!==sourceListEpoch)return;const previous=selectedSource();sources=listed;$('[data-capture-source]',settingsRoot).innerHTML='<option value="">Choose a window or display</option>'+sources.map(source=>`<option value="${escape(source.id)}">${escape(source.name)} (${escape(source.type)})</option>`).join('');if(sources.some(s=>s.id===previous))$('[data-capture-source]',settingsRoot).value=previous;else $('[data-capture-source]',settingsRoot).value=recommend?sources.find(s=>s.recommended===true)?.id||'':'';renderWalkthrough();}
    function refreshSources(){void chooseSources().catch(error=>warning(error.message));}
    async function start(mode,{sourceId=selectedSource(),sessionId}={}){if(!capture)throw Error('Screen reading requires the desktop app.');if(!optIn)throw Error('Enable Screen reading in Settings, then choose a source.');if(!sourceId)throw Error('Choose the game window first.');closeArea();const epoch=walkthroughEpoch,source=sources.find(source=>source.id===sourceId),profile=areaProfiles.find(profile=>profile.key===areaKey(source,mode)),next=await capture.start({mode,sourceId,...(sessionId?{sessionId}:{}),...(profile?{region:profile.region,referenceSize:profile.referenceSize}:{})});if(disposed||mode==='character'&&epoch!==walkthroughEpoch)return next;captureState=next;renderCapture();return next;}
    async function stopCapture(mode){if(!capture)throw Error('Screen reading requires the desktop app.');if(!publishing)invalidatePlan();captureState=await capture.stop(mode?{mode}:undefined);renderCapture();}
    const discoveryPicker=document.createElement('section');discoveryPicker.className='contribution-discovery-capture';discoveryPicker.dataset.featureUi='contributions screenReading';discoveryPicker.dataset.discoveryCapture='';discoveryPicker.hidden=true;
    discoveryPicker.innerHTML='<div class="contribution-reader-heading"><h3>Item reader</h3><p data-discovery-capture-message role="status"></p></div><div class="contribution-reader-controls"><label data-discovery-source-label>Game window or display<select data-discovery-capture-source aria-label="Discovery capture source"><option value="">Choose a source</option></select></label><div class="capture-actions"><button type="button" class="primary-button" data-discovery-capture-start>Start item reading</button><button type="button" class="secondary-button" data-contribution-reader-pause>Pause reading</button></div></div><p data-contribution-examine-prompt class="settings-helper"></p>';
    root.querySelector('.contribution-layout').before(discoveryPicker);
    const itemDiscoveryRequests=()=>[...discoveryRequests.values()].filter(request=>request.purpose==='item-link');
    const wantsContributionReader=()=>enabled('contributions')&&enabled('screenReading')&&optIn&&!disposed&&!contributionReaderSuppressed&&contributionTab==='discoveries'&&(itemDiscoveryRequests().length>0||contributionVisible);
    const gameSource=source=>source?.type==='window'&&/everquest|eqgame(?:\.exe)?/i.test(source.name||source.label||'');
    function renderDiscoveryCapture(){
        const pending=itemDiscoveryRequests(),select=discoveryPicker.querySelector('[data-discovery-capture-source]');
        const running=captureState.owner==='contribution'&&captureState.phase==='running',candidate=selected();
        discoveryPicker.hidden=contributionTab==='history'||!pending.length&&!contributionVisible;
        discoveryPicker.querySelector('[data-discovery-capture-message]').textContent=!optIn?'Enable screen reading in Settings before starting an item reader.':discoveryMessage||(captureState.owner==='character'?'Character reading is active. Finish or stop it before reading contribution items.':contributionReaderSuppressed?'Automatic reading is paused. Choose Start item reading when ready.':running?'Reading your selected game window about once per second. New values are proposals for review.':'Choose the game window below. The reader supports the Default and Default Modern game layouts.');
        discoveryPicker.querySelector('[data-contribution-examine-prompt]').textContent=candidate?.kind==='item'?`Open ${candidate.name}’s full examine window in game. ${optIn?'Text, screenshot and icon suggestions fill this entry automatically.':'Enable screen reading in Settings to fill this existing entry.'}`:'Open a chat/log-detected item’s full examine window to fill its existing entry.';
        discoveryPicker.querySelector('[data-discovery-source-label]').hidden=running;
        discoveryPicker.querySelector('[data-discovery-capture-start]').hidden=running&&!contributionReaderSuppressed;
        discoveryPicker.querySelector('[data-contribution-reader-pause]').hidden=contributionReaderSuppressed||!contributionVisible;
        select.innerHTML='<option value="">Choose a source</option>'+sources.map(source=>`<option value="${escape(source.id)}">${escape(source.name||source.label)} (${escape(source.type)})</option>`).join('');
        if(sources.some(source=>source.id===discoverySourceId))select.value=discoverySourceId;
        discoveryPicker.querySelector('[data-discovery-capture-start]').disabled=!optIn||Boolean(discoveryStarting||sources.length&&!select.value);
    }
    function discoveryResult(request,extra={}){return{ok:true,requestId:request.id,candidateId:request.candidateId,purpose:request.purpose,captureRequest:request.captureRequest,capture:structuredClone(captureState),...extra};}
    function discoveryCaptureReady(request,result){try{onDiscoveryCapture({...request},result);}catch(error){warning(error.message||'The discovery capture status could not be updated.');}}
    async function stopOwnedDiscoveryCapture(){
        if(wantsContributionReader()||!discoveryCapture||!capture)return;
        const owned=discoveryCapture,current=await capture.status(),retained=discoveryCapture;
        if(wantsContributionReader()||!retained||retained.sessionId!==owned.sessionId||retained.sourceId!==owned.sourceId)return;
        discoveryCapture=null;captureState=current;
        if(current.owner==='contribution'&&current.sessionId===owned.sessionId&&current.source?.id===owned.sourceId||current.owner==='character'&&current.contributionPaused===true)
            captureState=await capture.stop({mode:'contribution',expectedSessionId:owned.sessionId,expectedSourceId:owned.sourceId});
        if(!disposed){renderCapture();renderDiscoveryCapture();}
    }
    async function prepareDiscoveryCapture(sourceId='',{explicit=false}={}){
        if(discoveryStarting)return discoveryStarting;
        const epoch=contributionReaderEpoch,current=()=>epoch===contributionReaderEpoch&&wantsContributionReader();
        discoveryStarting=(async()=>{
            if(!capture)throw Error('Screen reading requires the desktop app.');
            captureState=await capture.status();renderCapture();if(!optIn)throw Error('Enable screen reading in Settings before starting an item reader.');if(!current())return{cancelled:true};
            if(captureState.owner==='character')throw Error('Finish or stop Character capture, then choose Contribute again.');
            if(captureState.owner==='contribution'&&['running','selecting'].includes(captureState.phase)){renderCapture();return{};}
            if(captureState.phase==='error'&&!explicit&&!itemDiscoveryRequests().length){contributionReaderSuppressed=true;discoveryMessage=captureState.error||'The reader stopped after an error. Choose Start item reading to retry.';return{needsSource:true};}
            if(captureState.owner==='contribution'&&captureState.phase==='paused'){
                if(!explicit&&!itemDiscoveryRequests().length){contributionReaderSuppressed=true;discoveryMessage='Screen reading is paused. Choose Start item reading to resume.';return{needsSource:true};}
                const previous=captureState,owned=discoveryCapture;
                captureState=await capture.resume();if(captureState.owner!=='contribution')throw Error('Finish or stop Character capture, then choose Contribute again.');
                if(owned&&owned.sessionId===previous.sessionId&&owned.sourceId===previous.source?.id&&owned.generation===previous.generation)discoveryCapture={sessionId:captureState.sessionId,sourceId:captureState.source?.id,generation:captureState.generation};
                renderCapture();return{};
            }
            const configuredId=selectedSource()||captureState.source?.id||'';
            await chooseSources({recommend:false});if(!current())return{cancelled:true};
            const configured=sources.find(source=>source.id===configuredId&&gameSource(source)),recommended=sources.filter(source=>source.recommended===true&&gameSource(source));
            const choice=sourceId?sources.find(source=>source.id===sourceId):configured||(recommended.length===1?recommended[0]:null);
            if(!choice){discoveryMessage='Choose the game window or an explicit display below. Open the complete item examine window and leave it visible.';renderDiscoveryCapture();return{needsSource:true};}
            // A Character session may have started while source enumeration was
            // awaiting native IPC. Never queue a contribution takeover behind it.
            captureState=await capture.status();if(!current())return{cancelled:true};
            if(captureState.owner==='character')throw Error('Finish or stop Character capture, then choose Contribute again.');
            if(captureState.owner==='contribution'&&['running','selecting'].includes(captureState.phase)){renderCapture();return{};}
            discoverySourceId=choice.id;const requestedSessionId=globalThis.crypto.randomUUID(),next=await start('contribution',{sourceId:choice.id,sessionId:requestedSessionId});if(next)captureState=next;
            if(captureState.owner!=='contribution'){
                // Character may win while native start IPC is in flight. Only
                // our requested contribution resume slot may be cancelled.
                if(captureState.owner==='character')captureState=await capture.stop({mode:'contribution',expectedSessionId:requestedSessionId,expectedSourceId:choice.id});
                throw Error('The item reader did not start. Stop Character capture and choose Contribute again.');
            }
            if(captureState.sessionId!==requestedSessionId||captureState.source?.id!==choice.id)throw Error('The reader changed while starting. Choose Start item reading again.');
            discoveryCapture={sessionId:captureState.sessionId,sourceId:captureState.source?.id,generation:captureState.generation};
            if(!current()){await stopOwnedDiscoveryCapture();return{cancelled:true};}
            discoveryMessage='Reading the game window about once per second. Keep the complete item examine window visible.';renderDiscoveryCapture();return{};
        })();
        try{return await discoveryStarting;}finally{discoveryStarting=null;if(!disposed)renderDiscoveryCapture();if(epoch!==contributionReaderEpoch&&wantsContributionReader())void prepareDiscoveryCapture().catch(error=>{if(!disposed){discoveryMessage=error.message;renderDiscoveryCapture();}});}
    }
    async function beginDiscoveryContribution(request={}){
        if(!enabled('contributions'))return {ok:false,error:'Contribute is disabled in Settings.'};
        if(disposed||publishing)return{ok:false,error:disposed?'Contribute has closed.':'Finish the current wiki submission first.'};
        if(typeof request.id!=='string'||!request.id||request.id.length>240||!['item-link','spawn-location'].includes(request.purpose)||request.captureRequest!==undefined&&!/^capture-\d+$/.test(request.captureRequest))return{ok:false,error:'This discovery request is invalid.'};
        if(discoveryRequests.size>=64&&!discoveryRequests.has(request.id))return{ok:false,error:'Finish or dismiss an existing discovery request first.'};
        const name=String(request.name||'').trim().slice(0,230),record={id:request.id,purpose:request.purpose,captureRequest:request.captureRequest,candidateId:request.candidateId||'',name};
        if(request.purpose==='spawn-location'){
            let candidate=queue.snapshot().find(candidate=>candidate.id===request.candidateId&&candidate.kind==='npc');
            if(!candidate||name&&normalizeWikiIdentity(candidate.name)!==normalizeWikiIdentity(name))return{ok:false,error:'This monster contribution is no longer available.'};
            const signature=discoveryGate.signature(candidate);await discoveryGate.check(candidate,{interactive:true});
            candidate=queue.snapshot().find(value=>value.id===candidate.id);
            if(disposed||!candidate||signature!==discoveryGate.signature(candidate)||!discoveryGate.project(candidate,{request:false})||entityIgnored({kind:'npc',name:candidate.name}))return{ok:false,error:'This monster no longer has a confirmed wiki gap.'};
            // Contribute is an explicit request to keep working on this draft,
            // even after its automatic visibility receipt expires.
            candidate=queue.add({kind:'npc',name:candidate.name,zone:candidate.zone,instance:candidate.instance},true);
            if(!candidate)return{ok:false,error:'This monster contribution is no longer available.'};
            const armed=queue.armSpawnLocation(candidate.id,{persistent:true});if(!armed.ok)return armed;
            record.candidateId=candidate.id;discoveryRequests.set(record.id,record);spawnArmedId=candidate.id;selectContribution(candidate.id);navigate('contribute');loadWiki();return discoveryResult(record,{spawn:armed});
        }
        const resolver=createWikiResolver(getPack()),identity=value=>normalizeWikiIdentity(resolver.resolve('item',itemExaltationBaseIdentity(value)).canonicalTitle||itemExaltationBaseIdentity(value));
        if(!name)return{ok:false,error:'The linked item has no name.'};
        const matching=queue.snapshot().filter(candidate=>candidate.kind==='item'&&[candidate.name,candidate.title].some(value=>identity(value)===identity(name)));
        let candidate=request.candidateId?matching.find(candidate=>candidate.id===request.candidateId):matching[0];
        if(request.candidateId&&!candidate)return{ok:false,error:'This linked item contribution no longer matches.'};
        if(!candidate)candidate=queue.add({kind:'item',name:itemExaltationBaseIdentity(name)});
        if(!candidate)return{ok:false,error:'This linked item could not be opened for review.'};
        const signature=discoveryGate.signature(candidate);await discoveryGate.check(candidate,{interactive:true});
        candidate=queue.snapshot().find(value=>value.id===candidate.id);
        if(disposed||!candidate||signature!==discoveryGate.signature(candidate)||!discoveryGate.project(candidate,{request:false})||entityIgnored({kind:'item',name:candidate.name}))return{ok:false,error:'This item no longer has a confirmed wiki gap.'};
        candidate=queue.add({kind:'item',name:candidate.name,zone:candidate.zone,instance:candidate.instance},true);
        if(!candidate)return{ok:false,error:'This item contribution is no longer available.'};
        contributionReaderSuppressed=false;discoveryMessage='';
        record.candidateId=candidate.id;discoveryRequests.set(record.id,record);selectContribution(candidate.id);navigate('contribute');loadWiki();
        try{const prepared=await prepareDiscoveryCapture('',{explicit:true});if(disposed||discoveryRequests.get(record.id)!==record)return discoveryResult(record,{cancelled:true});const result=discoveryResult(record,prepared);if(!prepared.needsSource&&!prepared.cancelled)discoveryCaptureReady(record,result);return result;}
        catch(error){discoveryMessage=error.message||'Item reading could not start.';renderDiscoveryCapture();return discoveryResult(record,{ok:false,error:discoveryMessage});}
    }
    function setDiscoveryNotable(request={}){
        if(disposed||publishing)return{ok:false,error:disposed?'Contribute has closed.':'Finish the current wiki submission first.'};
        const candidate=queue.snapshot().find(value=>value.id===request.candidateId);
        if(!candidate||!(localSpawnCandidate(candidate)||discoveryGate.project(candidate,{request:false}))||entityIgnored({kind:'npc',name:candidate.name}))return{ok:false,error:'This monster observation is no longer available.'};
        const result=queue.setNpcNotable(request);if(!result.ok)return result;
        if(selectedId===request.candidateId){invalidatePlan();renderCandidate();}renderQueue();return{ok:true,notable:result.notable};
    }
    async function cancelDiscoveryContribution(request={}){
        const record=discoveryRequests.get(request.id);
        if(record&&request.captureRequest!==undefined&&request.captureRequest!==record.captureRequest)return{ok:true,ignored:true};
        if(record)discoveryRequests.delete(record.id);
        const candidateId=record?.candidateId||request.candidateId,purpose=record?.purpose||request.purpose;
        if(purpose==='spawn-location'&&candidateId&&queue.spawnStatus?.()?.candidateId===candidateId){queue.cancelSpawnLocation?.();if(spawnArmedId===candidateId)spawnArmedId='';if(selectedId===candidateId)renderCandidate();}
        await stopOwnedDiscoveryCapture();if(!disposed)renderDiscoveryCapture();return{ok:true};
    }
    listen(discoveryPicker.querySelector('[data-discovery-capture-source]'),'change',event=>{discoverySourceId=event.target.value;renderDiscoveryCapture();});
    listen(discoveryPicker.querySelector('[data-discovery-capture-start]'),'click',()=>void act(async()=>{
        contributionReaderSuppressed=false;discoveryMessage='';
        try{const result=await prepareDiscoveryCapture(discoverySourceId,{explicit:true});for(const request of itemDiscoveryRequests())discoveryCaptureReady(request,discoveryResult(request,result));}
        catch(error){discoveryMessage=error.message;renderDiscoveryCapture();for(const request of itemDiscoveryRequests())discoveryCaptureReady(request,discoveryResult(request,{ok:false,error:discoveryMessage}));}
    }));
    listen(discoveryPicker.querySelector('[data-contribution-reader-pause]'),'click',()=>{
        cancelAutomaticContribution();
        contributionReaderEpoch++;contributionReaderSuppressed=true;discoveryMessage='Automatic reading is paused. Choose Start item reading to resume.';
        void stopOwnedDiscoveryCapture().catch(error=>warning(error.message));renderDiscoveryCapture();
    });
    function refreshContributionReader({permissionChanged=false}={}){
        const active=contributionTab==='discoveries'&&Boolean(root.closest('.view.is-active'));
        contributionHistory.setActive(contributionTab==='history'&&Boolean(root.closest('.view.is-active')));
        if(active===contributionVisible&&!permissionChanged)return;
        cancelAutomaticContribution();contributionReaderEpoch++;
        contributionVisible=active;if(!active)reviewLease=null;contributionEnteredAt=Date.now();contributionIconCrop=null;discoveryMessage='';renderDiscoveryCapture();renderReviewState();
        if(active&&optIn&&!contributionReaderSuppressed)void prepareDiscoveryCapture().catch(error=>{if(!disposed){contributionReaderSuppressed=true;discoveryMessage=error.message;renderDiscoveryCapture();}});
        else void stopOwnedDiscoveryCapture().catch(error=>warning(error.message));
    }
    async function importScreenshot(mode,{source='file',equipSlotId=null,isCurrent=()=>true}={}){
        if(!capture)throw Error('Screenshot reading requires the desktop app.');if(!optIn)throw Error('Enable screen reading in Settings before reading a screenshot.');
        const epoch=walkthroughEpoch,profileId=profiles.activeId(),current=()=>!disposed&&isCurrent()&&(!equipSlotId||augmentDialog.open)&&(mode!=='character'||epoch===walkthroughEpoch&&profileId===profiles.activeId());
        if(!current())return;
        if(!Number.isSafeInteger(captureState.generation)){const next=await capture.status();if(!current())return;captureState=next;renderCapture();}
        if(!current())return;
        const flow=walkthrough.snapshot(),sessionId=mode==='character'?(flow.active?flow.sessionId:captureState.characterSessionId||(captureState.owner==='character'&&captureState.sessionId)||(offlineCharacterSessionId||=globalThis.crypto.randomUUID())):undefined;
        const token=mode==='character'?{sessionId,equipSlotId,at:Date.now(),epoch:walkthroughEpoch,eligible:!flow.active||CHARACTER_ITEM_READ_STEPS.includes(flow.step),inactive:!flow.active,statsEligible:!equipSlotId&&flow.active&&flow.step==='stats',statsAfterAt:flow.statsAfterAt,captureGeneration:captureState.generation,captureSourceId:captureState.source?.id||null,captureSessionId:captureState.sessionId||''}:null;if(token)manualItemRead=token;
        try{const result=await capture.importImage({mode,source,...(sessionId?{sessionId}:{})});if(!current()||result.cancelled)return;
            if(mode==='character'&&!$('[data-character-editor]',characterRoot).contains(document.activeElement))renderCharacter();
            if(result.message)notify(result.message,{tone:result.records?.length?'success':'warning'});
            return result;
        }finally{if(manualItemRead===token)manualItemRead=null;}
    }
    const stepLabels={details:'Character details',inventory:'Inventory and achievements',stats:'Stats and wiki gaps',review:'Save snapshot',complete:'Saved'};
    let inventoryGaps=[],gapCacheKey='';
    const flowCurrent=(epoch,sessionId,step)=>!disposed&&epoch===walkthroughEpoch&&walkthrough.snapshot().active&&walkthrough.snapshot().sessionId===sessionId&&walkthrough.snapshot().step===step;
    function stopInventoryWatch({cancel=true}={}){inventoryWatchEpoch++;if(cancel&&repositoryClient)void repositoryClient.cancelImport().catch(error=>warning(error.message));}
    function characterVisible(){const panel=characterRoot.closest('.view');return enabled('character')&&(!panel||panel.classList.contains('is-active'));}
    async function readInventoryFile(revision=inventoryWatchEpoch){
        if(!repositoryClient&&(!inventory||!achievements))throw Error('Character file import requires the desktop app.');
        const flow=walkthrough.snapshot(),epoch=walkthroughEpoch,metadata=character.snapshot().metadata,activeProfileId=profiles.activeId();
        if(!characterVisible()||revision!==inventoryWatchEpoch||!flow.active||flow.step!=='inventory')return;
        const current=()=>characterVisible()&&profiles.activeId()===activeProfileId&&flowCurrent(epoch,flow.sessionId,'inventory')&&revision===inventoryWatchEpoch;
        inventoryMessage='Reading your inventory and achievements files…';renderWalkthrough();
        let result;
        try{result=repositoryClient?await repositoryClient.importFiles({metadata,onProgress:event=>{if(current()){inventoryMessage=`Reading your character export${Number.isSafeInteger(event.rows)?` · ${event.rows.toLocaleString()} rows`:''}…`;renderWalkthrough();}}}):await readCharacterExports({inventory,achievements,metadata,isCurrent:current});}
        catch(error){if(current()){inventoryMessage=error.message||'The character files could not be read.';renderWalkthrough();}throw error;}
        const importedFlow=walkthrough.snapshot(),completedHere=repositoryClient&&characterVisible()&&epoch===walkthroughEpoch&&revision===inventoryWatchEpoch&&importedFlow.active&&importedFlow.sessionId===flow.sessionId&&['inventory','stats'].includes(importedFlow.step);
        if(!(repositoryClient?completedHere:current())||result?.stale)return;
        if(!result?.ok){inventoryMessage=result?.cancelled?'Import canceled. Your saved character is unchanged.':result?.error||'The character files could not be read.';renderWalkthrough();return;}
        try{if(!repositoryClient){
            const pack=getPack(),parsed=parseInventoryExport(result.inventory.text,{classifyParent:entry=>inventoryParentKind(pack,entry)}),parsedAchievements=parseAchievementExport(result.achievements.text);
            const imported=character.applyCharacterExports({inventory:parsed,achievements:parsedAchievements},{inventoryFile:result.inventory.file,achievementFile:result.achievements.file,resolveItem(entry){return resolveInventoryCatalog(pack,entry.baseName||entry.name,{socket:entry.group==='augment'});}});
            if(!imported.ok)throw Error(imported.error||'The character files could not be imported. Your saved character is unchanged.');
        }}catch(error){inventoryMessage=error.message||'The character files could not be imported. Your saved character is unchanged.';renderWalkthrough();throw error;}
        stopInventoryWatch();inventoryMessage='';gapCacheKey='';shareImage=null;lastStats=null;lastStatsManualRead=null;baseProposalId='';
        if(repositoryClient&&walkthrough.snapshot().step==='stats')walkthrough.restartStats({sequence:cursor});else walkthrough.inventoryImported({sequence:cursor});walkthroughMessage='Inventory and achievements imported. Keep your gear equipped and open the full stat panel.';renderCharacter();
        if(repositoryClient){await repositoryClient.flush();await inventoryPager.refresh({reset:true});}
        // Native window enumeration can wait on the OS; it must not keep the
        // completed file import busy or block manual stats and cancellation.
        if(capture)void chooseSources().then(()=>{if(!flowCurrent(epoch,flow.sessionId,'stats'))return;walkthroughMessage='Follow the preparation steps, then start the stat reader.';renderWalkthrough();}).catch(error=>{if(flowCurrent(epoch,flow.sessionId,'stats'))warning(error.message);});
    }
    async function startStatsReading(sourceId){
        const flow=walkthrough.snapshot();if(!flow.active||flow.step!=='stats'||!capture)return;
        const epoch=++walkthroughEpoch;manualItemRead=null;lastStats=null;lastStatsManualRead=null;baseProposalId='';sourceStart=null;
        walkthrough.restartStats({sequence:cursor});statsStarting=true;renderWalkthrough(true);
        try{await chooseSources();if(!flowCurrent(epoch,flow.sessionId,'stats'))return;
            sourceId=sourceId||flow.sourceId||sources.find(source=>source.recommended===true)?.id;
            if(!sourceId||!sources.some(source=>source.id===sourceId)){walkthroughMessage='Choose your game window below, then start the stat reader.';return;}
            if(!optIn)throw Error('Enable screen reading in Settings before reading Character stats.');walkthrough.source(sourceId);closeArea();
            const next=await capture.start({mode:'character',sourceId,sessionId:flow.sessionId,region:null,referenceSize:null});
            if(!flowCurrent(epoch,flow.sessionId,'stats')){if(captureState.owner==='character'&&captureState.sessionId===flow.sessionId)await stopCapture('character');return;}
            captureState=next;walkthroughMessage='Reading displayed stats. Keep the complete panel visible.';renderCapture();
        }finally{statsStarting=false;if(!disposed)renderWalkthrough();}
    }
    function refreshInventoryGaps(){
        if(!enabled('contributions'))return;
        const snapshot=character.snapshot(),pack=getPack(),key=JSON.stringify([repositoryClient?.contextKey(),repositoryClient?.page?.items.map(item=>item.id),snapshot.inventoryExport?.file?.sha256||'',snapshot.inventoryExport?.importedAt||0,pack.meta?.manifestVersion||'',pack.meta?.wikiEntitiesComplete]);
        if(key===gapCacheKey)return;gapCacheKey=key;
        const catalog=buildWikiEntityCatalog(pack),names=new Map();
        const rejected=repositoryClient?(repositoryClient.page?.items||[]).filter(row=>repositoryClient.page.kinds?.[row.id]==='rejected').map(row=>row.entry||row):snapshot.inventoryExport?.rejectedItems||[];
        for(const entry of rejected)if(entry.reason==='wiki-item-missing'){const name=entry.baseName||entry.name;names.set(name.toLocaleLowerCase(),{name,tier:entry.tier});}
        inventoryGaps=[...names.values()].filter(entry=>!catalog.has('item',entry.name)).map(entry=>{const candidate=queue.add({kind:'item',name:entry.name,fields:{...(Number.isInteger(entry.tier)?{tier:entry.tier}:{})}});return {...entry,id:candidate?.id||''};});
        renderInventoryGaps();renderQueue();
    }
    function renderInventoryGaps(){
        if(!enabled('contributions'))return;
        const candidates=queue.snapshot(),visible=inventoryGaps.map((entry,index)=>({...entry,index})).filter(entry=>{
            const candidate=candidates.find(value=>value.id===entry.id);
            if(!candidate||entityIgnored({kind:'item',name:candidate.name}))return false;
            const confirmed=discoveryGate.project(candidate,{request:characterVisible()});
            return confirmed?.reasons.includes('missing-page')||!confirmed&&discoveryGate.state(candidate)!=='covered';
        });
        const host=$('[data-character-wiki-gaps]',characterRoot);host.hidden=!character.snapshot().inventoryExport||!visible.length;
        host.innerHTML=visible.length?'<h3>Wiki gaps</h3><p>These items were absent from the downloaded dataset. Check an item against the live wiki to review it.</p>'+visible.map(entry=>'<div class="character-wiki-gap"><strong>'+escape(entry.name)+'</strong><button type="button" class="secondary-button" data-inventory-contribute="'+entry.index+'">Check and review</button></div>').join(''):'';
    }

    async function contributeInventoryItem(index){
        if(!enabled('contributions'))return;const epoch=ignoreLoadEpoch;
        const entry=inventoryGaps[index];if(!entry)return;
        const current=queue.snapshot().find(candidate=>candidate.id===entry.id);if(!current)return;
        const signature=discoveryGate.signature(current);await discoveryGate.check(current,{interactive:true});
        const latest=queue.snapshot().find(candidate=>candidate.id===entry.id);
        if(disposed||!enabled('contributions')||epoch!==ignoreLoadEpoch||!latest||signature!==discoveryGate.signature(latest)||!discoveryGate.project(latest,{request:false})?.reasons.includes('missing-page'))return;
        const candidate=queue.add({kind:'item',name:entry.name},true);if(candidate)selectedId=candidate.id;
        renderQueue();renderCandidate();navigate('contribute');loadWiki();
        notify('Submit '+entry.name+' through Contribute. Once it is on the wiki, add it and re-export your character.',{tone:'success'});
    }
    function acceptsStatsRead(observation,token=lastStatsManualRead){
        if(!walkthrough.acceptsStats(observation))return false;if(observation.kind!=='manual')return true;
        const flow=walkthrough.snapshot(),generation=token?.captureGeneration;
        return Boolean(token?.statsEligible&&token.epoch===walkthroughEpoch&&token.sessionId===flow.sessionId&&token.at>=flow.statsAfterAt&&token.statsAfterAt===flow.statsAfterAt&&Number.isSafeInteger(generation)&&observation.input?.captureGeneration===generation+1&&[generation,generation+1].includes(captureState.generation)&&token.captureSourceId===(captureState.source?.id||null)&&token.captureSessionId===(captureState.sessionId||''));
    }
    function captureOptions(){return '<details data-feature-ui="screenReading" class="walkthrough-options"><summary>Capture options</summary><div class="capture-actions"><button class="secondary-button" type="button" data-walkthrough-calibrate>Adjust OCR area</button><button class="secondary-button" type="button" data-character-import>Read a stats screenshot</button><button class="text-button" type="button" data-walkthrough-refresh-source>Refresh windows</button></div></details>';}
    function renderWalkthrough(force=false){
        const flow=walkthrough.snapshot(),snapshot=character.snapshot(),host=$('[data-walkthrough-stage]',characterRoot),key=JSON.stringify([flow.step,flow.active,flow.sessionId]);
        $('[data-character-reimport]',characterRoot).hidden=flow.active;
        $('[data-walkthrough-steps]',characterRoot).innerHTML=CHARACTER_WALKTHROUGH_STEPS.filter(step=>step!=='complete').map(step=>'<li '+(step===flow.step?'aria-current="step"':'')+'>'+stepLabels[step]+'</li>').join('');
        if(force||key!==walkthroughStageKey){walkthroughStageKey=key;
            if(flow.step==='details'){
                host.innerHTML='<h3>Choose your character</h3><p>Keep all your gear equipped throughout this walkthrough.</p><form class="character-metadata" data-character-metadata>'+[['name','Character name','text'],['server','Server','text'],['race','Race','text'],['level','Level','number'],['aaCount','AA count','number']].map(([name,label,type])=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+(['name','server','level','aaCount'].includes(name)?'required':'')+' '+(type==='number'?'min="'+(name==='level'?1:0)+'" step="1" max="'+(name==='level'?125:1000000)+'"':'maxlength="100"')+' value="'+escape(snapshot.metadata[name]??'')+'"></label>').join('')+characterClassPickerMarkup(snapshot.metadata.classes,{id:'character-class-combination'})+'<button class="primary-button" type="submit">Continue to game exports</button></form>';
                const metadataForm=$('[data-character-metadata]',host);
                metadataForm.dataset.classMetadata=JSON.stringify(snapshot.metadata.classes);
                updateCharacterClassPicker(metadataForm);
            }
            else if(flow.step==='inventory')host.innerHTML='<h3>Export your inventory and achievements</h3><ol class="character-preparation"><li><strong>Keep all your gear equipped.</strong></li><li><strong>Run both commands in EverQuest.</strong><pre>/outputfile inventory\n/outputfile achievements</pre></li><li><strong>Click Import files when both exports are ready.</strong><span>EoZ loads the latest matching files for '+escape(snapshot.metadata.name||'your character')+' ('+escape(snapshot.metadata.server||'server')+') from your game folder. If a file is missing, choose it when prompted.</span></li></ol><p class="settings-helper">Expected files: '+escape((snapshot.metadata.name||'Name')+'_'+(snapshot.metadata.server||'server')+'-Inventory.txt')+' and '+escape((snapshot.metadata.name||'Name')+'_'+(snapshot.metadata.server||'server')+'-Achievements.txt')+'</p><p data-inventory-import-status role="status"></p><button class="primary-button" data-inventory-read>Import files</button>';
            else if(flow.step==='stats')host.innerHTML='<h3>Prepare your character sheet</h3><div data-feature-ui="screenReading" data-character-stat-preparation>'+characterStatPreparationMarkup()+'</div><label data-feature-ui="screenReading">Game window<select data-walkthrough-source-select aria-label="Character stat capture source"></select></label><div data-feature-ui="screenReading" class="capture-actions"><button class="secondary-button" data-walkthrough-read-stats>Read character stats</button></div><form data-walkthrough-stats><label>Displayed character stats<textarea data-walkthrough-stats-values rows="7" placeholder="Enter your displayed equipped stats…"></textarea></label><p data-walkthrough-stats-age class="settings-helper" role="status"></p><button class="primary-button">Use these stats and review</button></form>'+captureOptions();
            else if(flow.step==='review')host.innerHTML='<h3>Review your character</h3><p>Your gear and achievements came from the exported files. These totals are the stats recorded from your game window; item values are never added together. Your wiki sheet includes a collapsible achievements section below the stats. You can fill wiki gaps below or save your character.</p><button class="primary-button" data-character-preview>Preview and save snapshot</button>';
            else host.innerHTML='<h3>Character saved</h3><p>Your inventory, achievements and recorded game stats stay saved for this character.</p><button class="primary-button" data-walkthrough-new>Update this character</button>';
        }
        if(flow.active&&flow.step==='inventory')$('[data-inventory-import-status]',characterRoot).textContent=inventoryMessage||'Run both commands, then click Import files. Both exports are loaded together.';
        if(flow.step==='stats'){
            const select=$('[data-walkthrough-source-select]',characterRoot),previous=select.value||flow.sourceId,options='<option value="">Choose the game window</option>'+sources.map(source=>'<option value="'+escape(source.id)+'">'+escape(source.name)+'</option>').join('');if(select.innerHTML!==options)select.innerHTML=options;select.value=sources.some(source=>source.id===previous)?previous:sources.find(source=>source.recommended)?.id||'';
            const area=$('[data-walkthrough-stats-values]',characterRoot),proposal=lastStats&&acceptsStatsRead(lastStats)?lastStats:null;
            const preparation=$('[data-character-stat-preparation]',characterRoot),preparationMarkup=characterStatPreparationMarkup(proposal?.input?.uiLayout);
            if(preparation.innerHTML!==preparationMarkup)preparation.innerHTML=preparationMarkup;
            if(flow.statsDirty){if(area.value!==flow.statsDraft)area.value=flow.statsDraft;}else if(proposal&&proposal.id!==baseProposalId){area.value=Object.entries(characterObservationInput(proposal).stats).filter(([key])=>!/_CURRENT$/.test(key)).map(([key,value])=>characterStatLabel(key)+': '+(value??'?')).join('\n');baseProposalId=proposal.id;}else if(!proposal&&baseProposalId){area.value='';baseProposalId='';}
            $('[data-walkthrough-read-stats]',characterRoot).disabled=statsStarting;
            $('[data-walkthrough-stats-age]',characterRoot).textContent=flow.statsDirty?(enabled('screenReading')?'Your reviewed edits are retained. Read stats again replaces this draft.':'Your reviewed edits are retained.'):proposal?'Displayed stats captured. Review unread values, then continue.':statsStarting?'Starting the stat reader…':enabled('screenReading')?'Waiting for the full stat panel. Open the Stats tab in Default, or scroll down in Default Modern, and hold it still.':'Enter your displayed stats manually, then continue.';
        }
        const statusHost=$('[data-walkthrough-status]',characterRoot),matches=captureState.owner==='character'&&captureState.sessionId===flow.sessionId;
        statusHost.textContent=[walkthroughMessage,enabled('screenReading')&&flow.active&&flow.step==='stats'?(matches?(captureState.error||captureState.readWarning||(captureState.reconfiguring?'Updating capture area':captureState.phase==='running'?'Reading game stats at low frequency':'Reader '+captureState.phase)):'Choose the game window to read stats'):''].filter(Boolean).join(' · ');
        $('[data-walkthrough-back]',characterRoot).hidden=!flow.active||flow.step==='details';$('[data-character-stop]',characterRoot).hidden=!flow.active;refreshInventoryGaps();
    }


    async function finishWalkthrough(flowAtSave,epochAtSave){const current=walkthrough.snapshot();if(!flowAtSave?.active||flowAtSave.step!=='review'||!current.active||current.sessionId!==flowAtSave.sessionId||walkthroughEpoch!==epochAtSave)return;await stopCapture('character');const after=walkthrough.snapshot();if(after.active&&after.step==='review'&&after.sessionId===flowAtSave.sessionId&&walkthroughEpoch===epochAtSave){walkthrough.complete();await repositoryClient?.flush();walkthroughEpoch++;sourceStart=null;walkthroughMessage='Snapshot saved. Character reading has ended.';renderWalkthrough(true);}}
    function seedProfile(){if(profileSeeded||repositoryClient&&!repositoryClient.ready)return;const profile=getProfile();if(profile.character||profile.name){character.setMetadata({name:profile.character||profile.name,classes:profile.classes||[],level:profile.level||null});profileSeeded=true;}}
    function reconcileCharacterCatalog(){
        const pack=getPack(),version=pack.meta?.manifestVersion||pack.meta?.version||'';
        if(!Array.isArray(pack.items)||!pack.items.length||pack.meta?.sample===true||catalogPackItems===pack.items&&catalogVersion===version)return;
        catalogPackItems=pack.items;catalogVersion=version;
        const result=character.reconcileCatalog((card,{socket=false}={})=>{const exact=resolveInventoryCatalog(pack,card.name,{socket});return exact.item?{status:'exact',...exact}:resolveCharacterCatalog(pack,card.name);});
        return result.ok;
    }
    function renderCharacterSelect(){
        const select=$('[data-character-select]',characterRoot),options=profiles.list().sort((a,b)=>a.name.localeCompare(b.name)||a.server.localeCompare(b.server));
        const html=options.map(profile=>`<option value="${escape(profile.id)}">${escape(profile.name)} (${escape(profile.server)})</option>`).join('')+'<option value="__new__">New character…</option>';
        if(select.innerHTML!==html)select.innerHTML=html;select.value=profiles.activeId()||'__new__';select.disabled=publishing||busy||Boolean(repositoryClient&&(!repositoryClient.ready||repositoryClient.status.loading));
    }
    async function selectCharacter(id){
        if((profiles.activeId()||'__new__')===id)return;
        const epoch=++walkthroughEpoch;stopInventoryWatch();gapCacheKey='';inventoryMessage='';sourceListEpoch++;sourceStart=null;manualItemRead=null;lastStats=null;lastStatsManualRead=null;offlineCharacterSessionId='';closeArea();
        if(capture&&captureState.owner==='character')await stopCapture('character');
        if(disposed||epoch!==walkthroughEpoch)return;
        const result=await (id==='__new__'?profiles.newCharacter():profiles.select(id));if(!result.ok)throw Error(result.error);
        character=repositoryClient?.model()||createCharacterModel({storage:profiles.storage,onWarning:warning});walkthrough=repositoryClient?.walkthrough()||createCharacterWalkthrough({storage:profiles.storage,onWarning:warning});
        profileSeeded=Boolean(character.snapshot().metadata.name);gapCacheKey='';catalogPackItems=null;catalogVersion='';selectedCard='';matchResults=[];matchCardId='';baseProposalId='';walkthroughStageKey='';walkthroughMessage='';shareImage=null;uploadId=null;dragId='';paintDragTargets('');hideItemTooltip();
        renderCharacter();renderCapture();if(walkthrough.snapshot().active)walkthroughMessage='Character selected. Resume reading when you are ready.';renderWalkthrough(true);
        if(repositoryClient)await inventoryPager.refresh({reset:true});
    }
    function renderCharacter({preserveEditor=false,preserveSlots=false,preserveStats=false}={}){
        if(!enabled('character'))return;
        repositoryClient?.retainSelection(selectedCard);
        characterRefreshPending=preserveEditor||preserveSlots||preserveStats;renderCharacterSelect();seedProfile();reconcileCharacterCatalog();renderWalkthrough();
        characterRoot.dispatchEvent(new document.defaultView.Event('eoz-equipment-change'));
        const snapshot=character.snapshot(),form=$('[data-character-metadata]',characterRoot);
        if(form){
            for(const [key,value]of Object.entries(snapshot.metadata)){if(key==='classes')continue;const input=form.elements.namedItem(key);if(input&&document.activeElement!==input)input.value=value??'';}
            const classesKey=JSON.stringify(snapshot.metadata.classes);
            if(form.dataset.classMetadata!==classesKey){syncCharacterClassPicker(form,snapshot.metadata.classes);form.dataset.classMetadata=classesKey;}
        }
        $('[data-character-identity]',characterRoot).innerHTML=characterIdentityMarkup(snapshot.metadata);
        const totals=character.totals();$('[data-character-stat-summary]',characterRoot).innerHTML=characterStatSummaryMarkup(totals);
        const achievementsKey=JSON.stringify([profiles.activeId(),snapshot.achievements]);
        if(achievementsKey!==achievementsViewKey){achievementsViewKey=achievementsKey;$('[data-character-achievements]',characterRoot).innerHTML=characterAchievementsMarkup(snapshot.achievements);}
        if(!preserveSlots&&!dragId)$('[data-character-slots]',characterRoot).innerHTML=characterEquipmentMarkup(snapshot);
        const shown=new Set(repositoryClient?.page?.items.map(card=>card.id)||[]),loose=characterLooseCandidates(snapshot).filter(card=>!repositoryClient||shown.has(card.id)),raw=repositoryClient?characterExportRowsMarkup(repositoryClient.page?.items||[],repositoryClient.page?.kinds||{})+characterLargeRowsMarkup(repositoryClient.page?.items||[],repositoryClient.page?.kinds||{}):'';
        if(!dragId)$('[data-character-inventory]',characterRoot).innerHTML=(loose.length?characterLooseInventoryMarkup(loose,selectedCard):'')+raw||characterLooseInventoryMarkup([],selectedCard);
        const counts=repositoryClient?.counts;$('[data-character-inventory-count]',characterRoot).textContent=counts?`${counts.candidates.toLocaleString()} saved · ${counts.equipped} equipped · ${counts.loose.toLocaleString()} loose`:`${snapshot.candidates.length} saved · ${totals.assignedCount} equipped · ${loose.length} loose`;
        characterRoot.querySelectorAll('[data-edit-card]').forEach(button=>{
            button.onclick=()=>{selectedCard=button.dataset.editCard;renderCharacterEditor();};
            button.ondragstart=event=>{dragId=button.dataset.editCard;event.dataTransfer.setData('text/plain',dragId);event.dataTransfer.effectAllowed='move';hideItemTooltip();paintDragTargets(dragId);};
            button.ondragend=()=>{const active=Boolean(dragId);dragId='';paintDragTargets('');if(active)renderCharacter({preserveEditor:$('[data-character-editor]',characterRoot).contains(document.activeElement)});};
        });
        characterRoot.querySelectorAll('[data-slot-id]').forEach(slot=>{
            const empty=slot.querySelector('[data-equip-slot]');if(empty)empty.onclick=()=>openEquipmentPicker(slot.dataset.slotId);
            slot.ondragover=event=>{if(dragId&&slot.dataset.dropValid==='true'){event.preventDefault();event.dataTransfer.dropEffect='move';}else if(event.dataTransfer)event.dataTransfer.dropEffect='none';};
            slot.ondrop=event=>{event.preventDefault();const id=dragId;dragId='';paintDragTargets('');if(id)assign(id,slot.dataset.slotId,slot);};
        });
        characterRoot.querySelectorAll('[data-unequip-slot]').forEach(button=>{button.onclick=()=>{if(publishing)return;const id=character.snapshot().equipment[button.dataset.unequipSlot];if(id)unequipItem(id);};});
        if(!preserveStats)$('[data-character-stats]',characterRoot).innerHTML=`<form data-stat-form="current"><label>Recorded game values<textarea name="stats" rows="10">${escape(statText(snapshot.statSnapshots.current?.stats))}</textarea></label><button class="secondary-button">Save recorded stats</button></form>`;
        const baseForm=$('[data-stat-form="current"]',characterRoot);baseForm.onsubmit=event=>{event.preventDefault();void act(async()=>{const result=character.setStatSnapshot('current',{stats:parseEditedStats(baseForm.elements.stats.value),confirmed:true,at:Date.now()});if(result.ok===false)throw Error(result.error);await repositoryClient?.flush();shareImage=null;renderCharacter();notify('Recorded character statistics saved.',{tone:'success'});});};
        if(!preserveEditor)renderCharacterEditor();renderStatProposal();if(dragId)paintDragTargets(dragId);
    }
    function paintDragTargets(id){
        const card=character.snapshot().candidates.find(card=>card.id===id),eligible=card&&characterEquipmentEligibility(card).canEquip;
        characterRoot.querySelectorAll('[data-slot-id]').forEach(slot=>{const valid=Boolean(eligible&&characterSlotCompatibility(card,slot.dataset.slotId).compatible);slot.classList.toggle('is-valid-drop',Boolean(id)&&valid);slot.classList.toggle('is-invalid-drop',Boolean(id)&&!valid);if(id)slot.dataset.dropValid=String(valid);else delete slot.dataset.dropValid;});
        const equipped=Boolean(id)&&Object.values(character.snapshot().equipment).includes(id),bags=$('.character-bags',characterRoot);bags.classList.toggle('is-unequip-target',equipped);bags.dataset.dropUnequip=String(equipped);
        const status=$('[data-character-placement-status]',characterRoot);if(id){status.dataset.dragHint='true';status.textContent=equipped?'Drop into Inventory to unequip, or into a highlighted slot to move.':eligible?'Drop into a highlighted slot. Occupied slots ask before replacement.':'Choose a wiki match before equipping this item.';}else if(status.dataset.dragHint){status.replaceChildren();delete status.dataset.dragHint;}
    }
    function unequipItem(id){
        if(publishing||!Object.values(character.snapshot().equipment).includes(id))return;
        for(const [slot,assigned]of Object.entries(character.snapshot().equipment))if(assigned===id)character.unassign(slot);
        if(walkthrough.snapshot().active)walkthrough.chooseSlot?.(id,'__skip__');
        selectedCard=id;shareImage=null;hideItemTooltip();renderCharacter();
    }
    function assign(id,slotId,element,confirmed=false){
        if(!id){const prior=character.snapshot().equipment[slotId];if(prior)unequipItem(prior);return;}
        const result=character.assign(id,slotId,{replace:confirmed});
        const status=$('[data-character-placement-status]',characterRoot);status.replaceChildren();
        if(result.ok){if(walkthrough.snapshot().active)walkthrough.chooseSlot?.(id,slotId);shareImage=null;hideItemTooltip();renderCharacter();}
        else if(result.needsConfirmation){status.innerHTML=`<span class="capture-warning">${escape(result.error)}</span><button class="secondary-button" type="button">Confirm placement</button>`;status.querySelector('button').onclick=()=>assign(id,slotId,element,true);}
        else warning(result.error);
    }
    function cancelPendingItemTooltip(){clearTimeout(tooltipShowTimer);tooltipShowTimer=null;pendingTooltipButton=null;}
    function hideItemTooltip(){cancelPendingItemTooltip();clearTimeout(tooltipTimer);itemTooltip.hidden=true;}
    function scheduleItemTooltip(button){
        if(publishing||dragId)return;cancelPendingItemTooltip();clearTimeout(tooltipTimer);
        if(!itemTooltip.hidden&&tooltipCardId===button.dataset.editCard){clearTimeout(tooltipTimer);return;}
        itemTooltip.hidden=true;pendingTooltipButton=button;
        tooltipShowTimer=setTimeout(()=>{const target=pendingTooltipButton;cancelPendingItemTooltip();if(!disposed&&!publishing&&target?.isConnected&&target.matches(':hover')&&!dragId)showItemTooltip(target);},TOOLTIP_HOVER_DELAY_MS);
    }
    function deferHideItemTooltip(){cancelPendingItemTooltip();clearTimeout(tooltipTimer);tooltipTimer=setTimeout(()=>{if(!itemTooltip.matches(':hover')&&!itemTooltip.contains(document.activeElement))hideItemTooltip();},220);}
    function showItemTooltip(button){
        cancelPendingItemTooltip();clearTimeout(tooltipTimer);
        const card=character.snapshot().candidates.find(card=>card.id===button.dataset.editCard);if(!card)return hideItemTooltip();
        tooltipCardId=card.id;itemTooltip.innerHTML=characterItemTooltipMarkup(card);itemTooltip.hidden=false;
        const rect=button.getBoundingClientRect(),size=itemTooltip.getBoundingClientRect(),viewport=document.defaultView;
        itemTooltip.style.left=`${Math.max(8,Math.min(viewport.innerWidth-size.width-8,rect.right+12+size.width<viewport.innerWidth?rect.right+12:rect.left-size.width-12))}px`;
        itemTooltip.style.top=`${Math.max(8,Math.min(viewport.innerHeight-size.height-8,rect.top))}px`;
    }
    function updateTooltipTier(value,amplified=false){
        if(publishing||!tooltipCardId)return;const result=character.setTierPreview(tooltipCardId,{tier:value,amplified,fraction:0});if(!result.ok)return warning(result.error);
        shareImage=null;if(walkthrough.snapshot().active)walkthrough.rememberItem?.(result.candidate);
        const card=result.candidate,title=itemTooltip.querySelector('.character-item-detail-title'),stats=itemTooltip.querySelector('[data-tooltip-item-stats]');
        if(title)title.outerHTML=characterItemTitleMarkup(card);if(stats)stats.innerHTML=characterItemStatBodyMarkup(card);
        const amp=itemTooltip.querySelector('[data-card-amplified]');
        if(amp){amp.parentElement.hidden=card.tier!==11;amp.checked=card.amplified===true;}
        const output=itemTooltip.querySelector('[data-card-tier-value]');if(output)output.textContent='+'+card.tier;
        if(selectedCard===card.id){const editor=$('[data-character-editor]',characterRoot);editor.querySelector('[data-selected-item-title]').innerHTML=characterItemTitleMarkup(card);editor.querySelector('[data-selected-item-stats]').innerHTML=characterItemStatBodyMarkup(card);editor.querySelector('[data-card-tier]').value=card.tier;editor.querySelector('[data-card-tier-value]').textContent='+'+card.tier;}
        updateCharacterItemTierMarkup(characterRoot,card);
    }
    listen(itemTooltip,'change',event=>{if(event.target.matches('[data-card-amplified]'))updateTooltipTier(11,event.target.checked);});
    listen(itemTooltip,'input',event=>{if(event.target.matches('[data-card-tier]'))updateTooltipTier(Number(event.target.value));});
    listen(itemTooltip,'click',event=>{const card=character.snapshot().candidates.find(item=>item.id===tooltipCardId);if(!card||publishing)return;if(event.target.closest('[data-card-observed-basis]')){const result=character.setObservedBasis(card.id);if(result.ok)itemTooltip.querySelector('[data-tooltip-item-stats]').innerHTML=characterItemStatBodyMarkup(result.candidate);}});
    function commitSocketChange(result,id){
        if(!result.ok)return warning(result.error);
        if(walkthrough.snapshot().active)walkthrough.rememberItem?.(result.candidate);
        selectedCard=id;shareImage=null;hideItemTooltip();renderCharacter();
    }
    function openAugmentPicker(id,index=null){
        if(publishing)return;
        const snapshot=character.snapshot(),card=snapshot.candidates.find(item=>item.id===id);if(!card)return;
        const shared=weaponAmplificationSlots(card,index);
        hideItemTooltip();augmentCatalog?.dispose();augmentCatalog=null;augmentDialog.onpaste=null;
        const epoch=walkthroughEpoch,activeId=profiles.activeId(),picker=++pickerEpoch;
        const current=()=>!disposed&&augmentDialog.open&&picker===pickerEpoch&&epoch===walkthroughEpoch&&activeId===profiles.activeId()&&character.snapshot().candidates.some(item=>item.id===id);
        augmentDialog.innerHTML=`<div class="panel-heading"><h2>${index===null?'Exaltation slots':shared?'Amplification Exaltation':`Exaltation slot ${index+1}`} · ${escape(characterItemLabel(card))}</h2><button type="button" class="text-button" data-augment-close>Close</button></div>${index===null?`<form data-augment-capacity-form><label>Number of Exaltation slots<input name="capacity" type="number" min="0" max="8" step="1" value="${card.augmentSlots??''}" required></label><button class="primary-button">Save slots</button></form>`:'<section data-augment-catalog></section>'}`;
        augmentDialog.querySelector('[data-augment-close]').onclick=()=>augmentDialog.close();
        if(index===null){augmentDialog.querySelector('form').onsubmit=event=>{event.preventDefault();if(!current())return augmentDialog.close();const result=character.setAugmentSlots(id,Number(event.target.elements.capacity.value));if(result.ok){augmentDialog.close();commitSocketChange(result,id);}else warning(result.error);};}
        else{
            const worn=shared&&CHARACTER_SLOTS.find(slot=>!slot.universal&&snapshot.equipment[slot.id]===id);
            const allowed=worn?shared.filter(slot=>slot===worn.kind):shared;
            augmentCatalog=mountCharacterCatalog({host:augmentDialog.querySelector('[data-augment-catalog]'),getPack,onAdd(input){
                if(!current()||publishing)return{ok:false,error:'The selected character or item changed. Open its Exaltation slot again.'};
                const result=character.setAugment(id,index,input.item);
                if(result.ok){augmentDialog.close();commitSocketChange(result,id);}return result;
            },purpose:'augment',weaponSlots:allowed});
        }
        augmentDialog.showModal();(augmentDialog.querySelector('input[type=search]')||augmentDialog.querySelector('input'))?.focus();
    }
    function openEquipmentPicker(slotId){
        if(publishing)return;const slot=CHARACTER_SLOTS.find(slot=>slot.id===slotId);if(!slot)return;
        hideItemTooltip();augmentCatalog?.dispose();augmentCatalog=null;augmentDialog.onpaste=null;
        const epoch=walkthroughEpoch,activeId=profiles.activeId(),picker=++pickerEpoch,current=()=>!disposed&&augmentDialog.open&&picker===pickerEpoch&&epoch===walkthroughEpoch&&activeId===profiles.activeId();
        augmentDialog.innerHTML='<div class="panel-heading"><h2>Add item · '+escape(slot.label)+'</h2><button type="button" class="text-button" data-augment-close>Close</button></div><p class="settings-helper">Search known wiki items and choose a tier. Submit missing items through Contribute, then add them after the wiki is updated.</p><section data-equipment-catalog></section>';
        augmentDialog.querySelector('[data-augment-close]').onclick=()=>augmentDialog.close();
        const pack=getPack(),items=slot.universal?pack.items:(pack.items||[]).filter(item=>{try{return characterSlotCompatibility(characterCatalogCard(item),slotId).compatible;}catch{return false;}});
        augmentCatalog=mountCharacterCatalog({host:augmentDialog.querySelector('[data-equipment-catalog]'),getPack:()=>({...getPack(),items}),purpose:'equipment',onAdd(input){
            if(!current()||publishing)return{ok:false,error:'The selected character changed. Open the equipment slot again.'};
            const result=character.intake(input);if(!result.ok)return result;
            if(walkthrough.snapshot().active)walkthrough.rememberItem?.(result.candidate);
            const placement=character.assign(result.candidate.id,slotId);if(placement.ok&&walkthrough.snapshot().active)walkthrough.chooseSlot?.(result.candidate.id,slotId);
            augmentDialog.close();selectedCard=result.candidate.id;shareImage=null;renderCharacter();if(!placement.ok)warning(placement.error+' The new item is in Inventory.');return result;
        }});
        augmentDialog.showModal();augmentDialog.querySelector('input[type=search]')?.focus();
    }
    function socketClick(event){
        const pick=event.target.closest('[data-augment-pick]'),remove=event.target.closest('[data-augment-remove]'),setup=event.target.closest('[data-augment-configure]');
        if(publishing)return;
        if(pick){event.preventDefault();openAugmentPicker(pick.dataset.augmentPick,Number(pick.dataset.augmentIndex));}
        else if(remove){event.preventDefault();commitSocketChange(character.removeAugment(remove.dataset.augmentRemove,Number(remove.dataset.augmentIndex)),remove.dataset.augmentRemove);}
        else if(setup){event.preventDefault();openAugmentPicker(setup.dataset.augmentConfigure);}
    }
    listen(itemTooltip,'mouseenter',()=>clearTimeout(tooltipTimer));listen(itemTooltip,'mouseleave',deferHideItemTooltip);listen(itemTooltip,'focusout',deferHideItemTooltip);
    listen(itemTooltip,'click',socketClick);listen(characterRoot,'click',socketClick);
    function renderItemMatches(card,query=''){
        const host=$('[data-item-match-results]',characterRoot);if(!host)return;
        const pack=getPack(),resolution=resolveCharacterCatalog(pack,card.observedName||card.name);
        const search=query.trim()?searchCharacterCatalog(pack,query,{limit:12}):null;
        const fuzzy=query.trim()?resolveCharacterCatalog(pack,query,{limit:12}):resolution;
        matchResults=search?.items.length?search.items:fuzzy.candidates.map(candidate=>candidate.item);matchCardId=card.id;
        const unique=new Set();matchResults=matchResults.filter(item=>{const key=item.wikiTitle||item.name;if(unique.has(key))return false;unique.add(key);return true;}).slice(0,12);
        host.innerHTML=matchResults.map((item,index)=>{const icon=safeCharacterIcon(getPack().icons?.[item.iconId]);return `<button type="button" class="character-match-result" data-item-match-select="${index}">${icon?`<img src="${escape(icon)}" alt="">`:''}<span>${escape(item.name||item.wikiTitle)}<small>${escape((Array.isArray(item.slots)?item.slots:[]).join(' / '))}</small></span><span>Use match</span></button>`;}).join('')||'<p class="settings-helper">No matches in the current cache. Try another spelling or search for the item by name.</p>';
        host.querySelectorAll('[data-item-match-select]').forEach(button=>button.onclick=()=>{
            if(matchCardId!==selectedCard)return;const item=matchResults[Number(button.dataset.itemMatchSelect)];if(!item)return;
            const result=character.resolveCatalog(card.id,item,{match:'manual',icon:getPack().icons?.[item.iconId]});
            if(!result.ok)return warning(result.error);
            if(walkthrough.snapshot().active)walkthrough.rememberItem?.(result.candidate);
            shareImage=null;renderCharacter();notify(`Matched ${characterItemLabel(result.candidate)}.`,{tone:'success'});
        });
    }
    function renderCharacterEditor(){
        const card=character.snapshot().candidates.find(item=>item.id===selectedCard),host=$('[data-character-editor]',characterRoot);if(!card){host.replaceChildren();return;}
        host.innerHTML=`<section class="wiki-itembox"><div data-selected-item-title>${characterItemTitleMarkup(card)}</div>${characterTierControlsMarkup(card)}<div data-selected-item-stats>${characterItemStatBodyMarkup(card)}</div></section><details data-item-match-picker="${escape(card.id)}" class="character-item-match-picker" ${characterEquipmentEligibility(card).known?'':'open'}><summary>${characterEquipmentEligibility(card).known?'Change wiki match':'Choose a wiki match'}</summary><p class="${characterEquipmentEligibility(card).known?'settings-helper':'character-match-warning'}">${characterEquipmentEligibility(card).known?'Known wiki item. Choose a different match if needed.':'Choose the matching wiki item before equipping. Your captured values stay intact.'}</p><label>Find item match<input type="search" data-item-match-query placeholder="Search cached items" autocomplete="off"></label><div data-item-match-results></div></details><div class="capture-actions character-item-actions">${Object.values(character.snapshot().equipment).includes(card.id)?'<button type="button" class="secondary-button" data-card-unequip>Unequip</button>':characterEquipmentEligibility(card).canEquip?`<label>Equip to<select data-card-equip-slot>${CHARACTER_SLOTS.filter(slot=>characterSlotCompatibility(card,slot.id).compatible).map(slot=>`<option value="${slot.id}">${escape(slot.label)}</option>`).join('')}</select></label><button type="button" class="primary-button" data-card-equip>Equip</button>`:''}<button class="text-button" type="button" data-duplicate-card>Second copy</button><button class="text-button" type="button" data-remove-card>Remove item</button></div><details class="character-advanced-editor"><summary>Edit captured values</summary><form class="character-card-editor"><h3>Review ${escape(characterItemLabel(card))}</h3><div class="capture-form-grid"><label>Item name<input name="name" value="${escape(card.name)}" maxlength="240"></label><label>Compatible slots<input name="slots" value="${escape(card.slots.join(', '))}"></label><label>Required level<input name="level" type="number" min="0" max="125" value="${card.level??''}"></label></div><label>Written item stat block<textarea name="rawStatBlock" maxlength="8192" rows="8">${escape(card.rawStatBlock||statText(card.observedStats))}</textarea></label><p class="settings-helper">All captured item text is kept here. Correct an explicit number, including Haste %, then save to re-read that text. Unread or conflicting numbers stay unknown.</p><details><summary>Parsed values and Exaltations</summary><label>Observed numeric values<textarea name="stats" rows="7">${escape(statText(card.observedStats))}</textarea></label><label>Stat block coverage<select name="complete"><option value="partial" ${!card.observedStatsComplete?'selected':''}>Partial / unread values remain unknown</option><option value="complete" ${card.observedStatsComplete?'selected':''}>I reviewed every numeric stat</option></select></label></details><details><summary>Wiki match and optional base values</summary><label>Wiki item title<input name="wikiTitle" value="${escape(card.wikiTitle)}" maxlength="240"></label><label>Wiki match<select name="wikiMatch"><option value="suggested" ${card.wikiMatch!=='confirmed'?'selected':''}>Suggested / needs review</option><option value="confirmed" ${card.wikiMatch==='confirmed'?'selected':''}>I verified this item match</option></select></label><p class="settings-helper">Captured examine values are retained when changing tiers.</p><label>Base item stats<textarea name="baseStats" rows="5">${escape(statText(card.baseStats))}</textarea></label><label>Base stat coverage<select name="baseComplete"><option value="partial" ${!card.baseStatsComplete?'selected':''}>Partial / unknown</option><option value="complete" ${card.baseStatsComplete?'selected':''}>All base values reviewed</option></select></label></details><div class="capture-actions"><button class="primary-button">Save item</button></div></form></details>`;
        const updateTierView=result=>{
            if(!result.ok)return warning(result.error);
            if(walkthrough.snapshot().active)walkthrough.rememberItem?.(result.candidate);
            shareImage=null;hideItemTooltip();renderCharacter({preserveEditor:true});
            const current=result.candidate,range=host.querySelector('[data-card-tier]');
            host.querySelector('[data-selected-item-title]').innerHTML=characterItemTitleMarkup(current);
            host.querySelector('[data-selected-item-stats]').innerHTML=characterItemStatBodyMarkup(current);
            const amp=host.querySelector('[data-card-amplified]');
            amp.parentElement.hidden=current.tier!==11;amp.checked=current.amplified===true;
            range.value=current.tier??0;host.querySelector('[data-card-tier-value]').textContent=`+${current.tier??0}`;

        };
        host.querySelector('[data-card-amplified]').onchange=event=>{if(!publishing)updateTierView(character.setTierPreview(card.id,{tier:11,amplified:event.target.checked}));};
        host.querySelector('[data-card-tier]').oninput=event=>{if(!publishing)updateTierView(character.setTierPreview(card.id,{tier:Number(event.target.value),fraction:0}));};
        const observedButton=host.querySelector('[data-card-observed-basis]');if(observedButton)observedButton.onclick=()=>{if(!publishing)updateTierView(character.setObservedBasis(card.id));};
        renderItemMatches(card);host.querySelector('[data-item-match-query]').oninput=event=>renderItemMatches(card,event.target.value);
        const unequip=host.querySelector('[data-card-unequip]');if(unequip)unequip.onclick=()=>unequipItem(card.id);
        const equip=host.querySelector('[data-card-equip]');if(equip)equip.onclick=()=>assign(card.id,host.querySelector('[data-card-equip-slot]').value,host);
        host.querySelector('form').onsubmit=event=>{event.preventDefault();if(publishing)return;try{
            const f=event.target;
            const raw=f.elements.rawStatBlock.value,rawChanged=raw!==(card.rawStatBlock||statText(card.observedStats)),parsed=rawChanged?parseItemStatBlock(raw):null;
            if(parsed?.warnings.some(message=>message.startsWith('Item stat text')))throw Error(parsed.warnings.join(' '));
            const latest=character.snapshot().candidates.find(item=>item.id===card.id);if(!latest)throw Error('This item was removed while its editor was open.');
            const editedStats=parseEditedStats(f.elements.stats.value),observedStats={...latest.observedStats};
            for(const key of new Set([...Object.keys(card.observedStats),...Object.keys(editedStats)]))if(!Object.is(card.observedStats[key],editedStats[key])){if(Object.hasOwn(editedStats,key))observedStats[key]=editedStats[key];else delete observedStats[key];}
            if(parsed){const before=parseItemStatBlock(card.rawStatBlock||statText(card.observedStats)),toStats=result=>characterObservationInput({fields:[...result.fields,...result.conflicts.map(key=>({key,value:null}))]}).stats,oldValues=toStats(before),newValues=toStats(parsed);
                for(const key of new Set([...Object.keys(oldValues),...Object.keys(newValues)]))if(!Object.is(oldValues[key],newValues[key]))observedStats[key]=Object.hasOwn(newValues,key)?newValues[key]:null;
            }
            const patch={name:f.elements.name.value,slots:f.elements.slots.value.split(',').map(value=>value.trim()).filter(Boolean),level:f.elements.level.value===''?null:Number(f.elements.level.value),observedStatsComplete:f.elements.complete.value==='complete',wikiTitle:f.elements.wikiTitle.value,wikiMatch:f.elements.wikiMatch.value,baseStats:parseEditedStats(f.elements.baseStats.value),baseStatsComplete:f.elements.baseComplete.value==='complete'};
            for(const key of Object.keys(patch))if(JSON.stringify(patch[key])===JSON.stringify(card[key]))delete patch[key];
            if(rawChanged)patch.rawStatBlock=raw;
            if(JSON.stringify(observedStats)!==JSON.stringify(latest.observedStats))patch.observedStats=observedStats;
            const result=character.updateCandidate(card.id,patch);
            if(!result.ok)throw Error(result.error);if(walkthrough.snapshot().active)walkthrough.rememberItem?.(result.candidate);shareImage=null;renderCharacter();if(parsed?.warnings.length)warning(parsed.warnings.join(' '));
        }catch(error){warning(error.message);}};
        host.querySelector('[data-duplicate-card]').onclick=()=>{if(publishing)return;const result=character.duplicateCandidate(card.id);if(!result.ok)return warning(result.error);if(walkthrough.snapshot().active){walkthrough.rememberItem?.(result.candidate);character.autoAssign(result.candidate.id);}selectedCard=result.candidate.id;shareImage=null;renderCharacter();};
        host.querySelector('[data-remove-card]').onclick=()=>{if(publishing)return;walkthrough.removeItem?.(card);character.removeCandidate(card.id);selectedCard='';shareImage=null;renderCharacter();};
    }
    function renderStatProposal(){$('[data-stat-proposal]',characterRoot).replaceChildren();}
    function readerMatches(observation,candidate=selected()){
        const resolver=contributionResolver();
        return contributionReaderMatches(observation,{capture:captureState,candidate,candidates:queue.snapshot().map(value=>value.id===candidate?.id?candidate:value),linkedIds:itemDiscoveryRequests().map(request=>request.candidateId),startedAt:contributionEnteredAt,resolveName:name=>resolver.resolve('item',name).canonicalTitle||name,isKnownName:name=>resolver.resolve('item',name).membership==='present'});
    }
    function renderReaderCandidate(){
        const active=document.activeElement,field=active?.closest?.('[data-field-key]')?.dataset.fieldKey,name=active?.name;
        const selection=typeof active?.selectionStart==='number'?{start:active.selectionStart,end:active.selectionEnd}:null;
        renderCandidate({onlyChanged:true});
        const target=field?$(`[data-field-key="${CSS.escape(field)}"] [data-field-value]`):name?$(`[name="${CSS.escape(name)}"]`):null;
        if(target&&root.contains(active)===false){target.focus({preventScroll:true});if(selection&&target.setSelectionRange)try{target.setSelectionRange(selection.start,selection.end);}catch{/* Numeric/select inputs have no text selection. */}}
    }
    async function stageReaderEvidence(observation,candidate){
        const descriptor=observation.input?.captureEvidence;
        if(busy||publishing||contributionEvidencePending||!descriptor||!capture?.itemEvidence||!readerMatches(observation,candidate))return;
        const id=candidate.id,epoch=contributionEvidenceEpoch,review=reviewEpoch,current=()=>!disposed&&!busy&&!publishing&&epoch===contributionEvidenceEpoch&&review===reviewEpoch&&contributionVisible&&!contributionReaderSuppressed&&selectedId===id&&readerMatches(observation);
        contributionEvidencePending=true;
        try{
            const evidence=await capture.itemEvidence(descriptor);if(!current())return;
            const latest=selected();
            if(evidence?.iconDataUrl&&!latest.fields.iconId?.edited&&!latest.fields.iconId?.confirmed&&!latest.fields.iconId?.value){
                contributionIconCrop={candidateId:id,dataUrl:evidence.iconDataUrl};
                void contributionIcons?.readDataUrl(evidence.iconDataUrl);
            }
            if(!latest.attachment&&!dismissedCaptureImages.has(id)&&wiki?.prepareAttachment){
                const result=await wiki.prepareAttachment({candidateId:id,kind:'item',source:'capture',captureEvidence:descriptor});
                if(result?.cancelled)return;
                const destination=selected();
                if(!current()||destination?.attachment||dismissedCaptureImages.has(id)){
                    if(result?.attachmentId)await wiki.discardAttachment?.({attachmentId:result.attachmentId});return;
                }
                queue.update(id,{attachment:{...result,caption:'',license:'own-screenshot'},planId:null});invalidatePlan();renderReaderCandidate();
            }
        }catch{/* Missing/stale crops keep the ordinary Select/Paste options available. */}
        finally{contributionEvidencePending=false;}
    }
    async function publishFreshItem(observation){
        const candidate=selected();
        if(!enabled('contributions')||!ignoresReady||!automaticContributions||busy||publishing||!contributionVisible||contributionReaderSuppressed||
            manuallyEditedContributions.has(candidate?.id)||candidate?.kind!=='item'||candidate.intent!=='create'||candidate.membership!=='missing'||
            candidate.planId||!['needs-review',''].includes(candidate.status||'')||!observation.input?.captureEvidence||!readerMatches(observation,candidate))return;
        const epoch=contributionEvidenceEpoch,review=reviewEpoch,id=candidate.id;
        await automaticContributions.attempt({candidate,observation,isCurrent:planId=>{
            const latest=selected();return !disposed&&enabled('contributions')&&ignoresReady&&contributionVisible&&!contributionReaderSuppressed&&selectedId===id&&
                !manuallyEditedContributions.has(id)&&epoch===contributionEvidenceEpoch&&review===reviewEpoch&&
                (!latest?.planId||latest.planId===planId)&&readerMatches(observation,{...latest,planId:null});
        }});
    }
    function intake(observation,{replaying=false}={}){
        if(!enabled(observation?.owner==='character'?'character':'contributions'))return;
        if(!replaying&&!optIn&&observation?.kind!=='game-log')return;
        if(disposed||!observation)return;cursor=Math.max(cursor,Number(observation.sequence)||0);
        if(replaying){
            if(observation.kind!=='game-log'||observation.owner==='character')return false;
            const candidate=queue.consume(observation,{replaying:true});
            if(candidate&&!selectedId)selectedId=candidate.id;
            return Boolean(candidate);
        }
        if(observation.owner==='character'&&observation.subject?.kind==='item')return;
        if(observation.owner==='character'&&observation.subject?.kind==='character'){
            if(walkthrough.snapshot().active){const token=manualItemRead?.epoch===walkthroughEpoch&&manualItemRead.sessionId===observation.sessionId?manualItemRead:null;if(acceptsStatsRead(observation,token)){lastStats=observation;lastStatsManualRead=observation.kind==='manual'?token:null;renderWalkthrough();}}
            else if(observation.kind==='manual'){
                const token=manualItemRead,at=Date.parse(observation.capturedAt||''),generation=token?.captureGeneration;
                if(token?.inactive&&!token.equipSlotId&&token.eligible&&token.epoch===walkthroughEpoch&&token.sessionId===observation.sessionId&&Number.isFinite(at)&&at>=token.at&&at<=Date.now()&&Number.isSafeInteger(generation)&&generation>=0&&observation.input?.captureGeneration===generation+1&&[generation,generation+1].includes(captureState.generation)&&token.captureSourceId===(captureState.source?.id||null)&&token.captureSessionId===(captureState.sessionId||'')){lastStats=observation;renderStatProposal();}
            }
        }else{
            // Screenshots enrich chat/log discoveries; they never discover a
            // new item or replay an old screenshot into a fresh queue entry.
            const imageItem=['ocr','manual','screen-read'].includes(observation.kind);
            const resolver=contributionResolver(),target=imageItem?contributionReaderTarget(observation,queue.snapshot(),{linkedIds:itemDiscoveryRequests().map(request=>request.candidateId),resolveName:name=>resolver.resolve('item',name).canonicalTitle||name,isKnownName:name=>resolver.resolve('item',name).membership==='present'}):null;
            if(imageItem&&!target)return;
            const liveItem=observation.owner==='contribution'&&observation.kind==='ocr'&&observation.subject?.kind==='item'&&observation.parser?.name==='item-examine';
            if(liveItem&&(busy||publishing)){
                // Preparing/publishing a review freezes its draft. Actual live
                // evidence can still finish an explicit discovery notice.
                try{onDiscoveryItem(observation);}catch(error){warning(error.message||'The discovery item could not be updated.');}return;
            }
            const matching=liveItem&&(contributionVisible||itemDiscoveryRequests().some(request=>request.candidateId===target?.id))&&!contributionReaderSuppressed&&readerMatches(observation);
            // The automatic editor reader fills only the selected matching item.
            // Explicit linked-item requests retain their separate evidence flow.
            if(liveItem&&!matching)return;
            const current=matching?saveCandidate():target;
            if(imageItem&&!current)return;
            const candidate=queue.consume(current?{...observation,subject:{...observation.subject,name:current.name},relations:[],input:{...observation.input,zone:''}}:observation);
            if(candidate){if(!selectedId)selectedId=candidate.id;renderQueue();if(matching){
                const known=getPack().items?.find(item=>normalizeWikiIdentity(itemExaltationBaseIdentity(item.wikiTitle||item.name))===normalizeWikiIdentity(itemExaltationBaseIdentity(current.name)));
                if(/^\d{1,7}$/.test(String(known?.iconId))&&!candidate.fields.iconId?.edited&&!candidate.fields.iconId?.confirmed&&!candidate.fields.iconId?.value)queue.update(candidate.id,{fields:{...candidate.fields,iconId:{value:Number(known.iconId),confirmed:false}}});
                invalidatePlan();renderReaderCandidate();
            }else if(!selected()||!root.contains(document.activeElement))renderCandidate({onlyChanged:true});}
            const linkedMatch=matching&&target?{candidateId:target.id,name:target.name,observedName:observation.subject.name}:null;
            const completed=()=>{if(liveItem)try{onDiscoveryItem(observation,linkedMatch);}catch(error){warning(error.message||'The discovery item could not be updated.');}};
            if(matching&&candidate)void stageReaderEvidence(observation,candidate).then(()=>publishFreshItem(observation)).finally(completed);else completed();
        }
    }
    let replayRunning=false,replaySuspended=false;
    async function replay(){
        const current=()=>!disposed&&!replaySuspended&&enabled('contributions');
        if(typeof capture?.read!=='function'||replayRunning||!current())return;
        replayRunning=true;
        const started=performance.now();
        let after=queue.replayCursor(),pages=0,records=0,changed=false,outcome='complete',error;
        try{
            onReplay('start',{status:'started'});
            for(let page=0;page<30;page++){
                const result=await capture.read({afterSequence:after,limit:200});
                if(!current()){outcome='cancelled';break;}
                if(Number.isSafeInteger(result.lastSequence)&&result.lastSequence<after){
                    // A restored profile can reference an older journal.
                    if(!queue.checkpointReplay(0)){outcome='deferred';break;}
                    after=0;
                    continue;
                }
                cursor=Math.max(cursor,after);
                pages++;
                let last=after,sliceStarted=performance.now();
                for(const record of result.records||[]){
                    if(!Number.isSafeInteger(record.sequence)||record.sequence<=last)continue;
                    changed=intake(record,{replaying:true})||changed;
                    records++;last=record.sequence;
                    if(performance.now()-sliceStarted>=16){
                        await new Promise(resolve=>setTimeout(resolve,0));
                        if(!current()){outcome='cancelled';break;}
                        sliceStarted=performance.now();
                    }
                }
                if(outcome==='cancelled')break;
                if(last===after)break;
                if(!queue.checkpointReplay(last)){outcome='deferred';break;}
                after=last;
                if(after>=result.lastSequence)break;
                if(page===29)outcome='partial';
            }
        }catch(caught){error=caught;if(current())warning('Saved discoveries could not finish loading. Reopen Eye of Zomm to try again.');}
        finally{
            replayRunning=false;
            onReplay(error?'failed':'finished',{durationMs:performance.now()-started,records,pages,status:error?'failed':outcome},error);
            if(current()&&changed&&discoveryListActive()){
                renderQueue();
                if(!root.contains(document.activeElement))renderCandidate({onlyChanged:true});
            }
        }
    }
    async function drainForClose(){
        replaySuspended=true;
        await repositoryClient?.drainForClose();
        const state=contributionStorage?.status?.(CONTRIBUTION_QUEUE_KEY);
        if(state?.pending||state?.failed){
            const saved=await contributionStorage.flush();
            if(saved?.ok!==true)throw Error('Contribution drafts are still waiting to save.');
        }
    }
    function resumeAfterCloseDrain(){
        replaySuspended=false;
        repositoryClient?.resumeAfterCloseDrain();
        void replay();
    }
    async function preview(){
        await repositoryClient?.flush();
        const snapshot=character.snapshot(),sheet=buildCharacterWikiSheet(snapshot);
        shareImage=await renderCharacterShare(snapshot,{document,appearance:getAppearance(),resolveIcon:id=>getPack().icons?.[id]});shareSheet=sheet;uploadId=null;
        dialog.querySelector('[data-share-inspect]').innerHTML=characterInspectMarkup(sheet,{icons:getPack().icons,items:getPack().items});
        dialog.querySelector('[data-share-image]').src=shareImage.dataUrl;dialog.querySelector('[data-share-caption]').value='';
        shareComplete=false;uploadButton.disabled=false;uploadButton.textContent='Share on my User page';
        shareStatus('Review your equipment, Exaltations, totals and achievements. Raw OCR text and loose inventory stay private.');dialog.showModal();await screenshotPicker.open(sheet.metadata);
    }
    async function uploadSnapshot(){
        await repositoryClient?.flush();
        // Clicking Share authorizes this reviewed sheet; PNG export stays local.
        if(!shareImage||!shareSheet)throw Error('Create a fresh character inspect preview first.');
        await refreshAccount();if(!account?.authenticated)throw Error('Log in to the wiki in Contribute to Wiki first. Your character preview remains local.');
        if(!wiki.shareCharacter)throw Error('Restart Eye of Zomm to load interactive character sharing.');
        const photo=await screenshotPicker.forShare(account);if(!photo.ready){shareStatus('Review the image filename and public-image notice above, then click Share again to confirm.');return;}
        shareStatus('Checking wiki support and updating this character on your User page.');setPublishing(true);
        try{
            const result=await wiki.shareCharacter({sheet:shareSheet,caption:dialog.querySelector('[data-share-caption]').value,confirmed:true,shareId:uploadId,screenshotReviewId:photo.reviewId});uploadId=result.shareId||uploadId;
            const complete=result.status==='applied';
            shareStatus(complete?(result.reused?'This character sheet is already up to date.':'Your interactive character sheet is shared on your wiki User page.'):'The wiki has not confirmed the character update'+(result.error?.message?': '+result.error.message:'.')+' Retry checks the existing sheet before editing again.',!complete);
            const host=dialog.querySelector('[data-share-status]'),link=document.createElement('a');link.textContent='Open my User page';link.href='https://eqlwiki.com/'+encodeURIComponent('User:'+account.user.name);link.target='_blank';link.rel='noopener';host.append(document.createTextNode(' · '),link);
            shareComplete=complete;uploadButton.textContent=complete?'Character shared':'Retry character update';uploadButton.disabled=complete;
            if(complete)await finishWalkthrough(walkthrough.snapshot(),walkthroughEpoch);
        }finally{setPublishing(false);}
    }
    function chooseGaps(keys){
        if(publishing)return;
        saveCandidate();enabledGaps=keys;
        try{preferenceStorage?.setItem(filterKey,JSON.stringify(enabledGaps));}catch{}
        const visible=queueRows();if(!visible.some(candidate=>candidate.id===selectedId))selectedId=visible[0]?.id||'';
        matches=null;invalidatePlan();renderQueue();renderCandidate();
    }
    function pageFilterKeys(scope){
        return CONTRIBUTION_FILTERS.map(filter=>filter.key).filter(key=>scope==='all'||key.startsWith('new-')===(scope==='new'));
    }
    const shortcuts=document.createElement('div');
    shortcuts.className='capture-actions';shortcuts.setAttribute('role','group');shortcuts.setAttribute('aria-label','Filter by page action');
    shortcuts.innerHTML='<button type="button" class="text-button" data-pages="all">All</button><button type="button" class="text-button" data-pages="new">New pages</button><button type="button" class="text-button" data-pages="updates">Updates</button>';
    const search=document.createElement('input');
    search.type='search';search.className='search-input';search.dataset.queueSearch='';search.maxLength=160;
    search.placeholder='Search by name or zone';search.setAttribute('aria-label','Search the discovery queue');
    const fieldset=$('[data-contribution-filters]').closest('fieldset');
    const advanced=document.createElement('details');advanced.innerHTML='<summary>More filters</summary>';
    fieldset.before(search,shortcuts,advanced);advanced.append(fieldset);
    listen(search,'input',()=>{queueSearch=search.value;renderQueue();});
    listen(search,'keydown',event=>{
        if(event.key!=='Enter'||event.isComposing)return;
        event.preventDefault();
        const first=queueRows()[0];if(first)selectContribution(first.id);
    });
    listen(shortcuts,'click',event=>{
        const scope=event.target.closest('[data-pages]')?.dataset.pages;
        if(scope)chooseGaps(pageFilterKeys(scope));
    });
    listen($('[data-contribution-filters]'),'change',event=>{
        const input=event.target.closest('[data-gap-filter]');if(!input)return;
        chooseGaps(input.checked?[...new Set([...enabledGaps,input.dataset.gapFilter])]:enabledGaps.filter(key=>key!==input.dataset.gapFilter));
    });
    listen(root,'click',event=>{
        const check=event.target.closest('[data-review-gap]');
        if(check){
            if(!publishing&&!busy)void reviewObservation(check.dataset.reviewGap,check.dataset.reviewInstance).catch(error=>warning(error.message));
            return;
        }
        const dismiss=event.target.closest('[data-dismiss-discovery]'),forever=event.target.closest('[data-ignore-forever]');
        if(dismiss||forever){
            event.preventDefault();event.stopPropagation();
            if(forever)void act(()=>ignoreForever(forever.dataset.ignoreForever));
            else dismissDiscovery(dismiss.dataset.dismissDiscovery);
            return;
        }
        const row=event.target.closest('[data-contribution-row-id]');
        if(!row||publishing||event.target.closest('a,.contribution-row-controls'))return;
        matches=null;selectContribution(row.dataset.contributionRowId);
    });
    listen($('[data-process-contribution-queue]'),'click',()=>{
        if(publishing||busy)return;
        void act(async()=>{
            cancelAutomaticContribution();saveCandidate();
            const result=queue.process(),previous=selectedId,host=$('[data-contribution-process-result]');
            queuePresentations.clear();
            const rows=queueRows(),retained=queue.snapshot().some(candidate=>candidate.id===selectedId);
            if(!retained||!rows.some(candidate=>candidate.id===selectedId)&&!leasedReviewCandidate())selectedId=rows[0]?.id||'';
            host.hidden=false;host.textContent=result.persisted===false?'The queue could not be saved. Keep Eye of Zomm open and try again.':result.changed?'Queue processed. Unfinished drafts and saved submissions were kept. No wiki edits were published.':'Queue checked. Unfinished drafts are kept for review. No wiki edits were published.';
            renderQueue();
            if(previous!==selectedId){invalidatePlan();renderCandidate();}else renderReviewState();
            if(result.persisted)void replay();
        }).finally(()=>{if(!disposed)renderContributionStorage();});
    });
    listen($('[data-clear-completed-contributions]'),'click',()=>{
        if(publishing||busy)return;
        const count=queue.storageStatus({includeBytes:false}).completedHistory;if(!count)return;
        const copies=count===1?'1 completed draft copy':`${count} completed draft copies`;
        if(!document.defaultView.confirm(`Remove ${copies} from this device? Unfinished work and wiki pages are kept.`))return;
        void act(async()=>{
            cancelAutomaticContribution();saveCandidate();
            const result=queue.clearCompletedHistory(),host=$('[data-contribution-process-result]');
            host.hidden=false;host.textContent=result.persisted===false?'Completed local drafts could not be removed. Keep Eye of Zomm open and try again.':`Cleared ${result.removed} completed local ${result.removed===1?'draft copy':'draft copies'}. Unfinished work and wiki pages were kept.`;
            renderQueue();renderReviewState();
        }).finally(()=>{if(!disposed)renderContributionStorage();});
    });
    listen($('[data-add-contribution]'),'submit',event=>{event.preventDefault();if(publishing)return;const data=new FormData(event.target);if(addManualContribution({kind:data.get('kind'),name:data.get('name')}))event.target.reset();});
    listen($('[data-wiki-login]'),'click',()=>void act(async()=>{if(!account){await refreshAccount();if(account?.authenticated)return;}if(account?.authenticated)await wiki.logout();else await wiki.login();await refreshAccount();}));listen($('[data-wiki-refresh]'),'click',()=>void act(refreshAccount));
    listen($('[data-capture-opt-in]',settingsRoot),'change',event=>{const enabled=event.target.checked,epoch=++masterEpoch;masterPending=enabled;optIn=enabled;contributionReaderEpoch++;contributionReaderSuppressed=!enabled;cancelAutomaticContribution();walkthroughEpoch++;sourceListEpoch++;manualItemRead=null;closeArea();if(!capture?.setReadingEnabled){masterPending=null;optIn=false;warning('Screen reading requires the updated desktop app.');renderCapture();return;}void capture.setReadingEnabled(enabled).then(next=>{if(disposed||epoch!==masterEpoch)return;masterPending=null;captureState=next;contributionReaderSuppressed=!enabled;renderCapture();refreshContributionReader({permissionChanged:true});renderDiscoveryCapture();}).catch(error=>{if(disposed||epoch!==masterEpoch)return;masterPending=null;warning(error.message);void capture.status().then(next=>{if(!disposed&&epoch===masterEpoch){captureState=next;renderCapture();}});});});
    listen($('[data-capture-sources]',settingsRoot),'click',refreshSources);listen($('[data-capture-start]',settingsRoot),'click',()=>void act(()=>{contributionReaderSuppressed=false;contributionEnteredAt=Date.now();discoveryMessage='';return start('contribution');}));listen($('[data-capture-stop]',settingsRoot),'click',()=>{contributionReaderSuppressed=true;void stopCapture().catch(error=>warning(error.message));});listen($('[data-capture-pause]',settingsRoot),'click',()=>void act(async()=>{const resuming=captureState.phase==='paused';contributionReaderSuppressed=!resuming;if(!resuming)cancelAutomaticContribution();captureState=await (resuming?capture.resume():capture.pause());if(resuming){contributionEnteredAt=Date.now();discoveryMessage='';}renderCapture();renderDiscoveryCapture();}));listen($('[data-capture-import]',settingsRoot),'click',()=>void act(()=>importScreenshot('contribution')));
    listen(root,'paste',event=>{if(event.defaultPrevented||event.target.closest('.wiki-icon-finder')||!event.clipboardData?.types?.includes('Files')||!selected()||publishing)return;event.preventDefault();$('[data-contribution-paste]')?.click();});
    listen($('[data-capture-calibrate]',settingsRoot),'click',()=>void openArea());
    // A close event is queued by Chromium. It can belong to the previous modal
    // after the user has already opened a new preview or a new modal.
    listen(areaDialog,'close',()=>{if(!areaDialog.open&&!areaOpening)closeArea();});
    listen(areaDialog,'cancel',event=>{event.preventDefault();if(!areaSaving)closeArea();});
    listen(areaDialog.querySelector('[data-area-cancel]'),'click',closeArea);
    listen(areaDialog.querySelector('[data-area-form]'),'submit',event=>{event.preventDefault();void saveArea();});
    listen(areaDialog.querySelector('[data-area-full]'),'click',()=>void saveArea(true));
    for(const input of areaDialog.querySelectorAll('[data-area-percent]'))listen(input,'input',()=>{try{areaDraft=areaFromInputs();paintArea(false);areaDialog.querySelector('[data-area-status]').textContent='';}catch(error){areaDialog.querySelector('[data-area-status]').textContent=error.message;}});
    const stage=areaDialog.querySelector('[data-area-stage]');
    listen(stage,'pointerdown',event=>{if(event.button!==0||!areaPreview||areaSaving)return;event.preventDefault();areaDrag={id:event.pointerId,start:areaPoint(event)};stage.setPointerCapture(event.pointerId);dragArea(event);});
    listen(stage,'pointermove',dragArea);
    listen(stage,'pointerup',event=>{if(!areaDrag||event.pointerId!==areaDrag.id)return;dragArea(event);areaDrag=null;stage.releasePointerCapture(event.pointerId);if(!normalizeOcrArea(areaDraft))areaDialog.querySelector('[data-area-status]').textContent='Drag a non-empty rectangle or enter percentages.';});
    listen(stage,'pointercancel',()=>{areaDrag=null;});
    listen($('[data-character-select]',characterRoot),'change',event=>{const id=event.target.value;if(publishing||busy){renderCharacterSelect();return;}void act(()=>selectCharacter(id)).finally(renderCharacterSelect);});
    listen($('.character-bags',characterRoot),'dragover',event=>{if(dragId&&Object.values(character.snapshot().equipment).includes(dragId)){event.preventDefault();event.dataTransfer.dropEffect='move';}else if(event.dataTransfer)event.dataTransfer.dropEffect='none';});
    listen($('.character-bags',characterRoot),'drop',event=>{event.preventDefault();const id=dragId;dragId='';paintDragTargets('');if(id)unequipItem(id);});
    listen($('[data-character-add]',characterRoot),'click',()=>{if(publishing)return;const host=$('[data-character-catalog]',characterRoot),query=$('[data-character-catalog-query]',host);$('[data-character-workbench]',characterRoot).open=true;host.closest('details').open=true;query.focus({preventScroll:true});query.select();query.scrollIntoView({block:'center'});});
    listen(characterRoot,'submit',event=>{
        if(event.target.matches('[data-character-metadata]')){event.preventDefault();void act(async()=>{
            const selection=validateCharacterClasses(event.target);
            if(!selection.ok)throw Error(selection.error);
            const data=new FormData(event.target),patch={name:data.get('name'),server:data.get('server'),race:data.get('race'),level:Number(data.get('level')),aaCount:Number(data.get('aaCount')),classes:selection.codes};
            if(!patch.name?.trim()||!patch.server?.trim()||!patch.classes.length||!Number.isInteger(patch.level)||patch.level<1||patch.level>125||!Number.isInteger(patch.aaCount)||patch.aaCount<0||patch.aaCount>1000000)throw Error('Enter character name, server, classes, level and AA count.');
            const registered=await profiles.register(patch);if(!registered.ok)throw Error(registered.error);
            character.setMetadata(patch);if(!walkthrough.snapshot().active){walkthrough.begin();walkthroughEpoch++;}
            profileSeeded=true;shareImage=null;inventoryMessage='';walkthrough.advance();walkthroughMessage='Keep your gear equipped and export inventory and achievements, then import both files.';renderCharacter();
        });}else if(event.target.matches('[data-walkthrough-stats]')){event.preventDefault();void act(async()=>{
            const stats=parseEditedStats(event.target.querySelector('[data-walkthrough-stats-values]').value);
            if(!Object.values(stats).some(Number.isFinite))throw Error('Read or enter the displayed character statistics before continuing.');
            character.setStatSnapshot('current',{stats,confirmed:true,evidence:lastStats,at:Date.now()});walkthrough.acceptStats();walkthrough.advance();lastStats=null;baseProposalId='';shareImage=null;
            if(captureState.owner==='character')await stopCapture('character');await repositoryClient?.flush();walkthroughMessage='Recorded game stats saved. Item stats are not added to these totals.';renderCharacter();
        });}
    });
    listen(characterRoot,'mouseover',event=>{const button=event.target.closest('[data-edit-card]');if(button&&!button.contains(event.relatedTarget))scheduleItemTooltip(button);});
    listen(characterRoot,'mouseout',event=>{const button=event.target.closest('[data-edit-card]');if(button&&!button.contains(event.relatedTarget))deferHideItemTooltip();});
    listen(characterRoot,'focusin',event=>{const button=event.target.closest('[data-edit-card]');if(button)showItemTooltip(button);});
    listen(characterRoot,'focusout',deferHideItemTooltip);listen(document,'scroll',event=>{if(!itemTooltip.contains(event.target))hideItemTooltip();},true);listen(document,'keydown',event=>{if(event.key==='Escape')hideItemTooltip();});
    listen(characterRoot,'input',event=>{if(event.target.matches('[data-walkthrough-stats-values]'))walkthrough.editStats(event.target.value);});
    listen(characterRoot,'focusout',()=>queueMicrotask(()=>{if(disposed||!characterRefreshPending&&!walkthroughSlotsPending)return;const protectedFocus=['[data-character-editor]','[data-character-slots]','[data-character-stats]','[data-walkthrough-slot-choices]'].some(selector=>$(selector,characterRoot)?.contains(document.activeElement));if(!protectedFocus)renderCharacter();}));
    listen(characterRoot,'change',event=>{
        if(event.target.closest('[data-character-class-picker]'))updateCharacterClassPicker(event.target.closest('[data-character-class-picker]'));
        if(event.target.matches('[data-walkthrough-source-select]'))walkthrough.source(event.target.value);
    });
    listen(characterRoot,'click',event=>{const button=event.target.closest('button');if(!button||publishing)return;
        if(button.matches('[data-load-character-item]')&&repositoryClient)void act(async()=>{const itemId=button.dataset.loadCharacterItem;if(await repositoryClient.selectItem(itemId)){selectedCard=itemId;catalogPackItems=null;renderCharacter();}});
        else if(button.matches('[data-character-stop]')){walkthroughEpoch++;sourceListEpoch++;stopInventoryWatch({cancel:false});if(repositoryClient?.status.loading){const epoch=walkthroughEpoch;walkthroughMessage='Canceling inventory import…';renderWalkthrough(true);void repositoryClient.cancelImport().then(async()=>{if(disposed||epoch!==walkthroughEpoch)return;walkthrough.cancel();await repositoryClient.flush();inventoryMessage='';walkthroughMessage='Walkthrough canceled. Your imported items remain saved.';renderWalkthrough(true);}).catch(error=>warning(error.message));return;}walkthrough.cancel();walkthroughMessage='Walkthrough canceled. Your imported items remain saved.';if(captureState.owner==='character')void stopCapture('character').catch(error=>warning(error.message));renderWalkthrough(true);}
        else if(button.matches('[data-walkthrough-back]')){walkthroughEpoch++;stopInventoryWatch();walkthrough.back();lastStats=null;baseProposalId='';inventoryMessage='';walkthroughMessage='';renderWalkthrough(true);}
        else if(button.matches('[data-walkthrough-new],[data-character-reimport]'))void act(async()=>{walkthroughEpoch++;stopInventoryWatch();if(captureState.owner==='character')await stopCapture('character');walkthrough.begin();walkthrough.advance();inventoryMessage='';lastStats=null;baseProposalId='';renderCharacter();});
        else if(button.matches('[data-inventory-read]'))void act(()=>readInventoryFile());
        else if(button.matches('[data-walkthrough-refresh-source]'))refreshSources();
        else if(button.matches('[data-walkthrough-read-stats]'))void act(()=>startStatsReading($('[data-walkthrough-source-select]',characterRoot)?.value));
        else if(button.matches('[data-walkthrough-calibrate]'))void openArea();
        else if(button.matches('[data-character-import]'))void act(()=>importScreenshot('character'));
        else if(button.matches('[data-character-preview]'))void act(preview);
        else if(button.matches('[data-inventory-contribute]'))void act(()=>contributeInventoryItem(Number(button.dataset.inventoryContribute)));
        else if(button.matches('[data-character-clear]'))void act(async()=>{
            if(!globalThis.confirm('Clear all inventory and equipment for this character? Other characters and contribution drafts will stay saved.'))return;
            walkthroughEpoch++;stopInventoryWatch();if(captureState.owner==='character')await stopCapture('character');character.clearInventory();walkthrough.cancel();await repositoryClient?.flush();selectedCard='';lastStats=null;lastStatsManualRead=null;baseProposalId='';gapCacheKey='';inventoryMessage='';shareImage=null;hideItemTooltip();renderCharacter();notify('This character’s inventory was cleared.',{tone:'success'});
        });
        else if(button.matches('[data-inventory-remove]')){const card=character.snapshot().candidates.find(c=>c.id===button.dataset.inventoryRemove);if(card){walkthrough.removeItem?.(card);character.removeCandidate(card.id);if(selectedCard===card.id)selectedCard='';shareImage=null;renderCharacter();}}
        else if(button.matches('[data-inventory-copy]')){const result=character.duplicateCandidate(button.dataset.inventoryCopy);if(result.ok){if(walkthrough.snapshot().active){walkthrough.rememberItem?.(result.candidate);character.autoAssign(result.candidate.id);}shareImage=null;renderCharacter();}else warning(result.error);}
    });
    listen(dialog.querySelector('[data-share-close]'),'click',()=>{if(!publishing)dialog.close();});listen(dialog,'cancel',event=>{if(publishing)event.preventDefault();});listen(dialog.querySelector('[data-share-copy]'),'click',()=>void act(async()=>{if(!shareImage)throw Error('Preview a character image first.');const flow=walkthrough.snapshot(),epoch=walkthroughEpoch;await share.copyPng(shareImage.dataUrl);await finishWalkthrough(flow,epoch);shareStatus('Character PNG copied to your clipboard.');}));listen(dialog.querySelector('[data-share-save]'),'click',()=>void act(async()=>{if(!shareImage)throw Error('Preview a character image first.');const flow=walkthrough.snapshot(),epoch=walkthroughEpoch,result=await share.savePng(shareImage.dataUrl);if(result.ok)await finishWalkthrough(flow,epoch);shareStatus(result.ok?'Character PNG saved.':'Save canceled. Capture remains active.');}));listen(dialog.querySelector('[data-share-upload]'),'click',()=>void act(uploadSnapshot));
    if(wiki?.onAutomaticSourceResult){
        const receipt=document.createElement('div');receipt.className='contribution-latest-result';receipt.hidden=true;receipt.setAttribute('aria-live','polite');discoveryPicker.after(receipt);
        listen(receipt,'click',event=>{
            if(receipt.hidden||busy||publishing||!event.target.closest('[data-review-unclassified-source]'))return;
            const {automaticReviewKey,reviewDraftId}=receipt.dataset;
            if(!reviewDraftId)return;
            saveCandidate();
            const draft=unclassifiedReviewDraft(automaticReviewKey,null,reviewDraftId);
            if(!draft){renderQueue();return;}
            addManualContribution({kind:draft.kind,name:draft.name,zone:draft.zone,instance:draft.instance},draft.id);
        });
        unsubscribers.push(wiki.onAutomaticSourceResult(result=>{
            if(!disposed&&result?.status==='quiet'){
                if(queue.recordAutomaticSourceDecision(result)){renderQueue();if(!busy&&!publishing&&selectedId&&!queueRows().some(candidate=>candidate.id===selectedId)){selectedId=queueRows()[0]?.id||'';renderCandidate();}}
                return;
            }
            if(disposed||!['submitted','deferred','needs-attention'].includes(result?.status))return;
            const hasAttempt=result.status==='submitted'||result.plan?.pages?.some(page=>['applied','unknown','failed'].includes(page.status));
            if(hasAttempt)contributionHistory.markChanged();
            const source={...result,itemTitle:result.itemTitle||result.item,npcTitle:result.npcTitle||result.npc,zoneTitle:result.zoneTitle||result.zone};
            if([source.itemTitle,source.npcTitle,source.zoneTitle].some(value=>typeof value!=='string'||!value.trim()||value.length>240))return;
            const key=automaticSourceReceiptKey(source,{resolver:contributionResolver()});
            if(result.status==='submitted')queue.recordAutomaticSourceReceipt(source);
            else if(key)for(const candidate of queue.snapshot()){
                // Reopen only a previously finished source-only task. Other
                // review work, manual fields and pending plans remain intact.
                if(candidate.status!=='submitted'||manuallyEditedContributions.has(candidate.id))continue;
                const keys=automaticSourceDraftKeys({...candidate,status:'needs-review',planId:null},{resolver:contributionResolver()});
                if(keys?.includes(key)&&!queue.sourceReceiptKeys().includes(key))queue.update(candidate.id,{status:'needs-review',planId:null});
            }
            const link=title=>`<a href="https://eqlwiki.com/${encodeURIComponent(title)}" target="_blank" rel="noopener noreferrer">${escape(title)}</a>`;
            const label=result.status==='submitted'?'Drop source recorded':'Drop source needs review';
            const summary=`<strong>${label}</strong> · ${link(source.itemTitle)} → ${link(source.npcTitle)}`;
            const visibleReview=!hasAttempt&&key&&visibleQueueCandidates().some(candidate=>automaticSourceDraftKeys(candidate,{resolver:contributionResolver()})?.includes(key));
            const unclassifiedKey=!hasAttempt&&!visibleReview&&automaticUnclassifiedReviewKey(source,{resolver:contributionResolver()});
            delete receipt.dataset.reviewDraftId;
            receipt.toggleAttribute('data-unclassified-review',Boolean(unclassifiedKey));
            if(!hasAttempt&&!visibleReview&&!unclassifiedKey){receipt.hidden=true;receipt.innerHTML='';delete receipt.dataset.automaticReviewKey;renderQueue();return;}
            if(!hasAttempt)receipt.dataset.automaticReviewKey=unclassifiedKey||key;else delete receipt.dataset.automaticReviewKey;
            receipt.hidden=result.status==='submitted';receipt.classList.toggle('capture-warning',result.status!=='submitted');
            receipt.innerHTML=`<div><p>${summary}</p>${result.reason?`<p class="settings-helper">${escape(String(result.reason).slice(0,600))}</p>`:''}</div>${hasAttempt?'<button type="button" class="text-button" data-open-contribution-history>View history</button>':unclassifiedKey?'<button type="button" class="text-button" data-review-unclassified-source>Review drop source</button>':'<span class="settings-helper">Review this item in Discoveries.</span>'}`;renderQueue();
            if(!busy&&!publishing&&selectedId&&!queueRows().some(candidate=>candidate.id===selectedId)){selectedId=queueRows()[0]?.id||'';renderCandidate();}
            if(result.status==='submitted'||!receipt.hidden)notify(`${label}: ${source.itemTitle} → ${source.npcTitle} (${source.zoneTitle}).`,{tone:result.status==='submitted'?'success':'warning'});
        })||(()=>{}));
    }
    if(wiki?.prepareCapturedItem&&wiki?.submitCapturedItem&&wiki?.cancelCapturedItem)automaticContributions=createAutomaticItemContribution({
        prepare:input=>wiki.prepareCapturedItem(input),submit:input=>wiki.submitCapturedItem(input),cancel:input=>wiki.cancelCapturedItem(input),
        onBusy(value){busy=value;renderCharacterSelect();if(value){discoveryMessage='Checking the live wiki before publishing this new item…';renderDiscoveryCapture();}},
        onPlan(candidate,prepared){plan=prepared;queue.update(candidate.id,{planId:prepared.id});discoveryMessage='Publishing the new item after its live duplicate check…';renderDiscoveryCapture();},
        onResult(candidate,result){
            contributionHistory.markChanged();
            if(!result)return;queue.update(candidate.id,{planId:result.id,status:result.status||'needs-attention'});renderQueue();
            if(selectedId===candidate.id){if(result.status==='submitted'){selectedId=queueRows()[0]?.id||'';plan=null;}else plan=result;renderPlan();renderCandidate();}
            if(result.status==='submitted'){discoveryMessage='Contribution published. Thank you!';notify('Contribution published. Thank you!',{tone:'success'});}
            else{discoveryMessage='The wiki has not confirmed this item. Review the saved result before retrying.';warning(discoveryMessage);}renderDiscoveryCapture();
        },
        onDeferred(candidate,reason,prepared){
            discoveryMessage=reason+' Review this entry and use Preview wiki changes when ready.';
            if(prepared?.id){queue.update(candidate.id,{planId:prepared.id});if(selectedId===candidate.id){plan=prepared;renderPlan();}}
            renderDiscoveryCapture();
        },
        onError(_candidate,error){contributionHistory.markChanged();discoveryMessage=error.message||'Automatic item publishing could not complete. Review this entry manually.';renderDiscoveryCapture();}
    });
    if(capture){
        unsubscribers.push(capture.onStatus(next=>{
            captureStatusRevision++;
            const owned=discoveryCapture;
            if(owned){
                if(next.owner==='contribution'&&next.sessionId===owned.sessionId&&next.source?.id===owned.sourceId)
                    discoveryCapture={sessionId:owned.sessionId,sourceId:owned.sourceId,generation:next.generation};
            }
            captureState=next;renderCapture();
            if(contributionVisible&&!discoveryStarting&&masterPending!==true&&next.readingEnabled===true&&(next.owner==='character'||['paused','disabled','stopped','error'].includes(next.phase))){
                cancelAutomaticContribution();
                contributionReaderSuppressed=true;
                discoveryMessage=next.owner==='character'?'Character reading is active. Finish or stop it, then choose Start item reading.':next.error||'Screen reading is paused. Choose Start item reading to retry.';
                void stopOwnedDiscoveryCapture().catch(error=>warning(error.message));
            }
            renderDiscoveryCapture();
            if(next.owner==='contribution'&&next.phase==='running'){
                // Resize, calibration and resume advance the generation without
                // replacing the reader session. Refresh every pending proof so
                // old frames cannot complete a request and new frames still can.
                for(const request of itemDiscoveryRequests())discoveryCaptureReady(request,discoveryResult(request));
            }else if(next.owner==='character'||['disabled','stopped','error'].includes(next.phase)){
                const error=next.owner==='character'?'Character capture took over. Finish or stop it, then choose Contribute again.':next.phase==='error'?String(next.error||'Item reading failed. Choose Contribute again.'):'Item reading stopped. Choose Contribute again.';
                for(const request of itemDiscoveryRequests())discoveryCaptureReady(request,discoveryResult(request,{ok:false,error}));
            }
        }),capture.onObservation(intake));
        const revision=captureStatusRevision;void capture.status().then(async next=>{if(disposed)return;if(revision===captureStatusRevision){captureState=next;renderCapture();if(optIn)refreshContributionReader({permissionChanged:true});}await replay();}).catch(error=>{if(!disposed)warning(error.message);});
    }
    function setFeatures(value){
        const next=normalizeFeatures(value),previous=availability;availability=next;const epoch=++featureEpoch;
        if(next.screenReading!==previous.screenReading||next.contributions!==previous.contributions)itemCheck.featuresChanged();
        if(!next.character&&!next.contributions){
            ignoreMatcher=ignoreMatcherPack=contributionResolverCache=catalogPackItems=null;
            matchResults=[];queue.releaseCatalog();characterCatalog.refresh();
            augmentCatalog?.dispose();augmentCatalog=null;
        }
        root.inert=publishing||!enabled('contributions');characterRoot.inert=publishing||!enabled('character');
        if(!enabled('contributions')){ignoreLoadEpoch++;ignoreLoad=null;ignoresReady=typeof wiki?.contributionIgnores!=='function';contributionHistory.setActive(false);cancelAutomaticContribution();resetDiscoveryChecks();contributionReaderEpoch++;contributionReaderSuppressed=true;discoveryRequests.clear();liveMatchesView?.dispose();liveMatchesView=null;}
        if(!enabled('screenReading')){walkthroughEpoch++;sourceListEpoch++;contributionReaderEpoch++;contributionReaderSuppressed=true;manualItemRead=null;closeArea();}
        if(!enabled('character')){walkthroughEpoch++;sourceListEpoch++;stopInventoryWatch();if(dialog.open)dialog.close();if(augmentDialog.open)augmentDialog.close();hideItemTooltip();}
        else if(!previous.character&&repositoryClient){void (repositoryClient.ready?Promise.resolve():repositoryClient.start()).then(()=>{if(epoch!==featureEpoch||!enabled('character'))return;renderCharacter();void inventoryPager?.refresh({reset:true});}).catch(()=>{});}
        if(!previous.contributions&&enabled('contributions')){gapCacheKey='';loadContributionIgnores();void replay();}
        renderCapture();
    }
    function loadWiki(){
        if(!wiki||wikiLoaded||!enabled('character')&&!enabled('contributions'))return;
        wikiLoaded=true;
        unsubscribers.push(wiki.onStatus?.(applyAccountStatus)||(()=>{}));
    }
    if(wiki?.onContributionIgnoresChanged)unsubscribers.push(wiki.onContributionIgnoresChanged(applyIgnoreSnapshot));
    loadContributionIgnores();
    let discoveryLogSource='';
    function resetDiscoveryChecks(){
        spawnPromptEpoch++;presentationEpoch++;queuePresentations.clear();reviewLease=null;reviewWasStale=false;discoveryGate.clear();queue.cancelSpawnLocation?.();
        if(spawnArmedId)void globalThis.eyeOfZommDiscovery?.action('dismiss',{id:'spawn-'+spawnArmedId}).catch(()=>{});
        spawnArmedId='';if(discoveryUiReady){renderQueue();renderCandidate();}
    }
    function localSpawnCandidate(candidate){
        const pack=getPack();
        return candidate?.kind==='npc'&&pack.meta?.wikiEntitiesComplete===true&&pack.meta?.sample!==true&&
            contributionResolver().resolve('npc',candidate.name).membership==='missing'&&discoveryGate.state(candidate)!=='covered';
    }
    async function showSpawnPrompt(prompt){
        const epoch=++spawnPromptEpoch,candidate=queue.snapshot().find(value=>value.id===prompt.candidateId);
        queue.cancelSpawnLocation?.();if(!candidate)return;
        const signature=discoveryGate.signature(candidate);await discoveryGate.check(candidate);
        const latest=queue.snapshot().find(value=>value.id===prompt.candidateId);
        if(disposed||publishing||epoch!==spawnPromptEpoch||Date.now()>prompt.expiresAt||!latest||signature!==discoveryGate.signature(latest)||entityIgnored({kind:'npc',name:latest.name})||!(localSpawnCandidate(latest)||discoveryGate.project(latest,{request:false})?.reasons.includes('missing-page')))return;
        const armed=queue.armSpawnLocation(latest.id);if(!armed.ok)return;
        spawnArmedId=latest.id;
        const shown=await globalThis.eyeOfZommDiscovery?.show({id:'spawn-'+prompt.candidateId,candidateId:prompt.candidateId,kind:'monster',name:prompt.name,zone:prompt.zone,purpose:'spawn-location',spawnEvidenceId:prompt.spawnEvidenceId,...(typeof prompt.notable==='boolean'?{notable:prompt.notable}:{}),hint:'Stand at its spawn point and type /loc now. The next location will be saved automatically.'}).catch(()=>null);
        if(disposed||epoch!==spawnPromptEpoch||!shown||shown.error||shown.suppressed){if(spawnArmedId===latest.id){queue.cancelSpawnLocation?.();spawnArmedId='';}return;}
        notify('Stand at '+prompt.name+'’s spawn and type /loc. Recording is armed.',{feature:'contributions',duration:15000,actionLabel:'Contribute',onAction:()=>void Promise.resolve().then(()=>{if(!globalThis.eyeOfZommDiscovery?.action)throw Error('Discovery contribution controls are unavailable. Restart Eye of Zomm and try again.');return globalThis.eyeOfZommDiscovery.action('contribute',{id:'spawn-'+prompt.candidateId});}).catch(error=>warning(error.message||'The discovery request could not be opened.'))});
    }
    async function notifySavedLocation(captured){
        const candidate=queue.snapshot().find(value=>value.id===captured.candidateId);if(!candidate)return;
        const epoch=spawnPromptEpoch,signature=discoveryGate.signature(candidate);await discoveryGate.check(candidate);
        const latest=queue.snapshot().find(value=>value.id===captured.candidateId);
        if(disposed||epoch!==spawnPromptEpoch||!latest||signature!==discoveryGate.signature(latest)||entityIgnored({kind:'npc',name:latest.name})||!(localSpawnCandidate(latest)||discoveryGate.project(latest,{request:false})))return;
        notify('Spawn location saved for '+captured.name+'. Review it in Contribute.',{tone:'success'});
    }
    async function reviewObservation(id,instance){
        // A slow read must not lock other cards or select this one again
        // after the player has moved on.
        if(selectedId!==id&&!selectContribution(id))return;
        const request=++observationReviewEpoch;
        contributionEvidenceEpoch++;
        let candidate=queue.snapshot().find(value=>value.id===id);
        if(!candidate||!enabled('contributions')||entityIgnored({kind:candidate.kind,name:candidate.title||candidate.name}))return;
        if(reviewLease?.editingDestination&&reviewLease.id===id&&!candidate.title?.trim())return;
        if(['normal','raid'].includes(instance)&&candidate.instance!==instance){
            candidate=queue.update(id,{instance,planId:null,matchesReviewed:false});
            if(selectedId===id)invalidatePlan();
        }
        const signature=discoveryGate.signature(candidate);
        const pending=discoveryGate.check(candidate,{interactive:true});
        if($('[data-observation-details]'))renderCandidate({onlyChanged:true});
        const response=await pending;
        const latest=queue.snapshot().find(value=>value.id===id);
        if(disposed||publishing||request!==observationReviewEpoch||!enabled('contributions')||!discoveryListActive()||signature!==discoveryGate.signature(latest||candidate))return;
        // A covered verdict may already have retired the selected row.
        if(response?.state==='covered'&&(latest||queue.wasCovered(id))){notify('The wiki already covers this observation.');return;}
        if(!latest||selectedId!==id)return;
        if(discoveryGate.project(latest,{request:false})){
            if(reviewLease?.editingDestination&&reviewLease.id===id)reviewLease=null;
            renderCandidate({onlyChanged:true});renderReviewState();
        }
        else if(response?.state==='unknown'&&response.sourceReview?.npcTitle){
            const {npcTitle,reason}=response.sourceReview;
            const explanation=reason==='missing-item-source-field'?'The item page has no drop-source field EoZ can check.':'EoZ could not verify this drop from the wiki’s source lists.';
            notify(`${explanation} Your draft is saved. Check the loot listed for ${npcTitle}.`,{
                feature:'contributions',duration:15000,actionLabel:'View monster',onAction:openWikiPage?()=>openWikiPage(npcTitle):null
            });
        }else notify('EoZ could not verify this observation. Your draft is saved. Try the live check again later.');
    }
    function openContribution(id){
        const show=()=>{if(selectContribution(id)){navigate('contribute');loadWiki();return true;}return false;};
        const initial=queue.snapshot().find(value=>value.id===id);
        if(initial&&discoveryGate.project(initial,{request:false})&&show())return;
        const candidate=queue.snapshot().find(value=>value.id===id);if(!candidate||entityIgnored({kind:candidate.kind,name:candidate.title||candidate.name}))return;
        const signature=discoveryGate.signature(candidate);
        void discoveryGate.check(candidate,{interactive:true}).then(()=>{
            const latest=queue.snapshot().find(value=>value.id===id);
            if(disposed||!latest||signature!==discoveryGate.signature(latest)||!discoveryGate.project(latest,{request:false}))return;
            show();
        }).catch(()=>{});
    }
    discoveryUiReady=true;
    if(typeof contributionStorage?.subscribe==='function')unsubscribers.push(contributionStorage.subscribe(()=>{if(!disposed)renderContributionStorage();}));
    renderQueue();renderCandidate();renderCharacter();renderCapture();
    if(repositoryClient){
        let closing=false;
        listen(document.defaultView,'beforeunload',event=>{if(closing||!repositoryClient.status.pending)return;event.preventDefault();event.returnValue=false;void repositoryClient.flush().then(()=>{closing=true;document.defaultView.close();}).catch(error=>warning(error.message));});
        if(enabled('character'))void repositoryClient.start().catch(()=>{});
    }
    return{planningContext:()=>({snapshot:character.snapshot(),client:repositoryClient,selectedCard,activeId:profiles.activeId()}),dropObservationIdentity:()=>{const selected=profiles.list().find(profile=>profile.id===profiles.activeId());return selected?{name:selected.name,server:selected.server}:null;},setFeatures,prepareFeatureChange:async patch=>{if(patch.character===false)await repositoryClient?.flush();},beginDiscoveryContribution,cancelDiscoveryContribution,setDiscoveryNotable,flushCharacter:()=>repositoryClient?.flush()||Promise.resolve(),drainForClose,resumeAfterCloseDrain,consumeLog(event,context){
        if(!enabled('contributions'))return null;
        if(disposed||!event||context?.live!==true)return;
        const source=String(context.logId||'current');
        if(discoveryLogSource&&discoveryLogSource!==source||['zone','profile'].includes(event.type))resetDiscoveryChecks();
        discoveryLogSource=source;
        // Only an actual fresh observation or an open discovery view starts a
        // check. Background renders can hide expired receipts without polling.
        const result=queue.consumeLog(event,context);renderContributionStorage();
        if(result.candidate){
            if(!selectedId)selectedId=result.candidate.id;
            if(discoveryListActive()){
                renderQueue();
                if(!selected()||!root.contains(document.activeElement))renderCandidate({onlyChanged:true});
            }else hiddenDraftsChanged=true;
        }
        if(result.prompt)void showSpawnPrompt(result.prompt).catch(()=>{});
        if(result.locationCaptured){let handled=false;try{handled=onDiscoveryLocation(result.locationCaptured,{...context,at:event.at||context?.at})===true;}catch(error){warning(error.message||'The discovery location could not be updated.');}if(!handled)void globalThis.eyeOfZommDiscovery?.action('dismiss',{id:'spawn-'+result.locationCaptured.candidateId}).catch(()=>{});spawnArmedId='';if(selectedId===result.locationCaptured.candidateId)renderCandidate();void notifySavedLocation(result.locationCaptured).catch(()=>{});}
        if(capture&&['loot','kill','zone','profile'].includes(event.type))void capture.observeLog({event,context}).catch(()=>{});
        return result;
    },classifyVisit(answer){
        if(disposed||!enabled('contributions')||!queue.classifyVisit(answer))return;
        resetDiscoveryChecks();
        if(discoveryListActive()){renderQueue();renderCandidate({onlyChanged:true});}else hiddenDraftsChanged=true;
    },cancelSource(){cancelAutomaticContribution();resetDiscoveryChecks();discoveryLogSource='';contributionReaderEpoch++;contributionReaderSuppressed=true;discoveryRequests.clear();void stopOwnedDiscoveryCapture().catch(()=>{});renderDiscoveryCapture();},openContribution,ignoreContribution(id){cancelAutomaticContribution();queue.remove(id);if(selectedId===id)selectedId=queueRows()[0]?.id||'';invalidatePlan();renderQueue();renderCandidate();},suppression:(kind,name,options)=>entityIgnored({kind,name})?{suppressed:true,reason:'permanent-ignore'}:queue.suppression?.(kind,name,options)||{suppressed:false},suppress:(kind,name,options)=>queue.suppress?.(kind,name,options),reconcile:options=>queue.reconcile?.(options),refresh(){if(!enabled('character')&&!enabled('contributions')){renderCapture();return;}if(enabled('contributions'))renderQueue();if(hiddenDraftsChanged&&discoveryListActive()){hiddenDraftsChanged=false;renderCandidate({onlyChanged:true});}else if(!selected())renderCandidate({onlyChanged:true});else renderReviewState();refreshContributionReader();if(!characterVisible())stopInventoryWatch();if(root.closest('.view.is-active')||characterRoot.closest('.view.is-active'))loadWiki();if(!enabled('character'))return;characterCatalog.refresh();if(augmentDialog.open&&augmentDialog.querySelector('[data-augment-catalog]'))augmentCatalog?.refresh();const wasSeeded=profileSeeded;seedProfile();const catalogChanged=!publishing&&reconcileCharacterCatalog();if(catalogChanged||!wasSeeded&&profileSeeded){shareImage=null;renderCharacter({preserveEditor:$('[data-character-editor]',characterRoot).contains(document.activeElement),preserveSlots:$('[data-character-slots]',characterRoot).contains(document.activeElement),preserveStats:$('[data-character-stats]',characterRoot).contains(document.activeElement)});}},dispose(){cancelAutomaticContribution();reviewLease=null;disposed=true;screenshotPicker.dispose();inventoryPager?.dispose();repositoryClient?.dispose();liveMatchesView?.dispose();liveMatchesLookup.dispose();discoveryGate.dispose();spawnPromptEpoch++;contributionIconCrop=null;discoveryRequests.clear();void stopOwnedDiscoveryCapture().catch(()=>{});discoveryPicker.remove();stopInventoryWatch();closeArea();itemBaseUi?.dispose();contributionIcons?.dispose();contributionChoices?.dispose();characterCatalog.dispose();augmentCatalog?.dispose();cancelPendingItemTooltip();clearTimeout(tooltipTimer);unsubscribers.forEach(remove=>remove?.());areaDialog.remove();dialog.remove();augmentDialog.remove();itemTooltip.remove();}};
}
