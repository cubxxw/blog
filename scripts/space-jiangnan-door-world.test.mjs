import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import {waterFall,passageStep} from '../assets/js/space/water-passage.mjs';
import {createJiangnanDoorExcursion, jiangnanDoorPoses, JIANGNAN_DOOR} from '../assets/js/space/jiangnan-door-state.mjs';
import {createJiangnanDoorFade} from '../assets/js/space/jiangnan-door-fade.mjs';
import {jiangnanLook} from '../assets/js/space/jiangnan-state.mjs';
import {jiangnanWindowRoute} from '../assets/js/space/jiangnan-window-view.mjs';

// Exercise the actual world's async narrative. GPU travel, DOM and audio are
// boundaries; the production functions and state controller run unchanged.
const {parse}=createRequire(import.meta.url)('acorn');
const source=readFileSync(new URL('../assets/js/space/world-jiangnan.js',import.meta.url),'utf8');
const syntax=parse(source,{ecmaVersion:'latest',sourceType:'module'});
const body=syntax.body.find(node=>node.type==='ExportNamedDeclaration'&&node.declaration?.id?.name==='createCafeWorld').declaration.body.body;
const fn=name=>{const node=body.find(node=>node.type==='FunctionDeclaration'&&node.id.name===name);assert.ok(node,name);return source.slice(node.start,node.end);};
const functions=['syncMode','resetInspection','syncDoorStill','walkDoor','restoreRoomFromDoor','travelOrRecover','resumeCafe',
  'returnFromDoor','escapeDoorExcursion','abandonDoorExcursion','beginDoorExcursion','approachDoor','stepOutOfDoor','focus','leave','restoreInspection'];
const originalPose={x:.5,y:1.34,z:1.25,yaw:.8,pitch:.1,fov:48};

function fixture({inspectionKind=null,viewPose=originalPose,inspectionPose=originalPose,physicalDoor=null}={}) {
  let now=0,id=0; const timers=new Map(), mixes=[], doorActions=[], nodes=[];
  const document={};
  class Element extends EventTarget {
    constructor(tag='div') {super();this.tagName=tag;this.children=[];this.dataset={};this.classList={add(){},toggle(){}};this.isConnected=true;nodes.push(this);}
    append(...nodes){this.children.push(...nodes);}
    setAttribute(){} closest(){return null;} getClientRects(){return [{}];}
    remove(){this.isConnected=false;}
    querySelector(selector){return this.children.flatMap(node=>[node,...node.children]).find(node=>node.tagName===selector)||null;}
    focus(){document.activeElement=this;}
  }
  document.body=new Element('body');document.createElement=tag=>new Element(tag);document.activeElement=new Element('button');
  const originalFocus=document.activeElement,root=new Element(),canvas=new Element('canvas'),workspace=new Element(); root.hidden=false;workspace.dataset.surface='monitor';
  const schedule=(callback,delay)=>{const key=++id;timers.set(key,{at:now+delay,callback});return key;};
  const runtime=`
    let pose={...initialPose},mode=initialInspection?'inspect':'roam',inspection=initialInspection?{kind:initialInspection,pose:{...inspectionPose}}:null;
    let doorReturn=null,quiet=false,drag=null,moving=null,disposed=false;
    let returnPose={x:1.2,y:1.34,z:1.65,yaw:0,pitch:0,fov:48},returnInspection=null;
    const keys=new Set(),touchKeys=new Set();
    const doorFade=makeFade({still:()=>quiet||reduced.matches});
    const excursion=makeMachine({onPhase:phase=>{root.dataset.roomDoorState=phase;},still:()=>quiet||reduced.matches});
    async function travel(to,duration,finish){await Promise.resolve();pose={...to};finish?.();return true;}
    const atDoor=()=>excursion.phase==='threshold',applyPose=p=>{pose=p;};
    const roomView=()=>inspection?.kind==='window';
    ${functions.map(fn).join('\n')}
    ({begin:beginDoorExcursion,step:stepOutOfDoor,back:returnFromDoor,escape:escapeDoorExcursion,abort:abandonDoorExcursion,
      focus,leave,inspectBack:restoreInspection,
      pause(value){excursion.setPaused(value);},
      setStill(value){quiet=value;syncDoorStill();},
      get phase(){return excursion.phase;},get mode(){return mode;},get pose(){return pose;},walk(forward,seconds){walkDoor({forward,right:0},seconds);},get inspection(){return inspection;},
      dispose(){disposed=true;excursion.dispose();doorReturn=null;}
    });`;
  const camera={aspect:1.6};
  const world=runInNewContext(runtime,{initialPose:viewPose,inspectionPose,initialInspection:inspectionKind,root,document,Element,workspace,
    makeMachine:options=>createJiangnanDoorExcursion({...options,now:()=>now,setTimer:schedule,clearTimer:key=>timers.delete(key)}),
    makeFade:createJiangnanDoorFade,
    preparePassage(){},crossWater(){doorActions.push('cross');},waterFall,passageStep,JIANGNAN_DOOR,
    jiangnanDoorPoses,jiangnanLook,jiangnanWindowRoute,camera,renderer:{domElement:canvas},reduced:{matches:false},objectControls:{inert:false},magicClock:null,
    computerView:()=> 'expanded',showComputer(){workspace.dataset.surface='desktop';},attachMonitor(){workspace.dataset.surface='monitor';},
    visible:()=>true,isBlocked:()=>false,onInspect(){},listen:(node,event,callback)=>node.addEventListener(event,callback),t:cn=>cn,
    audio:{setPerspective:mix=>mixes.push(mix)},room:{screen:{position:[.8,1.16,-2.05]},door:physicalDoor??{open:()=>doorActions.push('open'),close:()=>doorActions.push('close'),splash:()=>doorActions.push('splash')}}});
  async function pump(ms=0) {
    const target=now+ms;
    // Every zero-delay visibility gate and Promise continuation is allowed its
    // own microtask turn, exactly as with successive browser task boundaries.
    for(let pass=0;pass<20;pass++) {
      await Promise.resolve();
      for(const [key,timer] of [...timers]) if(timer.at<=target){now=Math.max(now,timer.at);timers.delete(key);timer.callback();}
    }
    now=target;
  }
  return {world,document,originalFocus,workspace,canvas,camera,timers,mixes,doorActions,pump};
}

