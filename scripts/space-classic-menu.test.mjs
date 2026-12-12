import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountClassicDesktop} from '../assets/js/space/classic-desktop.js';

function desk(t){
  const commands={
    file:'<button>Projects</button><button>Writing</button>',
    edit:'<button data-mac-edit="copy">Copy</button><button data-mac-edit="all">Select All</button>',
    view:'<button data-computer-display="framed">Framed</button><button data-mac-theme="dark">Dark</button>',
    window:'<button data-space-overview-trigger>Overview</button><button data-space-arrange aria-haspopup="dialog">Overview</button><button data-space-show-desktop>Show desktop</button><div data-mac-window-list></div>',
    help:'<button>Help</button><button>About</button>',
  };
  const {window}=new JSDOM(`<main data-cafe-mode="desktop"><div data-space-windows>
    <header><button data-space-menu-trigger>System</button>${Object.keys(commands).map(id=>`<button data-mac-menu="${id}" aria-controls="${id}">${id}</button>`).join('')}</header>
    ${Object.entries(commands).map(([id,html])=>`<div class="space-mac-menu" data-mac-panel="${id}" id="${id}" hidden>${html}</div>`).join('')}
    <section data-space-window="reader" aria-label="Essay &lt;3" hidden></section>
    <section data-space-window="notes" data-active="true" aria-label="Notes"><div data-window-body><textarea>Take notes</textarea></div></section>
    </div></main>`);
  const doc=window.document,$=s=>doc.querySelector(s),root=$('main'),executed=[],copied=[];
  const trigger=id=>$('[data-mac-menu="'+id+'"]');
  const pointer=(target,type,pointerType='mouse',pointerId=1)=>target.dispatchEvent(new window.PointerEvent(type,{pointerType,pointerId,isPrimary:true,bubbles:true}));
  const key=key=>doc.activeElement.dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  const click=target=>target.dispatchEvent(new window.MouseEvent('click',{detail:1,bubbles:true}));
  window.HTMLElement.prototype.getClientRects=function(){return this.closest('[hidden]')?[]:[{}];};
  window.HTMLElement.prototype.scrollIntoView=function(){this.scrolled=true;};
  Object.defineProperty(window.navigator,'clipboard',{value:{writeText:async text=>copied.push(text)}});
  const menu=mountClassicDesktop({root,closeSystemMenu:()=>root.removeAttribute('data-system-open'),execute:(...args)=>executed.push(args),notify:assert.fail});
  t.after(()=>{menu.dispose();window.close();});
  return {root,$,trigger,pointer,key,click,doc,window,executed,copied};
}

test('press, sweep and release invokes just the hovered command, without waiting for a click',t=>{
  const {$,trigger,pointer,executed}=desk(t);
  pointer(trigger('file'),'pointerdown');
  assert.equal($('#file').hidden,false);
  pointer(trigger('view'),'pointerenter');
  assert.equal($('#file').hidden,true);
  const dark=$('[data-mac-theme]');
  pointer(dark,'pointermove');
  assert.equal(dark.hasAttribute('data-mac-highlighted'),true);
  pointer(dark,'pointerup','mouse',7);
  assert.deepEqual(executed,[]);
  pointer(dark,'pointerup');
  assert.deepEqual(executed,[['theme',{value:'dark'}]]);
  assert.equal($('#view').hidden,true);
});

test('mouse click toggles once, touch waits for click, cancel and blur never run a command',t=>{
  const {$,trigger,pointer,click,window,executed}=desk(t);
  for(const kind of ['mouse','touch']){
    const button=trigger('file');
    for(const hidden of [false,true]){
      pointer(button,'pointerdown',kind);
      assert.equal($('#file').hidden,kind==='mouse'?hidden:!hidden);
      pointer(button,'pointerup',kind);
      click(button);
      assert.equal($('#file').hidden,hidden);
    }
  }
  pointer(trigger('view'),'pointerdown');
  pointer($('[data-mac-theme]'),'pointercancel');
  assert.equal($('#view').hidden,true);
  trigger('view').click();
  window.dispatchEvent(new window.Event('blur'));
  assert.equal($('#view').hidden,true);
  assert.deepEqual(executed,[]);
});

test('keyboard follows hover, skips hidden menus, scrolls into view and accepts late music credits',t=>{
  const {$,trigger,doc,key,pointer}=desk(t);
  trigger('edit').hidden=true;
  trigger('file').focus();key('ArrowUp');
  assert.equal(doc.activeElement.textContent,'Writing');
  pointer($('#file button'),'pointermove');key('ArrowDown');
  assert.equal(doc.activeElement.textContent,'Writing');
  key('ArrowRight');
  assert.equal(doc.activeElement,$('[data-mac-theme]'));
  key('Escape');
  assert.equal(doc.activeElement,trigger('view'));
  trigger('help').focus();key('ArrowDown');
  $('#help').insertAdjacentHTML('beforeend','<details><summary>Credits</summary><a href="/credits">Music</a></details>');
  key('ArrowDown');key('ArrowDown');
  assert.equal(doc.activeElement,$('summary'));
  $('summary').click();key('ArrowDown');
  assert.equal(doc.activeElement,$('a'));
  assert.equal(doc.activeElement.scrolled,true);
  key('Tab');
  assert.equal($('#help').hidden,true);
  assert.equal(doc.activeElement,trigger('help'));
});

