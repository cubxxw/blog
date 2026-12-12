// Keep pointer hit targets fixed. Only the artwork moves as the pointer crosses
// the dock. Read actual screen coordinates because the monitor may be scaled.
export function mountDesktopControls({ root, getState, windowAction, t }) {
  const dock = root.querySelector('[data-space-dock]');
  const files = root.querySelector('[data-mac-desktop-icons]');
  const buttons = [...dock.querySelectorAll('button[data-open]')];
  const events = new AbortController();
  const on = (el, name, handler) => el.addEventListener(name, handler, { signal: events.signal });
  const canMagnify = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 641px) and (prefers-reduced-motion: no-preference)');
  let frame = 0, pointerX, trigger;
  const panel = document.createElement('div');
  panel.className = 'space-dock-menu';
  panel.setAttribute('role', 'menu');
  panel.hidden = true;
  // Use the footer's coordinate system, including when it moves into the room.
  const footer = dock.parentElement;
  footer.append(panel);

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const button of buttons) button.style.removeProperty('--dock-distance');
  }
  function paint() {
    frame = 0;
    const rects = buttons.map(button => button.getBoundingClientRect());
    rects.forEach(({ left, width }, index) => {
      if (!width) return;
      const x = (pointerX - left - width / 2) / (width * 1.65);
      const lift = Math.max(0, 1 - x * x) ** 2;
      buttons[index].style.setProperty('--dock-distance', lift.toFixed(3));
    });
  }
  on(dock, 'pointermove', event => {
    if (!canMagnify.matches || event.pointerType !== 'mouse' || event.buttons || trigger) return;
    pointerX = event.clientX;
    if (!frame) frame = requestAnimationFrame(paint);
  });
  on(dock, 'pointerleave', reset);
  on(dock, 'pointercancel', reset);
  on(canMagnify, 'change', reset);

  function dismiss(restore = false) {
    if (!trigger) return;
    const origin = trigger;
    trigger = null;
    origin.removeAttribute('aria-expanded');
    panel.hidden = true;
    if (restore && origin.isConnected && !origin.closest('[inert],[hidden]')) origin.focus({ preventScroll: true });
  }
  function show(button) {
    dismiss();
    reset();
    const win = getState().windows.find(w => w.app === button.dataset.open);
    trigger = button;
    button.setAttribute('aria-expanded', 'true');
    panel.setAttribute('aria-label', button.getAttribute('aria-label'));
    panel.replaceChildren();
    function item(label, handler) {
      const control = document.createElement('button');
      control.type = 'button';
      control.setAttribute('role', 'menuitem');
      control.textContent = label;
      control.addEventListener('click', () => { dismiss(true); handler(); });
      panel.append(control);
    }
    item(win?.minimized ? t('恢复窗口','Restore window') : win ? t('移到最前面','Bring to front') : t('打开','Open'), () => button.click());
    if (win && !win.minimized) item(t('最小化','Minimize'), () => windowAction('minimize', win.id));
    if (win) item(t('关闭窗口','Close window'), () => windowAction('close', win.id));
    panel.hidden = false;
    const base = footer.getBoundingClientRect(), target = button.getBoundingClientRect();
    const scale = base.width / footer.offsetWidth || 1;
    const centered = (target.left - base.left + target.width / 2) / scale - panel.offsetWidth / 2;
    panel.style.left = Math.max(0, Math.min(centered, footer.offsetWidth - panel.offsetWidth)) + 'px';
    panel.firstElementChild.focus({ preventScroll: true });
  }
  on(dock, 'contextmenu', event => {
    const button = event.target.closest('button[data-open]');
    if (!button) return;
    event.preventDefault();
    show(button);
  });
  // Arrow keys supplement ordinary Tab navigation; Enter/Space remain native.
  function navigate(container, event, vertical) {
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    const [previous, next] = vertical ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight'];
    if (![previous, next, 'Home', 'End'].includes(event.key)) return;
    const items = [...container.querySelectorAll('button:not(:disabled)')].filter(b => b.getClientRects().length);
    const index = items.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (index + (event.key === next ? 1 : -1) + items.length) % items.length;
    items[target].focus();
  }
  on(dock, 'keydown', event => {
    const button = event.target.closest('button[data-open]');
    if (!button || event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey) || (event.key === 'ArrowUp' && !event.shiftKey)) {
      event.preventDefault();
      show(button);
    } else navigate(dock, event, false);
  });
  on(files, 'keydown', event => navigate(files, event, !matchMedia('(max-height: 610px)').matches));
  on(panel, 'keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); dismiss(true); }
    else if (event.key === 'Tab') dismiss(true);
    else navigate(panel, event, true);
  });
  on(document, 'pointerdown', event => { if (trigger && !panel.contains(event.target)) dismiss(); });
  on(document, 'focusin', event => { if (trigger && !panel.contains(event.target)) dismiss(); });
  on(root, 'bear:workspace-change', () => dismiss());
  const clear = () => { reset(); dismiss(); };
  on(window, 'blur', clear);
  on(window, 'resize', clear);
  on(window, 'pagehide', event => { clear(); if (!event.persisted) events.abort(); });
}