test('rotating during approach or opening uses the current portrait framing at the threshold',async()=>{
  for(const during of ['approach','opening']){
    const f=fixture();f.world.begin();
    if(during==='opening'){await f.pump();assert.equal(f.world.phase,'opening');}
    f.camera.aspect=390/844;
    await f.pump();await f.pump(680);
    assert.equal(f.world.phase,'threshold');
    assert.deepEqual({...f.world.pose},jiangnanDoorPoses(390/844).threshold);
    f.world.back();await f.pump();assert.deepEqual({...f.world.pose},originalPose);
  }
});

test('the real world requires a second deliberate step before the splash, and returns pose, focus and audio', async () => {
  const f=fixture(); assert.equal(f.world.begin(),true); assert.equal(f.world.begin(),false);
  await f.pump(); assert.equal(f.world.phase,'opening'); assert.deepEqual(f.doorActions,['open']);
  await f.pump(680); assert.equal(f.world.phase,'threshold');  assert.equal(f.world.mode,'excursion');
  assert.equal(f.doorActions.includes('splash'),false);
  f.world.step(); f.world.step(); await f.pump(); assert.equal(f.world.phase,'submerged');
  assert.deepEqual(f.doorActions,['open','splash']);
  f.world.back(); await f.pump(); assert.equal(f.world.phase,'indoor'); assert.equal(f.world.mode,'roam');
  assert.deepEqual({...f.world.pose},originalPose); assert.equal(f.document.activeElement,f.originalFocus);
  assert.deepEqual(f.mixes.map(mix=>({...mix})),[{music:.64,rain:1},{music:.12,rain:.34},{music:1,rain:1}]);
  assert.equal(f.timers.size,0);
});

test('walking off the landing crosses once, backing up and waiting still stay in the study',async()=>{
  const f=fixture();
  f.world.begin();await f.pump();await f.pump(680);await f.pump(4000);
  assert.equal(f.world.phase,'threshold');
  for(let i=0;i<7;i++)f.world.walk(1,.1);
  assert.ok(f.world.pose.z>JIANGNAN_DOOR.wall.z);
  assert.equal(f.world.phase,'threshold');
  for(let i=0;i<13;i++)f.world.walk(-1,.1);
  await f.pump();assert.equal(f.world.phase,'indoor');
  assert.deepEqual(f.doorActions,['open','close']);
  f.world.begin();await f.pump();await f.pump(680);
  for(let i=0;i<14;i++)f.world.walk(1,.1);
  await f.pump();assert.equal(f.world.phase,'submerged');
  f.world.pause(true);await f.pump(8000);assert.ok(!f.doorActions.includes('cross'));
  f.world.pause(false);await f.pump(1050);await f.pump(1050);
  assert.deepEqual(f.doorActions,['open','close','open','splash','cross']);
});

