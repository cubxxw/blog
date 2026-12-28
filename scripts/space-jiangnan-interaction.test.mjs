import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {parse} from 'acorn';
import {JSDOM} from 'jsdom';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import {beginRoomPointer,createRoomPicker,createRoomRetreatWheel} from '../assets/js/space/jiangnan-hover.mjs';
import {mountRoomInspection} from '../assets/js/space/room-inspection.js';
import {jiangnanLook} from '../assets/js/space/jiangnan-state.mjs';

const point=(clientX,clientY,pointerId=1,pointerType='mouse')=>({clientX,clientY,pointerId,pointerType});
test('finger jitter remains a tap on the pressed object, even at a high event rate',()=>{
  const press=beginRoomPointer(point(100,80,1,'touch'));
  for(let i=0;i<80;i++)assert.equal(press.move(point(100+i%4,80-i%3)),null);
  assert.equal(press.isTap(point(107,85)),true);
  assert.equal(press.clientX,100);
  assert.equal(press.clientY,80);
  assert.equal(press.isTap(point(111,80)),false,'the last move can arrive only on release');
});

test('only the active pointer pans, with all initial pixels and no accidental tap on return',()=>{
  const press=beginRoomPointer(point(12,14));
  assert.equal(press.move(point(500,600,2)),null);
  assert.equal(press.isTap(point(12,14,2)),false);
  assert.equal(press.move(point(15,14)),null);
  assert.deepEqual(press.move(point(20,17)),{dx:8,dy:3});
  assert.deepEqual(press.move(point(12,14)),{dx:-8,dy:-3});
  assert.equal(press.isTap(point(12,14)),false);
});

test('the hover ray follows the final pointer and parallax, and never fires after exit',()=>{
  const hits=[],timers=new Map();
  let time=0,serial=0;
  const picker=createRoomPicker(p=>hits.push(p.clientX),{
    now:()=>time,schedule(fn,delay){timers.set(++serial,{fn,at:time+delay});return serial;},
    cancel:id=>timers.delete(id)
  });
  function step(ms){
    time+=ms;
    for(const [id,timer] of timers)if(timer.at<=time){timers.delete(id);timer.fn();}
  }
  picker.move(point(10,80));
  step(5);picker.move(point(20,80));picker.move(point(30,80));
  assert.deepEqual(hits,[10]);assert.equal(timers.size,1);
  step(45);assert.deepEqual(hits,[10,30]);
  picker.refresh();step(50);assert.deepEqual(hits,[10,30,30]);
  picker.move(point(40,80));picker.clear();picker.refresh();step(60);
  assert.equal(timers.size,0);assert.deepEqual(hits,[10,30,30]);
});

test('only intentional vertical scrolling backs out, including line and page wheels',()=>{
  const wheel=createRoomRetreatWheel();
  let timeStamp=0;
  const scroll=(deltaY,extra={})=>wheel({deltaX:0,deltaMode:0,deltaY,timeStamp:timeStamp+=12,...extra});
  for(const event of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{deltaX:140},{defaultPrevented:true}])
    assert.equal(scroll(80,event),false);
  assert.equal(scroll(6),false);timeStamp+=300;assert.equal(scroll(11),false);
  assert.equal(scroll(-2),false);assert.equal(scroll(8),false);assert.equal(scroll(8),true);
  assert.equal(scroll(1,{deltaMode:1}),true);assert.equal(scroll(1,{deltaMode:2}),true);
});

// Use the same listener and Three.js objects the room uses. The WebGL context
// and remote images are not needed to inspect ray intersections or focus.
const source=readFileSync(new URL('../assets/js/space/world-jiangnan.js',import.meta.url),'utf8');
const body=parse(source,{ecmaVersion:'latest',sourceType:'module'}).body.find(node=>node.declaration?.id?.name==='createCafeWorld').declaration.body.body;
const code=node=>source.slice(node.start,node.end);
const fn=name=>code(body.find(node=>node.type==='FunctionDeclaration'&&node.id.name===name));
const decl=name=>code(body.find(node=>node.declarations?.some(item=>item.id.name===name)));

test('hidden assemblies do not steal taps, and the frontmost cat and inspection guards agree with hover',()=>{
  const group=new THREE.Group(),camera=new THREE.PerspectiveCamera(58,1,.04,160);
  const hidden=new THREE.Group(),glass=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({transparent:true,opacity:.1}));
  glass.position.z=-1;
  const mac=new THREE.Group();mac.userData.action='computer';
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  screen.position.z=-3;mac.add(screen);
  const nearer=screen.clone();nearer.position.z=-2;nearer.userData.action='coffee';
  hidden.visible=false;hidden.add(nearer);group.add(glass,hidden,mac);group.updateMatrixWorld();
  const env={THREE,camera,room:{group},renderer:{domElement:{getBoundingClientRect:()=>({left:20,top:20,width:100,height:100})}},
    mode:'roam',inspection:{kind:'books'},roomView:()=>false,resident:{loaded:true,hit:()=>null}};
  const pick=runInNewContext([decl('ray'),decl('detailFamily'),fn('action'),fn('hit'),fn('targetAction'),
    '()=>targetAction(hit({clientX:70,clientY:70}))'].join('\n'),env);
  assert.equal(pick(),'computer');
  env.resident.hit=()=>({distance:4});assert.equal(pick(),'computer');
  env.resident.hit=()=>({distance:1.5});assert.equal(pick(),'cat');
  env.mode='inspect';assert.equal(pick(),null);
  env.inspection.kind='cat';assert.equal(pick(),'cat');
  env.resident.hit=()=>null;env.mode='roam';hidden.visible=true;assert.equal(pick(),'coffee');
  screen.geometry.dispose();screen.material.dispose();glass.geometry.dispose();glass.material.dispose();
});

