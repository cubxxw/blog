// Menus travel with the same DOM desktop, including its scaled physical screen.
export function mountClassicDesktop({root,execute,notify,closeSystemMenu}) {
  const document=root.ownerDocument,window=document.defaultView;
  const abort=new window.AbortController();
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:abort.signal});
  const zh=document.documentElement.lang.startsWith('zh');
  const layer=root.querySelector('[data-space-windows]');
  const shelf=root.querySelector('[data-mac-desktop-icons]');
  if(shelf)listen(shelf,'keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.metaKey||event.altKey||event.ctrlKey||event.shiftKey)return;
    const items=[...shelf.querySelectorAll('button')], i=items.indexOf(event.target);
    if(i<0)return;
    const next={Home:0,End:items.length-1,ArrowDown:i+1,ArrowUp:i-1}[event.key];
    if(next===undefined)return;
    event.preventDefault();
    const target=items[(next+items.length)%items.length];
    target.focus({preventScroll:true});
    if(shelf.scrollHeight>shelf.clientHeight)target.scrollIntoView({block:'nearest'});
  });
  const buttons=[...root.querySelectorAll('[data-mac-menu]')];
  const itemSelector='button:not(:disabled),summary,a[href]';
  const visible=el=>!!el?.getClientRects().length&&!el.closest('[hidden],[inert]');
  const composing=event=>event.isComposing||event.keyCode===229;
  const activeWindow=()=>root.querySelector('[data-space-window][data-active="true"]:not([hidden])');
  const items=()=>[...current.panel.querySelectorAll(itemSelector)].filter(visible);
  let current=null,highlighted=null,press=null,handledButton=null,selection=null;

  // Moving between menus must not discard the selection the user started with.
  // Only retain it for this menu session and re-check ownership before copying.
  function capture(active=document.activeElement){
    const owner=activeWindow();
    if(!owner)return null;
    const editor=owner.contains(active)&&active.matches('textarea,input:not([type=password]),[contenteditable=true]')&&visible(active)?active:null;
    const range=window.getSelection();
    const domText=range?.anchorNode&&range.focusNode&&owner.contains(range.anchorNode)&&owner.contains(range.focusNode)?range.toString():'';
    const bounds=typeof editor?.selectionStart==='number'?[editor.selectionStart,editor.selectionEnd,editor.selectionDirection]:null;
    return {owner,editor,bounds,text:bounds?editor.value.slice(bounds[0],bounds[1]):domText};
  }
  function validSelection(saved){
    return !!saved&&saved.owner===activeWindow()&&visible(saved.owner)&&(!saved.editor||(saved.owner.contains(saved.editor)&&visible(saved.editor)));
  }
  function edit(action,saved){
    if(!validSelection(saved))return;
    const {owner,editor,bounds,text}=saved;
    if(action==='copy'&&text){
      const failure=()=>notify(zh?'复制未成功，请使用键盘快捷键。':'Copy did not complete. Use the keyboard shortcut.');
      if(window.navigator.clipboard?.writeText)window.navigator.clipboard.writeText(text).catch(failure);
      else failure();
      (editor||owner).focus({preventScroll:true});
      if(bounds)editor.setSelectionRange(...bounds);
    }
    if(action==='all'){
      editor?.focus({preventScroll:true});
      if(editor?.select){editor.select();return;}
      const body=editor||owner.querySelector('[data-window-body]');
      if(body)window.getSelection().selectAllChildren(body);
    }
  }
  function listWindows(panel){
    const windows=[...layer.querySelectorAll('[data-space-window]')];
    const list=panel.querySelector('[data-mac-window-list]');
    const arrange=panel.querySelector('[data-space-arrange]');
    // The generic arrangement action can itself fall back to Overview.
    arrange.hidden=arrange.getAttribute('aria-haspopup')==='dialog';
    panel.querySelector('[data-space-show-desktop]').disabled=!windows.some(win=>!win.hidden);
    panel.querySelector('[data-space-overview-trigger]').disabled=!windows.length;
    list.hidden=!windows.length;
    list.replaceChildren(document.createElement('hr'));
    for(const win of windows){
      const button=document.createElement('button'),title=document.createElement('span');
      button.type='button';
      button.dataset.macWindow=win.dataset.spaceWindow;
      button.setAttribute('role','menuitemradio');
      button.setAttribute('aria-checked',String(win.dataset.active==='true'&&!win.hidden));
      title.textContent=button.title=win.getAttribute('aria-label')||win.dataset.app;
      button.append(title);
      if(win.hidden&&!root.hasAttribute('data-onboarding')){
        const status=document.createElement('small');
        status.textContent=zh?'已最小化':'Minimized';
        button.append(status);
      }
      list.append(button);
    }
  }
  function prepare(panel){
    if(panel.dataset.macPanel==='edit'){
      const valid=validSelection(selection);
      panel.querySelector('[data-mac-edit=copy]').disabled=!valid||!selection.text;
      panel.querySelector('[data-mac-edit=all]').disabled=!valid;
    }
    if(panel.dataset.macPanel==='window')listWindows(panel);
    if(panel.dataset.macPanel==='view'){
      for(const control of panel.querySelectorAll('[data-computer-display],[data-mac-theme]')){
        const display=control.dataset.computerDisplay;
        if(display)control.disabled=root.dataset.worldRenderer!=='jiangnan'||root.dataset.worldFailed==='true';
        control.setAttribute('role','menuitemradio');
        control.setAttribute('aria-checked',String(display?display===root.dataset.computerView:control.dataset.macTheme===root.dataset.theme));
      }
    }
  }
  function highlight(item,keyboard=false){
    if(highlighted!==item){
      highlighted?.removeAttribute('data-mac-highlighted');
      highlighted=item;
      item?.setAttribute('data-mac-highlighted','');
    }
    if(item&&document.activeElement!==item)item.focus({preventScroll:true});
    if(item&&keyboard)item.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function hidePanel(){
    if(!current)return;
    highlight(null);
    current.panel.hidden=true;
    current.button.setAttribute('aria-expanded','false');
    current=null;
  }
  function close(restore=false){
    const trigger=current?.button;
    hidePanel();
    press=null;
    selection=null;
    if(restore&&visible(trigger))trigger.focus({preventScroll:true});
  }
  function alignPanel(){
    const {button,panel}=current;
    const rect=layer.getBoundingClientRect(),scale=rect.width/layer.clientWidth||1;
    const left=(button.getBoundingClientRect().left-rect.left)/scale;
    panel.style.left=Math.max(4,Math.min(left,layer.clientWidth-panel.offsetWidth-4))+'px';
  }
  function open(button,edge){
    const panel=document.getElementById(button.getAttribute('aria-controls'));
    if(!panel||!layer.contains(panel))return;
    if(!current)closeSystemMenu?.();
    if(!current&&!selection)selection=capture();
    hidePanel();
    prepare(panel);
    panel.hidden=false;
    panel.scrollTop=0;
    button.setAttribute('aria-expanded','true');
    current={button,panel};
    alignPanel();
    const first=edge===undefined?null:items().at(edge);
    if(first)highlight(first,true);
    else button.focus({preventScroll:true});
  }
  for(const button of buttons){
    listen(button,'pointerdown',event=>{
      if(event.button!==0||event.isPrimary===false||event.ctrlKey)return;
      if(!current)selection=capture();
      // Touch and pen keep native tap/scroll cancellation. A mouse can press,
      // sweep across the menu bar, and release on a command in one motion.
      handledButton=null;
      if(event.pointerType!=='mouse')return;
      handledButton=button;
      if(current?.button===button){close();return;}
      press=event.pointerId;
      open(button);
    });
    listen(button,'click',event=>{
      if(event.button!==0||event.ctrlKey)return;
      if(handledButton===button&&event.detail){handledButton=null;return;}
      if(current?.button===button)close();else open(button);
    });
    listen(button,'pointerenter',event=>{
      if(current&&current.button!==button&&event.pointerType==='mouse'&&!(event.buttons&~1))open(button);
    });
    listen(button,'keydown',event=>{
      if(event.defaultPrevented||composing(event)||!['ArrowDown','ArrowUp','Enter',' '].includes(event.key))return;
      event.preventDefault();
      open(button,event.key==='ArrowUp'?-1:0);
    });
  }
  listen(document,'pointerup',event=>{
    if(!current||press!==event.pointerId)return;
    press=null;
    if(event.button!==0){close();return;}
    if(event.target.closest('[data-mac-menu]'))return;
    const item=event.target.closest(itemSelector);
    if(item&&current.panel.contains(item))item.click();
    else close(true);
  });
  listen(document,'pointercancel',event=>{if(press===event.pointerId||!current)close();});
  for(const panel of layer.querySelectorAll('[data-mac-panel]')){
    const track=event=>{
      if(current?.panel!==panel||event.pointerType!=='mouse'||(event.buttons&~1))return;
      const item=event.type==='pointerleave'?null:event.target.closest(itemSelector);
      if(item===highlighted)return;
      highlight(item);
      if(!item)current.button.focus({preventScroll:true});
    };
    listen(panel,'pointermove',track);
    listen(panel,'pointerleave',track);
  }
  listen(root,'click',event=>{
    if(event.button!==0)return;
    if(current&&event.target.closest('[data-space-menu-trigger]')){close();return;}
    const item=event.target.closest('.space-mac-menu button');
    if(!item)return;
    const saved=selection;
    close(true);
    if(item.dataset.macTheme)execute('theme',{value:item.dataset.macTheme});
    if(item.dataset.macWindow)execute('open',{app:item.dataset.macWindow});
    if(item.dataset.macEdit)edit(item.dataset.macEdit,saved);
  });
  listen(document,'pointerdown',event=>{
    if(!event.target.closest('[data-mac-menu],.space-mac-menu'))close();
  });
  listen(document,'focusin',event=>{
    if(buttons.includes(event.target)){
      if(!current&&event.relatedTarget&&activeWindow()?.contains(event.relatedTarget))selection=capture(event.relatedTarget);
    }else if(!current?.panel.contains(event.target))close();
  });
  listen(document,'keydown',event=>{
    if(!current||event.defaultPrevented||composing(event))return;
    if((event.ctrlKey||event.metaKey)&&['k','j'].includes(event.key.toLowerCase())){close(true);return;}
    if(event.key==='Tab'){close(true);return;}
    if(event.key==='Escape'){event.preventDefault();close(true);return;}
    if(['ArrowLeft','ArrowRight'].includes(event.key)){
      event.preventDefault();
      const choices=buttons.filter(visible),index=choices.indexOf(current.button);
      if(!choices.length){close();return;}
      open(choices[(index+(event.key==='ArrowRight'?1:-1)+choices.length)%choices.length],0);
      return;
    }
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();
      const options=items(),index=options.indexOf(highlighted);
      if(!options.length)return;
      const next=event.key==='Home'?0:event.key==='End'?-1:event.key==='ArrowDown'?(index+1)%options.length:index<=0?-1:index-1;
      highlight(options.at(next),true);
    }
  });
  listen(window,'blur',()=>close());
  listen(window,'resize',()=>{
    if(!current)return;
    if(visible(current.button))alignPanel();else close();
  });
  const observer=new window.MutationObserver(()=>{if(root.hidden||root.dataset.cafeMode!=='desktop')close();});
  observer.observe(root,{attributes:true,attributeFilter:['hidden','data-cafe-mode']});
  const dispose=()=>{close();observer.disconnect();abort.abort();};
  listen(window,'pagehide',event=>{if(!event.persisted)dispose();else close();});
  return {dispose};
}
