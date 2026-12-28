// A native modal lives in the viewport's top layer, even on the scaled CRT.
// The floating companion instead inherits the desktop's exact scale. Keep
// offsets local to each surface, including when clamping after a size change.
export function mountDialogGestures(root, dialogs, label) {
  const doc=root.ownerDocument, browser=doc.defaultView;
  let grab=null;
  const offsets=new Map();
  function bounds(panel) {
    const surface=root.dataset.cafeMode==='desktop' ? root.querySelector('.jiangnan-workspace[data-surface="computer"]') : null;
    const layer=panel.closest('[data-space-windows]');
    const frame=(layer||surface)?.getBoundingClientRect();
    const box=panel.getBoundingClientRect(), {x,y}=offsets.get(panel);
    const sx=layer&&frame.width ? layer.clientWidth/frame.width : 1;
    const sy=layer&&frame.height ? layer.clientHeight/frame.height : 1;
    const left=frame?.left||0, top=frame?.top||0;
    const right=frame?.right??doc.documentElement.clientWidth;
    const bottom=frame?.bottom??doc.documentElement.clientHeight;
    return {sx,sy,minX:(left-box.left)*sx+x+8,maxX:(right-box.right)*sx+x-8,
      minY:(top-box.top)*sy+y+8,maxY:(bottom-box.bottom)*sy+y-(layer?100:8)};
  }
  function move(panel,x,y,limit=bounds(panel)) {
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    x=clamp(x,limit.minX,limit.maxX);
    y=clamp(y,limit.minY,limit.maxY);
    offsets.set(panel,{x,y});
    panel.style.translate=`${x}px ${y}px`;
  }
  function restore(panel) {
    offsets.set(panel,{x:0,y:0});
    panel.style.removeProperty('translate');
  }
  function paint(event) {
    const d=grab, dx=event.clientX-d.startX, dy=event.clientY-d.startY;
    if(!d.moved && Math.hypot(dx,dy)<3)return;
    d.moved=true;
    d.panel.dataset.moving='true';
    move(d.panel,d.x+dx*d.limit.sx,d.y+dy*d.limit.sy,d.limit);
  }
  function end(event) {
    const d=grab;
    if(!d)return;
    if(d.frame!=null)browser.cancelAnimationFrame(d.frame);
    if(event)paint(event);
    else if(d.moved)move(d.panel,d.x,d.y,d.limit);
    grab=null;
    delete d.panel.dataset.moving;
    if(d.handle.hasPointerCapture(d.pointer))d.handle.releasePointerCapture(d.pointer);
  }
  const observer=new browser.ResizeObserver(entries=>{
    for(const {target:panel} of entries) {
      if(!offsets.has(panel))continue;
      if(!panel.getClientRects().length) {
        if(grab?.panel===panel)end();
        restore(panel);
        continue;
      }
      if(grab?.panel===panel)grab.limit=bounds(panel);
      const {x,y}=offsets.get(panel);
      if(x||y)move(panel,x,y);
    }
  });
  function register(panel) {
    const handle=panel.querySelector('header');
    const grip=doc.createElement('button');
    grip.type='button';
    grip.className='space-dialog-grip';
    grip.title=label;
    grip.setAttribute('aria-label',label);
    handle.append(grip);
    restore(panel);
    observer.observe(panel);
    const recenter=()=>{ if(!grab)restore(panel); };
    grip.addEventListener('keydown',event=>{
      if(event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey)return;
      const step=event.shiftKey?32:12;
      const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
      if(!delta && event.key!=='Home')return;
      event.preventDefault();
      if(grab)return;
      const {x,y}=offsets.get(panel);
      if(delta)move(panel,x+delta[0],y+delta[1]);
      else recenter();
    });
    grip.addEventListener('click',event=>{if(event.detail===0)recenter();});
    const usable=target=>target===grip||!target.closest('button,input,label,a,select,textarea');
    handle.addEventListener('dblclick',event=>{if(usable(event.target))recenter();});
    handle.addEventListener('pointerdown',event=>{
      if(grab||!event.isPrimary||event.button!==0||!usable(event.target)||!grip.offsetWidth)return;
      try{handle.setPointerCapture(event.pointerId);}catch{return;}
      event.preventDefault();
      grab={panel,handle,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,
        ...offsets.get(panel),limit:bounds(panel)};
    });
    handle.addEventListener('pointermove',event=>{
      if(grab?.pointer!==event.pointerId || grab.handle!==handle)return;
      grab.pending=event;
      if(grab.frame==null)grab.frame=browser.requestAnimationFrame(()=>{
        grab.frame=null;
        paint(grab.pending);
      });
    });
    handle.addEventListener('pointerup',event=>{if(grab?.pointer===event.pointerId)end(event);});
    for(const name of ['pointercancel','lostpointercapture']) {
      handle.addEventListener(name,event=>{if(grab?.pointer===event.pointerId)end();});
    }
    const resetPanel=()=>{
      if(grab?.panel===panel)end();
      restore(panel);
    };
    panel.addEventListener('close',resetPanel);
    return ()=>{
      resetPanel();
      observer.unobserve(panel);
      offsets.delete(panel);
    };
  }
  dialogs.forEach(register);
  doc.addEventListener('keydown',event=>{
    if(!grab||event.key!=='Escape'||event.isComposing||event.keyCode===229)return;
    event.preventDefault();
    event.stopPropagation();
    end();
  },true);
  const reset=()=>{end();for(const panel of offsets.keys())restore(panel);};
  browser.addEventListener('blur',()=>end());
  browser.addEventListener('resize',reset);
  root.addEventListener('space:surfacechange',reset);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)end();});
  return register;
}
