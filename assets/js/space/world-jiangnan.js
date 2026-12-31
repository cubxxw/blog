import {buildLanding} from './jiangnan-landing.mjs';
import {buildTown} from './jiangnan-town.mjs';
import {withJiangnanSeasons,createSeasonLight} from './jiangnan-seasons.mjs';
import {buildRiverDrift} from './jiangnan-drift.mjs';
import {festivalVisit} from './new-year/festival.mjs';
import {decorateRiver} from './new-year/exterior.mjs';
import { roomRenderer } from './room-renderer.js';
import * as THREE from 'three';
import {movePreservingState} from '../dom-transfer.mjs';
import {createJiangnanRoomLights} from './jiangnan-lighting.mjs';
import {CSS3DRenderer,CSS3DObject} from '../vendor/CSS3DRenderer.js';
import {createWorldMaterials} from './world-materials.js';
import {worldRenderBudget,worldPixelRatio} from './world-render-budget.mjs';
import {createJiangnanCameraMove} from './jiangnan-camera-motion.mjs';
import {beginRoomPointer,createJiangnanHover,createRoomPicker,createRoomRetreatWheel} from './jiangnan-hover.mjs';
import {JIANGNAN_ENTRY,JIANGNAN_TARGETS,jiangnanLook,jiangnanWalk,jiangnanDestination,canJiangnanNavigate} from './jiangnan-state.mjs';
import {createJiangnanTime,watchJiangnanWeather} from './jiangnan-time.mjs';
import {jiangnanWindowView,clampJiangnanWindowLook,jiangnanWindowRoute} from './jiangnan-window-view.mjs';
import {mountSeasonClock} from './season-clock.js';
import {buildJiangnanRoom,primeBoards} from './jiangnan-room.js';
import {roomMidnight} from './jiangnan-routine.mjs';
import {jiangnanArtworkView} from './jiangnan-artwork.mjs';
import {buildJiangnanExterior} from './jiangnan-exterior.js';
import {mountRoomAudio} from './room-audio.js';
import {createRecordCatalog} from './record-catalog.js';
import {createJiangnanResident} from './jiangnan-cat.js';
import {jiangnanCatAction} from './jiangnan-cat-state.mjs';
import {buildJiangnanDoor} from './jiangnan-door.js';
import {passageStep,waterFall,submergedPose} from './water-passage.mjs';
import {createJiangnanDoorExcursion,jiangnanDoorPoses,JIANGNAN_DOOR} from './jiangnan-door-state.mjs';
import {createJiangnanDoorFade} from './jiangnan-door-fade.mjs';
import {createPracticalLightRamp} from './jiangnan-practical-light.mjs';

