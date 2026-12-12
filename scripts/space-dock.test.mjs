import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountDesktopControls} from '../assets/js/space/desk-controls.js';

function fixture(context) {
  const dom=new JSDOM(`<main><nav data-mac-desktop-icons><button>A</button><button>B</button></nav>
    <footer><nav data-space-dock>
      <button data-open="welcome" aria-label="Finder">Finder</button>
      <button hidden data-open="reader">Writing</button>
      <button data-open="notes" aria-label="Notes">Notes</button>
    </nav></footer><input></main>`,{pretendToBeVisual:true});
  const {window}=dom, {document}=window;
  const media=Object.assign(new window.EventTarget(),{matches:false});
  for(const [key,value] of Object.entries({window,document,AbortController:window.AbortController,matchMedia:()=>media,cancelAnimationFrame:window.cancelAnimationFrame.bind(window),requestAnimationFrame:window.requestAnimationFrame.bind(window)})) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    context.after(()=>{if(old) Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  context.after(()=>dom.window.close());
  const root=document.querySelector('main'),footer=root.querySelector('footer');
  const dock=root.querySelector('[data-space-dock]'),notes=dock.lastElementChild,finder=dock.firstElementChild;
  for(const button of root.querySelectorAll('button'))button.getClientRects=()=>button.hidden?[]:[{}];
  const state={windows:[{app:'notes',id:'notes',minimized:false}]}, actions=[];
  mountDesktopControls({root,getState:()=>state,t:(_,en)=>en,windowAction:(...args)=>actions.push(args)});
  const panel=footer.querySelector('[role=menu]');
  Object.defineProperty(footer,'offsetWidth',{value:600});
  Object.defineProperty(panel,'offsetWidth',{value:168});
  footer.getBoundingClientRect=()=>({width:300,left:20});
  notes.getBoundingClientRect=()=>({left:155,width:30});
  const key=(target,key,props={})=>target.dispatchEvent(new window.KeyboardEvent('keydown',{key,...props,bubbles:true,cancelable:true}));
  const contextMenu=()=>notes.dispatchEvent(new window.MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2}));
  return {key,contextMenu,panel,finder,notes,root,window,document,state,actions,media};
}

test('Dock keyboard navigation skips hidden destinations and respects IME', context=>{
  const {finder,notes,key,document,panel}=fixture(context);
  finder.focus();
  key(finder,'ArrowRight',{isComposing:true});assert.equal(document.activeElement,finder);
  key(finder,'ArrowRight');assert.equal(document.activeElement,notes);
  key(notes,'Home');assert.equal(document.activeElement,finder);
  key(finder,'ArrowLeft');assert.equal(document.activeElement,notes);
  key(notes,'F10',{shiftKey:true});assert.equal(document.activeElement,panel.firstElementChild);
  assert.equal(key(panel.firstElementChild,'Escape'),false);
  assert.ok(panel.hidden);assert.equal(document.activeElement,notes);
});

test('Dock leaves window shortcuts and ongoing composition alone', context => {
  const {key,notes,panel}=fixture(context);
  for (const modifier of ['altKey', 'metaKey', 'ctrlKey', 'shiftKey', 'isComposing']) {
    assert.equal(key(notes, 'ArrowUp', {[modifier]:true}), true);
    assert.ok(panel.hidden);
  }
  assert.equal(key(notes, 'ArrowUp'), false);
  assert.equal(panel.hidden, false);
});

test('Dock uses scaled coordinates and acts on the selected app without opening it',context=>{
  const {notes,panel,contextMenu,actions,state,document}=fixture(context);
  let opens=0;notes.onclick=()=>opens++;
  assert.equal(contextMenu(),false);
  assert.equal(panel.style.left,'216px');
  assert.equal(panel.children.length,3);
  panel.children[1].click();
  assert.deepEqual(actions,[['minimize','notes']]);assert.equal(opens,0);
  assert.ok(panel.hidden);assert.equal(document.activeElement,notes);
  state.windows[0].minimized=true;contextMenu();
  assert.equal(panel.children.length,2);assert.equal(panel.firstElementChild.textContent,'Restore window');
  panel.firstElementChild.click();assert.equal(opens,1);
  contextMenu();panel.lastElementChild.click();
  assert.deepEqual(actions.at(-1),['close','notes']);
});

test('A changed workspace, lost focus or outside press invalidates a Dock menu',context=>{
  const {contextMenu,panel,document,root,actions,window}=fixture(context);
  contextMenu();document.querySelector('input').focus();assert.ok(panel.hidden);
  contextMenu();root.dispatchEvent(new window.Event('bear:workspace-change'));assert.ok(panel.hidden);
  contextMenu();window.dispatchEvent(new window.Event('blur'));assert.ok(panel.hidden);
  contextMenu();root.dispatchEvent(new window.Event('pointerdown',{bubbles:true}));assert.ok(panel.hidden);
  assert.deepEqual(actions,[]);
});

test('Pointer proximity only moves artwork and resets on leaving the Dock',async context=>{
  const {window,notes,media}=fixture(context);
  const hover=()=>notes.dispatchEvent(new window.PointerEvent('pointermove',{pointerType:'mouse',clientX:170,bubbles:true}));
  const frame=()=>new Promise(resolve=>window.requestAnimationFrame(resolve));
  hover();await frame();assert.equal(notes.style.getPropertyValue('--dock-distance'),'');
  media.matches=true;hover();await frame();assert.equal(Number(notes.style.getPropertyValue('--dock-distance')),1);
  notes.parentElement.dispatchEvent(new window.PointerEvent('pointerleave'));
  assert.equal(notes.style.getPropertyValue('--dock-distance'),'');
});