test('the world freezes its opening while hidden and remains escapable after quiet changes', async () => {
  const f=fixture({inspectionKind:'coffee'}); f.world.begin(); await f.pump(); assert.equal(f.world.phase,'opening');
  f.world.pause(true); await f.pump(5000); assert.equal(f.world.phase,'opening');
  f.world.setStill(true); await f.pump(2000); assert.equal(f.world.phase,'opening');
  f.world.pause(false); await f.pump(); assert.equal(f.world.phase,'threshold');
  f.world.escape(); await f.pump(); assert.equal(f.world.phase,'indoor'); assert.equal(f.world.mode,'inspect');
  assert.equal(f.world.inspection.kind,'coffee'); assert.deepEqual({...f.world.pose},originalPose); assert.equal(f.timers.size,0);
});

test('Escape wins during the opening beat and a new visit has no stale threshold panel', async () => {
  const f=fixture(); f.world.begin(); await f.pump(); assert.equal(f.world.phase,'opening');
  f.world.escape(); await f.pump(); assert.equal(f.world.phase,'indoor');
  f.world.begin(); await f.pump(); assert.equal(f.world.phase,'opening');
  await f.pump(679); assert.equal(f.world.phase,'opening');
  await f.pump(1); assert.equal(f.world.phase,'threshold');
  f.world.back(); await f.pump(); assert.equal(f.timers.size,0);
});

test('disposing during the awaited opening removes timers and cannot recreate its panel', async () => {
  const f=fixture(); f.world.begin(); await f.pump(); f.world.dispose();
  assert.equal(f.timers.size,0); await f.pump(8000);  assert.equal(f.world.phase,'indoor');
});

test('a workspace shortcut during a door beat returns to the pre-door roam pose instead of a stale entry pose', async () => {
  const beforeDoor={x:-1,y:1.34,z:0,yaw:.5,pitch:.1,fov:48};
  const f=fixture({viewPose:beforeDoor});f.world.begin();await f.pump();assert.equal(f.world.phase,'opening');
  assert.notDeepEqual({...f.world.pose},beforeDoor);
  await f.world.focus();assert.equal(f.world.phase,'indoor');assert.equal(f.world.mode,'workspace');
  assert.equal(f.workspace.dataset.surface,'desktop');assert.equal(f.timers.size,0);
  await f.world.leave();assert.equal(f.workspace.dataset.surface,'monitor');assert.equal(f.world.mode,'roam');
  assert.deepEqual({...f.world.pose},beforeDoor);assert.equal(f.document.activeElement,f.canvas);
  await f.pump(2000);assert.deepEqual({...f.world.pose},beforeDoor);
});

test('a shortcut from the doorway restores the original window inspection and its own retreat pose', async () => {
  const windowView={x:.1,y:1.5,z:-1.9,yaw:-.05,pitch:.1,fov:58};
  const roomPose={x:1,y:1.34,z:.6,yaw:.2,pitch:0,fov:48};
  const f=fixture({inspectionKind:'window',viewPose:windowView,inspectionPose:roomPose});
  f.world.begin();await f.pump();await f.pump(680);assert.equal(f.world.phase,'threshold');
  await f.world.focus();assert.equal(f.world.mode,'workspace');assert.equal(f.world.phase,'indoor');
  await f.world.leave();assert.equal(f.world.mode,'inspect');assert.equal(f.world.inspection.kind,'window');
  assert.deepEqual({...f.world.pose},windowView);assert.deepEqual({...f.world.inspection.pose},roomPose);
  await f.world.inspectBack();assert.equal(f.world.mode,'roam');assert.deepEqual({...f.world.pose},roomPose);
  assert.equal(f.timers.size,0);
});

test('ordinary workspace entry retains existing roam and inspection return semantics', async () => {
  const roomPose={x:-.7,y:1.34,z:.5,yaw:.4,pitch:0,fov:48};
  for(const kind of [null,'coffee','books','clock','window']) {
    const f=fixture({inspectionKind:kind,viewPose:originalPose,inspectionPose:roomPose});
    await f.world.focus();assert.equal(f.world.mode,'workspace');
    await f.world.leave();
    assert.equal(f.world.mode,kind==='window'?'inspect':'roam');
    assert.deepEqual({...f.world.pose},kind&&kind!=='window'?roomPose:originalPose);
    assert.equal(f.world.inspection?.kind??null,kind==='window'?'window':null);
  }
});

