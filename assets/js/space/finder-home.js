import { backChevron, bindCollectionKeys, nextChevron } from './finder-navigation.js';

import { finderObject } from './finder-objects.js';
import { mountJournal } from './public-journal.mjs';

const profileOrigins = new WeakMap();

export function recentWriting(articles = [], limit = 3) {
  return articles.filter(article=>typeof article.url==='string'&&article.url.startsWith('/')&&!article.url.startsWith('//')&&/^\d{4}[.-]\d{2}[.-]\d{2}$/.test(article.date || '')).slice().sort((a,b)=>b.date.replaceAll('.','-').localeCompare(a.date.replaceAll('.','-'))).slice(0,Math.max(0,limit));
}
export function mountFinderHome({ root, host, catalog, execute, openAllWriting, getState, escapeHTML, icon, payload }) {
  const html = escapeHTML;
  const t = (cn, en) => catalog.language === 'zh' ? cn : en;
  const folders = [
    ['products', t('作品', 'Projects'), ''],
    ['reader', t('文章与思考', 'Writing'), ''],
    ['photos', t('旅途相册', 'Photographs'), ''],
    ['books', t('书架', 'Books'), ''],
    ['notes', t('笔记', 'Notes'), ''],
    ['welcome', t('关于我', 'About me'), 'identity'],
  ];
  const route = (app, label, value = '', className = '', current = false) => `<button type="button"${className ? ` class="${className}"` : ''} data-open="${html(app)}" data-payload="${html(value)}"${current ? ' aria-current="page"' : ''}>${icon(app)}<span>${html(label)}</span></button>`;
  const recent = recentWriting(catalog.articles);
  const chevron = `<span aria-hidden="true">${nextChevron}</span>`;
  const searchTitle = t('搜索工作区', 'Search workspace');
  host.innerHTML = `<article class="space-welcome space-finder-home" data-finder-home data-finder-view="home">
    <div class="space-finder-home__overview">
      <header class="space-finder-toolbar">
        <strong class="finder-signature">Space</strong>
        <div class="space-finder-home__controls">
          <button type="button" data-space-launchpad-trigger aria-haspopup="dialog"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="1.5" width="5" height="5" rx="1.2"/><rect x="9.5" y="1.5" width="5" height="5" rx="1.2"/><rect x="1.5" y="9.5" width="5" height="5" rx="1.2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.2"/></svg>${t('所有应用', 'All apps')}</button>
          <button type="button" data-space-search-trigger aria-haspopup="dialog" aria-label="${searchTitle}" title="${searchTitle}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button>
        </div>
      </header>
      <div class="space-finder-home__body">
        <aside class="space-finder-home__sidebar">
          <p>${t('个人收藏', 'Favorites')}</p>
          <nav aria-label="${t('个人收藏', 'Favorites')}">${route('welcome', t('我的空间', 'My Space'), '', '', true)}${folders.map(([app, label, value]) => route(app, label, value)).join('')}</nav>
        </aside>
        <div class="space-finder-home__files" role="group" aria-label="${t('我的空间文件夹', 'My Space folders')}">
          ${folders.map(([app, label, value]) => `<button type="button" class="space-finder-home__item" data-open="${html(app)}" data-payload="${html(value)}">${finderObject(app, catalog.photos)}<strong>${html(label)}</strong></button>`).join('')}
        </div>
        ${recent.length ? `<section class="space-finder-recent" aria-label="${t('最近写下的文章', 'Recent writing')}">
          <header><h2>${t('最近写下的', 'Recent writing')}</h2><button type="button" data-finder-all-writing>${t('全部文章', 'All writing')}${chevron}</button></header>
          <div>${recent.map(article => `<button type="button" data-open="reader" data-payload="${html(article.url)}"><time datetime="${html(article.date.replaceAll('.','-'))}">${html(article.date)}</time><strong>${html(article.title)}</strong>${chevron}</button>`).join('')}</div>
        </section>` : ''}
      </div>
      <footer class="space-finder-status">
        <span>${t(`${folders.length} 个项目`, `${folders.length} items`)}</span>
        <button type="button" data-open="welcome" data-payload="identity">${t('关于我', 'About me')}</button>
        <button type="button" data-open="welcome" data-payload="thoughts">${t('公开手记','Public notes')} · Tormie</button>
      </footer>
    </div>
  </article>`;

  const article = host.querySelector('[data-finder-home]');
  const overview = host.querySelector('.space-finder-home__overview');
  const windowElement = host.closest('[data-space-window]');
  const controller = new AbortController();
  const { signal } = controller;
  bindCollectionKeys(overview.querySelector('.space-finder-home__files'), '.space-finder-home__item', {
    signal, grid: true, entry: windowElement, label: item => item.querySelector('strong').textContent,
  });
  bindCollectionKeys(overview.querySelector('nav'), 'button', { signal });
  if (recent.length) {
    overview.querySelector('[data-finder-all-writing]').addEventListener('click', openAllWriting, { signal });
    bindCollectionKeys(overview.querySelector('.space-finder-recent'), 'button', { signal });
  }
  const template = root.querySelector('[data-space-profile-template]');
  const windowID = windowElement?.dataset.spaceWindow || 'welcome';
  let disposed = false;
  let focusFrame = 0;

  if (template) {
    const about = '[data-open="welcome"][data-payload="identity"]';
    overview.addEventListener('click', event => {
      const source = event.target.closest(about);
      if (source) profileOrigins.set(host, { index: [...overview.querySelectorAll(about)].indexOf(source), top: host.scrollTop });
    }, { signal });
    const fragment = template.content.cloneNode(true);
    // Route sections retain their identity without colliding with the page's
    // native anchors when the language or a saved window is restored.
    const ids = new Map();
    fragment.querySelectorAll('[data-profile-section]').forEach(section => {
      const id = section.id || section.dataset.profileSection;
      ids.set(id, `space-profile-${id}`);
      section.id = ids.get(id);
    });
    fragment.querySelectorAll('a[href^="#"]').forEach(link => {
      const target = ids.get(link.hash.slice(1));
      if (target) link.setAttribute('href', `#${target}`);
    });
    const profileView = document.createElement('div');
    profileView.className = 'space-finder-profile';
    profileView.hidden = true;
    if (!fragment.querySelector('[data-finder-return]')) profileView.innerHTML = `<header class="space-finder-toolbar"><button type="button" data-finder-return>${backChevron}${t('我的空间', 'My Space')}</button><strong>${t('关于我', 'About me')}</strong></header>`;
    profileView.append(fragment);
    article.append(profileView);
    const profile = profileView.querySelector('[data-space-profile]');
    const flip = profile?.querySelector('.field-photo');
    flip?.addEventListener('click', () => {
      flip.setAttribute('aria-pressed', String(flip.getAttribute('aria-pressed') !== 'true'));
    }, { signal });
    const journal = profile?.querySelector('.space-journal');
    const showJournal = journal && mountJournal(journal, t, signal);
    const tabs = [...profileView.querySelectorAll('nav [data-profile-target]')];
    const titlebar = windowElement?.querySelector('.space-window__bar');
    const profileBar = profile?.querySelector('.space-profile__nav');
    const reveal = value => {
      if (value === 'about') value = 'identity';
      const target = [...profileView.querySelectorAll('[data-profile-section]')]
        .find(section => section.dataset.profileSection === value);
      if (!profile || !target || disposed) return;
      cancelAnimationFrame(focusFrame);
      const focused = document.activeElement;
      overview.hidden = true;
      profileView.hidden = false;
      // Transfer the single drag handle to the visible title strip.
      if (titlebar && profileBar && article.dataset.finderView !== 'profile') {
        titlebar.removeAttribute('data-window-drag');
        profileBar.setAttribute('data-window-drag','');
        signal.addEventListener('abort',()=>titlebar.setAttribute('data-window-drag',''),{once:true});
      }
      article.dataset.finderView = 'profile';
      profile.open = true;
      for (const section of profile.querySelectorAll('section[data-profile-section]')) section.hidden = section !== target;
      for (const tab of tabs) {
        if (tab.dataset.profileTarget === value) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
      }
      host.scrollTop = 0;
      target.scrollTop = 0;
      showJournal?.(value === 'thoughts');
      if (value === 'start-here') target.querySelector('details')?.setAttribute('open', '');
      target.tabIndex = -1;
      focusFrame = requestAnimationFrame(() => {
        focusFrame = 0;
        const state = getState();
        const win = state.windows?.find(win => win.id === windowID);
        if (disposed || !host.isConnected || state.active !== windowID || win?.minimized) return;
        // A dialog or a newer deliberate focus choice keeps keyboard ownership.
        if (![focused, windowElement, document.body, target].includes(document.activeElement)) return;
        if (!tabs.includes(focused)) target.focus({ preventScroll: true });
      });
    };
    for (const [index, tab] of tabs.entries()) {
      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[next].focus();
        reveal(tabs[next].dataset.profileTarget);
      }, { signal });
    }
    profileView.querySelectorAll('[data-profile-target]').forEach(control => {
      control.addEventListener('click', () => reveal(control.dataset.profileTarget), { signal: controller.signal });
    });
    profileView.querySelector('[data-finder-return]').addEventListener('click', () => {
      cancelAnimationFrame(focusFrame);
      const origin = profileOrigins.get(host);
      profileOrigins.delete(host);
      execute('open', { app: 'welcome', payload: '' });
      // The desktop remounts this window body and focuses its region first.
      host.scrollTop = origin?.top || 0;
      queueMicrotask(() => {
        if (!origin || !host.isConnected || getState().active !== windowID || document.activeElement !== windowElement) return;
        const source = host.querySelectorAll(about)[origin.index];
        const target = source?.getClientRects().length ? source : host.querySelector('.space-finder-home__item[data-payload="identity"]');
        target?.focus({ preventScroll: true });
        target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      });
    }, { signal: controller.signal });
    if (payload) reveal(payload);
  }

  return () => {
    disposed = true;
    cancelAnimationFrame(focusFrame);
    controller.abort();
  };
}
