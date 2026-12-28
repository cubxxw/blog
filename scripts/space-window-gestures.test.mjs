import {desktopLinkSelector} from '../assets/js/space/browser-state.mjs';
import {resultIndex} from '../assets/js/space/navigation.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import {createWorkspaceStore} from '../assets/js/space/workspace-storage.mjs';
import {createWorkspace,fitRect,reduceWorkspace} from '../assets/js/space/state.mjs';
import {maximizedRect,mountWindowGestures,paintWindowRect,resizeHandles,resizeRect,windowViewport} from '../assets/js/space/window-gestures.mjs';

const view={width:1280,height:768}, rect={x:180,y:90,width:640,height:440};
const edges=['n','e','s','w','ne','nw','se','sw'];

test('all eight resize directions keep the opposite corner fixed at minimum and maximum sizes',()=>{
  for(const edge of edges) for(const delta of [-3000,-15,0,15,3000]) {
    const next=resizeRect(rect,edge,delta,delta,view);
    assert.deepEqual(next,fitRect(next,view),edge+' must stay reachable');
    if(edge.includes('w')) assert.equal(next.x+next.width,rect.x+rect.width);
    else assert.equal(next.x,rect.x);
    if(edge.includes('n')) assert.equal(next.y+next.height,rect.y+rect.height);
    else assert.equal(next.y,rect.y);
    if(!/[ew]/.test(edge)) assert.equal(next.width,rect.width);
    if(!/[ns]/.test(edge)) assert.equal(next.height,rect.height);
  }
  assert.deepEqual(resizeRect(rect,'nw',-500,-500,view),{x:0,y:0,width:820,height:530});
  assert.deepEqual(resizeRect(rect,'se',5000,5000,view),{x:180,y:90,width:1100,height:578});
  const short={width:1024,height:340}, fitted=fitRect(rect,short);
  assert.deepEqual(resizeRect(fitted,'s',0,100,short),fitted);
});

// A physical monitor is scaled independently on each axis. Only layout,
// capture and frame timing are simulated; the production controller and
// workspace reducer handle the events and all changes to window geometry.
function fixture(t,{maximized=false,movable=true}={}) {
  const {window}=new JSDOM(`<button id="outside"></button><main>
    <section tabindex="-1" data-space-window="notes">
    <header data-window-drag><button></button><input></header>
    <textarea>unchanged</textarea>${resizeHandles}</section></main><aside hidden></aside>`);
  t.after(()=>window.close());
  const doc=window.document, layer=doc.querySelector('main'), preview=doc.querySelector('aside');
  const win=doc.querySelector('section'), title=doc.querySelector('header');
  let state=createWorkspace({version:1,active:'notes',windows:[{app:'notes',rect,maximized}]},view);
  const writes=[], frames=new Map();
  let frame=0,capture=null,reads=0;
  window.requestAnimationFrame=fn=>{frames.set(++frame,fn);return frame;};
  window.cancelAnimationFrame=id=>frames.delete(id);
  const flush=()=>{for(const [id,fn] of frames){frames.delete(id);fn();}};
  Object.defineProperties(layer,{clientWidth:{value:view.width},clientHeight:{value:view.height},offsetTop:{value:32}});
  layer.getBoundingClientRect=()=>{reads++;return {left:100,top:80,width:view.width*.5,height:view.height*.75};};
  for(const handle of layer.querySelectorAll('[data-window-drag],[data-window-resize]')){
    handle.setPointerCapture=id=>{capture=id;};
    handle.hasPointerCapture=id=>id===capture;
    handle.releasePointerCapture=()=>{capture=null;};
  }
  const current=()=>state.windows[0];
  const draw=()=>paintWindowRect(win,current().maximized?maximizedRect(view):current().rect);
  const cancel=mountWindowGestures({layer,preview,viewport:()=>view,getState:()=>state,canMove:()=>movable,
    update(action){writes.push(action);state=reduceWorkspace(state,action,view);draw();}});
  draw();
  const send=(type,x,y,{target=title,...props}={})=>target.dispatchEvent(new window.PointerEvent(type,{
    bubbles:true,cancelable:true,clientX:100+x*.5,clientY:80+y*.75,pointerType:'mouse',isPrimary:true,pointerId:7,...props}));
  return {window,doc,layer,preview,win,title,current,writes,frames,send,flush,cancel,get capture(){return capture;},get reads(){return reads;}};
}