test('Window lists live titles and restores minimized work without replacing its current document',t=>{
  const {$,trigger,executed}=desk(t);
  trigger('window').click();
  assert.equal($('[data-space-arrange]').hidden,true);
  assert.equal($('[data-mac-window=notes]').getAttribute('aria-checked'),'true');
  const reader=$('[data-mac-window=reader]');
  assert.equal(reader.querySelector('span').textContent,'Essay <3');
  assert.equal(reader.querySelector('small').textContent,'Minimized');
  reader.querySelector('span').click();
  assert.deepEqual(executed,[['open',{app:'reader'}]]);
  $('[data-space-window=reader]').remove();
  trigger('window').click();
  assert.equal($('[data-mac-window=reader]'),null);
});

test('Edit preserves selection when sweeping and never copies a hidden or stale editor',t=>{
  const {$,trigger,pointer,copied,doc}=desk(t);
  const editor=$('textarea'),copy=$('[data-mac-edit=copy]');
  editor.focus();editor.setSelectionRange(0,4,'backward');
  pointer(trigger('file'),'pointerdown');trigger('file').focus();
  pointer(trigger('edit'),'pointerenter');
  pointer(copy,'pointerup');
  assert.deepEqual(copied,['Take']);
  assert.equal(doc.activeElement,editor);
  assert.deepEqual([editor.selectionStart,editor.selectionEnd,editor.selectionDirection],[0,4,'backward']);
  trigger('edit').click();
  editor.hidden=true;
  copy.click();
  assert.deepEqual(copied,['Take']);
  $('[data-space-window=notes]').hidden=true;
  trigger('edit').click();
  assert.equal(copy.disabled,true);
  assert.equal($('[data-mac-edit=all]').disabled,true);
});

test('after a horizontal sweep the first arrow key belongs to the new menu, even with a stationary mouse',t=>{
  const {$,trigger,pointer,click,key,doc}=desk(t);
  const file=trigger('file'),view=trigger('view');
  pointer(file,'pointerdown');pointer(file,'pointerup');click(file);
  pointer(view,'pointerenter');
  key('ArrowDown');
  assert.equal(doc.activeElement,$('[data-mac-theme]'));
  assert.equal($('#file').hidden,true);
  pointer($('#view'),'pointerleave');
  assert.equal($('[data-mac-highlighted]'),null);
  assert.equal(doc.activeElement,view);
  pointer($('textarea'),'pointerdown');
  assert.equal($('#view').hidden,true);
});

test('a keyboard-operated Edit menu preserves the editor and restores its selection',t=>{
  const {$,trigger,doc,key,copied}=desk(t);
  const editor=$('textarea');
  editor.focus();editor.setSelectionRange(5,10);
  trigger('edit').focus();key('ArrowDown');
  assert.equal(doc.activeElement,$('[data-mac-edit=copy]'));
  doc.activeElement.click();
  assert.deepEqual(copied,['notes']);
  assert.equal(doc.activeElement,editor);
});

test('secondary buttons and IME events cannot run commands or change the current menu',t=>{
  const {window,trigger,$,pointer,executed}=desk(t);
  const view=trigger('view'),dark=$('[data-mac-theme]');
  const secondary=(target,type)=>target.dispatchEvent(new window.PointerEvent(type,{pointerType:'mouse',isPrimary:true,pointerId:1,button:2,buttons:2,bubbles:true}));
  secondary(view,'pointerdown');secondary(view,'click');
  assert.equal($('#view').hidden,true);
  for(const ime of [{isComposing:true},{keyCode:229}]){
    view.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,...ime}));
    assert.equal($('#view').hidden,true);
    view.click();
    view.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,...ime}));
    assert.equal($('#view').hidden,false);
    view.click();
  }
  pointer(view,'pointerdown');
  secondary(trigger('edit'),'pointerenter');
  assert.equal($('#edit').hidden,true);
  secondary(dark,'pointerup');secondary(dark,'click');
  assert.deepEqual(executed,[]);
});

test('system menu and application menus never remain expanded together',t=>{
  const {root,$,trigger}=desk(t);
  root.setAttribute('data-system-open','');
  trigger('window').click();
  assert.equal(root.hasAttribute('data-system-open'),false);
  assert.equal($('#window').hidden,false);
  $('[data-space-menu-trigger]').click();
  assert.equal($('#window').hidden,true);
});
