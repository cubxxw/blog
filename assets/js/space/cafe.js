import {paintUnderwater} from './underwater.js';
import { mountDeskJournal } from './desk-journal.js';
import {bindNewYear} from './new-year/entry.mjs';
import { cafeTheme, cafeEntryMode } from './cafe.mjs';
import { mountOnboarding } from './onboarding.js';
import {coffeePreferences,mountRoomInspection} from './room-inspection.js';
import {createRecordCatalog} from './record-catalog.js';
import {mountListeningPages} from './listening-pages.js';
import {createRoomDiagnostics,roomStartupError,waitForRoomWork,importRoomModule,roomModuleUrl} from './room-startup.mjs';

export function mountCafe({root,route,navigation,localeResume,execute,notify,onEnter,beforeVisit,focusDesktop,entryFocusManaged=false}) {
  const surface=root.querySelector('[data-space-cafe]'),dialog=root.querySelector('[data-cafe-dialog]');
  const catalog=JSON.parse(root.querySelector('[data-cafe-catalog]').textContent),themes=catalog.themes;
  const library=JSON.parse(root.querySelector('[data-space-catalog]').textContent),zh=library.language==='zh';
  const t=(cn,en)=>zh?cn:en,choices=root.querySelector('[data-cafe-choices]');
  const pickerStatus=root.querySelector('[data-cafe-picker-status]');
  const desktop=[root.querySelector('[data-space-windows]'),root.querySelector('.space-bottom'),root.querySelector('.space-menu')];
  const abort=new AbortController();let disposed=false,initializing=true,failureFocusManaged=false;
  const journal=mountDeskJournal(root,abort.signal);
  const diagnostics=createRoomDiagnostics(root);let startupController,attempt=0;
  let theme='jiangnan',savedMode,mode,desiredMode,world,failed=false,trigger,revision=0,quiet=false,inspectTrigger,catCode='loading',catTravel=false;
  const newYear=bindNewYear(root,{zh,quiet:()=>quiet,signal:abort.signal});
  const inspectPanel=root.querySelector('[data-cafe-inspect-panel]');
  const coffeeCaption=inspectPanel.querySelector('[data-cafe-inspect-coffee]');
  // The small paper collection and its keyboard controls share public catalog IDs.
  const drawers=[
    {app:'products',title:t('产品名片','Product cards'),all:t('全部作品','All projects'),
      items:['leafhour','tormie','pile-in','solo-compass'].map(id=>library.products?.find(p=>p.id===id)).filter(Boolean)
        .map(p=>({payload:p.id,label:p.name,subtitle:new URL(p.url,location.origin).hostname}))},
    {app:'photos',title:t('旅行相片','Travel prints'),all:t('全部照片','All photos'),
      items:(library.photos||[]).slice(0,4).map(p=>({payload:p.id,label:p.title,image:p.thumb}))},
    {app:'reader',title:t('最近的文章','Recent writing'),all:t('全部文章','All writing'),
      items:(library.articles||[]).slice(0,2).map(p=>({payload:p.url,label:p.title,subtitle:p.date}))},
  ];
  const roomInspection=mountRoomInspection({root,drawers,books:catalog.books,records:createRecordCatalog(),zh,
    onInspect:(kind,source)=>inspect(kind,source),onSelectRecord:id=>world?.selectRecord(id),onPlayback:()=>world?.toggleMusic(),onToggleObject:kind=>world?.toggleObject(kind)});
  const listeningPages=mountListeningPages({root,zh,returnFocus:()=>root.querySelector('.space-world__canvas')});
  root.addEventListener('space:readingpage',()=>world?.wake(),{signal:abort.signal});
  function syncInspect(kind){
    if(kind==='reading-seat'||kind==='window')kind=null;
    const jiangnan=root.dataset.worldRenderer==='jiangnan';
    roomInspection.show(jiangnan||kind==='speaker'?kind:null);
    coffeeCaption.hidden=jiangnan||kind!=='coffee';
    if(coffeeCaption.hidden)coffeeCaption.replaceChildren();
    else coffeeCaption.innerHTML=coffeePreferences(zh);
    const shelf=kind==='books'||kind==='spines',zoom=root.querySelector('[data-cafe-bookzoom]');
    root.querySelector('[data-cafe-booklist-toggle]').setAttribute('aria-expanded','false');root.querySelector('#space-cafe-booklist').hidden=true;
    inspectPanel.hidden=!kind||!jiangnan&&kind==='speaker';root.querySelector('[data-cafe-inspect-books]').hidden=!shelf;root.querySelector('[data-cafe-inspect-cat]').hidden=kind!=='cat';
    zoom.setAttribute('aria-pressed',String(kind==='spines'));zoom.textContent=kind==='spines'?t('看整个书架','Whole shelf'):t('走近书脊','See spines');
    root.querySelectorAll('[data-cafe-inspect]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cafeInspect===kind||(button.dataset.cafeInspect==='books'&&shelf))));
  }
  function syncCat(code=catCode){
    catCode=code;
    const messages={loading:t('小猫还在找座位。','The cat is finding its spot.'),ready:t('小猫在这里。','The cat is here.'),watching:t('它抬头望着你。','You have its attention.'),approaching:t('它正沿过道走过来。','It is coming along the aisle.'),arrived:t('它在你身边停了下来。','It has stopped nearby.'),petting:t('它眯起眼睛，轻轻摆着尾巴。','It narrows its eyes and gently sways its tail.'),petted:t('它眯了眯眼，安静地陪着你。','It blinked slowly. It is staying with you.'),'petted-still':t('它眯起眼睛，抬头看着你。','It narrows its eyes and looks up at you.'),noticed:t('它停下来，望着你。','It pauses and looks at you.'),distant:t('先走近它，或点“看看小猫”。','Come closer, or choose “Meet the cat”.'),unreachable:t('它留在店里。回咖啡馆再叫它吧。','It is staying inside. Call again from the café.'),cooldown:t('它刚回应过，稍等片刻。','Give it a moment before asking again.'),unavailable:t('小猫暂时没出现，咖啡馆仍可继续逛。','The cat is not here right now. You can still explore the café.')};
    root.querySelector('[data-cafe-cat-status]').textContent=messages[code]||messages.ready;
    const unavailable=code==='loading'||code==='unavailable',busy=code==='approaching'||code==='waking';
    root.querySelector('[data-cafe-inspect="cat"]').setAttribute('aria-disabled',String(unavailable));
    root.querySelectorAll('[data-cafe-cat-action]').forEach(button=>{button.setAttribute('aria-disabled',String(unavailable||busy||catTravel));button.setAttribute('aria-busy',String(busy||catTravel));});
  }

  try{theme=cafeTheme(localStorage.getItem('space:cafe:theme:v2'));quiet=localStorage.getItem('space:cafe:quiet:v1')==='yes';}catch{}
  try{savedMode=sessionStorage.getItem('space:cafe:mode');}catch{}
  const url=new URL(location.href);
  if(localeResume&&url.searchParams.has('space-cafe'))savedMode=url.searchParams.get('space-cafe');
  if(url.searchParams.has('space-cafe')){url.searchParams.delete('space-cafe');history.replaceState(null,'',url.pathname+url.search+url.hash);}
  function setMode(value) {
    mode=value;root.dataset.cafeMode=value;
    surface.inert=value!=='cafe';desktop.forEach(el=>{el.inert=value==='cafe';});
    try{sessionStorage.setItem('space:cafe:mode',value);}catch{}
  }
  function commit(id) {
    theme=id;root.dataset.cafeTheme=id;const scene=themes.find(scene=>scene.id===id);
    root.querySelector('[data-cafe-name]').textContent=scene.name;
    const book=root.querySelector('[data-desk-journal]');
    if(scene.vista)book.style.setProperty('--art','url("'+scene.vista+'")');
    else book.style.removeProperty('--art');
    root.querySelector('[data-room-name]').textContent=scene.name;
    root.querySelector('[data-room-number]').textContent=String(themes.indexOf(scene)+1).padStart(2,'0');
    root.querySelector('[data-cafe-note]').textContent=scene.note;
    choices.querySelectorAll('[data-cafe-theme]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cafeTheme===id)));
    syncPhotoLight();
    try{localStorage.setItem('space:cafe:theme:v2',id);}catch{}
  }
  function syncPhotoLight(state) {
    if(!state){try{state=JSON.parse(root.dataset.roomObjects||'null');}catch{}}
    root.querySelectorAll('[data-cafe-photo-light]').forEach(button=>{
      button.hidden=theme!=='jiangnan'||failed||typeof state?.['photo-light']!=='boolean';
      const on=state?.['photo-light']===true;
      button.setAttribute('aria-pressed',String(on));
      button.title=on?t('关闭照片墙暖光','Turn off the photo wall light'):t('打开照片墙暖光','Turn on the photo wall light');
    });
  }
  root.addEventListener('space:roomobjects',event=>syncPhotoLight(event.detail),{signal:abort.signal});
  function setQuiet(value) {
    quiet=value;root.dataset.environmentPaused=String(value);
    root.querySelectorAll('[data-cafe-quiet]').forEach(button=>{
      button.setAttribute('aria-pressed',String(value));
      button.title=value?t('安静模式已开启，点击恢复环境动效','Quiet mode is on. Resume environment motion'):t('暂停小猫、水面和雨水的动效','Pause the cat, water and rain motion');
    });
    world?.setQuiet(value);
    try{localStorage.setItem('space:cafe:quiet:v1',value?'yes':'no');}catch{}
  }
  commit(theme);setQuiet(quiet);desiredMode=cafeEntryMode({route,navigation,saved:savedMode,localeResume});setMode(desiredMode);
  const boot=mountOnboarding({root,enabled:true,onReveal:result=>{
    if(result?.workspace){enterDesktop(true);return;}
    world?.wake();
  }});
  root.dataset.worldLoading='true';desktop.forEach(el=>{el.inert=true;});
  // This surface belongs to the workspace, so swapping a renderer cannot
  // expose an empty canvas. The room owns the descent up to full coverage.
  function cancelRoom(){
    clearPassage();
    newYear?.end();
    ++attempt;startupController?.abort();startupController=null;initializing=false;
    world?.dispose();world=null;catTravel=false;root.dataset.computerView='expanded';
    for(const key of ['worldReady','worldMode','worldTravel','worldLoading'])delete root.dataset[key];
    root.querySelectorAll('[data-cafe-enter],[data-room-desk],[data-cafe-start],[data-cafe-outside],[data-cafe-visit]').forEach(button=>{button.disabled=false;});
  }
  function failWorld(message) {
    if(disposed||failed)return;
    const focused=document.activeElement;
    const selection=typeof focused?.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd,focused.selectionDirection]:null;
    failureFocusManaged=initializing&&entryFocusManaged&&!boot.active;
    failed=true;++revision;cancelRoom();
    // The object panel lives outside the WebGL scene and survives disposal.
    syncInspect(null);delete root.dataset.worldInspect;inspectTrigger=null;
    root.dataset.worldFailed='true';root.dataset.computerView='expanded';syncCat('unavailable');syncPhotoLight();
    for(const key of ['worldReady','worldMode','worldTravel','worldLoading'])delete root.dataset[key];
    // A completed onboarding cannot display a second failure state. Restore the
    // ordinary DOM workspace immediately, including after context loss.
    desiredMode='desktop';setMode('desktop');onEnter();
    boot.dismiss();
    pickerStatus.textContent=message;
    root.querySelectorAll('[data-cafe-enter],[data-room-desk],[data-cafe-start],[data-cafe-outside],[data-cafe-visit]').forEach(button=>{button.disabled=false;});
    notify(message);
    if(!boot.active&&!failureFocusManaged){
      const target=focused?.isConnected&&root.contains(focused)&&!focused.closest('[inert]')&&focused.getClientRects().length&&getComputedStyle(focused).visibility==='visible'?focused:focusDesktop();
      target?.focus({preventScroll:true});
      if(selection&&target===focused)focused.setSelectionRange(...selection);
    }
  }
  function firstVisibleFrame(promise,signal) {
    return waitForRoomWork(promise,{root,signal});
  }
  function initialize(){
    const control=new AbortController(),generation=++attempt;startupController=control;initializing=true;
    failed=false;delete root.dataset.worldFailed;root.dataset.worldLoading='true';
    const current=()=>!disposed&&!control.signal.aborted&&generation===attempt;
    const task=(async()=>{
      const config=JSON.parse(document.querySelector('[data-space-world-module]').textContent);
      let module;try{module=await importRoomModule(config.module);}catch(error){throw roomStartupError('module-load',error);}
      if(!current())return null;
      world=module.createCafeWorld({root,theme,drawers,doorWater,preparePassage,crossWater,onPaper:(app,payload)=>execute('open',{app,payload}),catAsset:catalog.catAsset,photoAsset:catalog.photoAsset,latteAsset:catalog.latteAsset,themes,materialBase:catalog.materialBase,books:catalog.books,onDetail:(kind,source)=>inspect(kind,source),onInspect:syncInspect,onRetreat:restoreInspect,onCat:syncCat,onComputer:()=>enterDesktop(true),onReturn:()=>visit(),onNotebook:journal.open,onPen:journal.write,onPhoto:async id=>{if(await enterDesktop())execute('open',{app:'photos',payload:id});},
        onFailure:error=>{if(current()){diagnostics.record(error);failWorld(t('场景已暂停，工作区仍可使用。','The room has paused. Your workspace is available.'));}},
        onDiagnostic:code=>{if(current())diagnostics.record(code);},
        onBootStage:stage=>{if(current())boot.event(stage);},
        isBlocked:()=>Boolean(root.dataset.waterPassage)||boot.active||dialog.open||Boolean(root.querySelector('dialog[open]'))||root.hidden||root.dataset.roomPageOpen==='true',
        onTravel:busy=>{if(!current())return;catTravel=busy;syncCat();root.querySelectorAll('[data-cafe-enter],[data-room-desk],[data-cafe-start],[data-cafe-outside],[data-cafe-visit]').forEach(button=>{button.disabled=busy;});}
      });
      world.setQuiet(quiet);
      const startup=desiredMode==='desktop'?world.focus(false):world.start({animate:false,focus:false});
      if(!await Promise.all([Promise.resolve(startup),world.firstFrame]).then(([,painted])=>painted))throw roomStartupError('render');
      if(!current())return null;
      delete root.dataset.worldLoading;setMode(desiredMode);boot.event('frame');return world;
    })();
    return waitForRoomWork(task,{root,signal:control.signal}).catch(error=>{
      if(current()&&error.name!=='AbortError'){
        diagnostics.record(error);failWorld(t('已打开工作区。可以稍后再进入房间。','Your workspace is open. You can try the room again later.'));
      }
      return null;
    }).finally(()=>{if(startupController===control){initializing=false;startupController=null;}});
  }
  const doorWater=document.createElement('div');
  doorWater.className='space-cafe-door-water';
  doorWater.setAttribute('aria-hidden','true');
  for(let i=0;i<23;i++){
    const bubble=document.createElement('i');
    bubble.style.cssText=`left:${(i*43+5)%100}%;--size:${4+(i*7)%17}px;--delay:-${(i*13)%31/10}s;--rise:${1.5+(i*11)%18/10}s`;
    doorWater.append(bubble);
  }
  // The tilted waterline needs overscan, but it must not widen the room.
  const waterBounds=document.createElement('div');
  waterBounds.className='space-cafe-water-bounds';
  waterBounds.append(doorWater);root.append(waterBounds);
  let reveal=null;
  function clearPassage(){
    reveal?.cancel();reveal=null;
    delete root.dataset.waterPassage;
    doorWater.style.opacity='0';
  }
  function nextRoom(){
    return themes[(themes.findIndex(scene=>scene.id===theme)+1)%themes.length].id;
  }
  function preparePassage(){
    paintUnderwater(doorWater);
    const id=nextRoom();
    warmVista(id);
    if((id==='jiangnan')===(theme==='jiangnan')||navigator.connection?.saveData)return;
    // Warm the import only. The active room keeps its canvas until entry.
    world?.prepareTheme(id).catch(()=>{});
  }
  async function crossWater(stillCrossing,returnToRoom){
    if(disposed||!world||mode!=='cafe'||root.dataset.waterPassage)return;
    const current=++revision,id=nextRoom(),switching=new AbortController();
    startupController=switching;
    const valid=()=>!disposed&&current===revision&&!switching.signal.aborted;
    const painted=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    try{
      // Keep the current renderer and Escape until the other module is
      // available. A timed-out import must not dispose a usable room later.
      if((id==='jiangnan')!==(theme==='jiangnan')){
        try{await firstVisibleFrame(world.prepareTheme(id),switching.signal);}
        catch(error){
          if(valid()&&stillCrossing()){
            diagnostics.record(error.code?error:'module-load');
            returnToRoom();
          }
          return;
        }
        if(!valid()||!stillCrossing())return;
      }
      // A CSS fade can finish even while rAF is stalled. Keep Escape live
      // until the covered frame has actually been presented. The outgoing
      // room owns its token up to this point, then setTheme can dispose it.
      const arrive=async()=>{
        await painted();
        if(!valid()||!stillCrossing())return false;
        root.dataset.waterPassage='deep';
        root.dataset.worldLoading='true';
        doorWater.style.removeProperty('opacity');
        if(!await world.setTheme(id)||!valid())return false;
        await world.start({animate:false,focus:false});
        doorWater.style.removeProperty('opacity');
        await painted();
        return valid();
      };
      if(!await firstVisibleFrame(arrive(),switching.signal))return;
      commit(id);
      root.querySelector('.space-world__canvas')?.focus({preventScroll:true});
      if(!quiet&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        root.dataset.waterPassage='rising';
        reveal=doorWater.animate([
          {transform:'translateY(0)',opacity:1},
          {transform:'translateY(14%)',opacity:.96,offset:.24},
          {transform:'translateY(104%)',opacity:.68}
        ],{duration:780,easing:'cubic-bezier(.42,0,.2,1)',fill:'forwards'});
        await firstVisibleFrame(reveal.finished,switching.signal);
      }
    }catch(error){
      if(valid()&&(root.dataset.waterPassage||stillCrossing())&&error.name!=='AbortError'){
        diagnostics.record(error);
        failWorld(t('场景切换未能完成，仍可阅读或打开工作区。','The scene could not finish loading. You can still read or open the workspace.'));
      }
    }finally{
      if(startupController===switching){
        startupController=null;
        if(root.dataset.waterPassage){
          delete root.dataset.worldLoading;
          clearPassage();
        }
        world?.wake();
      }
    }
  }
  let ready=initialize();
  function closePicker(){dialog.close();}
  dialog.addEventListener('close',()=>{
    // The native close event is queued. A keyboard shortcut may already
    // have moved focus to an editor or opened a new dialog in the meantime.
    const active=document.activeElement;
    if(dialog.open||(active&&active!==document.body&&!dialog.contains(active)&&!active.closest('[inert]'))){
      world?.wake();return;
    }
    const target=trigger?.isConnected&&!trigger.closest('[inert]')?trigger:mode==='cafe'?root.querySelector('[data-cafe-read]'):root.querySelector('.space-world-hud [data-cafe-visit]');
    target?.focus({preventScroll:true});world?.wake();
  },{signal:abort.signal});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const b=dialog.getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)closePicker();}},{signal:abort.signal});
  // Match TextureLoader's anonymous CORS mode. The browser can share an
  // in-flight request and its decoded image without a second WebGL context.
  const views=new Map();
  const canWarm=()=>!document.hidden&&navigator.onLine!==false&&
    !navigator.connection?.saveData&&!/2g|3g/.test(navigator.connection?.effectiveType);
  function warmVista(id,priority='high'){
    if(id===theme||!canWarm())return;
    if(priority==='high'){
      const source=document.querySelector('[data-space-world-module]');
      if(id==='jiangnan')source.warmBoards?.();
      source.warmMaterials?.(id);
    }
    const url=id==='jiangnan'?catalog.night.vista:themes.find(item=>item.id===id)?.vista;
    if(!url)return;
    const cached=views.get(id);
    if(!cached){
      const image=new Image();
      views.set(id,image);
      image.crossOrigin='anonymous';
      image.fetchPriority=priority;
      image.decoding='async';
      image.onerror=()=>views.delete(id);
      image.src=url;
      if(priority==='high')image.decode?.().catch(()=>{});
    }else if(priority==='high'&&cached.fetchPriority!=='high'){
      cached.fetchPriority='high';
      cached.decode?.().catch(()=>{});
    }
  }
  function preloadOtherRoom(){
    // Opening the picker is an explicit request. Even on a slower link,
    // start the small module now. Leave the large panoramas for selection.
    if(document.hidden||navigator.onLine===false||navigator.connection?.saveData)return;
    const source=document.querySelector('[data-space-world-module]');
    const config=JSON.parse(source.textContent);
    const url=roomModuleUrl(theme==='jiangnan'?config.spatial:config.jiangnan,source);
    if(document.querySelector(`link[rel="modulepreload"][href="${url}"]`))return;
    const link=document.createElement('link');
    link.rel='modulepreload';link.fetchPriority='high';link.href=url;document.head.append(link);
  }
  // Keyboard, touch and mouse can all give a head start before selection.
  function anticipate(event){
    const choice=event.target.closest('button[data-cafe-theme]');
    if(choice)warmVista(choice.dataset.cafeTheme);
    else if(event.target.closest('[data-cafe-picker]')&&canWarm())preloadOtherRoom();
  }
  for(const type of ['pointerover','pointerdown','focusin']){
    root.addEventListener(type,anticipate,{signal:abort.signal,passive:true});
  }
  function openPicker(source){
    if(dialog.open||root.dataset.waterPassage)return;trigger=source;
    preloadOtherRoom();
    for(const scene of themes)warmVista(scene.id,'low');
    if(!choices.children.length)for(const scene of themes){
      const button=document.createElement('button');button.type='button';button.dataset.cafeTheme=scene.id;
      // Fetch the small prints only after a visitor opens the picker.
      const art=document.createElement('img');art.alt='';art.decoding='async';
      // Keep each room recognizable even if other assets fill the network queue.
      art.style.background=`center / cover url("${scene.printPreview}")`;
      art.addEventListener('error',()=>{art.src=scene.printPreview;},{once:true});
      art.src=scene.print;
      const place=document.createElement('small');place.textContent=scene.place;
      const name=document.createElement('strong');name.textContent=scene.name;
      const note=document.createElement('span');note.textContent=scene.note;button.append(art,place,name,note);choices.append(button);
    }
    choices.querySelectorAll('[data-cafe-theme]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cafeTheme===theme)));
    pickerStatus.textContent='';dialog.showModal();choices.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  async function inspect(kind,source){
    if((!['coffee','books','spines','cat','records','vinyl','speaker','clock','vase','espresso','reading-seat','window','painting'].includes(kind)&&!kind.startsWith('book:')&&!drawers.some(d=>kind==='drawer:'+d.app))||mode!=='cafe'||failed||boot.active)return false;
    if(kind==='cat'&&root.dataset.catLoaded!=='true')return false;
    const current=++revision;inspectTrigger=source;await ready;if(current!==revision||disposed||!world)return false;
    const ownsFocus=document.activeElement===source,pending=world.inspect(kind);
    if(ownsFocus&&world.mode==='inspect'&&kind!=='clock'){if(kind==='reading-seat'||kind==='window')root.querySelector('.space-world__canvas').focus({preventScroll:true});else if(root.dataset.worldRenderer==='jiangnan'||kind==='speaker')roomInspection.focus();else root.querySelector('[data-cafe-inspect-exit]').focus({preventScroll:true});}return pending;
  }
  async function restoreInspect(){
    if(!world||world.mode!=='inspect')return false;++revision;const source=inspectTrigger,ownsFocus=inspectPanel.contains(document.activeElement)||roomInspection.contains(document.activeElement)||document.activeElement?.closest('[data-magic-clock]');inspectTrigger=null;const pending=world.restoreInspection();
    if(ownsFocus){const target=source?.isConnected&&source.getClientRects().length&&!source.closest('[inert]')?source:root.querySelector('.space-world__canvas');target?.focus({preventScroll:true});}return pending;
  }
  async function enterDesktop(focus=false,{waitForFrame=false}={}){
    const current=++revision;desiredMode='desktop';if(!waitForFrame)boot.dismiss();
    if(dialog.open)closePicker();
    if(root.dataset.worldLoading&&!waitForFrame){
      diagnostics.record('workspace-selected');cancelRoom();setMode('desktop');onEnter();
      if(focus)focusDesktop()?.focus({preventScroll:true});return true;
    }
    if(mode==='desktop'&&!root.dataset.worldLoading&&(!world||world.mode==='workspace')){
      if(focus)focusDesktop()?.focus({preventScroll:true});return true;
    }
    onEnter();await ready;if(current!==revision||disposed)return false;
    if(world)await world.focus();if(current!==revision||disposed)return false;
    setMode('desktop');if(focus)focusDesktop()?.focus({preventScroll:true});return true;
  }
  async function visit(place='return'){
    desiredMode='cafe';boot.dismiss();const current=++revision;beforeVisit();if(dialog.open)closePicker();
    const address=new URL(location.href);address.hash='';address.searchParams.delete('profile');history.replaceState(null,'',address.pathname+address.search);
    setMode('cafe');
    if(!world&&!root.dataset.worldLoading){boot.begin();ready=initialize();}
    await ready;if(current!==revision||disposed)return false;
    if(world){
      if(place==='seat')await world.start();
      else if(place==='outside')await world.outside();
      else await world.leave();
      return current===revision&&!disposed;
    }
    setMode('desktop');onEnter();return false;
  }
  root.addEventListener('click',async event=>{
    const target=event.target;
    const season=target.closest('[data-season-visit]');if(season)inspect('clock',season);
    const detail=target.closest('[data-cafe-inspect]');if(detail)inspect(detail.dataset.cafeInspect,detail);
    const catAction=target.closest('[data-cafe-cat-action]');if(catAction&&catAction.getAttribute('aria-disabled')!=='true')world?.interactCat(catAction.dataset.cafeCatAction);
    if(target.closest('[data-cafe-inspect-exit],[data-room-coffee-back],[data-room-player-close],[data-drawer-close]'))restoreInspect();
    if(target.closest('[data-cafe-bookzoom]')&&world?.mode==='inspect'){++revision;world.inspect(root.dataset.worldInspect==='spines'?'books':'spines');}
    const booklistToggle=target.closest('[data-cafe-booklist-toggle]');if(booklistToggle){const expanded=booklistToggle.getAttribute('aria-expanded')==='true';booklistToggle.setAttribute('aria-expanded',String(!expanded));root.querySelector('#space-cafe-booklist').hidden=expanded;}
    if(target.closest('[data-cafe-start]'))visit('seat');
    const shelf=target.closest('[data-room-library]');
    if(shelf)inspect('books',shelf);
    if(target.closest('[data-cafe-enter],[data-room-desk]'))enterDesktop(true);
    if(target.closest('[data-cafe-read]')){if(await enterDesktop())execute('open',{app:'reader'});}
    if(target.closest('[data-cafe-photos]')){if(await enterDesktop())execute('open',{app:'photos'});}
    if(target.closest('[data-cafe-visit]'))visit();
    if(target.closest('[data-cafe-picker]'))openPicker(target.closest('[data-cafe-picker]'));
    if(target.closest('[data-cafe-picker-close]'))closePicker();
    if(target.closest('[data-cafe-language]'))execute('language',{value:zh?'en':'zh'});
    if(target.closest('[data-cafe-quiet]'))setQuiet(!quiet);
    if(target.closest('[data-cafe-photo-light]'))world?.toggleObject('photo-light');
    if(target.closest('[data-cafe-replay]')){if(await visit('seat'))boot.replay();}
    if(target.closest('[data-cafe-outside]'))visit('outside');
    const choice=target.closest('button[data-cafe-theme]');
    if(choice){
      await ready;if(disposed)return;
      const id=choice.dataset.cafeTheme;
      if(world&&id===theme&&!root.dataset.worldLoading){closePicker();return;}
      const current=++revision;
      warmVista(id);
      // A change of renderer replaces the old canvas. Keep the terminal visible
      // throughout the real download/build/first-frame handoff.
      const replacing=world&&(id==='jiangnan')!==(theme==='jiangnan');
      const switching=replacing?new AbortController():null;
      if(replacing){startupController=switching;root.dataset.worldLoading='true';closePicker();boot.begin({scene:id});}
      try{
        if(world&&await firstVisibleFrame(world.setTheme(id),switching?.signal)===false)return;
      }catch(error){
        if(!disposed&&current===revision){diagnostics.record(error);failWorld(t('场景切换未能完成，仍可阅读或打开工作区。','The scene could not finish loading. You can still read or open the workspace.'));}
        return;
      }finally{if(startupController===switching)startupController=null;}
      if(disposed||current!==revision)return;
      delete root.dataset.worldLoading;
      commit(id);if(replacing)boot.event('frame');
      pickerStatus.textContent=t(`已来到${themes.find(scene=>scene.id===id).name}。`,`Now in ${themes.find(scene=>scene.id===id).name}.`);
      if(dialog.open)closePicker();
    }
  },{signal:abort.signal});
  window.addEventListener('pagehide',event=>{if(!event.persisted){disposed=true;abort.abort();boot.dispose();roomInspection.dispose();listeningPages.dispose();cancelRoom();}},{signal:abort.signal});
  return {get ready(){return ready;},get active(){return mode==='cafe';},get modalOpen(){return Boolean(root.dataset.waterPassage)||dialog.open||boot.active||journal.active||Boolean(newYear?.open);},get mode(){return mode;},get spatial(){return Boolean(world);},enterDesktop,visit,openPicker,escape(){if(world?.mode==='inspect')restoreInspect();else if(world?.mode==='roam')world.start();}};
}