test('click jitter does not resize, activate snap or save. Controls and editors retain native behavior',t=>{
  const f=fixture(t);
  assert.equal(f.layer.querySelectorAll('[data-window-resize]').length,8);
  f.send('pointerdown',400,110);f.send('pointermove',403,111);f.flush();f.send('pointerup',403,111);
  assert.equal(f.win.dataset.dragging,undefined);
  assert.equal(f.writes.length,0);
  assert.equal(f.capture,null);
  for(const target of f.title.children) {
    assert.equal(f.send('pointerdown',400,110,{target}),true);
    f.send('dblclick',400,110,{target});
  }
  assert.equal(f.capture,null);
  assert.equal(f.writes.length,0);
  const compact=fixture(t,{movable:false});
  compact.send('pointerdown',400,110);compact.send('dblclick',400,110);
  assert.equal(compact.capture,null);
  assert.equal(compact.writes.length,0);
});

test('a move reads layout once, paints once per frame and commits the last pointerup exactly once',t=>{
  const f=fixture(t);
  const editor=f.win.querySelector('textarea');
  editor.focus();editor.setSelectionRange(1,4,'backward');
  f.send('pointerdown',400,110);
  f.send('pointermove',410,130);f.send('pointermove',440,150);
  assert.equal(f.frames.size,1);f.flush();
  assert.equal(f.win.style.transform.replaceAll(' ',''),'translate(220px,130px)');
  assert.equal(f.writes.length,0);
  f.send('pointermove',460,160);f.send('pointerup',480,170);f.flush();
  assert.equal(f.reads,1);
  assert.deepEqual(f.current().rect,{...rect,x:260,y:150});
  assert.equal(f.writes.length,1);
  assert.equal(f.doc.activeElement,editor);
  assert.deepEqual([editor.selectionStart,editor.selectionEnd,editor.selectionDirection],[1,4,'backward']);
  f.doc.getElementById('outside').focus();
  f.send('pointerdown',500,170);assert.equal(f.doc.activeElement,f.win);
  f.send('pointerup',500,170);
});

test('secondary touches cannot move or release a captured resize, including before the first frame',t=>{
  const f=fixture(t);
  const target=f.win.querySelector('[data-window-resize="nw"]');
  f.send('pointerdown',180,90,{target,pointerType:'touch'});
  const other={isPrimary:false,pointerId:9,pointerType:'touch'};
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']) f.send(type,520,300,other);
  f.flush();assert.equal(f.capture,7);assert.equal(f.writes.length,0);
  f.send('pointerup',120,50,{target,pointerType:'touch'});
  assert.deepEqual(f.current().rect,{x:120,y:50,width:700,height:480});
  assert.equal(f.capture,null);
});

test('Escape, interruption and a change of surface clear the preview and restore unsaved geometry',t=>{
  for(const reason of ['Escape','blur','pagehide','resize','pointercancel','lostpointercapture','surface']) {
    const f=fixture(t);
    f.send('pointerdown',400,110);f.send('pointermove',5,150);f.flush();
    assert.equal(f.preview.hidden,false);
    f.send('pointermove',25,150);
    if(reason==='Escape') assert.equal(f.win.dispatchEvent(new f.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})),false);
    else if(reason==='surface') f.cancel();
    else if(reason.startsWith('pointer')||reason==='lostpointercapture') f.send(reason,5,150);
    else f.window.dispatchEvent(new f.window.Event(reason));
    f.flush();f.send('pointerup',5,150);
    assert.equal(f.writes.length,0,reason);
    assert.equal(f.preview.hidden,true);assert.equal(f.capture,null);
    assert.equal(f.win.style.transform.replaceAll(' ',''),'translate(180px,90px)');
    assert.equal(f.win.dataset.dragging,undefined);
  }
});

