import { mountBookshelf } from './bookshelf.js';
import { safeURL } from './state.mjs';
import { mountMedia } from './media.js';
import { mountAgent } from './agent-panel.js';
import { mountFinderHome } from './finder-home.js';
import { backChevron, bindCollectionKeys, plainKey } from './finder-navigation.js';
import { mountBrowser, websiteFrame } from './browser.js';
import { projectHomeHTML } from './project-home.js';
import { selectLibrary, usesSingleWindow } from './reading-layout.mjs';
import { mountReadingTools, mountExcerptShelf } from './reading-tools.js';
import { mountTransferPanel } from './transfer-panel.js';
import { mountVideoPlayer, mountReaderVideos } from './video-player.js';
import { normalizeVideoReference } from './video.mjs';
import { isArticleTextRange } from './excerpts.mjs';

export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function readerSelectionText(body, selected) {
  if (!body?.isConnected || selected?.rangeCount!==1 || selected.isCollapsed || !body.contains(selected.anchorNode) || !body.contains(selected.focusNode)) return '';
  try { const content=body.querySelector?.('.post-content')||body,range=selected.getRangeAt(0);return isArticleTextRange(range,content)?selected.toString().trim().slice(0,1200):''; }
  catch { return ''; }
}
const html = escapeHTML;
export function mountApps({ root, catalog, execute, getState, getContext, getStorageStatus = () => true, getWorkspaceStatus=()=>({state:'ready',saved:getStorageStatus()}), restoreState, updateNote, notify, icon }) {
  const zh = catalog.language === 'zh';
  const t = (cn, en) => zh ? cn : en;
  const disposers = new Map();
  const browserViews = new Map();
  const videoViews = new Map(),readerViews=new Map();
  const media = mountMedia({ catalog, execute, notify });
  let resetLibrary = null;
  let libraryOrigin = '';
  let projectScroll = 0;
  let libraryView = { filter: 'all', query: '', scroll: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem('bear-library:v1') || 'null');
    if (saved && ['all','ai-agent','engineering','growth','favorites'].includes(saved.filter)) libraryView = { filter: saved.filter, query: typeof saved.query === 'string' ? saved.query.slice(0, 200) : '', scroll: Number.isFinite(saved.scroll) ? Math.max(0, Math.min(100000, saved.scroll)) : 0 };
  } catch { /* A reading preference never blocks public content. */ }
  const saveLibrary = () => { try { localStorage.setItem('bear-library:v1', JSON.stringify(libraryView)); } catch {} };
  function openAllWriting() {
    // Dock activation resumes the current document. Finder's “All writing”
    // is an explicit destination, including when a filtered list is open.
    const mounted = resetLibrary;
    libraryView = { filter: 'all', query: '', scroll: 0 };
    libraryOrigin = '';
    execute('open', { app: 'reader', payload: '' });
    if (mounted && mounted === resetLibrary) mounted();
  }
  async function runtimeAvailable(signal) {
    const request=new AbortController(),cancel=()=>request.abort();
    if(signal.aborted)request.abort();else signal.addEventListener('abort',cancel,{once:true});
    const timeout=setTimeout(cancel,8000);
    try{const response=await fetch('/.netlify/functions/bear-runtime',{signal:request.signal});return response.ok&&(await response.json()).available===true;}
    catch{return false;}
    finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel);}
  }
  const link = (url, label, className = '') => {
    if (typeof url !== 'string' || !url.trim()) return '';
    const href = safeURL(url, location.origin);
    return href ? `<a class="${className}" href="${html(href)}" target="_blank" rel="noopener noreferrer">${html(label)} ↗</a>` : '';
  };
  const button = (app, label, payload = '', className = 'space-button--secondary space-button') => `<button class="${className}" data-open="${html(app)}" data-payload="${html(payload)}">${html(label)}</button>`;
  const articles = catalog.articles || [];
  const documents = [...articles, ...(catalog.readingDocuments || [])];
  const articleByURL = value => documents.find(a => a.url === value);
  const productByID = value => catalog.products.find(p => p.id === value) || catalog.products[0];
  const listItem = (item, attrs, fullDescription = false) => `<button class="space-list-item" ${attrs}><small>${html(item.date || '')}</small><strong>${html(item.title || item.name)}</strong><span>${fullDescription ? html(item.description || '') : html(item.description || '').slice(0, 210)}</span></button>`;
  function syncFavorite(host, url) {
    const control = host.querySelector('[data-reader-favorite]'), article = articleByURL(url);
    if (!control || !article) return;
    const saved = getState().favorites.includes(url);
    control.setAttribute('aria-pressed', String(saved));
    control.setAttribute('aria-label', t('收藏文章：','Bookmark article: ') + article.title);
    control.innerHTML = `<span aria-hidden="true">${saved ? '★' : '☆'}</span><span class="space-reader-favorite__label">${saved ? t('已收藏','Saved') : t('收藏','Save')}</span>`;
  }
  function showProducts(host, selectedID, windowID) {
    const products = catalog.products || [];
    const selected = selectedID ? productByID(selectedID) : null;
    const controller = new AbortController();
    disposers.set(windowID, () => controller.abort());
    function choose(control,id,focusID=id) {
      const focused = document.activeElement === control;
      const picker = control.matches('select');
      if (!selected) projectScroll = host.scrollTop;
      execute('open', { app: 'products', payload: id });
      // Opening an already visible app settles its region focus in a
      // microtask. Keep this choice only while that same navigation owns it.
      queueMicrotask(() => {
        const region = host.closest('[data-space-window]');
        if (!host.isConnected || getState().active !== 'products' || !getState().windows.some(win=>win.app==='products'&&win.payload===id) || ![control,region].includes(document.activeElement)) return;
        const replacement = id
          ? host.querySelector(picker ? '[data-product-select]' : '[data-product-back]')
          : [...host.querySelectorAll('[data-select-product]')].find(button => button.dataset.selectProduct === focusID);
        if (focused) replacement?.focus({preventScroll:true});
        if (!id) replacement?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      });
    }
    if (!selected) {
      host.innerHTML = projectHomeHTML({products,zh,escapeHTML,origin:location.origin});
      host.scrollTop = projectScroll;
      bindCollectionKeys(host.querySelector('.space-project-index'), '[data-select-product]', {
        signal: controller.signal, entry: host.closest('[data-space-window]'),
        label: item => item.querySelector('strong').textContent,
      });
      host.querySelectorAll('[data-select-product]').forEach(b => b.addEventListener('click', () => choose(b,b.dataset.selectProduct), {signal:controller.signal}));
      return;
    }
    host.scrollTop = 0;
    const url=safeURL(selected.browserURL||selected.url,location.origin);
    const live=selected.embed&&url;
    const shot=selected.image&&safeURL(selected.image,location.origin);
    const snapshot=shot?`<img class="space-product__shot" src="${html(shot)}" alt="${html(selected.alt||selected.name)}" decoding="async">`:'';
    const sourceOnly=selected.url===selected.github;
    host.innerHTML = `<div class="space-product-view">
     <header class="space-work-toolbar">
      <button type="button" data-product-back>${backChevron}${t('返回作品目录','Back to projects')}</button>
      <label class="space-product-picker"><span>${t('作品','Project')}</span><select data-product-select aria-label="${t('选择作品','Choose a project')}">
       ${products.map(p=>`<option value="${html(p.id)}"${p.id===selected.id?' selected':''}>${html(p.name)}</option>`).join('')}
      </select></label>
     </header>
     <div class="space-product-sheet"><article class="space-product">
      <div class="space-product__heading"><h2>${html(selected.name)}</h2><span>${html(selected.stage)}</span></div>
      <div class="space-product__preview">
       <div class="space-product__address">
        <span>${live?html(new URL(url).hostname):t('项目快照','Project snapshot')}</span>
        ${live?`<button type="button" data-product-toggle>${t('查看快照','Snapshot')}</button>`:''}
        ${link(url,sourceOnly?t('源码','Source'):t('官网','Website'))}
       </div>
       <div class="space-product__canvas">${snapshot}</div>
      </div>
      <p>${html(selected.description)}</p>
      <div class="space-product__links">
       ${live?button('browser',t('在内置浏览器打开','Open in Browser'),url):''}
       ${link(selected.url,sourceOnly?t('查看仓库','View repository'):t('打开官网','Open website'),'space-button')}
       ${link(selected.demo,t('体验演示','Try the demo'))}${sourceOnly?'':link(selected.github,t('源码','Source'))}
      </div>
      ${selected.boundary?`<p class="space-product__boundary">${html(selected.boundary)}</p>`:''}
      ${selected.related?.length?`<h3>${t('从构建到思考','Related writing')}</h3>${selected.related.map(url=>{const a=articleByURL(url);return a?listItem(a,`data-open="reader" data-payload="${html(url)}"`):'';}).join('')}`:''}
      <nav class="space-product-explore" aria-label="${t('继续探索','Explore more')}"><button type="button" data-open="reader" data-payload="">${t('构建笔记','Build notes')}</button><button type="button" data-open="books">${t('我的书架','Books')}</button></nav>
     </article></div></div>`;
    const surface=host.querySelector('.space-product__canvas');
    if(live){
      // Mount just the chosen site. Give it a desktop viewport at smaller
      // window sizes, switching to its responsive layout on phones.
      const toggle=host.querySelector('[data-product-toggle]');
      const update=()=>{
        const width=surface.clientWidth;
        const scale=width<510?1:Math.min(1,width/1120);
        surface.style.setProperty('--preview-scale',String(scale));
      };
      const resize=new ResizeObserver(update);
      resize.observe(surface);update();
      controller.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
      let revealTimer;
      controller.signal.addEventListener('abort',()=>clearTimeout(revealTimer),{once:true});
      function preview(showPage){
        clearTimeout(revealTimer);
        surface.dataset.live=String(showPage);
        surface.querySelector('iframe')?.remove();
        surface.removeAttribute('aria-busy');
        toggle.textContent=t('浏览官网','Live site');
        if(!showPage)return;
        const frame=websiteFrame(host.ownerDocument,url,selected.name+t(' 官网',' homepage'));
        // Keep the local image visible during the initial request.
        surface.setAttribute('aria-busy','true');
        toggle.textContent=t('取消加载','Cancel loading');
        frame.inert=true;
        function reveal(){
          clearTimeout(revealTimer);
          if(frame.parentNode!==surface)return;
          surface.removeAttribute('aria-busy');
          frame.inert=false;
          toggle.textContent=t('查看快照','Snapshot');
        }
        // Cross-origin pages can be usable long before load (fonts, video).
        // Limit the cover time without cancelling the site's requests.
        revealTimer=setTimeout(reveal,5000);
        frame.addEventListener('load',reveal,{once:true});
        surface.append(frame);
      }
      toggle.hidden=!shot;
      toggle.addEventListener('click',()=>preview(surface.dataset.live!=='true'),{signal:controller.signal});
      preview(true);
    }else if(!shot)host.querySelector('.space-product__preview').remove();
    const picker=host.querySelector('[data-product-select]');picker.addEventListener('change',()=>choose(picker,picker.value), {signal:controller.signal});
    const back=host.querySelector('[data-product-back]');back.addEventListener('click',()=>choose(back,'',selected.id), {signal:controller.signal});
    const ask = document.createElement('button'); ask.type='button';ask.className='space-button space-button--secondary';ask.dataset.productAsk='';ask.textContent=t('✳ 聊聊这个产品','✳ Ask about this project');
    ask.addEventListener('click',()=>execute('ask',{question:t('介绍这个产品，它解决什么问题？','What does this project do, and who is it for?')}), {signal:controller.signal});
    host.querySelector('.space-product__links').append(ask);
  }
  function showLibrary(host, filter = libraryView.filter) {
    const filters = [['all',t('全部文章','All writing')],['ai-agent','AI Agent'],['engineering',t('工程实践','Engineering')],['growth',t('思考与笔记','Thoughts')],['favorites',t('你的收藏','Your bookmarks')]];
    host.innerHTML = `<div class="space-library"><div class="space-toolbar"><span data-library-count role="status" aria-live="polite" aria-atomic="true"></span><input data-library-query type="search" placeholder="${t('找一篇文章…','Find writing…')}" aria-label="${t('筛选文章','Filter writing')}"></div><div class="space-finder space-library__finder"><aside class="space-sidebar"><div class="space-library-directory"><p>${t('阅读目录','Library')}</p>${filters.map(([id,label]) => `<button type="button" data-library-filter="${id}" aria-pressed="${filter === id}">${label}</button>`).join('')}</div><label class="space-library-picker"><span>${t('分类','Section')}</span><select data-library-select aria-label="${t('文章分类','Writing section')}">${filters.map(([id,label])=>`<option value="${id}"${filter === id ? ' selected' : ''}>${label}</option>`).join('')}</select></label><nav class="space-library-actions" aria-label="${t('你的空间','Your space')}"><button type="button" data-open="notes">${t('笔记','Notes')}</button><button type="button" data-open="books">${t('书架','Books')}</button></nav></aside><div class="space-list" data-library-list role="region" aria-label="${t('文章列表','Writing list')}" tabindex="0"></div></div></div>`;
    libraryView.filter = filter;
    const queryInput = host.querySelector('[data-library-query]');
    queryInput.maxLength = 200; queryInput.value = libraryView.query;
    const listHost = host.querySelector('[data-library-list]');
    const controller = new AbortController();
    host.scrollTop = 0;
    let returnURL = libraryOrigin;
    libraryOrigin = '';
    let disposed = false, restoring = true, restoreFrame = 0;
    const windowElement = host.closest('[data-space-window]');
    const layoutObserver = new MutationObserver(scheduleRestore);
    const sizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleRestore) : null;
    function stopRestoring() {
      restoring = false; cancelAnimationFrame(restoreFrame); restoreFrame = 0;
      returnURL = '';
      layoutObserver.disconnect(); sizeObserver?.disconnect();
      for (const type of ['wheel','touchmove','pointerdown','keydown']) listHost.removeEventListener(type, userReading);
    }
    function userReading(event) {
      if (event.type === 'keydown' && (event.ctrlKey || event.metaKey || event.altKey || !['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))) return;
      stopRestoring();
    }
    function scheduleRestore() {
      if (disposed || !restoring || restoreFrame) return;
      restoreFrame = requestAnimationFrame(() => {
        restoreFrame = 0;
        if (disposed || !restoring || !listHost.isConnected) return;
        // A visible monitor preview is still read-only. Its original nodes
        // move again on entry, so restore only on the interactive desktop.
        if (root.querySelector('[data-space-cafe]') && (root.dataset.cafeMode !== 'desktop' || !root.hasAttribute('data-world-ready') && !root.hasAttribute('data-world-failed') || root.hasAttribute('data-world-loading'))) return;
        if (!listHost.clientWidth || !listHost.clientHeight) return;
        listHost.scrollTop = libraryView.scroll;
        if (returnURL && document.activeElement === windowElement) {
          const item = [...listHost.children].find(button => button.dataset.payload === returnURL);
          item?.focus({ preventScroll: true });
        }
        stopRestoring();
      });
    }
    function observeRestore() {
      layoutObserver.observe(root, {attributes:true,attributeFilter:['data-world-ready','data-world-failed','data-world-loading','data-cafe-mode','hidden']});
      if (windowElement) layoutObserver.observe(windowElement, {attributes:true,attributeFilter:['hidden','data-active','style']});
      sizeObserver?.observe(listHost);
      for (const type of ['wheel','touchmove','pointerdown']) listHost.addEventListener(type, userReading, {passive:true});
      listHost.addEventListener('keydown', userReading);
    }
    function surfaceChanged() {
      if (disposed) return;
      // Re-parenting keeps the scroller node but can clear its scroll offset.
      // Use the latest reading position, never the value captured at mount.
      restoring = true;
      observeRestore();
      scheduleRestore();
    }
    observeRestore();
    root.addEventListener('space:surfacechange', surfaceChanged);
    disposers.set(windowElement?.dataset.spaceWindow || 'reader', () => {
      disposed = true;
      resetLibrary = null;
      controller.abort();
      stopRestoring();
      root.removeEventListener('space:surfacechange', surfaceChanged);
    });
    const draw = () => {
      libraryView.query = queryInput.value; saveLibrary();
      const query = queryInput.value.trim().toLocaleLowerCase();
      const {matches:list,total} = selectLibrary({articles,documents,favorites:getState().favorites,filter,query});
      const sectionLabel = filters.find(([id]) => id === filter)?.[1] || filters[0][1];
      host.querySelector('[data-library-count]').textContent = query ? t(`${list.length} / ${total} 篇`,`${list.length} of ${total}`) : t(`${sectionLabel} · ${total} 篇`,`${sectionLabel} · ${total}`);
      if (list.length) {
        listHost.innerHTML = list.map(a => listItem(a, `data-open="reader" data-payload="${html(a.url)}"`, true)).join('');
      } else {
        const searching = query.trim().length > 0;
        const title = searching ? t(`没有找到“${queryInput.value}”`, `No matches for “${queryInput.value}”`) : filter === 'favorites' ? t('还没有收藏文章','No bookmarks yet') : t('这个分类还没有文章','No articles in this category yet');
        const hint = searching ? t('试试其他关键词，或清除搜索查看当前分类。','Try another keyword, or clear your search to view this section.') : filter === 'favorites' ? t('阅读文章时，点击“收藏”就能在这里找到它。','Save an article while reading to find it here.') : t('可以先看看其他分类的文章。','Browse the other sections in the meantime.');
        listHost.innerHTML = `<div class="space-library-empty"><h3>${html(title)}</h3><p>${hint}</p><button type="button" class="space-button space-button--secondary" data-library-recover>${searching ? t('清除搜索','Clear search') : t('查看全部文章','Browse all writing')}</button></div>`;
        listHost.querySelector('[data-library-recover]').addEventListener('click', () => {
          stopRestoring();
          libraryView.scroll = 0;
          queryInput.value = ''; libraryView.query = '';
          if (searching) draw();
          else choose('all');
          queryInput.focus({preventScroll:true});
        });
      }
    };
    const picker = host.querySelector('[data-library-select]');
    const choose = value => {
      stopRestoring();
      filter = value; libraryView.filter = value; libraryView.scroll = 0;
      picker.value = value;
      host.querySelectorAll('[data-library-filter]').forEach(control => control.setAttribute('aria-pressed', String(control.dataset.libraryFilter === value)));
      draw(); listHost.scrollTop = 0;
    };
    resetLibrary = () => { queryInput.value = ''; choose('all'); };
    bindCollectionKeys(listHost, '.space-list-item', { signal: controller.signal, up: queryInput, rows: true });
    bindCollectionKeys(host.querySelector('.space-library-directory'), '[data-library-filter]', { signal: controller.signal });
    queryInput.addEventListener('keydown', event => {
      if (!plainKey(event) || !['ArrowDown', 'Enter'].includes(event.key)) return;
      const first = listHost.querySelector('.space-list-item');
      if (!first || (event.key === 'Enter' && !queryInput.value.trim())) return;
      event.preventDefault();
      stopRestoring();
      listHost.scrollTop = 0;
      if (event.key === 'Enter') first.click();
      else first.focus({ preventScroll: true });
    }, { signal: controller.signal });
    listHost.addEventListener('click', event => {
      const item = event.target.closest('.space-list-item');
      if (!item) return;
      libraryOrigin = item.dataset.payload;
      // A keyboard user can activate a row before its scroll event is delivered.
      libraryView.scroll = listHost.scrollTop;
      saveLibrary();
    }, { signal: controller.signal });
    queryInput.addEventListener('input', () => { stopRestoring(); libraryView.scroll = 0; draw(); listHost.scrollTop = 0; });
    host.querySelectorAll('[data-library-filter]').forEach(b => b.addEventListener('click', () => choose(b.dataset.libraryFilter)));
    picker.addEventListener('change', () => choose(picker.value));
    listHost.addEventListener('scroll', () => { if (disposed || restoring || !listHost.isConnected || !listHost.clientHeight) return; libraryView.scroll = listHost.scrollTop; saveLibrary(); }, { passive: true });
    draw(); scheduleRestore();
  }
  async function showReader(host, url, windowID) {
    const article = articleByURL(url);
    if (!article) { showLibrary(host); return; }
    if (url !== libraryOrigin) libraryOrigin = '';
    host.scrollTop = 0;
    host.innerHTML = `<article class="space-reading-document"><div class="space-toolbar space-reader-toolbar"><button type="button" class="space-button--secondary space-button" data-open="reader" data-payload="">${backChevron}${t('目录','Library')}</button><div class="space-reader-toolbar__source"><button type="button" data-reader-focus aria-pressed="false">${t('专注阅读','Focus')}</button><button type="button" data-reader-favorite></button><details class="space-reader-tools"><summary aria-label="${t('文章工具：原文与助手','Article tools: original and companion')}"><span aria-hidden="true">···</span></summary><div class="space-reader-tools__panel">${link(url,t('阅读原文','Read original'))}<div class="space-reader__ai-actions"></div></div></details></div></div><div class="space-reader__title"><h2>${html(article.title)}</h2><p>${html(article.date)} · ${html(article.section)}</p></div><div class="space-reader__body" data-reader-body><p>${t('正在打开原文…','Opening the article…')}</p></div></article>`;
    syncFavorite(host, url);
    host.querySelector('[data-reader-favorite]').addEventListener('click', () => execute('favorite', { url }));
    const actions = host.querySelector('.space-reader__ai-actions');
    const ask = document.createElement('button');ask.type='button';ask.dataset.readerAsk='';ask.textContent=t('✳ 总结这篇文章','✳ Summarize this article');
    const explain = document.createElement('button');explain.type='button';explain.dataset.readerExplain='';explain.hidden=true;explain.textContent=t('解释选中文字','Explain selection');
    actions.append(ask,explain);
    ask.addEventListener('click',()=>{host.querySelector('.space-reader-tools').open=false;execute('ask',{question:t('总结这篇文章，给出核心观点和阅读入口。','Summarize this article and link to it.')});});
    let selection = '';
    const capture = () => {
      const selected=window.getSelection(); const body=host.querySelector('[data-reader-body]');
      selection = readerSelectionText(body,selected);
      explain.hidden=!selection;
    };
    document.addEventListener('selectionchange',capture);
    // The first click opens the closed tools menu. Protect that click, the
    // focus switch and the final action, rather than only its hidden button.
    host.querySelector('.space-reader-toolbar').addEventListener('pointerdown',event=>{
      if(!event.target.closest('button,summary,a'))return;
      capture();if(selection)event.preventDefault();
    });
    explain.addEventListener('click',()=>{
      // Never use text cached before a deselection, navigation or body change.
      capture();if(!selection)return;
      host.querySelector('.space-reader-tools').open=false;
      execute('ask',{question:t('解释下面选中的段落。','Explain this selected passage.'),selection});
    });
    const controller = new AbortController();
    let disposed = false,disposeTools=()=>{},videos=null,pendingAnchor='';
    const reveal=anchor=>{
      if(disposed)return false;pendingAnchor=String(anchor||'');const content=host.querySelector('[data-reader-body] .post-content');if(!content)return true;
      const target=[...content.querySelectorAll('[id]')].find(node=>node.id===pendingAnchor);pendingAnchor='';
      if(!target){notify?.(t('原文已打开，但保存的位置已变化。','The source is open, but its saved location changed.'));return false;}
      target.scrollIntoView?.({block:'start',behavior:'auto'});target.tabIndex=-1;target.focus?.({preventScroll:true});return true;
    };
    readerViews.set(windowID,{setVisible:visible=>videos?.setVisible(visible),reveal});
    disposers.set(windowID, () => { disposed = true; controller.abort();document.removeEventListener('selectionchange',capture);disposeTools();videos?.dispose();readerViews.delete(windowID); });
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const href = safeURL(url, location.origin);
      if (!href || new URL(href).origin !== location.origin) throw new Error('Invalid article');
      const response = await fetch(href, { signal: controller.signal });
      if (!response.ok) throw new Error('Article unavailable');
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      const content = doc.querySelector('.post-content');
      if (!content) throw new Error('Article body unavailable');
      // This reader imports only article content, never its scripts or active embeds.
      content.querySelectorAll('script,style,iframe,object,embed,form,input,button,link,meta,svg,math,template').forEach(el => el.remove());
      for (const el of content.querySelectorAll('*')) {
        for (const attr of [...el.attributes]) {
          if (!['href','src','alt','title','class','width','height','colspan','rowspan','id'].includes(attr.name) || attr.name==='id'&&!/^[\p{L}\p{N}_:.-]{1,300}$/u.test(attr.value)) el.removeAttribute(attr.name);
        }
        for (const attr of ['href','src']) {
          if (!el.hasAttribute(attr)) continue;
          const safe = safeURL(new URL(el.getAttribute(attr), href).href, location.origin);
          if (safe) el.setAttribute(attr, safe); else el.removeAttribute(attr);
        }
        if (el.tagName === 'A' && el.href && new URL(el.href).origin !== location.origin) { el.target = '_blank'; el.rel = 'noopener noreferrer'; }
        if (el.tagName === 'A' && el.classList.contains('anchor') && /^H[1-6]$/.test(el.parentElement?.tagName || '')) {
          const heading=el.parentElement.textContent.replace(/#\s*$/,'').trim();
          el.setAttribute('aria-label',t('在原文中打开这一节：','Open this section in the original: ')+heading);
          el.target='_blank';el.rel='noopener noreferrer';
        }
        if (el.tagName === 'IMG') { el.loading = 'lazy'; el.decoding = 'async'; }
      }
      if (disposed || !host.isConnected) return;
      host.querySelector('[data-reader-body]').replaceChildren(content);
      videos=mountReaderVideos({content,article,execute,language:catalog.language,references:catalog.videos});
      videos.setVisible(!document.hidden&&root.dataset.cafeMode==='desktop'&&!host.closest('[data-space-window]')?.hidden&&(!usesSingleWindow(root.clientWidth)||getState().active===windowID));
      disposeTools=mountReadingTools({host,article,catalog,execute,getState,notify});
      if(pendingAnchor)reveal(pendingAnchor);
    } catch (error) {
      if (disposed || !host.isConnected) return;
      host.querySelector('[data-reader-body]').innerHTML = `<p>${t('暂时没能打开正文。你仍可以直接阅读原文。','The article could not load. You can still read the original.')}</p>${link(url,t('打开原文','Read original'),'space-button')}`;
    } finally { clearTimeout(timer); }
  }
  function download(text, filename, type = 'text/plain;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function showNotes(host,windowID) {
    host.innerHTML = `<div class="space-notes"><div class="space-toolbar space-notes__toolbar"><span data-note-save role="status" aria-live="polite"></span><button type="button" data-note-export><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v10m-4-4 4 4 4-4M3 13v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3"/></svg>${t('导出 .md','Export .md')}</button></div><textarea class="space-note-editor" data-note-editor maxlength="40000" aria-label="${t('你的笔记','Your note')}" placeholder="${t('写下一点想法，下次继续。','Write a little thought. Pick it up next time.')}"></textarea><footer><span>${t('仅此浏览器 · 不会公开','This browser only · never published')}</span><span data-note-count></span></footer><details class="space-note-advanced"><summary>${t('本地开发选项','Local development options')}</summary><div><p data-note-runtime role="status" aria-live="polite">${t('展开后检查本地沙盒连接。','Open to check the local sandbox connection.')}</p><button type="button" data-note-sandbox disabled>${t('保存到沙盒','Save to sandbox')}</button></div></details></div>`;
    const editor = host.querySelector('[data-note-editor]'); editor.value = getState().note;
    const status=host.querySelector('[data-note-save]'),advanced=host.querySelector('.space-note-advanced'),runtimeLabel=host.querySelector('[data-note-runtime]'),sandbox=host.querySelector('[data-note-sandbox]'),controller=new AbortController();
    let disposed=false,checking=false,connected=false,saving=false,sandboxCopy=false;
    const localStatus=saved=>{status.textContent=saved?t('已保存在此浏览器','Saved in this browser'):t('未能保存，请导出副本','Could not save. Export a copy.');status.dataset.saved=String(saved);};
    localStatus(getStorageStatus());
    const count = () => { host.querySelector('[data-note-count]').textContent = `${editor.value.length} / 40000`; };
    editor.addEventListener('input', () => {
      const saved=updateNote(editor.value);count();localStatus(saved!==false&&getStorageStatus());
      if(sandboxCopy){sandboxCopy=false;runtimeLabel.textContent=t('浏览器笔记已更新，沙盒副本未同步。','Your browser note changed. The sandbox copy has not been updated.');}
    }); count();
    host.querySelector('[data-note-export]').addEventListener('click', () => download(editor.value,'bear-space-note.md'));
    const checkConnection=async()=>{
      if(disposed||checking||saving)return false;
      checking=true;sandbox.disabled=true;runtimeLabel.textContent=t('正在检查本地连接…','Checking local connection…');
      connected=await runtimeAvailable(controller.signal);checking=false;
      if(disposed)return false;
      sandbox.disabled=!connected;runtimeLabel.textContent=connected?t('本地沙盒已连接，可另存一份副本。','Local sandbox connected. You can save a separate copy.'):t('沙盒未连接，仅本地开发可用。可以导出笔记副本。','Sandbox disconnected; available in local development. You can export a copy.');
      return connected;
    };
    advanced.addEventListener('toggle',()=>{if(advanced.open)checkConnection();});
    sandbox.addEventListener('click',async () => {
      if(!connected||checking||saving||!await checkConnection())return;
      if(disposed)return;
      const savedText=editor.value,bytes=new TextEncoder().encode(savedText);
      if(bytes.length>2600){notify(t('这篇笔记太长，请先导出文件。','This note is too long for one sandbox command. Export it instead.'));return;}
      const encoded=btoa(String.fromCharCode(...bytes));
      saving=true;sandbox.disabled=true;
      try{const result=await execute('run',{command:`printf %s '${encoded}' | base64 -d > /workspace/note.md`}),confirmed=String(result).includes('[exit 0');sandboxCopy=confirmed&&editor.value===savedText;if(!disposed)runtimeLabel.textContent=sandboxCopy?t('副本已保存到本地沙盒。','A copy was saved to the local sandbox.'):confirmed?t('副本已保存，但浏览器笔记已有更新，未同步。','The copy was saved, but newer browser edits have not been synchronized.'):t('沙盒未确认保存，请导出文件。编辑器中的笔记仍在。','The sandbox did not confirm saving. Export a copy; your note remains in the editor.');}
      catch{if(!disposed)runtimeLabel.textContent=t('沙盒保存未完成，请导出文件。','Sandbox saving did not complete. Export a copy.');}
      finally{saving=false;if(!disposed)sandbox.disabled=!connected;}
    });
    const shelf=document.createElement('section');shelf.dataset.excerptShelf='';host.querySelector('.space-notes').append(shelf);
    const disposeShelf=mountExcerptShelf({host:shelf,catalog,getState,execute,notify});
    disposers.set(windowID,()=>{disposed=true;controller.abort();disposeShelf();});
  }
  function showContact(host) {
    const links = catalog.links;
    host.innerHTML = `<div class="space-app space-contact"><h2>${t('有想法，就聊聊。','Have a thought? Say hello.')}</h2><p class="space-contact__intro">${t('产品反馈、文章讨论，或者分享一段路上的故事。','Product feedback, a conversation about writing, or a story from the road.')}</p><div class="space-contact__actions"><a class="space-button" data-contact-email>${t('通过邮件发给我','Send by email')} ↗</a><a data-contact-github target="_blank" rel="noopener noreferrer">${t('在 GitHub 公开留言','Leave a public GitHub message')} ↗</a>${link(links.whatsapp,'WhatsApp')}</div><h3>${t('先写一张便笺','Write a little note')}</h3><textarea data-message-draft maxlength="6000" aria-label="${t('留言草稿','Message draft')}" placeholder="${t('想对我说什么？','What would you like to tell me?')}"></textarea><p class="space-contact__hint">${t('草稿保存在你的浏览器。选择渠道后，由你确认发送；这里不会代发，也不会显示虚假的送达状态。','The draft stays in your browser. Choose a channel and confirm sending there.')}</p><h3>${t('其他地方也能找到我','Elsewhere')}</h3><div class="space-contact-links">${[['github','GitHub'],['x','X'],['zhihu','知乎'],['linkedin','LinkedIn'],['bilibili','Bilibili'],['youtube','YouTube'],['instagram','Instagram'],['polarsteps','Polarsteps']].map(([key,name]) => link(links[key],name)).join('')}</div>${button('agent',t('想先了解我？和 AI 向导聊聊','Meet me through the AI guide'))}</div>`;
    const draft = host.querySelector('[data-message-draft]'); draft.value = getState().draft;
    const syncLinks = () => {
      host.querySelector('[data-contact-email]').href = `mailto:${links.email}?subject=${encodeURIComponent('Hello from BEAR Space')}&body=${encodeURIComponent(draft.value)}`;
      host.querySelector('[data-contact-github]').href = `https://github.com/cubxxw/blog/issues/new?title=${encodeURIComponent('Hello from BEAR Space')}&body=${encodeURIComponent(draft.value)}`;
    };
    draft.addEventListener('input', () => { execute('draft', { text: draft.value }); syncLinks(); });
    syncLinks();
  }
  function showTerminal(host) {
    host.innerHTML = `<div class="space-terminal"><p>BEAR / WORKSPACE SHELL<br>${t('输入 help 看看能做什么。run &lt;命令&gt; 可调用已连接的本地 Linux 沙盒。','Type help. Use run &lt;command&gt; for the connected local Linux sandbox.')}</p><div class="space-terminal__output" data-terminal-output></div><form><span>guest@bear ~ %</span><input data-terminal-input aria-label="${t('终端命令','Terminal command')}" autocomplete="off" spellcheck="false"></form></div>`;
    const output = host.querySelector('[data-terminal-output]');
    const input = host.querySelector('input');
    const history = []; let historyIndex = 0;
    host.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault(); const command = input.value.trim(); if (!command) return;
      input.value = ''; history.push(command); historyIndex = history.length;
      const line = document.createElement('div'); line.textContent = `› ${command}\n${t('执行中…','Running…')}`;
      output.append(line); if (output.children.length > 80) output.firstChild.remove();
      input.disabled = true;
      try { line.textContent = `› ${command}\n${await execute('command', { command })}`; }
      catch { line.textContent = t('命令失败。','Command failed.'); }
      finally { input.disabled = false; if(host.isConnected && getState().active==='terminal')input.focus(); }
      line.scrollIntoView({ block: 'nearest' });
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); historyIndex = Math.max(0,Math.min(history.length,historyIndex+(event.key==='ArrowUp'?-1:1))); input.value = history[historyIndex] || ''; }
    });
  }
  function showAgent(host, windowID, payload) {
    const dispose = mountAgent({ host, catalog, execute, getState, getContext, notify });
    disposers.set(windowID, typeof dispose === 'function' ? dispose : () => dispose?.dispose?.());
    if (payload && typeof payload === 'string') {
      const editor = host.querySelector('textarea');
      if (editor) { editor.value = payload.slice(0, 4000); editor.focus({ preventScroll: true }); }
    }
  }
  function showVideo(host,payload,windowID) {
    const references=catalog.videos||[],requested=payload||references[0]?.url;
    const reference=normalizeVideoReference(requested,references,'',catalog.language);
    host.innerHTML=`<section class="space-video-window"><div class="space-toolbar"><strong>${t('公开视频','Public video')}</strong></div><form data-video-form><label>${t('YouTube 链接','YouTube link')}<input type="url" data-video-url aria-label="${t('HTTPS YouTube 链接','HTTPS YouTube link')}" placeholder="https://www.youtube.com/watch?v=…" maxlength="2048"></label><button type="submit" class="space-button">${t('打开','Open')}</button></form><p data-video-input-status role="status" aria-live="polite"></p><div data-video-host></div><p class="space-video-window__hint">${t('点击播放才会连接 YouTube；播放进度仅保存在当前浏览器。','YouTube connects only after Play. Progress stays in this browser.')}</p></section>`;
    const field=host.querySelector('[data-video-url]');field.value=reference?.watchURL||payload||'';
    host.querySelector('[data-video-form]').addEventListener('submit',event=>{event.preventDefault();const next=normalizeVideoReference(field.value,references,'',catalog.language);if(!next){host.querySelector('[data-video-input-status]').textContent=t('请输入有效的 HTTPS YouTube 视频链接。','Enter a valid HTTPS YouTube video link.');return;}execute('open',{app:'video',payload:next.watchURL});});
    const view=mountVideoPlayer({host:host.querySelector('[data-video-host]'),reference:reference||requested,language:catalog.language,references});videoViews.set(windowID,view);disposers.set(windowID,()=>{view.dispose();videoViews.delete(windowID);});
  }
  function showSettings(host,windowID) {
    const s = getState();
    host.innerHTML = `<div class="space-settings"><h2>${t('工作区设置','Workspace settings')}</h2><p>${t('笔记、收藏和布局仅保存在此浏览器。清除网站数据前，先导出一份。','Notes, bookmarks and layout stay in this browser. Export a copy before clearing site data.')}</p>
      <div class="space-settings__actions"><button class="space-button" data-space-export>${t('导出工作区','Export workspace')}</button><button class="space-button space-button--secondary" data-space-arrange>${t('整理窗口','Arrange windows')}</button></div>
      <section><h3>${t('电脑显示','Computer display')}</h3><div class="space-settings__choices" role="group" aria-label="${t('电脑显示','Computer display')}"><button type="button" data-computer-display="expanded">${t('展开屏幕','Expanded screen')}</button><button type="button" data-computer-display="framed">${t('查看整台电脑','Whole computer')}</button></div></section>
      <section><h3>${t('存储与连接','Storage and connections')}</h3>${[[t('窗口、笔记、收藏','Windows, notes, bookmarks'),'<span data-settings-storage></span>'],[t('访客登录与跨设备同步','Sign-in and cross-device sync'),t('尚未接入','Not connected')],['Immich',media.status().connected ? t('公开相册已连接','Public albums connected') : t('在相册中加载公开内容','Load public content in Photos')],[t('Linux 沙盒','Linux sandbox'),'<span data-runtime-status>'+t('正在检查本地连接','Checking local connection')+'</span>']].map(([name,status])=>`<div class="space-capability"><span>${name}</span><small>${status}</small></div>`).join('')}</section>
      <section><h3>${t('应用外观','Appearance')}</h3><div class="space-settings__choices" role="group" aria-label="${t('应用外观','Appearance')}">${[['light',t('经典浅色','Classic light')],['dark',t('深色','Dark')]].map(([value,label])=>`<button data-set-theme="${value}" aria-pressed="${s.theme===value}">${label}</button>`).join('')}</div><h3>${t('桌面颜色','Desktop color')}</h3><div class="space-settings__choices" role="group" aria-label="${t('桌面颜色','Desktop color')}">${[['dawn',t('经典青绿','Classic teal')],['dusk',t('暮蓝','Evening blue')],['forest',t('鼠尾草','Sage')]].map(([value,label])=>`<button data-set-wallpaper="${value}" aria-pressed="${s.wallpaper===value}">${label}</button>`).join('')}</div></section>
      <section><h3>${t('语言','Language')}</h3><div class="space-settings__choices space-language" role="group" aria-label="${t('界面语言','Interface language')}">${[['zh','中文'],['en','English']].map(([value,label])=>`<button data-set-language="${value}" lang="${value}" aria-pressed="${catalog.language===value}">${label}<span aria-hidden="true">${catalog.language===value?'✓':''}</span></button>`).join('')}</div><p class="space-language__hint">${t('切换语言，笔记和窗口会留在原处。','Change the language. Keep your notes and windows.')}</p></section>
      <section><h3>${t('咖啡馆','Café')}</h3><div class="space-settings__choices" role="group" aria-label="${t('咖啡馆','Café')}"><button type="button" data-cafe-picker aria-haspopup="dialog">${t('换个地方','Change the scene')}</button><button type="button" data-cafe-visit>${t('回到咖啡馆','Back to the café')}</button></div></section></div>`;
    const runtimeLabel = host.querySelector('[data-runtime-status]'),controller = new AbortController();
    let disposed = false;
    const showRuntime = text => { if (!disposed && runtimeLabel.isConnected) runtimeLabel.textContent = text; };
    runtimeAvailable(controller.signal).then(available=>showRuntime(available?t('已连接本地 Docker','Local Docker connected'):t('未连接（仅本地开发可用）','Disconnected (local development only)')));
    const syncChoices = event => {
      host.querySelector('[data-settings-storage]').textContent=getStorageStatus()?t('当前浏览器保存','Saved in this browser'):t('保存失败，请导出副本','Saving failed. Export a copy.');
      if (event && !['theme','wallpaper'].includes(event.detail?.type)) return;
      const current = getState();
      host.querySelectorAll('[data-set-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.setTheme===current.theme)));
      host.querySelectorAll('[data-set-wallpaper]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.setWallpaper===current.wallpaper)));
    };
    const syncDisplay=()=>host.querySelectorAll('[data-computer-display]').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.computerDisplay===root.dataset.computerView));button.disabled=root.dataset.worldRenderer!=='jiangnan'||root.dataset.worldFailed==='true';});
    const displayObserver=new MutationObserver(syncDisplay);displayObserver.observe(root,{attributes:true,attributeFilter:['data-computer-view','data-world-renderer','data-world-failed']});syncDisplay();syncChoices();
    const disposeTransfer=mountTransferPanel({host:host.querySelector('.space-settings'),catalog,getState,restoreState,download,notify,getStorageStatus:getWorkspaceStatus});
    root.addEventListener('bear:workspace-change',syncChoices);
    disposers.set(windowID,()=>{ disposed=true;root.removeEventListener('bear:workspace-change',syncChoices);displayObserver.disconnect();controller.abort();disposeTransfer(); });
    host.querySelectorAll('[data-set-language]').forEach(b => b.addEventListener('click', () => execute('language',{value:b.dataset.setLanguage})));
    host.querySelectorAll('[data-set-theme]').forEach(b => b.addEventListener('click', () => execute('theme',{value:b.dataset.setTheme})));
    host.querySelectorAll('[data-set-wallpaper]').forEach(b => b.addEventListener('click', () => execute('wallpaper',{value:b.dataset.setWallpaper})));
  }
  function render(win, host) {
    disposers.get(win.id)?.(); disposers.delete(win.id);
    browserViews.delete(win.id);
    if (win.app === 'welcome') {
      disposers.set(win.id, mountFinderHome({ root, host, catalog, execute, openAllWriting, getState, escapeHTML, icon, payload: win.payload }));
    } else if (win.app === 'browser') {const browser=mountBrowser({host,catalog,escapeHTML,payload:win.payload});browserViews.set(win.id,browser);disposers.set(win.id,()=>browser.dispose());}
    else if (win.app === 'products') showProducts(host,win.payload,win.id);
    else if (win.app === 'reader') { if (win.payload && articleByURL(win.payload)) showReader(host,win.payload,win.id); else showLibrary(host,win.payload === 'growth' ? 'growth' : libraryView.filter); }
    else if (win.app === 'photos') media.renderPhotos(host,win.payload,win.id);
    else if (win.app === 'map') media.renderMap(host,win.payload,win.id);
    else if (win.app === 'video') showVideo(host,win.payload,win.id);
    else if (win.app === 'books') disposers.set(win.id, mountBookshelf({host, root, catalog, zh}));
    else if (win.app === 'notes') showNotes(host,win.id);
    else if (win.app === 'contact') showContact(host);
    else if (win.app === 'terminal') showTerminal(host);
    else if (win.app === 'agent') showAgent(host,win.id,win.payload);
    else if (win.app === 'settings') showSettings(host,win.id);
  }
  return {
    render, download, syncFavorite,
    navigateBrowser(id, url) { browserViews.get(id)?.visit(url); },
    revealAnchor(id, anchor) { return readerViews.get(id)?.reveal(anchor); },
    setVisible(id, visible) {
      videoViews.get(id)?.setVisible(visible);
      readerViews.get(id)?.setVisible(visible);
    },
    dispose(id) {
      if (id === 'reader') libraryOrigin = '';
      if (id === 'products') projectScroll = 0;
      disposers.get(id)?.();
      disposers.delete(id);
      browserViews.delete(id);
      media.dispose(id);
    },
  };
}
