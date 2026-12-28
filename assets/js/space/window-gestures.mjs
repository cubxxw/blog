import { fitRect } from './state.mjs';
import { isEditableTarget } from './navigation.mjs';
import { usesSingleWindow } from './reading-layout.mjs';

export const resizeHandles = ['n','e','s','w','ne','nw','se','sw']
  .map(edge => `<div class="space-resize" aria-hidden="true" data-window-resize="${edge}"></div>`).join('');

// A miniature physical screen is a temporary projection. Like the single-window
// layout it must not permanently shrink or relocate windows on the full desktop.
export function windowViewport(root, {durable=false}={}) {
  const width=root.clientWidth;
  const screen=root.querySelector('.jiangnan-workspace[data-surface="computer"],.jiangnan-workspace[data-surface="monitor"]');
  if(durable && (screen || usesSingleWindow(width))) return {width:10000,height:10000};
  const surface=screen||root;
  return {width:surface.clientWidth,height:Math.max(240,surface.clientHeight-(width<=640?44:32))};
}

export function maximizedRect(view) {
  return { x:8, y:8, width:view.width-16, height:view.height-108 };
}

export function paintWindowRect(el, rect) {
  const { width, height, x, y } = rect;
  if (el.style.width !== width+'px') el.style.width = width+'px';
  if (el.style.height !== height+'px') el.style.height = height+'px';
  el.style.transform = `translate(${x}px,${y}px)`;
}

// Resizing must never push the opposite edge away from the pointer. Reuse
// fitRect's minimum sizes and Dock reserve, including on very short displays.
export function resizeRect(rect, edge, dx, dy, view) {
  const {x,y,width,height} = rect, right=x+width, bottom=y+height;
  const limits = fitRect({width:view.width,height:view.height},view);
  const size = fitRect({
    width:edge.includes('e') ? Math.min(limits.width-x,width+dx) :
      edge.includes('w') ? Math.min(right,width-dx) : width,
    height:edge.includes('s') ? Math.min(limits.height-y,height+dy) :
      edge.includes('n') ? Math.min(bottom,height-dy) : height,
  },view);
  return {
    x:edge.includes('w') ? right-size.width : x,
    y:edge.includes('n') ? bottom-size.height : y,
    width:size.width, height:size.height,
  };
}

function snapTarget(x,y,view) {
  const side = x <= 20 ? 'left' : x >= view.width-20 ? 'right' : null;
  if (side) {
    const width=(view.width-24)/2;
    const rect=fitRect({x:side==='left'?8:width+16,y:8,width,height:view.height-116},view);
    return {side,rect};
  }
  return y<=10 ? {side:'max',rect:maximizedRect(view)} : null;
}

