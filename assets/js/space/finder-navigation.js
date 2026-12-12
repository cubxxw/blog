const chevron = path => `<svg viewBox="0 0 16 16" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
export const backChevron = chevron('m10 3.5-4.5 4.5 4.5 4.5');
export const nextChevron = chevron('m6 3.5 4.5 4.5L6 12.5');

// Keep native buttons and single-click activation. Arrow keys only move focus
// inside the collection where the user is working, even in a scaled monitor.
export function plainKey(event) {
  return !event.defaultPrevented && !event.isComposing && event.keyCode !== 229 &&
    !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
}

export function bindCollectionKeys(container, selector, { signal, grid = false, rows = false, entry, up, label } = {}) {
  const navigate = event => {
    if (!plainKey(event) || container.closest('[hidden], [inert]')) return;
    const start = event.target === entry || event.target === container;
    const current = !start && event.target.closest(selector);
    if (!start && (!current || !container.contains(current))) return;
    const key = event.key;
    const initial = !start && label && /^[\p{L}\p{N}]$/u.test(key);
    if (!initial && !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key) &&
        !(grid && ['ArrowLeft', 'ArrowRight'].includes(key))) return;
    const items = rows ? container.children : [...container.querySelectorAll(selector)];
    if (!items.length || (rows && !items[0].matches(selector))) return;
    const index = rows ? -1 : items.indexOf(current);
    let next;
    if (initial) {
      // Repeated initials cycle through matches (e.g. Projects, Photographs).
      const ordered = items.slice(index + 1).concat(items.slice(0, index + 1));
      next = ordered.find(item => label(item).trim().toLocaleLowerCase().startsWith(key.toLocaleLowerCase()));
      if (!next) return;
    } else if (key === 'Home' || key === 'End' || start) {
      next = ['End', 'ArrowUp', 'ArrowLeft'].includes(key) ? items[items.length - 1] : items[0];
    } else if (rows) {
      // The library can contain hundreds of rows; avoid a full scan per key.
      next = key === 'ArrowUp' ? current.previousElementSibling || up : current.nextElementSibling;
    } else {
      // offsetTop is in layout coordinates, unaffected by the café's 3D transform.
      const columns = grid ? items.findIndex(item => item.offsetTop !== items[0].offsetTop) : 1;
      const step = columns === -1 ? items.length : columns;
      if (key === 'ArrowUp') next = items[index - step] || up;
      if (key === 'ArrowDown' && index - index % step + step < items.length) {
        next = items[Math.min(index + step, items.length - 1)];
      }
      if (key === 'ArrowLeft' && index % step > 0) next = items[index - 1];
      if (key === 'ArrowRight' && (index + 1) % step > 0) next = items[index + 1];
    }
    event.preventDefault();
    if (next && next !== current) {
      next.focus({ preventScroll: true });
      next.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  };
  (entry || container).addEventListener('keydown', navigate, { signal });
}
