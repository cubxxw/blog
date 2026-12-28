// Leave high-resolution pixel streams (including their OS momentum), touch,
// horizontal gestures, editing and zoom with the browser. Only take discrete
// notches on the list and document surfaces that we own.
export function wheelStep(event) {
  if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey || event.deltaX || event.deltaZ) return 0;
  const mode = event.deltaMode, y = event.deltaY;
  if (mode === 1) return y*24;
  if (mode !== 0 || ![100,120].includes(Math.abs(y))) return 0;
  if (event.wheelDeltaY && Math.abs(event.wheelDeltaY)!==120) return 0;
  return y;
}

const surfaces = '[data-library-list], .space-library .space-sidebar, .note-pages, .space-finder-profile [data-profile-section], [data-window-body]';
const native = 'input,textarea,select,[contenteditable],iframe,pre,dialog,.space-reader-tools__panel,[data-app="map"],[data-app="browser"],[data-app="agent"],[data-app="terminal"]';

export function mountDesktopScroll(root, layer) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = null, frame = 0;
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    motion = null;
  }
  function tick(now) {
    frame = 0;
    const {node, last, from, to, start, content} = motion;
    // Focus, native scrollbar, navigation or a surface switch always wins.
    if (reduce.matches || !node.isConnected || !node.clientHeight ||
        node.firstElementChild !== content || node.scrollTop !== last ||
        node.closest('[hidden],[inert]')) return stop();
    const t = Math.max(0,Math.min(1,(now-start)/210));
    node.scrollTop = to + (from-to)*(1-t)**4;
    motion.last = node.scrollTop;
    if (t === 1 || Math.abs(to-motion.last)<.5) return stop();
    frame = requestAnimationFrame(tick);
  }
  layer.addEventListener('wheel', event => {
    const step = wheelStep(event);
    if (!step || reduce.matches || root.dataset.environmentPaused==='true' ||
        event.target.closest(native)) return stop();
    const node = event.target.closest(surfaces);
    if (!node || node.scrollHeight<=node.clientHeight ||
        !['auto','scroll'].includes(getComputedStyle(node).overflowY)) return stop();
    // A nested scroll box (code, photos, journal, etc.) keeps its own edges.
    for (let child=event.target;child!==node;child=child.parentElement) {
      if (child.scrollHeight>child.clientHeight && /auto|scroll/.test(getComputedStyle(child).overflowY)) return stop();
    }
    const from = node.scrollTop, max = node.scrollHeight-node.clientHeight;
    const queued = motion?.node===node && motion.last===from && motion.content===node.firstElementChild &&
      (motion.to-from)*step>0 ? motion.to : from;
    const to = Math.max(0,Math.min(max,queued+step));
    if (to===from) return stop();
    event.preventDefault();
    motion = {node,from,to,last:from,start:performance.now(),content:node.firstElementChild};
    if (!frame) frame = requestAnimationFrame(tick);
  }, {passive:false});
  for (const type of ['pointerdown','keydown','focusin','space:surfacechange','bear:workspace-change']) {
    root.addEventListener(type,stop,{capture:true,passive:true});
  }
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
}