// Only a completed gesture writes to the workspace. The framed 3D monitor can
// scale each axis independently, so measure the real window plane at grab time.
export function mountWindowGestures({layer,preview,viewport,getState,canMove,update,projectedRect=(win,view)=>fitRect(win.rect,view)}) {
  const doc=layer.ownerDocument, browser=doc.defaultView;
  let drag=null;
  const interactive=target=>target.closest('button,a,[role="button"]')||isEditableTarget(target);

  layer.addEventListener('focusin',event=>{
    const el=event.target.closest('[data-space-window]');
    if(el && getState().active!==el.dataset.spaceWindow) update({type:'focus',id:el.dataset.spaceWindow});
  });
  layer.addEventListener('dblclick',event=>{
    const bar=event.target.closest('[data-window-drag]');
    if(!bar || event.button!==0 || interactive(event.target)) return;
    const id=bar.closest('[data-space-window]').dataset.spaceWindow;
    if(canMove(id)) update({type:'maximize',id});
  });
  layer.addEventListener('pointerdown',event=>{
    if(drag || event.button!==0 || !event.isPrimary) return;
    const el=event.target.closest('[data-space-window]');
    if(!el) return;
    const id=el.dataset.spaceWindow;
    if(getState().active!==id) update({type:'focus',id});
    const control=event.target.closest('[data-window-resize],[data-window-drag]');
    if(!control || !canMove(id) || interactive(event.target)) return;
    const win=getState().windows.find(w=>w.id===id);
    const edge=control.dataset.windowResize;
    if(!win || (edge && win.maximized)) return;
    const bounds=layer.getBoundingClientRect(), view=viewport();
    if(!bounds.width || !bounds.height) return;
    const sx=layer.clientWidth/bounds.width, sy=layer.clientHeight/bounds.height;
    const fitted=projectedRect(win,view);
    const start=win.maximized ? maximizedRect(view) : fitted;
    const anchor=((event.clientX-bounds.left)*sx-start.x)/start.width;
    const rect=win.maximized ? {...fitted,x:start.x+anchor*(start.width-fitted.width),y:start.y} : start;
    try { control.setPointerCapture(event.pointerId); } catch { return; }
    event.preventDefault();
    // A drag on a background window must not leave typing in the old one.
    // A drag within the editor's own window preserves its caret and selection.
    if(!el.contains(doc.activeElement)) el.focus({preventScroll:true});
    drag={id,el,edge,control,pointer:event.pointerId,maximized:win.maximized,start,rect,view,bounds,sx,sy,
      x:event.clientX,y:event.clientY,threshold:event.pointerType==='touch'?6:3,
      top:layer.offsetTop,left:layer.offsetLeft,frame:null,moved:false,snap:null};
  });

  function paint(event) {
    const d=drag, dx=event.clientX-d.x, dy=event.clientY-d.y;
    if(!d.moved) {
      if(Math.hypot(dx,dy)<d.threshold) return;
      d.moved=true;
      d.el.dataset.dragging='true';
    }
    d.next=d.edge ? resizeRect(d.rect,d.edge,Math.round(dx*d.sx),Math.round(dy*d.sy),d.view)
      : fitRect({...d.rect,x:Math.round(d.rect.x+dx*d.sx),y:Math.round(d.rect.y+dy*d.sy)},d.view);
    paintWindowRect(d.el,d.next);
    const snap=d.edge ? null : snapTarget((event.clientX-d.bounds.left)*d.sx,(event.clientY-d.bounds.top)*d.sy,d.view);
    if(d.snap?.side===snap?.side) return;
    d.snap=snap;
    preview.hidden=!snap;
    if(snap) {
      const {x,y,width,height}=snap.rect;
      Object.assign(preview.style,{left:(d.left+x)+'px',top:(d.top+y)+'px',bottom:'auto',width:width+'px',height:height+'px'});
    }
  }
  function finish(event) {
    const d=drag;
    if(!d) return;
    if(d.frame!==null) browser.cancelAnimationFrame(d.frame);
    // Pointerup may arrive before the last frame, or with no pointermove.
    if(event) paint(event);
    drag=null;
    if(d.control.hasPointerCapture(d.pointer)) d.control.releasePointerCapture(d.pointer);
    if(!d.moved) return;
    delete d.el.dataset.dragging;
    preview.hidden=true;
    if(!event) { paintWindowRect(d.el,d.start); return; }
    if(d.snap?.side==='max') {
      if(!d.maximized) update({type:'maximize',id:d.id});
      else paintWindowRect(d.el,d.start);
    } else update({type:'geometry',id:d.id,rect:d.snap?.rect||d.next});
  }
  layer.addEventListener('pointermove',event=>{
    if(drag?.pointer!==event.pointerId) return;
    drag.pending=event;
    if(drag.frame===null) drag.frame=browser.requestAnimationFrame(()=>{
      drag.frame=null;
      paint(drag.pending);
    });
  });
  layer.addEventListener('pointerup',event=>{if(drag?.pointer===event.pointerId) finish(event);});
  for(const type of ['pointercancel','lostpointercapture']) {
    layer.addEventListener(type,event=>{if(drag?.pointer===event.pointerId) finish();});
  }
  const cancel=()=>finish();
  browser.addEventListener('blur',cancel);
  browser.addEventListener('resize',cancel);
  browser.addEventListener('pagehide',cancel);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden) cancel();});
  doc.addEventListener('keydown',event=>{
    if(!drag || event.key!=='Escape' || event.isComposing || event.keyCode===229) return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
  },true);
  return cancel;
}
