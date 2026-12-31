import * as params from '@params';

(() => {
  const palette = document.getElementById('search-command-palette');
  if (!palette) return;
  const input = palette.querySelector('.search-palette__input');
  const status = document.getElementById('search-empty');
  const retry = document.getElementById('search-index-retry');
  const fullLink = document.getElementById('search-full-link');
  const triggers = document.querySelectorAll('[data-search-trigger], .nav-search-trigger');
  const zh = document.documentElement.lang.toLowerCase().startsWith('zh');
  let loading, owned = false, returnFocus = null, state = 'idle', intent = 0, attempts = 0;

  // Local shortcuts are independent links, never entries in the full-text
  // listbox. Leave the deadline, Retry, AI, ranking and empty state to the
  // controller. Keep the same links on screen across controller handoff.
  let shortcuts, titleTimer, titleCatalog, titleQuery = '', releaseOnBlur = false;
  // Leave the initial document untouched. Only add the list if a slow
  // search actually has useful matches.
  function mountShortcuts() {
    shortcuts = document.createElement('div');
    shortcuts.setAttribute('role', 'group');
    shortcuts.className = 'search-palette__results';
    shortcuts.id = 'search-title-shortcuts';
    shortcuts.hidden = true;
    shortcuts.setAttribute('aria-label', zh ? '标题匹配' : 'Title matches');
    // Additional results must not displace the Retry button mid-click.
    retry.after(shortcuts);
    shortcuts.addEventListener('focusout', () => queueMicrotask(() => {
      if (releaseOnBlur && !shortcuts.contains(document.activeElement)) showTitles(false);
    }));
  }
  function showTitles(pending) {
    // Do not replace a keyboard user's chosen link between ArrowDown and
    // Enter, even if the full index has just become available.
    const current = palette.hidden ? '' : input.value.trim().toLowerCase();
    const focused = shortcuts?.contains(document.activeElement);
    releaseOnBlur = !pending && focused && current && current === titleQuery;
    if (releaseOnBlur) return;
    // Programmatically choosing an AI prompt can leave focus on an old
    // shortcut. Move it before removing those links for the new query.
    if (focused && !palette.hidden && current !== titleQuery) input.focus({preventScroll: true});
    const query = pending ? current : '';
    if (titleQuery === query) return;
    titleQuery = query;
    clearTimeout(titleTimer);
    if (shortcuts) {
      shortcuts.hidden = true;
      shortcuts.replaceChildren();
    }
    if (!query) return;
    titleTimer = setTimeout(() => {
      if (palette.hidden || input.value.trim().toLowerCase() !== query) return;
      titleCatalog ||= JSON.parse(params.titles);
      // Prefer a title that begins with the query over a passing
      // mention in a monthly roundup. Preserve recency within each set.
      const starts = [], mentions = [];
      for (const row of titleCatalog) {
        const position = row.title.toLowerCase().indexOf(query);
        if (position === 0) starts.push(row);
        else if (position > 0 && mentions.length < 4) mentions.push(row);
        if (starts.length === 4) break;
      }
      const hits = starts.concat(mentions).slice(0, 4);
      if (!hits.length) return;
      if (!shortcuts) mountShortcuts();
      const label = document.createElement('span');
      label.className = 'search-palette__meta';
      label.textContent = zh ? '仅匹配标题' : 'Title matches only';
      shortcuts.append(label);
      for (const {title, path} of hits) {
        const link = document.createElement('a');
        link.className = 'search-palette__result-link';
        link.textContent = title;
        link.href = path;
        shortcuts.append(link);
      }
      shortcuts.hidden = false;
    }, 250);
  }
  palette.addEventListener('search:titles', e => showTitles(e.detail));
  window.addEventListener('pagehide', () => showTitles(false));
  document.addEventListener('keydown', event => {
    if (!shortcuts || shortcuts.hidden || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const links = [...shortcuts.querySelectorAll('a')];
    const index = links.indexOf(event.target);
    if (event.target !== input && index < 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); event.stopImmediatePropagation();
      const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
      (links[next] || input).focus();
    }
  }, true);

  function loadSearch() {
    if (window.__searchPaletteReady) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const src = new URL(params.controllerSrc, window.location.href);
      // Removing a script does not necessarily cancel its in-flight fetch.
      // Explicit recovery must not join that same stalled browser request.
      if (++attempts > 1) src.searchParams.set('search-retry', String(attempts));
      script.src = src.href;
      script.integrity = params.controllerIntegrity;
      script.crossOrigin = 'anonymous';
      const fail = timedOut => {
        clearTimeout(timer); script.onload = script.onerror = null; script.remove();
        const error = new Error('Search controller unavailable');
        error.name = timedOut ? 'TimeoutError' : 'Error';
        reject(error);
      };
      const timer = setTimeout(() => fail(true), 15000);
      script.onload = () => {
        clearTimeout(timer);
        if (window.__searchPaletteReady) resolve();
        else fail(false);
      };
      script.onerror = () => fail(false);
      document.head.appendChild(script);
    });
    loading.catch(() => { loading = null; });
    return loading;
  }

  // Warm only the local-language search engine. Never start AI or steal
  // ownership from a pending shortcut, a closed dialog or a retry.
  const connectionAllowsWarmup = () =>
    !navigator.connection?.saveData && !/2g|3g/.test(navigator.connection?.effectiveType || '');
  // Space has its own search. Its hidden reading frame needs this search
  // only when opened. Keep explicit shortcuts and retries independent.
  const canWarm = () => !attempts && !owned && !document.hidden && connectionAllowsWarmup()
    && !document.querySelector('[data-bear-workspace]')
    && !window.frameElement?.closest('.space-listening-page:is([hidden],[data-study-pending])');
  function warm() {
    if (!canWarm()) return;
    loadSearch().then(() => {
      if (!document.hidden && !owned && palette.hidden && !intent && connectionAllowsWarmup())
        document.dispatchEvent(new Event('search:warm'));
    }).catch(() => {}); // The next explicit open can retry independently.
  }
  function scheduleWarmup() {
    if (!window.requestIdleCallback) return;
    setTimeout(() => {
      if (canWarm()) window.requestIdleCallback(warm, {timeout: 4000});
    }, 5000);
  }
  if (document.readyState === 'complete') scheduleWarmup();
  else window.addEventListener('load', scheduleWarmup, {once: true});

  function activate() {
    if (!owned) return;
    owned = false; intent++; status.style.minHeight = '';
    document.dispatchEvent(new CustomEvent('search:activate', { detail: { returnFocus } }));
    returnFocus = null;
  }

  function start() {
    if (state === 'loading') return;
    // Keep the retry target still when a wrapped error becomes a shorter
    // loading message (mobile widths and enlarged reader text).
    // Computed height strings can round down by a layout unit. The shared
    // reset uses border-box; retain the precise measured border-box height.
    if (state === 'error') status.style.minHeight = `${status.getBoundingClientRect().height}px`;
    state = 'loading'; const current = ++intent;
    input.setAttribute('aria-busy', 'true');
    status.hidden = false;
    status.textContent = zh ? '正在准备搜索…' : 'Preparing search…';
    retry.setAttribute('aria-disabled', 'true');
    loadSearch().then(() => { if (owned && current === intent) activate(); }).catch(error => {
      if (!owned || current !== intent) return;
      state = 'error'; input.setAttribute('aria-busy', 'false');
      status.textContent = error.name === 'TimeoutError'
        ? (zh ? '搜索超时，请重试。' : 'Search timed out. Please try again.')
        : (zh ? '暂时无法搜索，请重试。' : 'Search is unavailable. Please try again.');
      retry.hidden = false; retry.setAttribute('aria-disabled', 'false');
    });
  }

  function open(trigger) {
    if (owned) return;
    owned = true; returnFocus = trigger || document.activeElement; state = 'idle';
    palette.removeAttribute('hidden'); document.body.classList.add('search-palette-open');
    triggers.forEach(t => t.setAttribute('aria-expanded', 'true'));
    retry.hidden = true; status.style.minHeight = ''; input.focus(); start();
  }

  function close() {
    owned = false; intent++; state = 'idle';
    palette.setAttribute('hidden', ''); document.body.classList.remove('search-palette-open');
    triggers.forEach(t => t.setAttribute('aria-expanded', 'false'));
    showTitles(false);
    input.value = ''; input.setAttribute('aria-busy', 'false');
    status.hidden = true; status.style.minHeight = ''; retry.hidden = true;
    if (fullLink) { const url = new URL(fullLink.href); url.searchParams.delete('q'); fullLink.href = url.href; }
    returnFocus?.focus({ preventScroll: true }); returnFocus = null;
  }

  function isShortcut(event) {
    return event.key === '/' ||
      ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k');
  }

  document.addEventListener('click', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (owned && target.closest('.search-palette__close, .search-palette__backdrop, #search-index-retry')) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (target.closest('#search-index-retry')) start(); else close();
      return;
    }
    const trigger = target.closest('[data-search-trigger], .nav-search-trigger');
    if (!trigger || (!owned && window.__searchPaletteReady)) return;
    event.preventDefault(); event.stopImmediatePropagation(); open(trigger);
  }, true);

  document.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (owned) {
      event.stopImmediatePropagation();
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      else if (isShortcut(event) && (event.metaKey || event.ctrlKey)) event.preventDefault();
      else if (event.key === 'Enter' && event.target === input) event.preventDefault();
      else if (event.key === 'Tab') {
        const items = [...palette.querySelectorAll('a[href],button,input,[tabindex]')]
          .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
      return;
    }
    if(document.querySelector('[data-product-space][data-product-view="bear"] [data-bear-workspace][data-ready="true"]'))return;
    if (!isShortcut(event) || window.__searchPaletteReady) return;
    if (event.key === '/' && /input|textarea|select/i.test(event.target.tagName)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    open(document.activeElement);
  }, true);

  input.addEventListener('input', event => {
    if (!owned) return;
    event.stopImmediatePropagation();
    showTitles(true);
    if (fullLink) {
      const url = new URL(fullLink.href), query = input.value.trim();
      if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
      fullLink.href = url.href;
    }
  }, true);
  // A removed/timed-out script may still finish. Adopt it only while this
  // dialog is still owned, preserving the latest query and return focus.
  document.addEventListener('search:controller-ready', activate);
})();