test('both side previews and the upper maximize preview match the final rectangle on the framed screen',t=>{
  for(const [x,y] of [[2,210],[1278,210],[550,1]]) {
    const f=fixture(t);
    f.send('pointerdown',400,110);f.send('pointermove',x,y);f.flush();
    assert.equal(f.preview.hidden,false);
    const {width,height,left,top}=f.preview.style;
    f.send('pointerup',x,y);
    assert.equal(f.preview.hidden,true);
    assert.equal(f.current().maximized,y===1);
    const box=y===1?maximizedRect(view):f.current().rect;
    assert.deepEqual([width,height,left,top],[box.width+'px',box.height+'px',box.x+'px',box.y+32+'px']);
    if(y===1){f.send('dblclick',550,18);assert.deepEqual(f.current().rect,rect);assert.equal(f.current().maximized,false);}
  }
});

test('dragging a maximized title restores its original size under the same horizontal grab point',t=>{
  const f=fixture(t,{maximized:true});
  f.send('pointerdown',640,28);f.send('pointermove',690,88);f.flush();
  assert.equal(f.win.style.transform.replaceAll(' ',''),'translate(370px,68px)');
  f.send('pointerup',690,88);
  assert.deepEqual(f.current().rect,{...rect,x:370,y:68});
  assert.equal(f.current().maximized,false);
  f.send('dblclick',690,88);
  assert.equal(f.current().maximized,true);
  f.send('pointerdown',640,28);f.send('pointerup',640,3);
  assert.equal(f.current().maximized,true);
  assert.equal(f.writes.length,2);
});

test('notes saved on a framed monitor do not shrink a large-screen window in storage',t=>{
  const {window}=new JSDOM('<main><div class="jiangnan-workspace" data-surface="desktop"></div></main>',{url:'https://example.test/'});
  t.after(()=>window.close());
  const root=window.document.querySelector('main'), monitor=root.firstElementChild;
  Object.defineProperties(root,{clientWidth:{value:1920},clientHeight:{value:1200}});
  Object.defineProperties(monitor,{clientWidth:{value:1280},clientHeight:{value:800}});
  const durable=()=>windowViewport(root,{durable:true});
  const store=createWorkspaceStore({storage:window.localStorage,viewport:durable});
  const large={x:1140,y:422,width:710,height:510};
  let state=reduceWorkspace(store.load(),{type:'open',app:'notes',rect:large},durable());
  assert.equal(store.save(state).saved,true);
  for(const surface of ['monitor','computer']) {
    monitor.dataset.surface=surface;
    assert.deepEqual(windowViewport(root),view);
    assert.deepEqual(fitRect(state.windows[0].rect,windowViewport(root)),{...large,x:570,y:158});
    state=reduceWorkspace(state,{type:'note',text:'typing on '+surface},durable());
    state=store.save(state).state;
    assert.deepEqual(state.windows[0].rect,large);
  }
  monitor.dataset.surface='desktop';
  const restored=store.load();
  assert.equal(restored.note,'typing on computer');
  assert.deepEqual(fitRect(restored.windows[0].rect,windowViewport(root)),large);
});

test('Show Desktop in either menu saves all windows once and hands focus to a visible desktop icon or the menu',t=>{
  const source=readFileSync(new URL('../assets/js/space/desktop.js',import.meta.url),'utf8');
  const branch=source.indexOf("if(target.closest('[data-space-show-desktop]'))");
  const start=source.lastIndexOf("root.addEventListener('click'",branch);
  const end=source.indexOf("document.addEventListener('pointerdown'",branch);
  assert.ok(start>=0 && end>branch);
  // Exercise the real delegated click, including the original menu closing
  // before it yields keyboard focus to the now uncovered desktop.
  const listen=new Function('desktopLinkSelector','root','layer','menu','state','completeEntry','closeMenu','update',source.slice(start,end));
  for(const origin of ['space-menu','space-mac-menu']) for(const icons of [true,false]) {
    const {window}=new JSDOM(`<main><header><button></button></header><div class="${origin}"><button data-space-show-desktop></button></div>
      <nav data-mac-desktop-icons><button></button></nav></main>`);
    t.after(()=>window.close());
    const doc=window.document,root=doc.querySelector('main'),menu=doc.querySelector('header button'),icon=doc.querySelector('nav button');
    icon.getClientRects=()=>icons?[{}]:[];
    const state=createWorkspace({version:1,note:'keep',active:'notes',windows:[
      {app:'reader',rect,payload:'/zh/article/',maximized:true},{app:'photos',rect,minimized:true},{app:'notes',rect},
    ]},view);
    const expected=structuredClone(state);
    let saves=0;
    listen(desktopLinkSelector,root,root,menu,state,()=>{},()=>{doc.querySelector('div').hidden=true;},action=>{
      saves++;
      Object.assign(state,reduceWorkspace(state,action,view));
    });
    const command=doc.querySelector('[data-space-show-desktop]');
    command.focus();command.click();
    assert.equal(saves,1);
    assert.equal(doc.activeElement,icons?icon:menu);
    assert.equal(state.active,null);
    assert.equal(state.note,expected.note);
    assert.deepEqual(state.windows,expected.windows.map(win=>({...win,minimized:true})));
  }
});