export function createCafeWorld({root,workspaceScroll,doorWater:surfaceWater,preparePassage,crossWater,drawers=[],onPaper,onComputer,onPhoto,onDetail,onInspect,onCat,onFailure,onTravel,onReturn,onNotebook,onDiagnostic,isBlocked=()=>false,materialBase,books=[]}) {
  const samples=document.querySelector('[data-space-world-module]')?.takeBoards?.();
  if(samples?.length)primeBoards(samples);
  const abort=new AbortController(),resources=new Set(),textures=new Set(),anchors=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),zh=document.documentElement.lang.startsWith('zh'),t=(cn,en)=>zh?cn:en;
  let renderer,css,scene,camera,host,workspace,cssObject,pbr,room,exterior,audio,resident,objectControls,computerExpand,observer,blockedObserver,hiddenObserver,depthBlur,roomLights,stopWeather,magicClock;
  let clockReturn=null,standbyClock=null,photos=[];
  let clockStorage;try{clockStorage=localStorage;}catch{}
  const parameters=new URLSearchParams(location.search),previewHour=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&parameters.has('room-hour')?Number(parameters.get('room-hour')):undefined;
  const roomTime=withJiangnanSeasons(createJiangnanTime({storage:clockStorage,startHour:previewHour}),Number.isFinite(previewHour)?null:clockStorage);
  let disposed=false,mode='roam',quiet=false,frame=0,last=0,environmentTime=0,frames=0,moving=null,drag=null,inspection=null,reflectionDone=false,firstPending=true,resolveFirst,firstTimer;
  let pose={...JIANGNAN_ENTRY},returnPose={...pose},returnInspection=null;const keys=new Set(),touchKeys=new Set();
  const firstFrame=new Promise(resolve=>{resolveFirst=resolve;});
  const settleFirst=value=>{if(firstPending){firstPending=false;if(!value||reflectionDone)clearTimeout(firstTimer);resolveFirst(value);}};
  const listen=(el,name,fn,options={})=>el.addEventListener(name,fn,{...options,signal:abort.signal});
  const outsideButton=root.querySelector('[data-cafe-outside]'),outsideLabel=outsideButton?.textContent;
  const startTime=performance.now();
  const targets={...JIANGNAN_TARGETS,bridge:[-3.2,1.2,-17.8]};
  let readingPage=false,lastSwitchState='',ignoreOpeningClick=false;const touchPoints=new Map();let pinchStart=0,pinchUsed=false;
  let doorReturn=null,doorWater=null,doorExit=null;
  const doorInput=()=>['opening','threshold'].includes(excursion.phase)&&visible()&&!isBlocked();
  const atDoor=()=>excursion.phase==='threshold'&&!moving&&visible()&&!isBlocked();
  const doorFade=createJiangnanDoorFade({now:()=>performance.now()/1000,setTimer:setTimeout,clearTimer:clearTimeout,still:()=>quiet||reduced.matches,onChange:opacity=>{if(doorWater)doorWater.style.opacity=String(opacity);}});
  const excursion=createJiangnanDoorExcursion({onPhase:phase=>{root.dataset.roomDoorState=phase;doorFade.setPhase(phase,{at:performance.now()/1000});wake();},still:()=>quiet||reduced.matches});
  const records=createRecordCatalog();
  const visible=()=>!document.hidden&&!root.hidden&&!readingPage;
  const navigate=()=>canJiangnanNavigate({mode,visible:visible(),blocked:isBlocked()});
  const roomView=()=>inspection?.kind==='window';
  const canLook=()=>navigate()||atDoor()||mode==='inspect'&&['window','clock'].includes(inspection?.kind)&&visible()&&!isBlocked();
  const hover=createJiangnanHover();
  // Touch-only browsers can emit compatibility mouse moves before a tap.
  // Keep the eye still there, without disabling deliberate drags or glide.
  const hoverPointer=matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const canHover=()=>navigate()&&!moving&&!quiet&&!reduced.matches&&excursion.phase==='indoor';
  function stop(){cancelAnimationFrame(frame);frame=0;last=0;if(moving)moving.started=null;}
  function wake(){if(!disposed&&renderer&&visible()&&!frame)frame=requestAnimationFrame(tick);}
  function renderPose(view) {
    camera.position.set(view.x,view.y,view.z);
    camera.rotation.set(view.pitch,view.yaw,0,'YXZ');
    if(camera.fov!==view.fov){camera.fov=view.fov;camera.updateProjectionMatrix();}
    picker.refresh();
    root.dataset.worldPose=JSON.stringify(Object.fromEntries(Object.entries(view).map(([key,value])=>[key,+value.toFixed(5)])));
  }
  function applyPose(next){pose={...next};renderPose(hover.view(pose));}
  function recenterHover(){hover.aim(0,0);if(hover.pending)wake();}
  function syncMode(next,keepWalking=false){mode=next;root.dataset.worldMode=next;if(objectControls)objectControls.inert=next!=='roam';if(!keepWalking){keys.clear();touchKeys.clear();}drag=null;}
  const computerView=()=>['framed','expanded'].includes(root.dataset.computerView)?root.dataset.computerView:root.dataset.computerDefault==='framed'?'framed':'expanded';
  function surfaceChanged(){root.dispatchEvent(new CustomEvent('space:surfacechange'));}
  function rememberFocus(){
    const active=document.activeElement;if(!workspace.contains(active))return()=>{};
    const selection=typeof active.selectionStart==='number'?[active.selectionStart,active.selectionEnd,active.selectionDirection]:null;
    const selected=window.getSelection(),ranges=!selection&&selected?.anchorNode&&workspace.contains(selected.anchorNode)?Array.from({length:selected.rangeCount},(_,i)=>selected.getRangeAt(i).cloneRange()):[];
    return()=>{if(!active.isConnected||active.closest('[inert],[hidden]')||!active.getClientRects().length)return;active.focus({preventScroll:true});if(selection)active.setSelectionRange(...selection);if(ranges.length){selected.removeAllRanges();for(const range of ranges)selected.addRange(range);}};
  }
  // Use the actual front-panel meshes, not a second set of bezel coordinates.
  // The ARIA controls survive a camera resize without shifting off the case.
  const caseButtons=[];
  function caseButton(part,label) {
    const button=document.createElement('button');
    button.type='button';
    button.dataset.caseControl=part;
    button.title=label;
    button.setAttribute('aria-label',label);
    button.hidden=true;
    root.append(button);
    caseButtons.push({button,mesh:room.group.getObjectByName(part)});
    return button;
  }
  function clearScreenBounds(){
    for(const {button} of caseButtons)button.hidden=true;
    delete root.dataset.computerScreenBounds;
    for(const name of ['left','top','width','height'])root.style.removeProperty('--computer-'+name);
  }
  function screenBounds(){
    if(workspace.dataset.surface!=='computer'){clearScreenBounds();return;}
    camera.updateMatrixWorld();
    for(const {button,mesh} of caseButtons){
      const {min,max}=new THREE.Box3().setFromObject(mesh);
      min.z=max.z;
      min.project(camera);max.project(camera);
      const w=root.clientWidth/2,h=root.clientHeight/2;
      Object.assign(button.style,{
        left:(min.x+1)*w+'px',top:(1-max.y)*h+'px',
        width:(max.x-min.x)*w+'px',height:(max.y-min.y)*h+'px',
      });
      button.hidden=false;
    }
    const [x,y,z]=room.screen.position,halfWidth=room.screen.width/2,halfHeight=room.screen.height/2;
    const points=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([dx,dy])=>new THREE.Vector3(x+dx*halfWidth,y+dy*halfHeight,z).project(camera));
    const xs=points.map(p=>(p.x+1)*root.clientWidth/2),ys=points.map(p=>(1-p.y)*root.clientHeight/2);
    const bounds={x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
    root.dataset.computerScreenBounds=JSON.stringify(Object.fromEntries(Object.entries(bounds).map(([key,value])=>[key,+value.toFixed(3)])));
    for(const [name,value]of Object.entries({left:bounds.x,top:bounds.y,width:bounds.width,height:bounds.height}))root.style.setProperty('--computer-'+name,value+'px');
    if(!cssObject)Object.assign(workspace.style,{left:bounds.x+'px',top:bounds.y+'px',width:'1280px',height:'800px',transformOrigin:'0 0',transform:`scale(${bounds.width/1280},${bounds.height/800})`});
  }
  function attachScreen(surface){
    cssObject?.removeFromParent();
    workspace.dataset.surface=surface;workspace.inert=surface==='monitor';workspace.setAttribute('aria-hidden',String(surface==='monitor'));
    let element=workspace;
    if(surface==='monitor'&&typeof root.moveBefore!=='function'&&workspace.querySelector('iframe')){
      // Older engines reload a live iframe even when only its ancestor moves.
      // Park the real desktop in place and show a quiet standby screen outside.
      if(workspace.parentNode!==root)movePreservingState(root,workspace);
      workspace.style.visibility='hidden';
      element=document.createElement('div');element.className='jiangnan-monitor-standby';element.setAttribute('aria-hidden','true');element.inert=true;
      standbyClock=document.createElement('time');standbyClock.textContent=roomTime.at().label;element.append(standbyClock);root.dataset.worldScreenPreview='standby';
    }else{
      Object.assign(workspace.style,{width:'1280px',height:'800px',left:'',top:'',visibility:'visible',display:'',transform:'',transformOrigin:'',userSelect:'auto'});
      root.dataset.worldScreenPreview='live';
    }
    Object.assign(element.style,{width:'1280px',height:'800px'});
    cssObject=new CSS3DObject(element);cssObject.userData.preserveElement=element===workspace;element.style.userSelect='auto';if(element!==workspace)element.style.pointerEvents='none';cssObject.position.fromArray(room.screen.position);cssObject.scale.setScalar(room.screen.width/1280);scene.add(cssObject);
    // Keep the original app nodes connected before the renderer's next frame.
    movePreservingState(css.domElement,element);
  }
  function attachMonitor(){
    if(['desktop','computer'].includes(workspace.dataset.surface))workspaceScroll.capture(workspace);
    const active=document.activeElement;
    if(['desktop','computer'].includes(workspace.dataset.surface)&&(workspace.contains(active)||active===document.body))renderer.domElement.focus({preventScroll:true});
    attachScreen('monitor');clearScreenBounds();surfaceChanged();
  }
  function attachDesktop(){
    if(['desktop','computer'].includes(workspace.dataset.surface))workspaceScroll.capture(workspace);
    const restoreFocus=rememberFocus();
    cssObject?.removeFromParent();cssObject=null;if(workspace.parentNode!==root)movePreservingState(root,workspace);workspace.dataset.surface='desktop';workspace.inert=false;workspace.setAttribute('aria-hidden','false');
    Object.assign(workspace.style,{left:'0',top:'0',width:root.clientWidth+'px',height:root.clientHeight+'px',transform:'none',display:'',visibility:'visible'});
    root.dataset.worldScreenPreview='live';
    clearScreenBounds();surfaceChanged();restoreFocus();workspaceScroll.restore(workspace);
  }
  function framedPose(){
    // A level, seated view keeps pointer movement identical to the DOM axes.
    // Fit the complete monitor and its foot, including the nearest bezel edge.
    const [x,screenY,z]=room.screen.position,distance=.36/Math.tan(THREE.MathUtils.degToRad(20));
    // Widen the lens on narrow screens instead of moving behind the chair.
    const tangent=Math.max(.367,.517/camera.aspect)/distance,fov=THREE.MathUtils.radToDeg(2*Math.atan(tangent));
    return {x,y:screenY-.055,z:z+distance+.04,yaw:0,pitch:0,fov};
  }
  function attachComputer(){
    if(['desktop','computer'].includes(workspace.dataset.surface))workspaceScroll.capture(workspace);
    const restoreFocus=rememberFocus();
    // The seated camera faces the glass squarely. A flat DOM surface can use
    // its exact projected rectangle; Chromium's cross-origin frame hit tests
    // otherwise miss their targets beneath a CSS3D perspective ancestor.
    cssObject?.removeFromParent();cssObject=null;if(workspace.parentNode!==root)movePreservingState(root,workspace);workspace.dataset.surface='computer';workspace.inert=false;workspace.setAttribute('aria-hidden','false');
    Object.assign(workspace.style,{visibility:'visible',display:'',userSelect:'auto'});root.dataset.worldScreenVisible='true';
    root.dataset.worldScreenPreview='live';
    screenBounds();surfaceChanged();restoreFocus();workspaceScroll.restore(workspace);
  }
  function showComputer(view=computerView()){
    workspace.querySelector('.jiangnan-resting-clock')?.remove();
    root.dataset.computerView=view;
    if(view==='framed'){applyPose(framedPose());attachComputer();}
    else attachDesktop();
    wake();
  }
  function changeComputerView(view){
    if(!['framed','expanded'].includes(view))return;
    root.dataset.computerView=view;
    if(mode==='workspace'){cancelTravel();showComputer(view);}
  }
  function cancelTravel(){if(!moving)return;const previous=moving;moving=null;root.dataset.worldTravel='false';onTravel?.(false);previous.resolve(false);}
  function finishTravel(){if(!moving)return;const previous=moving;moving=null;applyPose(previous.to);previous.finish?.();root.dataset.worldTravel='false';onTravel?.(false);previous.resolve(true);wake();}
  function travel(to,duration=850,finish,flight){
    clearPointerFeedback();
    const velocity=moving?.motion.velocityAt(moving.elapsed)||{};
    const from=hover.view(pose);
    hover.reset();
    cancelTravel();root.dataset.worldTravel='true';onTravel?.(true);if(excursion.phase!=='threshold'){keys.clear();touchKeys.clear();}
    const unchanged=Object.keys(to).every(key=>Math.abs(to[key]-from[key])<.00001);
    if(quiet||reduced.matches||duration===0||unchanged){applyPose(to);finish?.();root.dataset.worldTravel='false';onTravel?.(false);wake();return Promise.resolve(true);}
    const motion=flight||createJiangnanCameraMove(from,to,{route:jiangnanWindowRoute(from,to),duration,velocity});
    return new Promise(resolve=>{moving={from:{...from},to:{...to},motion,elapsed:0,started:visible()?performance.now():null,duration:motion.duration,finish,resolve};wake();});
  }
  function entry(aspect=camera.aspect){
    const lens=halfWidth=>THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(halfWidth))/aspect));
    if(aspect<.88)return jiangnanLook([-1.06,1.20,.36],[.39,1.18,-2.06],Math.min(66,Math.max(49,lens(15.6))));
    if(Number.isFinite(worldRenderBudget(renderer.getContext()).maxPixels))return jiangnanLook([2.25,1.14,1.25],[.20,1.15,-1.65],lens(34));
    // Keep the bridge above the monitor and the notebook clear of the chair.
    return jiangnanLook([1.48,1.52,1.54],[.06,1.12,-1.40],Math.min(55,Math.max(42,lens(37.5))));
  }
  function resetInspection(){if(inspection?.kind.startsWith('drawer:'))room.setDrawer(null);magicClock?.hide();inspection=null;delete root.dataset.worldInspect;onInspect?.(null);}
  function syncDoorStill(){const still=excursion.setStill(quiet||reduced.matches);doorFade.update(0);root.dataset.roomDoorStill=String(still);}
  function start({animate=true,focus=false}={}){abandonDoorExcursion();returnInspection=null;resetInspection();if(workspace.dataset.surface!=='monitor')attachMonitor();syncMode('roam');const pending=travel(entry(),animate?850:0);if(focus)renderer.domElement.focus({preventScroll:true});return pending;}
  function focus(animate=true){
    // A workspace shortcut may interrupt any door beat. Keep the place we
    // left indoors before abort clears it; the transient doorway/water camera
    // must never replace that workspace return destination.
    const beforeDoor=doorReturn;
    abandonDoorExcursion();
    if(mode==='workspace'&&!moving)return Promise.resolve(true);
    if(beforeDoor||mode==='roam'||mode==='inspect'){
      const previous=beforeDoor||{pose,inspection};
      returnInspection=previous.inspection?.kind==='window'?{...previous.inspection}:null;
      returnPose=returnInspection?{...previous.pose}:previous.inspection?.pose||{...previous.pose};
    }
    resetInspection();syncMode('workspace');
    const view=computerView();root.dataset.computerView=view;
    const [screenX,screenY,screenZ]=room.screen.position;
    return travel(view==='framed'?framedPose():jiangnanLook([screenX,screenY+.21,screenZ+1.165],room.screen.position,42),animate?850:0,()=>showComputer(view));
  }
  function leave(){abandonDoorExcursion();const previous=document.activeElement,rest=returnInspection;returnInspection=null;resetInspection();attachMonitor();syncMode(rest?'inspect':'roam');if(rest){inspection=rest;root.dataset.worldInspect=rest.kind;onInspect?.(rest.kind);if(rest.kind==='clock')magicClock?.show();}const pending=travel(returnPose,800);pending.then(()=>{if(!disposed&&[previous,document.body].includes(document.activeElement))renderer.domElement.focus({preventScroll:true});});return pending;}
  function outside(){abandonDoorExcursion();resetInspection();if(workspace.dataset.surface!=='monitor')attachMonitor();syncMode('roam');return travel(jiangnanLook([-.65,1.55,-2.08],[0,1.1,-20],62),1000);}
  const detailFamily=kind=>kind.startsWith('drawer:')||kind.startsWith('paper:')?'drawer':kind.startsWith('book:')?'books':kind.startsWith('record:')||kind==='vinyl'||kind==='speaker'?'records':kind==='spines'?'books':kind;
  function inspect(kind){
    const family=detailFamily(kind);
    if(!['coffee','books','records','drawer','clock','vase','espresso','cat','window','painting'].includes(family)||isBlocked()||!['roam','inspect'].includes(mode))return Promise.resolve(false);
    if(family==='cat'&&!resident?.loaded)return Promise.resolve(false);
    if(family!=='clock')magicClock?.hide();
    if(!inspection)inspection={pose:{...pose},kind};else inspection.kind=kind;
    if(family==='drawer'||drawers.length)room.setDrawer(family==='drawer'?kind:null);
    syncMode('inspect');root.dataset.worldInspect=kind;onInspect?.(kind);
    if(family==='cat')resident.attend(pose);
    if(family==='clock')magicClock.show();
    return travel(inspectionView(kind),family==='window'?1150:700);
  }
  function inspectionView(kind){
    const family=detailFamily(kind),portrait=camera.aspect<.8;
    if(family==='window')return jiangnanWindowView(camera.aspect);
    if(family==='painting'||family==='cat'){
      const close=family==='cat'?resident.view(camera.aspect):jiangnanArtworkView(camera.aspect);
      return jiangnanLook(close.position,close.target,close.fov);
    }
    if(family==='coffee'){
      const [x,y,z]=targets.coffee;
      return jiangnanLook([x-.09,y+.44,z+.88],[x+.02,y-(portrait?.058:0),z],portrait?43:38);
    }
    if(family==='books')return jiangnanLook([portrait?-1.05:-1.48,1.15,-.6],targets[kind]||targets.books,kind==='books'?49:38);
    if(family==='drawer'){
      const [x,y]=targets[kind];
      const narrow=camera.aspect<1.15;
      const aim=narrow?[x,y-.105,-1.17]:[x+.09,y,-1.19];
      const fov=Math.max(37,Math.atan(.305/(.84*camera.aspect))*360/Math.PI);
      return jiangnanLook([x+.08,y+.72,-.76],aim,fov);
    }
    if(family==='records'){
      // Leave the lower part of the frame for the controls. Fit the horn and
      // the rack across a narrow viewport without clipping the turntable.
      const distance=Math.max(1.58,Math.min(2.55,2.56/camera.aspect));
      const fov=Math.max(51,Math.atan(1.14/((distance-.15)*camera.aspect))*360/Math.PI);
      return jiangnanLook([-2.82+distance,1.78,-.51],[-2.82,portrait ? .50 : .83,-.53],fov);
    }
    if(family==='espresso')return jiangnanLook([-1.4,1.48,-1.55],targets.espresso,portrait?59:45);
    if(family==='clock')return jiangnanLook([-.31,1.55,-1.89],portrait?[-.92,1.42,-20]:[-.15,3.03,-20],portrait?64:49);
    return jiangnanLook([targets.vase[0]-.23,targets.vase[1]+.35,targets.vase[2]+1.38],targets.vase,portrait?54:39);
  }
  function restoreInspection(){if(!inspection)return Promise.resolve(false);const previous=inspection.pose,wasClock=inspection.kind==='clock',wasWindow=roomView();resetInspection();syncMode('roam');const pending=travel(previous,wasWindow?1000:650);if(wasClock)renderer.domElement.focus({preventScroll:true});return pending;}
  function syncRoomTime(){const day=roomTime.at();root.dataset.roomTime=JSON.stringify({...day,rate:10});audio?.setRainLevel(day.rain);magicClock?.update(day);wake();}
  function travelRoomTime(seconds){clockReturn=null;roomTime.travelTo(seconds,{persist:false});syncRoomTime();}
  function returnPresent(){
    if(quiet||reduced.matches){clockReturn=null;roomTime.returnNow();syncRoomTime();return;}
    const from=roomTime.at().unwrapped,target=roomTime.presentAt().unwrapped,span=((target-from+43200)%86400+86400)%86400-43200;
    clockReturn={from,span,at:performance.now()};wake();
  }
  function setQuiet(value){quiet=value;syncDoorStill();audio?.setQuiet(value);if(value){finishTravel();resident?.settle();}resident?.resetClock();publishResident();last=0;wake();}
  function publishObjects(force=false){
    if(!room)return;const state=room.snapshotObjects?.();if(!state)return;
    root.dataset.roomObjects=JSON.stringify(state);
    const switches=JSON.stringify([state.lamp,state.fan,state['shelf-light'],state['photo-light'],state.espresso]);
    if(force||switches!==lastSwitchState){
      lastSwitchState=switches;
      for(const kind of ['lamp','fan','shelf-light','photo-light']){
        objectControls.querySelector('[data-room-object="'+kind+'"]').setAttribute('aria-pressed',String(state[kind]));
      }
      root.dispatchEvent(new CustomEvent('space:roomobjects',{detail:state}));
    }
  }
  function toggleObject(kind){const state=room?.toggleObject?.(kind);if(state){renderer.shadowMap.needsUpdate=true;publishObjects(true);wake();}return state;}
  function selectRecord(id){return audio?.selectTrack(id);}
  function toggleMusic(){return audio?.toggle();}
  function publishResident(){
    if(!resident||disposed)return;
    const cat=resident.snapshot();root.dataset.catLoaded=String(cat.loaded);root.dataset.roomCat=JSON.stringify(cat);root.dataset.roomCatBreath=JSON.stringify(resident.breathing);
    if(cat.loaded){targets.cat=cat.target;root.dataset.worldTargets=JSON.stringify(targets);}
    const button=objectControls?.querySelector('[data-room-object="cat"]');
    if(button){const action=jiangnanCatAction(cat,pose,{inspecting:mode==='inspect'&&inspection?.kind==='cat'});button.dataset.roomCatAction=action;const label=action==='pet'?t('轻轻抚摸小猫','Gently pet the cat'):t('轻轻叫醒小猫','Gently call the cat');if(button.textContent!==label)button.textContent=label;}
  }
  function interactCat(kind='pet'){if(!resident?.loaded)return false;const result=resident.interact(kind,pose,{instant:quiet||reduced.matches,nearby:mode==='inspect',now:performance.now()/1000});publishResident();wake();return result;}
  function retreat(){if(mode==='inspect')return restoreInspection();if(mode==='workspace'&&computerView()==='framed'){onReturn?.();return true;}return false;}
  // A click frames the opening. Walking into the same doorway opens it
  // without taking the controls away or advancing the visitor to the edge.
  function restoreRoomFromDoor(){
    const back=doorReturn;doorReturn=null;
    const rest=back?.inspection||null;
    if(rest){inspection={...rest};root.dataset.worldInspect=rest.kind;onInspect?.(rest.kind);if(rest.kind==='clock')magicClock?.show();}else resetInspection();
    syncMode(rest?'inspect':'roam');
    const trigger=back?.focus?.isConnected?back.focus:back?.trigger;
    if(trigger?.isConnected&&!trigger.closest('[inert]')&&trigger.getClientRects().length)trigger.focus({preventScroll:true});
    else renderer.domElement.focus({preventScroll:true});
  }
  async function travelOrRecover(run,to,duration,flight){
    const arrived=await travel(to,duration,undefined,flight);
    if(!arrived&&excursion.check(run))escapeDoorExcursion();
    // A resolved camera promise can resume after the tab was hidden. The
    // narrative's visibility gate prevents it revealing the next beat unseen.
    return arrived&&excursion.check(run)&&await excursion.wait(run,0);
  }
  async function resumeCafe(run){
    audio?.setPerspective?.({music:1,rain:1});
    room?.door?.close?.();
    if(doorReturn&&!await travelOrRecover(run,doorReturn.pose,900))return;
    if(!excursion.check(run))return;
    restoreRoomFromDoor();
    excursion.advance(run,'indoor');
  }
  function returnFromDoor(){
    const run=excursion.token;
    if(!run||!excursion.advance(run,'returning'))return;
    void resumeCafe(run);
  }
  function escapeDoorExcursion(){
    const run=excursion.recover();
    if(!run)return false;
    void resumeCafe(run);
    return true;
  }
  function abandonDoorExcursion(){
    doorFade.setPhase('indoor',{instant:true});
    if(excursion.phase==='indoor')return false;
    excursion.abort();doorReturn=null;
    audio?.setPerspective?.({music:1,rain:1});
    room?.door?.close?.({immediate:true});
    return true;
  }
  function beginDoorExcursion(source=renderer.domElement,walking=false){
    if(isBlocked()||!visible()||!['roam','inspect'].includes(mode)||excursion.phase!=='indoor')return false;
    const run=excursion.begin();
    if(!run)return false;
    doorReturn={pose:{...pose},mode,inspection:inspection?{...inspection}:null,trigger:source instanceof Element?source:null,focus:document.activeElement instanceof Element&&document.activeElement!==document.body?document.activeElement:null};
    if(inspection)resetInspection();
    syncMode('excursion',walking);
    preparePassage();
    renderer.domElement.focus({preventScroll:true});
    audio?.setPerspective?.({music:.64,rain:1});
    void approachDoor(run,walking);
    return true;
  }
  async function approachDoor(run,walking){
    const poses=jiangnanDoorPoses(camera.aspect);
    if(!walking&&!await travelOrRecover(run,poses.rear,950))return;
    if(!excursion.check(run)||!excursion.advance(run,'opening'))return;
    room?.door?.open?.();
    if(!await excursion.wait(run,680))return;
    if(!excursion.check(run)||!excursion.advance(run,'threshold'))return;
    if(!walking)await travelOrRecover(run,jiangnanDoorPoses(camera.aspect).threshold,720);
  }
  function walkDoor(input,seconds){
    if(!atDoor())return;
    if(input.forward||input.right)doorReturn.tap=false;
    const next=passageStep(pose,doorReturn.tap?{forward:1,right:0}:input,seconds,JIANGNAN_DOOR);
    if(next.z<Math.min(.56,pose.z)){returnFromDoor();return;}
    applyPose(next);
    const {landing}=JIANGNAN_DOOR;
    if(next.z>=landing.z+landing.depth)stepOutOfDoor();
  }
  function stepOutOfDoor(){
    const run=excursion.token;
    if(!run||!excursion.advance(run,'falling'))return;
    audio?.setPerspective?.({music:.12,rain:.34});
    const flight=waterFall(pose,JIANGNAN_DOOR.waterY,1);
    void (async()=>{
      if(!await travelOrRecover(run,flight.at(flight.duration),flight.duration,flight))return;
      if(!excursion.check(run))return;
      doorReturn.contact={...pose};
      room?.door?.splash?.();
      if(!excursion.advance(run,'submerged'))return;
      if(await excursion.wait(run,800)&&excursion.check(run))crossWater(()=>excursion.check(run),escapeDoorExcursion);
    })();
  }
  function clearGestureState(){hover.glide=null;clearPointerFeedback();touchPoints.clear();pinchStart=0;pinchUsed=false;}
  function onVisibilityChange(){clearGestureState();visibility();}
  // A window can remove the clicked button before this event reaches the room.
  // Its original event path still records that the input began in the screen.
  const fromScreen=event=>event.composedPath().includes(workspace);
  const fromClock=event=>Boolean(magicClock&&event.composedPath().includes(magicClock.element));
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),direction=new THREE.Vector3();
  function action(object){for(let node=object;node;node=node.parent)if(node.userData.action)return node.userData.action;return null;}
  function notebookPoint(){
    const point=new THREE.Vector3(...targets.notebook).project(camera);
    if(Math.abs(point.x)>1 || Math.abs(point.y)>1 || Math.abs(point.z)>1)return null;
    const rect=renderer.domElement.getBoundingClientRect();
    return {x:rect.left+(1+point.x)*rect.width/2,y:rect.top+(1-point.y)*rect.height/2};
  }
  // In perspective the binding can be only a few pixels tall. Expand touch
  // near its centre only on an unclaimed tap, never through an occluder.
  function nearNotebook(press){
    const p=notebookPoint();
    return p && Math.hypot(press.clientX-p.x,press.clientY-p.y)<=22 &&
      targetAction(hit({clientX:p.x,clientY:p.y}))==='notebook';
  }
  function activate(kind,source=renderer.domElement){
    if(isBlocked()||!['roam','inspect'].includes(mode))return;
    // Pointerup can attach the live monitor before the browser emits click.
    // That same opening click must not immediately count as an outside click.
    if(source===renderer.domElement&&(['computer','seat','photo','notebook'].includes(kind)||kind.startsWith('photo:')))ignoreOpeningClick=true;
    if(kind==='computer'||kind==='seat')onComputer?.();
    else if(kind.startsWith('drawer:')){
      if(inspection?.kind===kind)restoreInspection();
      else onDetail?.(kind,source);
    }
    else if(kind.startsWith('paper:')){
      const [,app,index]=kind.split(':');
      const item=drawers.find(d=>d.app===app)?.items[index];
      if(item&&inspection?.kind==='drawer:'+app&&!moving){ignoreOpeningClick=true;onPaper?.(app,item.payload);}
    }
    else if(kind==='speaker'){
      toggleMusic();
      // Keep the keyboard menu's quick toggle in place. A tap on the horn
      // also brings the player into reach, without a second camera flight.
      if(inspection?.kind==='speaker')restoreInspection();
      else if(source===renderer.domElement&&!quiet&&detailFamily(inspection?.kind||'')!=='records')onDetail?.('speaker',source);
    }
    else if(kind==='vinyl'){
      if(root.dataset.roomSound!=='playing'&&root.dataset.roomSound!=='wanted'&&!quiet)toggleMusic();
      onDetail?.(kind,source);
    }
    else if(['lamp','fan','shelf-light','photo-light'].includes(kind))toggleObject(kind);
    else if(kind==='notebook')onNotebook?.(source,notebookPoint() || {x:innerWidth/2,y:innerHeight/2});
    else if(kind==='photo'||kind.startsWith('photo:')){const id=kind==='photo'?photos[0]?.id:kind.slice(6);if(photos.some(photo=>photo.id===id))onPhoto?.(id);}
    else if(kind==='window'&&inspection?.kind==='window')restoreInspection();
    else if(kind==='door')beginDoorExcursion(source);
    else if(kind==='clock'&&inspection?.kind==='clock')restoreInspection();
    else if(kind==='cat'||kind==='cat-bed'){
      interactCat(jiangnanCatAction(resident?.snapshot(),pose,{inspecting:mode==='inspect'&&inspection?.kind==='cat'}));
    }
    else if(kind?.startsWith('record:')){
      selectRecord(kind.slice(7));
      if(detailFamily(inspection?.kind||'')!=='records')onDetail?.('records',source);
    }
    else if(kind==='espresso'){toggleObject(kind);onDetail?.(kind,source);}
    else if(kind)onDetail?.(kind,source);
  }
  function hit(point){
    camera.updateMatrixWorld();
    const b=renderer.domElement.getBoundingClientRect();
    if(!b.width||!b.height)return null;
    pointer.set((point.clientX-b.left)/b.width*2-1,1-2*(point.clientY-b.top)/b.height);
    ray.setFromCamera(pointer,camera);
    // Pick the last presented room. The renderer already updates its matrices,
    // including the cat, before presenting a frame.
    const physical=ray.intersectObjects(room.group.children,true).find(({object})=>{
      if(!object.userData.action&&object.material?.transparent&&object.material.opacity<=.5)return false;
      for(let node=object;node;node=node.parent)if(!node.visible)return false;
      return true;
    });
    const cat=resident?.hit(ray);
    return cat&&(!physical||cat.distance<physical.distance)?{...cat,cat:true}:physical;
  }
  function targetAction(target){
    const kind=target?.cat?'cat':action(target?.object);
    if((kind==='cat'||kind==='cat-bed')&&!resident?.loaded)return null;
    // Near a single object, the rest of the scene acts as a way back.
    if(kind&&mode==='inspect'&&!roomView()&&detailFamily(kind)!==detailFamily(inspection.kind))return null;
    return kind;
  }
  function objectLabel(kind){
    if(!kind||kind==='door')return '';
    if(kind==='window'&&roomView()||kind==='clock'&&inspection?.kind==='clock')return t('回到咖啡馆','Back to the café');
    if(kind.startsWith('paper:')){
      const [,app,index]=kind.split(':');
      return drawers.find(d=>d.app===app)?.items[index]?.label||'';
    }
    if(kind.startsWith('drawer:')&&inspection?.kind===kind)return t('关上抽屉','Close drawer');
    if(kind.startsWith('photo:'))return photos.find(item=>item.id===kind.slice(6))?.title||'';
    if(kind.startsWith('book:'))return books.find(item=>item.id===kind.slice(5))?.title||'';
    if(kind.startsWith('record:'))return records.find(item=>item.id===kind.slice(7))?.title||'';
    if(kind==='speaker'){
      if(quiet)return t('关闭安静模式后可以播放音乐','Turn off quiet mode to play music');
      return root.dataset.roomSound==='playing'?t('暂停音乐','Pause music'):root.dataset.roomSound==='wanted'?t('取消载入','Cancel loading'):t('播放音乐','Play music');
    }
    const name=({'cat-bed':'cat',seat:'computer',vinyl:'records'})[kind]||kind;
    return objectControls.querySelector('[data-room-object="'+name+'"]')?.textContent||'';
  }
  function clearPointerFeedback(){
    picker.clear();
    const canvas=renderer?.domElement;
    if(!canvas)return;
    canvas.removeAttribute('title');delete canvas.dataset.pointing;delete canvas.dataset.looking;
  }
  const picker=createRoomPicker(point=>{
    if(disposed||moving||drag||!visible()||isBlocked()||!['roam','inspect'].includes(mode))return;
    const canvas=renderer.domElement,kind=targetAction(hit(point)),label=objectLabel(kind);
    const clickable=kind&&!(kind==='speaker'&&quiet);
    if(clickable&&!canvas.dataset.pointing)canvas.dataset.pointing='true';
    else if(!clickable)delete canvas.dataset.pointing;
    // Let the platform own tooltip delay, positioning and dismissal.
    if(label!==canvas.title)canvas.title=label;
  });
  const wheelRetreat=createRoomRetreatWheel();
  let lastScreenWheel=-Infinity;
  function retargetTravel(to){
    const previous=moving,motion=createJiangnanCameraMove(pose,to,{route:jiangnanWindowRoute(pose,to),duration:Math.max(250,previous.duration-previous.elapsed),velocity:previous.motion.velocityAt(previous.elapsed)});
    Object.assign(previous,{from:{...pose},to:{...to},motion,elapsed:0,started:performance.now(),duration:motion.duration});
  }
  // Turning in place changes the projection, not the ray from the eye to the
  // screen. Recheck animated occluders periodically and every time we move.
  const monitorSight={eye:new THREE.Vector3(),center:new THREE.Vector3(),at:-Infinity,blocked:false};
  function screenVisibility(){
    if(!cssObject)return;
    const {eye,center}=monitorSight,now=performance.now();
    center.fromArray(room.screen.position);
    camera.updateMatrixWorld();
    const front=camera.position.z>center.z+.03;
    if(front&&(!eye.equals(camera.position)||now-monitorSight.at>=120||room.door?.moving)){
      room.group.updateMatrixWorld();
      eye.copy(camera.position);monitorSight.at=now;
      direction.copy(center).sub(eye);
      const distance=direction.length();
      ray.set(eye,direction.normalize());
      monitorSight.blocked=ray.intersectObjects(room.group.children,true).some(({object,distance:depth})=>
        depth<distance-.025&&object.visible&&action(object)!=='computer'&&!object.material?.transparent);
    }
    const z=center.project(camera).z;
    cssObject.visible=front&&!monitorSight.blocked&&z<1&&z>-1;
    if(root.dataset.worldScreenVisible!==String(cssObject.visible))root.dataset.worldScreenVisible=String(cssObject.visible);
  }
  function resize(){
    if(disposed||!renderer)return;const width=root.clientWidth||innerWidth,height=root.clientHeight||innerHeight;
    const original=entry();
    const matchesPose=(p,view)=>p&&Object.keys(view).every(key=>Math.abs(p[key]-view[key])<1e-6);
    const atEntry=p=>matchesPose(p,original);
    // A reduced-motion change can finish the approach before ResizeObserver
    // runs. Reframe only the untouched shot, never a visitor's own footsteps.
    const atThreshold=mode==='excursion'&&!moving&&excursion.phase==='threshold'&&
      matchesPose(pose,jiangnanDoorPoses(camera.aspect).threshold);
    camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setPixelRatio(worldPixelRatio(width,height,devicePixelRatio,worldRenderBudget(renderer.getContext())));renderer.setSize(width,height);css.setSize(width,height);
    // Recompose an untouched opening shot on rotation, including its stored
    // return point. A visitor who already moved keeps their own viewpoint.
    if(atEntry(returnPose))returnPose=entry();
    for(const saved of [inspection,returnInspection,doorReturn,doorReturn?.inspection]){
      if(atEntry(saved?.pose))saved.pose=entry();
    }
    if(atEntry(moving?.to))retargetTravel(entry());
    else if(mode==='roam'&&!moving&&atEntry(pose))applyPose(entry());
    if(workspace?.dataset.surface==='desktop')Object.assign(workspace.style,{width:width+'px',height:height+'px'});
    else if(workspace?.dataset.surface==='computer'){applyPose(framedPose());screenBounds();}
    else if(mode==='excursion'&&moving&&['approaching','threshold'].includes(excursion.phase)){
      retargetTravel(jiangnanDoorPoses(camera.aspect)[excursion.phase==='threshold'?'threshold':'rear']);
    }
    else if(atThreshold)applyPose(jiangnanDoorPoses(camera.aspect).threshold);
    else if(moving&&mode==='workspace'&&computerView()==='framed')retargetTravel(framedPose());
    else if(roomView()){
      if(moving)retargetTravel(clampJiangnanWindowLook(moving.to,camera.aspect));
      else applyPose(clampJiangnanWindowLook(pose,camera.aspect));
    }
    else if(mode==='inspect'&&inspection){
      const view=inspectionView(inspection.kind);
      // Preserve the visitor's pan while rotating a phone near the clock.
      if(inspection.kind==='clock'&&!moving)applyPose({...pose,fov:view.fov});
      else if(moving)retargetTravel(view);
      else applyPose(view);
    }
    if(depthBlur)depthBlur.resize();surfaceChanged();wake();
  }
  function createDepthBlur(){
    const target=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,type:THREE.HalfFloatType});
    target.samples=renderer.capabilities.isWebGL2&&!Number.isFinite(worldRenderBudget(renderer.getContext()).maxPixels)?4:0;
    // Match WebGL2's 24-bit multisample depth buffer for a valid depth resolve.
    target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
    const uniforms={color:{value:target.texture},depth:{value:target.depthTexture},pixel:{value:new THREE.Vector2()},near:{value:camera.near},far:{value:camera.far},focusBack:{value:0}};
    const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:`
      #include <packing>
      varying vec2 vUv;
      uniform sampler2D color;
      uniform sampler2D depth;
      uniform vec2 pixel;
      uniform float near;
      uniform float far;
      uniform float focusBack;
      float distanceAt(vec2 uv){return -perspectiveDepthToViewZ(texture2D(depth,uv).x,near,far);}
      void main(){
        vec4 sharp=texture2D(color,vUv);
        float blur=smoothstep(focusBack,focusBack+.65,distanceAt(vUv));
        vec4 total=sharp;
        float weight=1.0;
        // Depth-gated disk samples never pull a sharp bezel into the scenery.
        for(int i=0;i<12;i++){
          float angle=float(i)*2.39996323;
          float radius=sqrt((float(i)+.5)/12.0)*11.0*blur;
          vec2 sampleUv=vUv+vec2(cos(angle),sin(angle))*pixel*radius;
          float sampleWeight=smoothstep(focusBack,focusBack+.12,distanceAt(sampleUv));
          total+=texture2D(color,sampleUv)*sampleWeight;weight+=sampleWeight;
        }
        gl_FragColor=mix(sharp,total/weight,blur);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    const geometry=new THREE.PlaneGeometry(2,2),postScene=new THREE.Scene(),postCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    postScene.add(new THREE.Mesh(geometry,material));
    for(const resource of [target,target.depthTexture,material,geometry])resources.add(resource);
    function resize(){const size=renderer.getDrawingBufferSize(new THREE.Vector2());target.setSize(size.x,size.y);uniforms.pixel.value.set(renderer.getPixelRatio()/size.x,renderer.getPixelRatio()/size.y);}
    resize();
    return {resize,render(){
      uniforms.focusBack.value=camera.position.z-room.screen.position[2]+.13;
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      const info={triangles:renderer.info.render.triangles,calls:renderer.info.render.calls};
      renderer.setRenderTarget(null);renderer.render(postScene,postCamera);return info;
    }};
  }
  function renderRoom(){
    const blurred=workspace.dataset.surface==='computer';root.dataset.computerDepthBlur=String(blurred);
    if(blurred){depthBlur??=createDepthBlur();return depthBlur.render();}
    renderer.render(scene,camera);return {triangles:renderer.info.render.triangles,calls:renderer.info.render.calls};
  }
  function reflectRoom(){
    clearTimeout(firstTimer);reflectionDone=true;const cube=new THREE.WebGLCubeRenderTarget(128),capture=new THREE.CubeCamera(.05,30,cube),generator=new THREE.PMREMGenerator(renderer),shadows=renderer.shadowMap.enabled;
    try{renderer.shadowMap.enabled=false;exterior.group.visible=false;capture.position.set(.1,1.45,-.2);scene.add(capture);capture.update(renderer,scene);const env=generator.fromCubemap(cube.texture);resources.add(env);room.group.traverse(o=>{const list=Array.isArray(o.material)?o.material:[o.material];for(const material of list)if(material?.isMeshStandardMaterial){material.envMap=env.texture;material.envMapIntensity=.35;material.needsUpdate=true;}});}catch{/* Direct practical lights remain usable without reflections. */}
    finally{capture.removeFromParent();cube.dispose();generator.dispose();exterior.group.visible=true;renderer.shadowMap.enabled=shadows;renderer.shadowMap.needsUpdate=true;}
  }
  // Sample five bands on the existing room clock, never on a separate timer.
  const bandEdges=[1,3,6,12,24,64];
  function updatePlayerMeter(){
    const bins=audio?.musicSpectrum();
    if(!bins)return;
    const bars=root.querySelectorAll('.room-records__meter i');
    bars.forEach((bar,index)=>{
      let peak=0;
      for(let bin=bandEdges[index];bin<bandEdges[index+1];bin++)peak=Math.max(peak,bins[bin]);
      bar.style.transform='scaleY('+Math.max(.09,peak/255).toFixed(2)+')';
    });
  }
  // A small camera pull-back from the lamp on arrival from the blog.
  // Offset only the rendered eye. The walk pose and saved return point always
  // stay at the exact entry coordinates, even when an input interrupts it.
  const homeLink=root.querySelector('.space-cafe__brand');
  let arriving=Boolean(homeLink && document.referrer && !location.hash && !location.search &&
    new URL(document.referrer).pathname===new URL(homeLink.href).pathname &&
    new URL(document.referrer).origin===location.origin && root.dataset.bootState==='loading');
  let arrivalStart;
  function settleArrival(){
    if(!arriving)return;
    arriving=false;
    renderPose(hover.view(pose));
  }
  function presentArrival(stamp){
    if(!arriving)return;
    if(quiet||reduced.matches||moving||mode!=='roam'||drag||keys.size||touchKeys.size)return settleArrival();
    if(root.dataset.bootState==='complete')arrivalStart??=stamp;
    const progress=arrivalStart==null?0:Math.max(0,(stamp-arrivalStart)/1050);
    if(progress>=1)return settleArrival();
    const weight=(1-progress)**3*(1+3*progress);
    const eye=hover.view(pose);
    renderPose({...eye,x:eye.x-Math.sin(eye.yaw)*.15*weight,
      y:eye.y-.036*weight,z:eye.z-Math.cos(eye.yaw)*.15*weight,fov:eye.fov-1.8*weight});
  }
  if(arriving)for(const event of ['keydown','wheel']){
    listen(root,event,settleArrival,{capture:true,passive:true,once:true});
  }
  function tick(stamp){
    frame=0;if(disposed||!visible())return;
    if(mode==='excursion'&&excursion.still!==Boolean(quiet||reduced.matches))syncDoorStill();
    const framed=mode==='workspace'&&workspace.dataset.surface==='computer';
    const environmentActive=!quiet&&!reduced.matches&&!isBlocked()&&(mode!=='workspace'||framed);
    // While reading at the desk, scenery keeps moving at a quieter 30fps.
    // Navigation remains disabled by workspace mode, and intentional travel
    // still receives the ordinary frame cadence.
    if(environmentActive&&!moving&&!keys.size&&!touchKeys.size&&last&&stamp-last<1000/(framed?30:60)-.8){frame=requestAnimationFrame(tick);return;}
    const elapsed=last?Math.max(0,(stamp-last)/1000):0,delta=Math.min(elapsed,.12);last=stamp;
    // Scenery is analytical; the resident owns its own bounded substeps.
    // Preserve visible wall time here even when a software-rendered frame is slow.
    if(environmentActive)environmentTime+=elapsed;
    room.driveLight?.sample(stamp,framed&&environmentActive);
    doorFade.update(elapsed,{at:stamp/1000,active:!isBlocked()});
    // Physics uses bounded steps; a deliberate camera flight uses visible wall
    // time. Otherwise a busy frame stretches a short approach into a long wait.
    if(moving){if(moving.started===null)moving.started=stamp-moving.elapsed;moving.elapsed=Math.max(0,stamp-moving.started);applyPose(moving.motion.at(moving.elapsed));if(moving.elapsed>=moving.duration)finishTravel();}
    else if((navigate()||mode==='excursion'&&atDoor())&&(keys.size||touchKeys.size||mode==='excursion'&&doorReturn.tap)){
      const has=(...codes)=>codes.some(c=>keys.has(c)||touchKeys.has(c));const input={forward:Number(has('KeyW','ArrowUp','forward'))-Number(has('KeyS','ArrowDown','back')),right:Number(has('KeyD','ArrowRight','right'))-Number(has('KeyA','ArrowLeft','left'))};
      if(mode==='excursion')walkDoor(input,delta);
      else{
        for(let left=delta;left>0;left-=.04)pose=jiangnanWalk(pose,input,Math.min(.04,left));
        applyPose(pose);
        // At the back wall the collision bound already clamps z. A forward
        // press after sidestepping into the opening must still reach the door.
        if(pose.z>1&&input.forward>0&&Math.cos(pose.yaw)<-.72&&
          pose.x>JIANGNAN_DOOR.opening.minX+.08&&pose.x<JIANGNAN_DOOR.opening.maxX-.08)beginDoorExcursion(renderer.domElement,true);
      }
    }
    if(mode==='excursion'&&excursion.phase==='submerged'&&doorReturn.contact){
      applyPose(submergedPose(doorReturn.contact,doorFade.value,1));
    }
    if(hover.glide&&canHover()){
      if(keys.size||touchKeys.size)hover.glide=null;
      else {
        const {dx,dy,done}=hover.glide(stamp);
        applyPose({...pose,yaw:pose.yaw-dx*.0035,pitch:Math.max(-.9,Math.min(.85,pose.pitch-dy*.003))});
        if(done)hover.glide=null;
      }
    }
    if(!canHover()){
      hover.glide=null;
      if(hover.active){hover.reset();renderPose(pose);}
      else if(hover.pending)hover.reset();
    }
    else if(hover.pending){
      hover.advance(delta);renderPose(hover.view(pose));
    }
    if(arriving)presentArrival(stamp);
    if(clockReturn){const progress=Math.min(1,(stamp-clockReturn.at)/1400),eased=progress*progress*(3-2*progress);roomTime.travelTo(clockReturn.from+clockReturn.span*eased+(stamp-clockReturn.at)/1000*10,{persist:false});if(progress===1){roomTime.returnNow();clockReturn=null;}}
    const day=roomTime.at();
    const light=exterior.light?.(day,environmentTime,quiet||reduced.matches)??day;
    room.update(environmentTime,light);
    const windowMoved=roomLights.update(light);
    const windowKey=roomLights.moon;
    if(room.shadowRefresh?.(windowKey?.castShadow?windowKey.shadow:null)||windowMoved)renderer.shadowMap.needsUpdate=true;
    exterior.update(environmentTime,{...light,still:quiet||reduced.matches,windowFocus:roomView()});
    exterior.drift?.(environmentTime,light);
    const festive=Boolean(exterior.festival)&&day.month===day.currentMonth;
    exterior.town?.(environmentTime,light,festive);
    exterior.landing?.(environmentTime,light,camera.aspect,exterior.vistaMode.startsWith('image'),quiet||reduced.matches);
    exterior.festival?.(environmentTime,{daylight:light.daylight,celebrate:festive,still:quiet||reduced.matches});
    magicClock?.update(day);
    if(standbyClock?.isConnected&&standbyClock.textContent!==day.label)standbyClock.textContent=day.label;
    root.dataset.roomTime=JSON.stringify({...day,rate:10});resident?.setRoutine(day.catRoutine);
    const windowButton=objectControls.querySelector('[data-room-object="window"]'),windowText=day.snow>.1?t('看看窗外的雪','Watch the snow'):day.rain>.1?t('看看窗外的雨','Watch the rain'):t('看看窗外的风景','Look out the window');
    if(windowButton.textContent!==windowText)windowButton.textContent=windowText;
    if(resident){resident.update(delta,{interactionSeconds:elapsed,breathingSeconds:elapsed,ambient:environmentActive,active:environmentActive&&(mode==='roam'||roomView()||inspection?.kind==='clock'),interactive:environmentActive&&mode==='inspect'&&resident.pending});publishResident();}
    if(frames%3===0){
      publishObjects();
      if(environmentActive&&mode==='inspect'&&inspection&&detailFamily(inspection.kind)==='records'&&root.dataset.roomSound==='playing')updatePlayerMeter();
    }
    const readyMaps=Number(root.dataset.worldPbrMaps)>=5||performance.now()-startTime>2200;
    // Asset callbacks and the existing material timer wake this pending frame.
    // Do not spend software-GPU work on a scene that cannot yet finish boot.
    if(firstPending&&(!readyMaps||exterior.vistaMode==='loading')){last=0;return;}
    // Entry may paint early; its one reflection waits for complete materials.
    const reflectionReady=Number(root.dataset.worldPbrMaps)>=12||performance.now()-startTime>2200;
    // A cubemap renders the room six more times. Never charge that work to the
    // first ready frame or terminal fade, even when textures arrive together.
    if(!reflectionDone&&reflectionReady&&!firstPending&&root.dataset.bootState==='complete')reflectRoom();
    let info;try{screenVisibility();info=renderRoom();css.render(scene,camera);}catch(error){renderer.setRenderTarget(null);onFailure?.({code:'render'});settleFirst(false);return;}
    root.dataset.worldFrames=String(++frames);root.dataset.worldTriangles=String(info.triangles);root.dataset.worldDraws=String(info.calls);root.dataset.worldRenderedMode=mode;root.dataset.worldVista=exterior.vistaMode||'geometry';
    root.dataset.roomBoatPose=JSON.stringify([+exterior.boat.position.x.toFixed(3),+exterior.boat.position.y.toFixed(3),+exterior.boat.position.z.toFixed(3)]);root.dataset.roomBoat='ready';root.dataset.worldEnvironmentTime=environmentTime.toFixed(3);
    root.dataset.roomBoatHeading=exterior.boat.rotation.y.toFixed(4);
    // Do not reveal an older environment while the selected window image loads.
    // Its explicit failure fallback may enter; optional images never own boot.
    if(readyMaps&&exterior.vistaMode!=='loading'){root.dataset.worldReady='true';settleFirst(true);}
    // Camera and asset callbacks may already have called wake() in this
    // frame. Never leave an untracked second loop running across a visit.
    if(!disposed&&(moving||hover.pending||clockReturn||environmentActive||doorFade.pending&&!isBlocked()||navigate()&&(keys.size||touchKeys.size)||mode==='excursion'&&atDoor()&&(keys.size||touchKeys.size||doorReturn.tap))){
      if(!frame&&visible())frame=requestAnimationFrame(tick);
    }else last=0;
  }
  function visibility(){doorFade.setActive(visible()&&!isBlocked(),{at:performance.now()/1000});excursion.setPaused(!visible());stop();keys.clear();touchKeys.clear();drag=null;recenterHover();if(!visible()){magicClock?.settle();if(clockReturn){clockReturn=null;roomTime.returnNow();syncRoomTime();}}else wake();}
  function dispose(){
    if(disposed)return;disposed=true;clearPointerFeedback();stop();stopWeather?.();magicClock?.dispose();clockReturn=null;excursion.dispose();doorWater=null;doorFade.dispose();doorExit?.remove();doorExit=null;doorReturn=null;cancelTravel();clearTimeout(firstTimer);abort.abort();observer?.disconnect();blockedObserver?.disconnect();hiddenObserver?.disconnect();audio?.dispose();resident?.dispose();
    delete root.dataset.newYear;
    cssObject?.removeFromParent();for(const [node,anchor] of anchors)if(anchor.isConnected){movePreservingState(anchor.parentNode,node,anchor);anchor.remove();}workspace?.remove();computerExpand?.remove();for(const {button} of caseButtons)button.remove();pbr?.dispose();for(const object of resources)object.dispose?.();for(const map of textures)map.dispose();renderer?.dispose();renderer?.forceContextLoss();host?.remove();settleFirst(false);
    if(outsideButton)outsideButton.textContent=outsideLabel;
    clearScreenBounds();surfaceChanged();
    for(const key of ['worldRenderer','worldScreenVisible','worldScreenPreview','worldTargets','worldEnvironmentTime','roomBoat','roomBoatPose','roomBoatHeading','computerDepthBlur','worldVista','roomObjects','roomCat','roomCatBreath','catLoaded','roomTime','roomDoorState','roomDoorStill'])delete root.dataset[key];
  }
  try {
    renderer=roomRenderer({antialias:true,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
    const budget=worldRenderBudget(renderer.getContext()),software=Number.isFinite(budget.maxPixels);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
    reflectionDone=software;
    scene=new THREE.Scene();scene.background=new THREE.Color('#192a3c');scene.fog=new THREE.FogExp2('#273d50',.019);camera=new THREE.PerspectiveCamera(63,1,.04,160);camera.rotation.order='YXZ';
    host=document.createElement('div');host.className='space-world space-world--jiangnan';root.prepend(host);renderer.domElement.className='space-world__canvas';renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-label',t('三维咖啡馆。拖动环视，方向键或 WASD 行走，点击电脑、手记和相框。','3D café. Drag to look, arrows or WASD to walk. Click the Mac, journal or photograph.'));renderer.domElement.setAttribute('aria-describedby','jiangnan-controls');host.append(renderer.domElement);
    doorWater=surfaceWater;doorWater.style.opacity='0';root.dataset.roomDoorState='indoor';syncDoorStill();
    doorExit=document.createElement('button');doorExit.type='button';doorExit.className='space-cafe-door-exit';doorExit.setAttribute('aria-label',t('回到房间','Return to the room'));doorExit.textContent='↶';listen(doorExit,'click',escapeDoorExcursion);root.append(doorExit);
    const guidance=document.createElement('p');guidance.id='jiangnan-controls';guidance.className='jiangnan-guidance';guidance.textContent=t('按 Tab 浏览物件，用上下方向键选择，按回车使用，按 Esc 返回。','Tab to browse objects, up or down to choose, Enter to use, Escape to return.');host.append(guidance);
    objectControls=document.createElement('nav');objectControls.className='jiangnan-object-controls';objectControls.setAttribute('aria-label',t('房间里的物件','Objects in the room'));host.append(objectControls);
    listen(objectControls,'keydown',event=>{
      if(event.defaultPrevented||event.isComposing||event.keyCode===229||!navigate()||excursion.phase!=='indoor')return;
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();renderer.domElement.focus({preventScroll:true});return;
      }
      if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
      const items=[...objectControls.querySelectorAll('button:not(:disabled)')],index=items.indexOf(event.target);
      if(index<0)return;
      event.preventDefault();event.stopPropagation();
      const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
      items[next].focus();
    });
    const objects=[
      ['computer',t('使用桌上的电脑','Use the Mac')],
      ['photo',t('查看相框里的照片','View the framed photograph')],
      ['speaker',t('播放或暂停音响','Play or pause the speaker')],
      ['records',t('挑选一张唱片','Choose a record')],
      ...drawers.map(d=>['drawer:'+d.app,t('打开抽屉 · ','Open drawer · ')+d.title]),
      ['lamp',t('开关桌灯','Switch the desk lamp')],
      ['photo-light',t('开关照片墙照明','Switch the photo wall light')],
      ['fan',t('开关风扇','Switch the fan')],
      ['shelf-light',t('开关书架照明','Switch the shelf lights')],
      ['notebook',t('翻开熊的手记','Open Bear’s journal')],
      ['coffee',t('看看桌上的咖啡','Look at the coffee')],
      ['vase',t('看看窗边的花瓶','Look at the vase')],
      ['books',t('走近书架','Browse the bookshelf')],
      ['clock',t('看看木摆钟','Look at the pendulum clock')],
      ['espresso',t('使用咖啡机','Use the espresso machine')],
      ['cat',t('轻轻叫醒小猫','Gently call the cat')],
      ['door',t('打开后门','Open the back door')],
      ['painting',t('近看《主路与支路》','View Main Path and Byways')],
      ['window',t('看看窗外的雨','Watch the rain')],
    ];
    for(const [kind,label] of objects){
      const button=document.createElement('button');
      button.type='button';button.dataset.roomObject=kind;button.textContent=label;
      listen(button,'click',()=>activate(kind,button));
      objectControls.append(button);
    }
    const speakerControl=objectControls.querySelector('[data-room-object="speaker"]');
    listen(root,'space:roomaudio',event=>{
      speakerControl.disabled=event.detail?.quiet??quiet;
      speakerControl.setAttribute('aria-pressed',String(event.detail?.playing??root.dataset.roomSound==='playing'));
      picker.refresh();
    });
    css=new CSS3DRenderer();css.domElement.className='space-world__css';css.domElement.style.pointerEvents='none';host.append(css.domElement);
    root.dataset.worldRenderer='jiangnan';root.dataset.worldTheme='jiangnan';root.dataset.worldTargets=JSON.stringify(targets);root.dataset.worldPbrMaps='0';root.dataset.worldTravel='false';
    pbr=createWorldMaterials({base:materialBase,renderer,resources,textures,isDisposed:()=>disposed,wake,root});
    roomLights=createJiangnanRoomLights({THREE,scene,resources,software});
    photos=JSON.parse(root.querySelector('[data-space-catalog]').textContent).photos||[];
    room=buildJiangnanRoom({scene,pbr,resources,textures,wake,photos,books,records,drawers,zh,shadowSize:budget.shadowSize,isDisposed:()=>disposed,buildDoor:buildJiangnanDoor,createLightRamp:createPracticalLightRamp,isStill:()=>quiet||reduced.matches});Object.assign(targets,room.targets);root.dataset.worldTargets=JSON.stringify(targets);publishObjects(true);
    magicClock=mountSeasonClock({root,zh,getTime:()=>roomTime.at(),onGrab:()=>{clockReturn=null;roomTime.hold();syncRoomTime();},onTravel:travelRoomTime,onSeason:choice=>{
      clockReturn=null;
      roomTime.changeSeason(choice);
      if(Number.isFinite(choice.minutes)){
        const day=roomTime.at();
        roomTime.travelTo(roomMidnight(day)+choice.minutes*60);
      }
      syncRoomTime();
    },onCommit:()=>{roomTime.commit();syncRoomTime();},onPresent:returnPresent,onClose:restoreInspection});
    resident=createJiangnanResident({scene,wake,grounding:room.catSupport,onChange:code=>{root.dataset.catState=code;onCat?.(code);wake();}});resident.ready.then(loaded=>{if(disposed)return;publishResident();onCat?.(loaded?'ready':'unavailable');wake();});
    const nightAssets=JSON.parse(root.querySelector('[data-cafe-catalog]').textContent).night,vistaMode=new URLSearchParams(location.search).get('vista')==='geometry'?'geometry':'image';
    const town=vistaMode==='image'?buildTown(THREE,textures,software):null;
    exterior=buildJiangnanExterior({scene,pbr,resources,textures,software,streetTexture:town?.texture,streetLights:town?.lights,vistaAsset:nightAssets.vista,vistaPreview:nightAssets.vistaPreview,dayVistaAsset:nightAssets.dayVista,continuationAsset:nightAssets.continuation,vistaMode,wake,isDisposed:()=>disposed,onDiagnostic});root.dataset.worldVista=exterior.vistaMode;
    exterior.town=town?.update;
    if(town)exterior.landing=buildLanding(THREE,exterior.group,resources,textures,software);
    exterior.light=createSeasonLight();
    exterior.drift=buildRiverDrift(THREE,exterior.group,resources,software);
    if(festivalVisit()){
      root.dataset.newYear='true';
      exterior.festival=decorateRiver(THREE,exterior.group,resources);
    }
    if(room.soundTarget){targets.speaker=[...room.soundTarget];root.dataset.worldTargets=JSON.stringify(targets);}
    if(software)room.group.traverse(o=>{if(o.isPointLight)o.castShadow=false;});
    workspace=document.createElement('div');workspace.className='space-spatial-screen jiangnan-workspace';workspace.setAttribute('aria-label','CUBXXW OS');
    // Clipping a CSS3DObject itself breaks Chromium's transformed hit testing.
    // A flat inner viewport clips the exact same live nodes to the glass.
    const viewport=document.createElement('div');viewport.className='jiangnan-workspace__viewport';workspace.append(viewport);root.append(workspace);
    for(const node of [root.querySelector('[data-space-windows]'),root.querySelector('[data-space-snap]'),root.querySelector('.space-bottom'),root.querySelector('.space-menu')]){const anchor=document.createComment('jiangnan workspace return');node.before(anchor);anchors.push([node,anchor]);movePreservingState(viewport,node);}
    const drive=caseButton('drive-lip',t('打开所有应用','Show all apps'));
    drive.dataset.spaceLaunchpadTrigger='';
    drive.setAttribute('aria-haspopup','dialog');
    caseButton('power-seat',t('回到书房','Return to the study'));
    computerExpand=document.createElement('button');computerExpand.type='button';computerExpand.className='jiangnan-computer-expand';computerExpand.dataset.computerDisplay='expanded';computerExpand.textContent=t('放大屏幕','Enlarge screen');root.append(computerExpand);
    attachMonitor();
    // Phone Finder uses a tall single-window layout. Until the first visit,
    // give the physical 16:10 display the same clock as the wall instead of
    // squeezing that layout into the case. The live app nodes stay mounted.
    if(root.dataset.worldScreenPreview==='live'){
      standbyClock=document.createElement('time');
      standbyClock.className='jiangnan-resting-clock';
      standbyClock.textContent=roomTime.at().label;
      workspace.append(standbyClock);
    }
    const catalog=JSON.parse(root.querySelector('[data-cafe-catalog]').textContent);
    firstFrame.then(painted=>{if(!painted||disposed)return;exterior.loadOptional();audio=mountRoomAudio({root,assets:{...catalog.night,ambience:catalog.night.rain||catalog.night.ambience},tracks:records,zh,defaultEnabled:true,independentAmbience:true,backgroundPlayback:true,initialQuiet:quiet,embedded:true,onStateChange:state=>{room.setAudioState?.(state);publishObjects();root.dispatchEvent(new CustomEvent('space:roomaudio',{detail:state}));wake();}});stopWeather=watchJiangnanWeather(roomTime,day=>{audio.setRainLevel(day.rain);root.dataset.roomTime=JSON.stringify({...day,rate:10});wake();});if(audio.credits)root.querySelector('[data-mac-panel="help"]')?.append(audio.credits);});
    listen(root,'bear:workspace-change',event=>{
      if(event.detail?.type==='open'&&workspace.dataset.surface==='computer'&&!quiet&&!reduced.matches)room.driveLight.start(performance.now());
    });
    listen(root,'click',event=>{const button=event.target.closest('[data-computer-display]');if(button)changeComputerView(button.dataset.computerDisplay);});
    if(outsideButton)outsideButton.textContent=t('去窗边看看 ↗','Window view ↗');onCat?.('loading');
    listen(renderer.domElement,'pointerdown',event=>{
      hover.glide=null;
      if(drag||isBlocked()||(!['roam','inspect'].includes(mode)&&!atDoor())||event.button!==0||event.isPrimary===false||touchPoints.size>1)return;
      picker.clear();renderer.domElement.removeAttribute('title');hover.hold();
      drag=beginRoomPointer(event);
      // Pick against the displayed eye before settling the opening camera.
      // A miss is also final, even if the next frame puts an object there.
      if(arriving){
        drag.arrivalHit=hit(drag);
        if(event.pointerType==='touch'&&!targetAction(drag.arrivalHit)){
          drag.arrivalNotebook=Boolean(nearNotebook(drag));
        }
        settleArrival();
      }
      renderer.domElement.setPointerCapture(event.pointerId);
    });
    listen(renderer.domElement,'pointermove',event=>{
      if(!drag){
        if(event.pointerType!=='touch'&&event.buttons===0)picker.move(event);
        if(event.pointerType==='mouse'&&event.buttons===0&&hoverPointer.matches&&canHover()){
          const bounds=renderer.domElement.getBoundingClientRect();
          hover.aim(2*(event.clientX-bounds.left)/bounds.width-1,1-2*(event.clientY-bounds.top)/bounds.height);
          if(hover.pending)wake();
        }
        return;
      }
      const movement=drag.move(event);
      if(!movement||!canLook())return;
      const {dx,dy}=movement;
      if(!renderer.domElement.dataset.looking)renderer.domElement.dataset.looking='true';
      cancelTravel();
      if(atDoor()){
        doorReturn.tap=false;
        const yaw=Math.atan2(Math.sin(pose.yaw-Math.PI),Math.cos(pose.yaw-Math.PI));
        applyPose({...pose,yaw:Math.PI+Math.max(-1.1,Math.min(1.1,yaw-dx*.0035)),pitch:Math.max(-1.2,Math.min(.6,pose.pitch-dy*.003))});
        wake();return;
      }
      const looking={...pose,yaw:pose.yaw-dx*(roomView()? .0026 : .0035),pitch:Math.max(-.9,Math.min(.85,pose.pitch-dy*(roomView()? .0022 : .003)))};
      const eye=roomView()?jiangnanWindowView(camera.aspect):null,atWindow=eye&&Math.hypot(pose.x-eye.x,pose.z-eye.z)<.12;
      applyPose(atWindow?clampJiangnanWindowLook(looking,camera.aspect):looking);wake();
    });
    listen(renderer.domElement,'pointerleave',()=>{if(!drag){clearPointerFeedback();recenterHover();}});
    listen(renderer.domElement,'pointerup',event=>{
      if(drag?.id!==event.pointerId)return;
      const press=drag;drag=null;
      if(renderer.domElement.hasPointerCapture(event.pointerId))renderer.domElement.releasePointerCapture(event.pointerId);
      delete renderer.domElement.dataset.looking;
      recenterHover();
      if(isBlocked())return;
      const tapped=press.isTap(event)&&!pinchUsed;
      if(!tapped&&!pinchUsed&&canHover()){
        hover.glide=press.glide(event);
        if(hover.glide)wake();
      }
      if(atDoor()){
        const first=doorReturn.openingTap;
        const repeated=first&&event.timeStamp-first.timeStamp<480&&Math.hypot(press.clientX-first.clientX,press.clientY-first.clientY)<24;
        if(tapped&&!repeated){doorReturn.tap=!doorReturn.tap;wake();}
        return;
      }
      if(tapped){
        // Hit the original contact point so a thumb rolling on release cannot
        // open a neighbouring photograph or turn a lamp tap into a window tap.
        const target='arrivalHit' in press?press.arrivalHit:hit(press),kind=targetAction(target);
        if(kind){
          activate(kind);
          if(kind==='door'&&doorReturn)doorReturn.openingTap={timeStamp:event.timeStamp,clientX:press.clientX,clientY:press.clientY};
        }
        else if(mode==='inspect')restoreInspection();
        else if(event.pointerType==='touch' && (press.arrivalNotebook??nearNotebook(press)))activate('notebook');
        else if(navigate()&&event.pointerType==='touch'&&Math.abs(target?.point.y)<.06)travel(jiangnanDestination(pose,target.point),650);
      }
      if(event.pointerType!=='touch'&&!moving)picker.move(event,{defer:tapped});
    });
    listen(root,'click',event=>{if(ignoreOpeningClick){ignoreOpeningClick=false;return;}if(mode==='workspace'&&computerView()==='framed'&&!fromScreen(event)&&!event.target.closest('dialog,[data-space-launchpad-trigger],[data-space-menu-trigger],.space-menu,.jiangnan-computer-expand,.jiangnan-object-controls'))retreat();});
    listen(root,'wheel',event=>{
      // Scrolling a document can continue after the pointer crosses the
      // bezel. Keep the tail of this gesture out of the room's exit control.
      if(fromScreen(event)||(mode==='workspace'&&event.timeStamp-lastScreenWheel<160)){
        lastScreenWheel=event.timeStamp;return;
      }
      if(isBlocked()||fromClock(event)||event.target.closest('.space-object-detail'))return;
      if((mode==='inspect'||mode==='workspace'&&computerView()==='framed')&&wheelRetreat(event)){
        event.preventDefault();retreat();
      }
    },{passive:false});
    listen(root,'pointerdown',event=>{
      if(event.pointerType!=='touch'||isBlocked()||fromClock(event))return;
      const inPanel=fromScreen(event)||Boolean(event.target.closest('.space-object-detail,.jiangnan-object-controls'));
      touchPoints.set(event.pointerId,{x:event.clientX,y:event.clientY,inPanel});
      if(touchPoints.size===2){
        const [a,b]=[...touchPoints.values()];
        pinchStart=a.inPanel||b.inPanel?0:Math.hypot(a.x-b.x,a.y-b.y);
        pinchUsed=false;drag=null;clearPointerFeedback();
      }
    },{capture:true});
    listen(root,'pointermove',event=>{
      const point=touchPoints.get(event.pointerId);
      if(!point)return;
      point.x=event.clientX;point.y=event.clientY;
      if(touchPoints.size!==2||!pinchStart||pinchUsed)return;
      const [a,b]=[...touchPoints.values()];
      if(Math.hypot(a.x-b.x,a.y-b.y)<pinchStart*.78&&(mode==='inspect'||mode==='workspace'&&computerView()==='framed')){
        pinchUsed=true;event.preventDefault();retreat();
      }
    },{capture:true,passive:false});
    for(const type of ['pointerup','pointercancel'])listen(root,type,event=>{
      if(!touchPoints.delete(event.pointerId))return;
      if(!touchPoints.size){pinchStart=0;queueMicrotask(()=>{pinchUsed=false;});}
    },{capture:true});
    listen(root,'space:readingpage',event=>{readingPage=Boolean(event.detail.active);clearGestureState();visibility();resident?.resetClock();});
    for(const type of ['pointercancel','lostpointercapture'])listen(renderer.domElement,type,event=>{
      if(drag?.id!==event.pointerId)return;
      drag=null;clearPointerFeedback();recenterHover();
    });
    listen(document,'keydown',event=>{if(event.key!=='Escape'||excursion.phase==='indoor'||root.dataset.waterPassage)return;if(escapeDoorExcursion())event.preventDefault();});
    listen(document,'keydown',event=>{
      if(event.defaultPrevented||event.isComposing||event.keyCode===229||(!navigate()&&!doorInput())||event.metaKey||event.ctrlKey||event.altKey||event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
      if(event.code==='KeyF'){event.preventDefault();root.querySelector('[data-space-fullscreen]')?.click();return;}
      if(event.target.closest('.jiangnan-object-controls'))return;
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)){
        event.preventDefault();if(event.repeat&&!keys.has(event.code))return;if(!doorInput())cancelTravel();keys.add(event.code);wake();
      }
    });
    listen(document,'keyup',event=>keys.delete(event.code));listen(window,'blur',()=>{keys.clear();touchKeys.clear();drag=null;clearGestureState();recenterHover();});
    for(const button of root.querySelectorAll('[data-world-walk]')){listen(button,'pointerdown',event=>{if(!navigate()&&!doorInput())return;event.preventDefault();if(!doorInput())cancelTravel();touchKeys.add(button.dataset.worldWalk);button.setPointerCapture(event.pointerId);wake();});for(const name of ['pointerup','pointercancel','lostpointercapture'])listen(button,name,()=>touchKeys.delete(button.dataset.worldWalk));}
    listen(document,'visibilitychange',onVisibilityChange);listen(reduced,'change',()=>{syncDoorStill();if(reduced.matches){finishTravel();resident?.settle();}resident?.resetClock();publishResident();last=0;wake();});listen(renderer.domElement,'webglcontextlost',event=>{event.preventDefault();stop();onFailure?.({code:'context-lost'});settleFirst(false);});
    hiddenObserver=new MutationObserver(onVisibilityChange);hiddenObserver.observe(root,{attributes:true,attributeFilter:['hidden']});
    blockedObserver=new MutationObserver(()=>{doorFade.setActive(visible()&&!isBlocked(),{at:performance.now()/1000});if(isBlocked()&&!root.dataset.waterPassage){keys.clear();touchKeys.clear();drag=null;clearGestureState();escapeDoorExcursion();}wake();});blockedObserver.observe(root,{attributes:true,subtree:true,attributeFilter:['open','hidden','data-water-passage']});
    observer=new ResizeObserver(resize);observer.observe(root);pose=entry();returnPose={...pose};applyPose(pose);syncMode('roam');resize();renderer.shadowMap.needsUpdate=true;
    firstTimer=setTimeout(wake,2300);wake();
  } catch(error){dispose();throw error;}
  return {firstFrame,start,focus,leave,outside,inspect,restoreInspection,setQuiet,wake,toggleObject,selectRecord,toggleMusic,setTheme(){return true;},interactCat,get mode(){return mode;},dispose};
}