test('a stationary monitor avoids repeated occlusion rays but never lags behind a camera move',()=>{
  const camera=new THREE.PerspectiveCamera(52,1,.04,160),cssObject={},root={dataset:{}};
  const room={group:new THREE.Group(),screen:{position:[0,0,-2]}};
  let now=0,casts=0,blocked=false;
  const ray={set(){},intersectObjects(){casts++;return blocked?[{distance:1,object:new THREE.Mesh()}]:[];}};
  const check=runInNewContext([decl('monitorSight'),fn('action'),fn('screenVisibility'),'screenVisibility'].join('\n'),
    {THREE,camera,cssObject,room,root,direction:new THREE.Vector3(),ray,performance:{now:()=>now}});
  check();assert.equal(cssObject.visible,true);
  for(now=1;now<120;now++)check();
  assert.equal(casts,1);blocked=true;check();assert.equal(cssObject.visible,false);
  camera.position.x=.2;blocked=false;check();assert.equal(casts,3);assert.equal(cssObject.visible,true);
  camera.rotation.y=Math.PI;check();assert.equal(casts,3);assert.equal(cssObject.visible,false);
});

test('book and record camera framing follows the current aspect ratio without replaying object actions',()=>{
  const camera={aspect:1.6},targets={books:[-2.4,.6,-.8],vinyl:[-2.8,1,-.5]};
  const view=runInNewContext([decl('detailFamily'),fn('inspectionView'),'inspectionView'].join('\n'),{camera,targets,jiangnanLook});
  const wide=view('books'),record=view('vinyl');
  camera.aspect=.46;
  assert.ok(view('books').x>wide.x);assert.ok(view('vinyl').fov>record.fov);
  camera.aspect=1.6;assert.deepEqual(view('books'),wide);
});

test('keyboard navigation of physical objects stays in the menu and skips disabled items',t=>{
  const dom=new JSDOM('<nav><button>A</button><button disabled>B</button><button>C</button></nav>');
  t.after(()=>dom.window.close());
  const nav=dom.window.document.querySelector('nav'),buttons=nav.querySelectorAll('button');
  const listener=body.filter(node=>node.type==='TryStatement').flatMap(node=>node.block.body)
    .find(node=>node.expression?.arguments?.[0]?.name==='objectControls'&&node.expression.arguments[1]?.value==='keydown');
  nav.addEventListener('keydown',runInNewContext('('+code(listener.expression.arguments[2])+')',{
    objectControls:nav,navigate:()=>true,excursion:{phase:'indoor'}
  }));
  buttons[0].focus();
  function press(key,extra={}){
    return dom.window.document.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...extra}));
  }
  assert.equal(press('ArrowDown'),false);assert.equal(dom.window.document.activeElement,buttons[2]);
  assert.equal(press('ArrowDown'),false);assert.equal(dom.window.document.activeElement,buttons[0]);
  assert.equal(press('End'),false);assert.equal(dom.window.document.activeElement,buttons[2]);
  assert.equal(press('Home',{metaKey:true}),true);assert.equal(dom.window.document.activeElement,buttons[2]);
});

test('object navigation keeps the room fullscreen key without starting a walk',t=>{
  const dom=new JSDOM('<nav class="jiangnan-object-controls"><button>Room</button></nav><button data-space-fullscreen>Fullscreen</button>');
  t.after(()=>dom.window.close());
  const {document,KeyboardEvent}=dom.window;
  const listener=body.filter(node=>node.type==='TryStatement').flatMap(node=>node.block.body)
    .find(node=>node.expression?.arguments?.[0]?.name==='document'&&node.expression.arguments[1]?.value==='keydown'&&code(node).includes('KeyF'));
  const keys=new Set();
  let toggles=0;
  document.querySelector('[data-space-fullscreen]').onclick=()=>toggles++;
  document.addEventListener('keydown',runInNewContext('('+code(listener.expression.arguments[2])+')',{
    root:document,navigate:()=>true,keys,cancelTravel(){},wake(){}
  }));
  for(const key of ['KeyF','KeyW'])document.querySelector('nav button').dispatchEvent(new KeyboardEvent('keydown',{code:key,bubbles:true,cancelable:true}));
  assert.equal(toggles,1);
  assert.equal(keys.size,0);
});