for(const kind of [null,'window','coffee','books','clock'])test(`door shortcuts retain ordinary focus/leave semantics from ${kind||'roam'} at every beat`,async()=>{
  const roomPose={x:-.7,y:1.34,z:.5,yaw:.4,pitch:0,fov:48};
  const expectedMode=kind==='window'?'inspect':'roam',expectedPose=kind&&kind!=='window'?roomPose:originalPose;
  const expectedInspection=kind==='window'?{kind:'window',pose:roomPose}:null;
  const check=(f,label)=>{
    assert.equal(f.world.mode,expectedMode,label);
    assert.deepEqual({...f.world.pose},expectedPose,label);
    assert.deepEqual(f.world.inspection?{kind:f.world.inspection.kind,pose:{...f.world.inspection.pose}}:null,expectedInspection,label);
  };
  const ordinary=fixture({inspectionKind:kind,viewPose:originalPose,inspectionPose:roomPose});
  await ordinary.world.focus(false);await ordinary.world.leave();check(ordinary,'ordinary entry');
  for(const beat of ['approaching','opening','threshold','falling','submerged','returning']){
    const f=fixture({inspectionKind:kind,viewPose:originalPose,inspectionPose:roomPose});f.world.begin();
    if(beat!=='approaching')await f.pump();
    if(['threshold','falling','submerged','returning'].includes(beat))await f.pump(680);
    if(['falling','submerged'].includes(beat)){f.world.step();if(beat==='submerged')await f.pump();}
    if(beat==='returning')f.world.back();
    assert.equal(f.world.phase,beat);
    await f.world.focus(false);assert.equal(f.world.mode,'workspace');assert.equal(f.world.phase,'indoor');
    await f.world.leave();check(f,beat);
    await f.pump(2000);check(f,beat+' after stale narrative work settles');
    assert.equal(f.timers.size,0);
  }
});


test('a workspace shortcut immediately seals the real door and cancels its splash at every interrupted beat',async()=>{
  const url=new URL('../assets/js/space/jiangnan-door.js',import.meta.url);
  const moduleSource=readFileSync(url,'utf8').replace(/from (['"])([^'"]+)\1/g,(all,quote,specifier)=>{
    const target=specifier==='three'?new URL('../assets/js/vendor/three.module.min.js',import.meta.url):specifier.startsWith('.')?new URL(specifier,url):null;
    return target?`from '${target.href}'`:all;
  });
  const {buildJiangnanDoor}=await import('data:text/javascript;base64,'+Buffer.from(moduleSource).toString('base64'));
  for(const beat of ['opening','threshold','submerged']){
    const group=new THREE.Group(),resources=new Set();let wakes=0;
    const door=buildJiangnanDoor({group,resources,still:()=>false,isDisposed:()=>false,wake:()=>{wakes++;}});
    try{
      const f=fixture({physicalDoor:door});door.update(0);f.world.begin();await f.pump();
      for(let i=1;i<=2;i++)door.update(i/10);
      assert.ok(door.openAmount>0&&door.openAmount<1);
      if(beat!=='opening'){await f.pump(680);assert.equal(f.world.phase,'threshold');for(let i=3;i<=8;i++)door.update(i/10);}
      if(beat==='submerged'){f.world.step();await f.pump();door.update(.9);assert.equal(group.getObjectByName('door-step-ripples').visible,true);}
      door.shadowRefresh();const beforeWake=wakes;
      await f.world.focus(false);
      assert.equal(f.world.mode,'workspace');assert.equal(f.workspace.dataset.surface,'desktop');
      assert.equal(f.world.phase,'indoor');assert.equal(f.timers.size,0);
      assert.equal(door.openAmount,0,beat+' must not leave a leaf frozen behind expanded workspace');
      assert.equal(Math.abs(door.group.rotation.y),0);assert.equal(door.moving,false);
      assert.equal(group.getObjectByName('door-step-ripples').visible,false);
      assert.equal(door.shadowRefresh(),true,'the final closed geometry invalidates its shadow once');assert.equal(door.shadowRefresh(),false);
      assert.equal(wakes,beforeWake+1,'an interrupt only requests the closing presentation once');
      for(let i=0;i<4;i++)door.update(.9); // The expanded workspace intentionally freezes ambient time.
      assert.equal(door.openAmount,0);assert.equal(door.moving,false);assert.equal(wakes,beforeWake+1);
      await f.world.leave();assert.deepEqual({...f.world.pose},originalPose);await f.pump(2000);
    }finally{for(const resource of resources)resource.dispose?.();}
  }
});