test('system-menu arrows wrap among visible entries and respect IME and modifier keys',t=>{
  const {window}=new JSDOM('<button id="menu"></button><nav hidden><button hidden></button><button id="first"></button><button disabled></button><a href="/" id="last">Home</a></nav>');
  t.after(()=>window.close());
  const doc=window.document,menu=doc.querySelector('#menu'),panel=doc.querySelector('nav');
  window.HTMLElement.prototype.getClientRects=function(){return this.closest('[hidden]')?[]:[{}];};
  const source=readFileSync(new URL('../assets/js/space/desktop.js',import.meta.url),'utf8');
  const listener=source.slice(source.indexOf('  function closeMenu('),source.indexOf('  let menuPointerDown='));
  new Function('document','menu','menuPanel',listener)(doc,menu,panel);
  const key=(key,options={})=>doc.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key,...options}));
  menu.focus();
  key('ArrowUp',{isComposing:true});key('ArrowDown',{altKey:true});
  assert.equal(panel.hidden,true);
  key('ArrowUp');assert.equal(doc.activeElement.id,'last');
  key('ArrowDown');assert.equal(doc.activeElement.id,'first');
  key('ArrowUp');assert.equal(doc.activeElement.id,'last');
  key('Home');assert.equal(doc.activeElement.id,'first');
  key('End');assert.equal(doc.activeElement.id,'last');
});

test('overview and launcher follow the rendered columns, return to the original control and protect IME Enter',t=>{
  const grid=attr=>'<div style="display:grid;grid-template-columns:100px 100px 100px">'+('<button '+attr+'></button>').repeat(5)+'</div>';
  const {window}=new JSDOM(`<section><input>${grid('data-launchpad-app')}</section>
    <aside><button data-space-overview-close></button>${grid('data-overview-id')}</aside>`);
  t.after(()=>window.close());
  const doc=window.document,launcher=doc.querySelector('section'),overview=doc.querySelector('aside');
  const source=readFileSync(new URL('../assets/js/space/desktop.js',import.meta.url),'utf8');
  const listener=source.slice(source.indexOf('  function bindGridKeys('),source.indexOf("  launchpad.addEventListener('click'"));
  new Function('launchpad','launchpadInput','overview','getComputedStyle','resultIndex',listener)(launcher,launcher.firstElementChild,overview,window.getComputedStyle.bind(window),resultIndex);
  const key=(key,options={})=>doc.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key,...options}));
  for(const panel of [launcher,overview]){
    const first=panel.firstElementChild,items=panel.lastElementChild.children;
    first.focus();key('ArrowDown');assert.equal(doc.activeElement,items[0]);
    key('ArrowRight');key('ArrowDown');assert.equal(doc.activeElement,items[4]);
    key('ArrowUp');assert.equal(doc.activeElement,items[1]);
    key('ArrowUp');assert.equal(doc.activeElement,first);
  }
  let launched=0;
  launcher.lastElementChild.firstElementChild.addEventListener('click',()=>launched++);
  launcher.firstElementChild.focus();key('Enter',{isComposing:true});key('Enter',{keyCode:229});
  assert.equal(launched,0);
  key('Enter');assert.equal(launched,1);
});