function inspectionFixture(t){
  const dom=new JSDOM('<main></main>'),{document,AbortController,KeyboardEvent}=dom.window;
  const previous=['document','AbortController'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
  Object.assign(globalThis,{document,AbortController});
  t.after(()=>{
    dom.window.close();
    for(const [key,descriptor]of previous)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  });
  return {document,KeyboardEvent,root:document.querySelector('main'),CustomEvent:dom.window.CustomEvent};
}

test('espresso reflects the real machine cycle without replacing the active control',t=>{
  const {document,root,CustomEvent}=inspectionFixture(t);
  const publish=espresso=>root.dispatchEvent(new CustomEvent('space:roomobjects',{detail:{espresso}}));
  const view=mountRoomInspection({root,onToggleObject:kind=>{assert.equal(kind,'espresso');publish(false);}});
  publish(true);view.show('espresso');
  const brew=root.querySelector('[data-room-brew]');brew.focus();
  assert.equal(brew.textContent,'停止萃取');
  brew.click();assert.equal(brew.textContent,'开始萃取');
  assert.equal(document.activeElement,brew);
  publish(true);assert.equal(brew.textContent,'停止萃取');
  publish(false);assert.equal(brew.textContent,'开始萃取');
  view.dispose();
});

test('books restore shelf position and focus while record navigation leaves playback and range input alone',t=>{
  const {document,KeyboardEvent,root}=inspectionFixture(t);
  const books=Array.from({length:10},(_,i)=>({id:String(i),title:'Book '+i,author:'Author'}));
  const records=[{id:'a',title:'A'},{id:'b',title:'B'}];
  const selected=[];
  const view=mountRoomInspection({root,books,records,zh:false,onInspect:kind=>{view.show(kind);view.focus();},onSelectRecord:id=>selected.push(id)});
  const press=key=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  view.show('books');view.element.scrollTop=143;
  root.querySelector('[data-room-book="4"]').focus();press('ArrowDown');
  assert.equal(document.activeElement.dataset.roomBook,'6');document.activeElement.click();
  assert.equal(view.element.scrollTop,0);assert.equal(document.activeElement.textContent,'Book 6');
  root.querySelector('[data-room-shelf]').click();
  assert.equal(view.element.scrollTop,143);assert.equal(document.activeElement.dataset.roomBook,'6');
  view.show('records');root.querySelector('[data-room-record="a"]').focus();press('ArrowRight');
  assert.equal(document.activeElement.dataset.roomRecord,'b');assert.deepEqual(selected,[]);
  document.activeElement.click();assert.deepEqual(selected,['b']);
  root.querySelector('input').focus();assert.equal(press('ArrowRight'),true);
  view.show(null);view.show('books');view.focus();assert.equal(view.element.scrollTop,0);
  assert.equal(document.activeElement.textContent,'The bookshelf');view.dispose();
});

test('the speaker and deck share a player that keeps song titles when art fails',t=>{
  const {root,CustomEvent}=inspectionFixture(t);
  const records=[{id:'a',title:'First',cover:'/records/a.webp'},{id:'b',title:'Second',cover:'/records/b.webp'}];
  const view=mountRoomInspection({root,records,zh:false});
  for(const kind of ['speaker','vinyl']){
    Object.assign(root.dataset,{roomTrack:'a',roomSound:'wanted'});
    view.show(kind);
    const first=root.querySelector('[data-room-record="a"]');
    first.querySelector('img').dispatchEvent(new CustomEvent('error'));
    assert.equal(first.querySelector('img'),null);
    assert.equal(first.textContent.trim(),'First');
    assert.equal(first.dataset.playing,'false');
    Object.assign(root.dataset,{roomTrack:'b',roomSound:'playing'});
    root.dispatchEvent(new CustomEvent('space:roomaudio'));
    assert.equal(root.querySelector('[data-room-detail-title]').textContent,'Second');
    assert.equal(root.querySelector('[data-playing="true"]').dataset.roomRecord,'b');
    assert.equal(root.querySelector('[data-room-playback]').dataset.phase,'playing');
    assert.ok(root.querySelector('[data-room-player-close]'));
  }
  view.dispose();
});

test('short touch flicks coast by the same bounded angle at 30 and 120 Hz; a pause or mouse stops immediately',()=>{
  function release(pointerType='touch',lift=50){
    const drag=beginRoomPointer({pointerId:5,pointerType,clientX:50,clientY:20,timeStamp:0});
    for(const n of [1,2,3])drag.move({pointerId:5,clientX:50+n*36,clientY:20+n*12,timeStamp:n*16});
    return drag.glide({pointerId:5,timeStamp:lift});
  }
  function integrate(hz){
    const motion=release();
    let x=0,y=0;
    for(let t=50;t<350;t+=1000/hz){
      const {dx,dy,done}=motion(t);
      x+=dx;y+=dy;
      if(done)return Math.hypot(x,y);
    }
    assert.fail('flick should end within 300 ms');
  }
  for(const hz of [30,60,120])assert.ok(Math.abs(integrate(hz)-44)<1e-6);
  assert.equal(release('mouse'),null);
  assert.equal(release('touch',120),null);
  const tap=beginRoomPointer({pointerId:5,pointerType:'touch',clientX:1,clientY:2,timeStamp:0});
  assert.equal(tap.glide({pointerId:5,timeStamp:20}),null);
});
