import { languageDestination, handoffEntryFocus } from './entry.mjs';
import { mountCafe } from './cafe.js';
import { mountFullscreen } from './fullscreen.js';
import { mountDesktopControls } from './desk-controls.js';
import { mountDesktopScroll } from './desktop-scroll.mjs';
import { mountClassicDesktop } from './classic-desktop.js';
import { cafeTheme } from './cafe.mjs';
import { publicFocus } from './companion.mjs';
import { APPS, createWorkspace, reduceWorkspace, serializeWorkspace, fitRect, safeURL, planWindowArrangement } from './state.mjs';
import { mountDialogGestures } from './dialog-gestures.js';
import { mountWindowGestures, maximizedRect, paintWindowRect, resizeHandles, windowViewport } from './window-gestures.mjs';
import { desktopLinkSelector } from './browser-state.mjs';
import { mountApps, escapeHTML } from './apps.js';
import { findApplications, searchWorkspace, resultIndex, isEditableTarget, escapeAction, resolveSpaceRoute } from './navigation.mjs';
import { usesSingleWindow } from './reading-layout.mjs';
import { createWorkspaceStore } from './workspace-storage.mjs';
import { createBackup } from './workspace-transfer.mjs';
import { commitWorkspaceRestore } from './workspace-restore.mjs';
import { createExcerpt } from './excerpts.mjs';
import { parseYouTubeURL } from './video.mjs';
import { photoState } from './media-state.mjs';

const root = document.querySelector('[data-bear-workspace]');
// Space belongs to a full page. Its own browser may show the blog, whose links
// must never boot another room, sound engine or WebGL context inside the Mac.
if (root && window.parent===window) mountDesktop(root);
function mountDesktop(root) {
  mountFullscreen(root);
  const catalog = JSON.parse(root.querySelector('[data-space-catalog]').textContent);
  const readingURLs = new Set([...catalog.articles,...(catalog.readingDocuments || [])].map(article=>article.url));
  const productRoot = root.closest('[data-product-space]');
  const labels = catalog.labels, zh = catalog.language === 'zh';
  const t = (cn,en) => zh ? cn : en;
  const layer = root.querySelector('[data-space-windows]');
  let bookmarkOrigin;
  const viewport = () => windowViewport(root);
  mountDesktopScroll(root, layer);
  mountClassicDesktop({root,execute,notify,closeSystemMenu:closeMenu});
  const stateViewport = () => windowViewport(root,{durable:true});
  const storageKey = 'bear-space:v1';
  let browserStorage;
  try { browserStorage = window.localStorage; }
  catch { browserStorage = {getItem(){throw Error('Storage unavailable');},setItem(){throw Error('Storage unavailable');}}; }
  const store = createWorkspaceStore({storage:browserStorage,key:storageKey,viewport:stateViewport});
  let state = store.load(), saveFailure = store.getStatus().state !== 'ready';
  const nodes = new Map();
  mountDesktopControls({root, t, getState:()=>state, windowAction(type,id) {
    completeEntry();
    update({type,id});
    focusAppControl(id);
  }});
  let onboarding = false, cafe, readingFocus = false, readingFocusReturn = null;
  let companionFocus = null;
  const entryURL = new URL(location.href);
  let localeResume = entryURL.searchParams.get('space-resume') === catalog.language;
  try { localeResume = localeResume || sessionStorage.getItem('space:locale-resume') === catalog.language; sessionStorage.removeItem('space:locale-resume'); } catch {}
  if (entryURL.searchParams.get('space-resume') === catalog.language) { entryURL.searchParams.delete('space-resume'); history.replaceState(null,'',entryURL.pathname+entryURL.search+entryURL.hash); }
  const completeEntry = () => { onboarding = false; root.removeAttribute('data-onboarding'); try { sessionStorage.setItem('space:visited:v2', 'yes'); } catch {} };
  let toastTimer, searchIndex = 0;
  const canMove = id => id!=='agent' && !usesSingleWindow(root.clientWidth) && root.dataset.readingFocus!=='true';
  // The monitor and full desktop have different usable rectangles. Only a
  // new, untouched Finder follows both centres. Never persist the projection.
  let centerFinder = false;
  function finderRect({width,height}) {
    // Shortcuts only appear on the empty desktop. Centre the initial window
    // on the glass, leaving manual placement and restored layouts untouched.
    const w=Math.min(886,width-48), h=Math.min(564,Math.max(340,height-124));
    return {x:(width-w)/2,y:Math.max(12,Math.round((height-h-100)*.44)),width:w,height:h};
  }
  function projectedRect(win,view) {
    return fitRect(centerFinder && win.id==='welcome' ? finderRect(view) : win.rect,view);
  }
  const cancelWindowGesture = mountWindowGestures({
    projectedRect,
    layer,preview:root.querySelector('[data-space-snap]'),viewport,getState:()=>state,canMove,update,
  });
  const search = root.querySelector('[data-space-search]');
  const searchInput = root.querySelector('[data-space-search-input]');
  const overview = root.querySelector('[data-space-overview]');
  const launchpad = root.querySelector('[data-space-launchpad]');
  const registerFloatingPanel=mountDialogGestures(root,[search,launchpad,overview],t(
    '拖动窗口，或按方向键移动，按 Home 或双击复位',
    'Drag or use arrow keys to move. Press Home or double-click to reset.'
  ));
  const launchpadInput = root.querySelector('[data-space-launchpad-input]');
  const dialogFocus = new WeakMap();
  const menu = root.querySelector('[data-space-menu-trigger]');
  const menuPanel = root.querySelector('.space-menu');
  let lab, knowledge, knowledgePending = false, knowledgeGeneration = 0;
  const icon = app => root.querySelector('[data-space-icons]').content.querySelector(`[data-app-icon="${app}"] .space-icon`)?.outerHTML || '';
  function notify(message) {
    const toast = root.querySelector('[data-space-toast]'); toast.textContent = message; toast.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; },4000);
  }
  const storageNotice = document.createElement('button');
  storageNotice.type='button';storageNotice.className='space-storage-notice';storageNotice.dataset.storageNotice='';storageNotice.hidden=true;(root.querySelector('.space-bottom')||root).append(storageNotice);
  storageNotice.addEventListener('click',()=>open('settings'));
  const apps = mountApps({ root,catalog,execute,getState:()=>state,getContext:()=>companionFocus,getStorageStatus:()=>!saveFailure,getWorkspaceStatus:()=>store.getStatus(),restoreState,updateNote:text=>update({type:'note',text},false),notify });
  root.addEventListener('bear:agent-status',event=>{
    const button=root.querySelector('[data-space-dock] [data-open="agent"]');
    if(button){button.dataset.agentState=event.detail.state;button.title=t('空间助手','Space companion')+' · '+({working:t('进行中','Working'),waiting:t('等待确认','Approval needed'),done:t('已完成','Done'),error:t('未完成','Failed'),stopped:t('已停止','Stopped'),idle:t('就绪','Ready')}[event.detail.state] || '');}
  });
  function persist() {
    const previous=state,result=store.save(state);state=result.state;saveFailure=!result.saved;
    // A storage merge may bring in a deliberate move from another tab.
    if (centerFinder) {
      // Saving during the resize debounce can clamp the old rectangle.
      // Compare in the same viewport so that fitting is not a manual move.
      const rect=previous.windows.find(w=>w.id==='welcome')?.rect;
      const before=rect && fitRect(rect,stateViewport());
      const after=state.windows.find(w=>w.id==='welcome')?.rect;
      if (!after || !before || ['x','y','width','height'].some(key=>before[key]!==after[key])) centerFinder=false;
    }
    const editor=root.querySelector('[data-note-editor]');
    if(editor&&previous.note!==state.note&&editor.value!==state.note){const start=editor.selectionStart,end=editor.selectionEnd;editor.value=state.note;editor.setSelectionRange?.(Math.min(start,state.note.length),Math.min(end,state.note.length));}
    showStorageStatus(result);
    return result.saved;
  }
  function showStorageStatus(result) {
    storageNotice.hidden=result.saved&&!(state.recoveries?.length);
    storageNotice.textContent=result.saved?t('有保留副本 · 在设置中查看','Preserved copies · View in Settings'):t('尚未保存 · 导出与恢复','Not saved · Export and recover');
  }
  async function restoreState(next, {isCurrent=()=>true,expected=serializeWorkspace(state)}={}) {
    const commit=()=>{
      const result=commitWorkspaceRestore({getState:()=>state,next,expected,store,viewport:stateViewport(),isCurrent});
      if(result.saved){
        state=result.state;centerFinder=false;saveFailure=false;readingFocus=false;readingFocusReturn=null;
        for(const [id,entry] of nodes)if(entry.el.dataset.app!=='settings'){apps.dispose(id);entry.rendered=false;}
        render();root.dispatchEvent(new CustomEvent('bear:workspace-change',{detail:{type:'restore',active:state.active,saved:true}}));
      }else if(!result.reason){saveFailure=true;}
      showStorageStatus({saved:!saveFailure});
      return result;
    };
    // The store also preserves conflicts without Web Locks; this lock only
    // coordinates participating restores, and does not claim atomic tabs.
    return globalThis.navigator?.locks?.request ? navigator.locks.request(storageKey,commit) : commit();
  }
  function title(win) {
    if (win.app === 'products' && win.payload) return catalog.products.find(p => p.id === win.payload)?.name || labels.products;
    if (win.app === 'reader' && win.payload) return [...catalog.articles, ...(catalog.readingDocuments || [])].find(a => a.url === win.payload)?.title || labels.reader;
    if (win.app === 'photos' && win.payload) return catalog.photos.find(p => p.id === photoState(catalog.photos,win.payload).selectedID)?.title || labels.photos;
    if (win.app === 'video' && win.payload) return catalog.videos?.find(item=>item.id===parseYouTubeURL(win.payload)?.id)?.title || labels.video;
    return labels[win.app];
  }
  function update(action, redraw = true) {
    const positioning = action.type==='arrange' || action.type==='geometry';
    if (action.type==='arrange' || (action.id==='welcome' && ['geometry','close'].includes(action.type))) centerFinder=false;
    state = reduceWorkspace(state,action,positioning?viewport():stateViewport());
    const saved=persist(); if (redraw) render();
    root.dispatchEvent(new CustomEvent('bear:workspace-change',{ detail:{type:action.type,active:state.active,saved} }));
    return saved;
  }
  function arrangementLabel(plan) {
    if (plan.mode === 'overview') return t('窗口概览','Window overview');
    return plan.rectangles.length === 1 ? t('适应工作区','Fit window') : t('窗口并排','Arrange windows');
  }
  const arrangementPlan = () => usesSingleWindow(root.clientWidth) || root.dataset.readingFocus === 'true' ? {mode:'overview',rectangles:[]} : planWindowArrangement(state,viewport());
  function syncArrangementControls() {
    const plan = arrangementPlan(), label = arrangementLabel(plan);
    root.querySelectorAll('[data-window-action="arrange"],[data-space-arrange]').forEach(button => {
      button.setAttribute('aria-label',label); button.title = label;
      if (plan.mode === 'overview') button.setAttribute('aria-haspopup','dialog');
      else button.removeAttribute('aria-haspopup');
      if (button.hasAttribute('data-space-arrange')) {
        button.textContent = label;
        // Overview already has a dedicated menu entry. Keep one visible path
        // instead of presenting two identical actions when tiling cannot fit.
        const hide = menuPanel.contains(button) && plan.mode === 'overview';
        if (hide && document.activeElement === button) menuPanel.querySelector('[data-space-overview-trigger]')?.focus({preventScroll:true});
        button.hidden = hide;
      }
    });
  }
  function arrangeWindows() {
    // Phones use a virtual stateViewport to preserve desktop rectangles.
    // Capacity is always based on the actual visible desktop instead.
    const plan = arrangementPlan();
    if (plan.mode === 'overview') { showOverview(); return t('已打开窗口概览。','Window overview opened.'); }
    update({type:'arrange'});
    return plan.rectangles.length === 1 ? t('窗口已适应工作区。','Window fitted to the workspace.') : t('窗口已并排。','Windows arranged.');
  }
  function render() {
    cancelWindowGesture();
    root.dataset.theme = state.theme; root.dataset.wallpaper = state.wallpaper;
    root.dataset.workspaceLayout = usesSingleWindow(root.clientWidth) ? 'single' : 'windows';
    const focusedReader = state.windows.find(win => win.app === 'reader' && readingURLs.has(win.payload) && !win.minimized);
    if (!focusedReader) { readingFocus = false; readingFocusReturn = null; }
    if (readingFocusReturn && readingFocusReturn.payload !== focusedReader?.payload) readingFocusReturn = null;
    root.dataset.readingFocus = String(readingFocus && state.active === focusedReader?.id);
    const movable = root.dataset.workspaceLayout==='windows' && root.dataset.readingFocus!=='true';
    const view=viewport(), fullRect=maximizedRect(view);
    for (const [id,entry] of nodes) {
      if (!state.windows.some(w => w.id === id)) { entry.stopMoving?.(); apps.dispose(id); entry.el.remove(); nodes.delete(id); }
    }
    state.windows.forEach((win,index) => {
      let entry = nodes.get(win.id);
      if (!entry) {
        const el = document.createElement('section'); el.className = 'space-window'; el.dataset.spaceWindow = win.id;
        if(win.app==='agent')el.dataset.companionMode='compact';
        el.setAttribute('role','region'); el.tabIndex = -1;
        el.innerHTML = `<header class="space-window__bar" data-window-drag><div class="space-window-controls"><button type="button" data-window-action="close" aria-label="${t('关闭窗口','Close window')}"></button><button type="button" data-window-action="minimize" aria-label="${t('最小化窗口','Minimize window')}"></button><button type="button" data-window-action="maximize" aria-label="${t('最大化或恢复窗口','Maximize or restore window')}"></button></div><strong></strong><button class="space-window__layout" type="button" data-window-action="arrange" aria-label="${t('窗口并排','Arrange windows')}"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><rect x="2.25" y="3.75" width="15.5" height="12.5" rx="2.25"/><path d="M10 4v12"/></svg></button></header><div class="space-window__body" data-window-body></div>${resizeHandles}`;
        for (const button of el.querySelectorAll('[data-window-action]')) button.title=button.getAttribute('aria-label');
        layer.append(el); entry = { el,payload:null }; nodes.set(win.id,entry);
        if(win.app==='agent')entry.stopMoving=registerFloatingPanel(el);
      }
      const {el} = entry;
      el.hidden = win.minimized || (onboarding && win.app !== 'welcome'); el.dataset.active = String(win.id === state.active);
      el.dataset.app = win.app;
      const name = title(win); el.setAttribute('aria-label',name); el.querySelector('header strong').textContent = name;
      const maximize = el.querySelector('[data-window-action="maximize"]');
      maximize.disabled = !movable || win.app==='agent';
      maximize.title = maximize.disabled ? t('当前布局已占满窗口区域','This layout already fills the workspace')
        : win.maximized ? t('还原窗口','Restore window') : t('最大化窗口','Maximize window');
      maximize.setAttribute('aria-label',maximize.title);
      Object.assign(el.style,{ left:'0px',top:'0px',zIndex:String(10+index) });
      paintWindowRect(el,win.maximized ? fullRect : projectedRect(win,view));
      el.dataset.maximized = String(win.maximized);
      if(entry.rendered&&win.app==='browser'&&entry.payload!==win.payload){apps.navigateBrowser(win.id,win.payload);entry.payload=win.payload;}
      else if (entry.payload !== win.payload || !entry.rendered) {
        apps.render(win,el.querySelector('[data-window-body]')); entry.payload = win.payload; entry.rendered = true;
      }
    });
    const agentVisible = state.windows.some(w => w.app === 'agent' && !w.minimized);
    root.toggleAttribute('data-agent-visible',agentVisible);
    root.toggleAttribute('data-study-pair',agentVisible && state.windows.some(w => w.app === 'welcome' && !w.minimized && w.payload && !w.maximized) && ['welcome','agent'].includes(state.active));
    const profile = nodes.get('welcome')?.el;
    if (profile) profile.inert = root.hasAttribute('data-study-pair') && root.dataset.workspaceLayout==='single' && state.active==='agent';
    root.querySelectorAll('[data-bear-bookmark]').forEach(trigger => {
      trigger.setAttribute('aria-expanded',String(agentVisible));
      trigger.setAttribute('aria-label',agentVisible?t('收起 Bear','Hide Bear'):t('问 Bear','Ask Bear'));
      trigger.title=trigger.getAttribute('aria-label');
    });
    root.querySelector('[data-active-label]').textContent = state.windows.find(w => w.id === state.active)?.app ? labels[state.windows.find(w => w.id === state.active).app] : t('工作区','Workspace');
    root.querySelector('[data-mac-active-app]').textContent=state.active&&state.active!=='welcome'?labels[state.windows.find(w=>w.id===state.active)?.app]||'Finder':'Finder';
    root.querySelectorAll(':is([data-space-dock],[data-mac-desktop-icons]) [data-open]').forEach(button => {
      const app = button.dataset.open;
      button.toggleAttribute('data-running',state.windows.some(w => w.app === app));
      button.toggleAttribute('data-active',state.windows.some(w => w.id === state.active && w.app === app));
      if (state.windows.some(w => w.id === state.active && w.app === app)) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    if (launchpad.open) drawLaunchpad();
    syncReadingFocus();
    syncArrangementControls();
    syncPlayerVisibility();
  }
  function syncReadingFocus() {
    root.querySelectorAll('[data-reader-focus]').forEach(button => {
      button.setAttribute('aria-pressed',String(readingFocus));
      button.textContent=readingFocus?t('退出专注','Exit focus'):t('专注阅读','Focus');
      button.title=readingFocus?t('退出专注阅读（Esc）','Exit reading focus (Esc)'):t('展开文章，专注阅读','Expand the article for focused reading');
    });
  }
  function setReadingFocus(value) {
    value=Boolean(value);
    if(value===readingFocus)return;
    const scroller=nodes.get('reader')?.el.querySelector('[data-window-body]');
    const articleBody=scroller?.querySelector('[data-reader-body]'),selected=window.getSelection();
    const payload=state.windows.find(win=>win.app==='reader')?.payload;
    const endpoints=selected?.rangeCount&&!selected.isCollapsed&&articleBody?.contains(selected.anchorNode)&&articleBody.contains(selected.focusNode)?{anchor:selected.anchorNode,anchorOffset:selected.anchorOffset,focus:selected.focusNode,focusOffset:selected.focusOffset}:null;
    const capture=()=>{
      const top=scroller?.getBoundingClientRect().top||0;
      const anchor=scroller&&[...scroller.querySelectorAll('[data-reader-body] .post-content > *')].find(node=>node.getBoundingClientRect().bottom>top+64);
      return {anchor,offset:anchor?anchor.getBoundingClientRect().top-top:0};
    };
    const {anchor,offset}=capture(),back=readingFocusReturn;
    const unchanged=!value&&back&&back.scroller===scroller&&back.articleBody===articleBody&&back.payload===payload&&Math.abs(scroller.scrollTop-back.focusedScrollTop)<.5&&anchor===back.focusedAnchor&&Math.abs(offset-back.focusedOffset)<.5;
    if(value)readingFocusReturn={scroller,articleBody,payload,scrollTop:scroller?.scrollTop||0};
    readingFocus=value;render();
    if(unchanged)scroller.scrollTop=back.scrollTop;
    else if(anchor?.isConnected&&scroller)scroller.scrollTop+=anchor.getBoundingClientRect().top-scroller.getBoundingClientRect().top-offset;
    if(value&&readingFocusReturn){
      const focused=capture();
      Object.assign(readingFocusReturn,{focusedScrollTop:scroller?.scrollTop||0,focusedAnchor:focused.anchor,focusedOffset:focused.offset});
    }else readingFocusReturn=null;
    root.querySelector('[data-space-window="reader"] [data-reader-focus]')?.focus({preventScroll:true});
    if(endpoints&&articleBody?.contains(endpoints.anchor)&&articleBody.contains(endpoints.focus))selected.setBaseAndExtent(endpoints.anchor,endpoints.anchorOffset,endpoints.focus,endpoints.focusOffset);
  }
  function open(app,payload) {
    if (!APPS.includes(app)) return t('没有这个应用。','Unknown application.');
    const entering=cafe?.enterDesktop();
    if (app !== 'welcome') completeEntry();
    const previous = state.windows.find(w => w.app === app);
    if(app==='agent' && state.active !== 'agent')companionFocus=publicFocus(state,catalog);
    // Leave saved windows where the visitor put them. A new shelf fits
    // the first row of jackets, the toolbar and the book descriptions.
    let rect;
    if (!previous && app === 'welcome' && payload) {
      home(payload);
      focusWindow('welcome');
      return;
    }
    if (!previous && app === 'books') {
      const {width,height}=stateViewport();
      const w=Math.min(744,width-48), h=Math.min(622,Math.max(340,height-140));
      rect={x:Math.round((width-w)/2),y:Math.max(12,Math.round((height-h-100)*.44)),width:w,height:h};
    } else if (!previous && ['browser','products'].includes(app)) {
      rect={x:70,y:36,width:860,height:590};
    }
    // Dock restores the existing document; an explicit payload navigates that app.
    update({ type:'open',app,payload:app==='agent' ? '' : payload === undefined ? previous?.payload || '' : payload,rect });
    if(app==='browser'&&payload!==undefined)apps.navigateBrowser(app,payload);
    if (!state.windows.some(w => w.app === app)) return t('窗口已满。先关闭一个窗口。','Close a window before opening another.');
    if(entering)entering.then(()=>{if(state.active===app)focusWindow(app);});else focusWindow(app);
    if (app==='agent') {
      root.dispatchEvent(new CustomEvent('bear:agent-prefill',{detail:{focus:companionFocus,question:payload || ''}}));
    }
    return t(`已打开：${labels[app]}`,`Opened: ${labels[app]}`);
  }
  function command(commandText) {
    const [name,...parts] = String(commandText).trim().split(/\s+/);
    const arg = parts.join(' ');
    if (name === 'help') return 'apps | launchpad | ls | open <app> | close <app> | search <words> | note <text> | arrange | export | clear\nrun <command>  '+t('在已连接的本地 Linux 沙盒执行命令','Execute in the connected local Linux sandbox');
    if (name === 'run') return execute('run',{command:arg});
    if (name === 'apps') return APPS.map(app=>`${app.padEnd(10)} ${labels[app]}`).join('\n');
    if (name === 'ls') return state.windows.map(w=>`${w.app}${w.minimized?' [minimized]':''}`).join('\n') || t('没有打开的窗口。','No open windows.');
    if (name === 'open') return open(arg);
    if (name === 'close') { completeEntry(); update({type:'close',id:arg}); return t('窗口已关闭。','Window closed.'); }
    if (name === 'search') { showSearch(arg); return t('已打开搜索。','Search opened.'); }
    if (name === 'launchpad') { showLaunchpad(arg); return t('已打开所有应用。','All apps opened.'); }
    if (name === 'note') { update({type:'note',text:state.note+(state.note?'\n':'')+arg}); const existing=nodes.get('notes'); if(existing){existing.rendered=false;render();} return t('已追加到你的笔记。','Added to your note.'); }
    if (name === 'arrange') return arrangeWindows();
    if (name === 'export') { execute('export'); return t('已导出工作区文件。','Workspace exported.'); }
    if (name === 'clear') { root.querySelector('[data-terminal-output]')?.replaceChildren(); return ''; }
    return t(`未知命令：${name}。输入 help 查看命令。`,`Unknown command: ${name}. Type help.`);
  }
  function execute(name,args = {}) {
    if (name === 'open') {const result=open(args.app,args.payload);if(args.app==='reader'&&args.anchor)apps.revealAnchor('reader',args.anchor);return result;}
    if(name==='excerpt'){
      const result=createExcerpt(args,state.excerpts,catalog);
      if(!result.ok||result.status==='duplicate')return {...result,saved:!saveFailure};
      const saved=update({type:'excerpts',items:result.excerpts},false);return {...result,saved};
    }
    if(name==='excerpt-remove')return {saved:update({type:'excerpts',items:state.excerpts.filter(item=>item.id!==args.id)},false)};
    if (name === 'ask') { open('agent');root.dispatchEvent(new CustomEvent('bear:agent-prefill',{detail:{focus:companionFocus,question:args.question || '',selection:args.selection || ''}}));return true; }
    if (name === 'enter') { completeEntry(); render(); showLaunchpad(); return true; }
    if (name === 'language') {
      const target = languageDestination(args.value, catalog.languageRoutes, location.href);
      if (!target || args.value === catalog.language) return false;
      if (!persist()) { notify(t('暂时无法保存，请先导出工作区再切换语言。','Storage is unavailable. Export your workspace before changing language.')); return false; }
      const destination = new URL(target);
      try { sessionStorage.setItem('space:locale-resume', args.value); }
      catch { destination.searchParams.set('space-resume', args.value); destination.searchParams.set('space-cafe', cafe?.mode || 'desktop'); }
      location.assign(destination.href); return true;
    }
    if (name === 'command') return command(args.command);
    if (['note','draft','favorite'].includes(name)) {
      update({type:name,...args},false);
      const app = name === 'note' ? 'notes' : name === 'draft' ? 'contact' : 'reader';
      const entry = nodes.get(app);
      // Local typing already updates its editor; tool actions must synchronize an open app.
      const typingDraft = name === 'draft' && document.activeElement?.matches('[data-message-draft]') && document.activeElement.value === state.draft;
      if (entry && !typingDraft) {
        if (name === 'favorite' && entry.payload) {
          apps.syncFavorite(entry.el, entry.payload);
        } else { entry.rendered = false; render(); }
      }
      return true;
    }
    if (['theme','wallpaper'].includes(name)) { update({type:name,...args}); return true; }
    if (name === 'close') { completeEntry(); update({type:'close',id:args.id}); return true; }
    if (name === 'arrange') { arrangeWindows(); return true; }
    if (name === 'search') { showSearch(args.query || ''); return true; }
    if (name === 'launchpad') { showLaunchpad(args.query || ''); return true; }
    if (name === 'run') return runSandbox(args.command);
    if (name === 'export') { try{apps.download(JSON.stringify(createBackup(state)),'bear-workspace.json','application/json');notify(t('已生成工作区备份，包含笔记、摘录、收藏和布局。','Generated a workspace backup with notes, excerpts, bookmarks and layout.'));return true;}catch{notify(t('备份未能生成，请先在设置中导出文本副本。','The backup could not be generated. Export text copies in Settings first.'));return false;} }
    throw new Error(`Unknown workspace tool: ${name}`);
  }
  async function runSandbox(command) {
    if(typeof command!=='string'||!command.trim()||command.length>4000)return t('命令不能为空，最多 4000 字符。','Use a command of up to 4000 characters.');
    try {
      const response=await fetch('/.netlify/functions/bear-runtime',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({command}),signal:AbortSignal.timeout(19000)});
      const result=await response.json();
      if(!response.ok||result.available===false)return t('本地沙盒未连接。启动本地执行服务后再试。','Local sandbox is not connected. Start the local runtime first.');
      return `${result.stdout||''}${result.stderr?'\n'+result.stderr:''}\n[exit ${result.exitCode} · /workspace]`;
    } catch {return t('本地沙盒未响应，命令没有得到确认。','The sandbox did not respond; execution is unconfirmed.');}
  }
  function home(payload='') {
    // Center only a new Finder. Restoring a window keeps its saved geometry.
    const view=usesSingleWindow(root.clientWidth) ? {width:1280,height:768} : viewport();
    if (!state.windows.some(w=>w.id==='welcome')) centerFinder=true;
    update({type:'open',app:'welcome',payload,rect:finderRect(view)});
    update({type:'focus',id:'welcome'});
    update({type:'initialized'});
  }
  function focusWindow(app) {const el=nodes.get(app)?.el,input=app==='agent'?el?.querySelector('[data-agent-input]'):null;(input&&!input.disabled?input:el)?.focus({preventScroll:true});}
  function focusAppControl(app) {
    if (app==='agent' && bookmarkOrigin?.isConnected && bookmarkOrigin.getClientRects().length) {
      bookmarkOrigin.focus({preventScroll:true});
      bookmarkOrigin = null;
      return;
    }
    const button = root.querySelector(`[data-space-dock] [data-open="${app}"]`);
    const fallback = menu;
    (button?.getClientRects().length ? button : fallback)?.focus({preventScroll:true});
  }
  function showDialog(dialog, input, fallback) {
    const fromRoom=cafe?.active,ready=cafe?.enterDesktop();
    completeEntry(); render();
    if (!dialog.open) {
      const active = document.activeElement;
      const sourceDialog = active?.closest('dialog');
      const source = menuPanel.contains(active) ? menu : sourceDialog ? dialogFocus.get(sourceDialog)?.trigger : active;
      dialogFocus.set(dialog,{ trigger:!fromRoom&&root.contains(source)&&!source?.closest('[inert]')&&source?.getClientRects().length ? source : fallback, restore:true,ready });
      for (const other of [search,launchpad,overview]) if (other !== dialog && other.open) closeDialog(other,false);
      closeMenu(); dialog.showModal();
    }
    const pending=dialogFocus.get(dialog);if(pending)pending.ready=ready;
    (input || dialog.querySelector('button'))?.focus({preventScroll:true});
  }
  function closeDialog(dialog, restore = true) {
    const saved = dialogFocus.get(dialog);
    if (saved) saved.restore = restore;
    dialog.close();
  }
  function clickedBackdrop(dialog,event) {
    if (event.target !== dialog) return false;
    const box=dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  }
  for (const dialog of [search,launchpad,overview]) {
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog(dialog);});
    dialog.addEventListener('close',()=>{
      // The queued close event may belong to a previous opening of this dialog.
      if(dialog.open)return;
      const saved = dialogFocus.get(dialog); dialogFocus.delete(dialog);
      if(!saved?.restore||root.hidden)return;
      // A closing dialog can retain its hidden input until the next paint.
      // Release only that owned focus before waiting for the screen to expand.
      if(dialog.contains(document.activeElement))document.activeElement.blur();
      const usable=el=>el?.isConnected&&!el.closest('[inert]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
      const target=usable(saved.trigger)?saved.trigger:menu;
      handoffEntryFocus({ready:saved.ready,target,origin:document.activeElement,document,window,isCurrent:()=>!root.hidden&&![search,launchpad,overview].some(panel=>panel.open)&&usable(target),focus:()=>target.focus({preventScroll:true})});
    });
  }
  function showSearch(query = '') {
    searchInput.value=query; searchIndex=0; drawSearch();
    showDialog(search,searchInput,menu);
  }
  function closeSearch() { closeDialog(search); }
  function drawSearch() {
    const items=searchWorkspace(catalog,APPS,searchInput.value);
    searchIndex=resultIndex(searchIndex,0,items.length);
    root.querySelector('[data-space-search-status]').textContent=t(`${items.length} 个结果`,`${items.length} results`);
    root.querySelector('[data-space-search-results]').innerHTML=items.map((item,index)=>`<button type="button" class="space-search-result" data-search-kind="${item.kind}" data-search-app="${item.app}" data-search-payload="${escapeHTML(item.payload||'')}" ${index===searchIndex?'data-selected':''}>${icon(item.app)}<span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.desc || t('应用','Application'))}</small></span></button>`).join('') || `<div class="space-search-empty"><strong>${t('没有找到匹配的内容','No matching results')}</strong><p>${t('试试应用名称、文章标题或主题。','Try an app name, article title, or topic.')}</p><div><button type="button" class="space-button space-button--secondary" data-space-search-reset>${t('清空搜索','Clear search')}</button><button type="button" class="space-button" data-space-launchpad-trigger>${t('浏览所有应用','Browse all apps')}</button></div></div>`;
  }
  searchInput.addEventListener('input',()=>{searchIndex=0;drawSearch();});
  search.addEventListener('focusin',event=>{
    const items=[...search.querySelectorAll('[data-search-app]')];
    const index=items.indexOf(event.target);
    if(index>=0){searchIndex=index;items.forEach((button,i)=>button.toggleAttribute('data-selected',i===index));}
  });
  search.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const items=[...search.querySelectorAll('[data-search-app]')];
    if (event.key==='ArrowDown'||event.key==='ArrowUp') {
      event.preventDefault();
      if(event.target!==searchInput && searchIndex===0 && event.key==='ArrowUp'){searchInput.focus();return;}
      searchIndex=event.target===searchInput ? event.key==='ArrowDown'?resultIndex(-1,1,items.length):items.length-1 : resultIndex(searchIndex,event.key==='ArrowDown'?1:-1,items.length);
      items.forEach((button,i)=>button.toggleAttribute('data-selected',i===searchIndex));
      items[searchIndex]?.scrollIntoView({block:'nearest'});items[searchIndex]?.focus({preventScroll:true});
    }
    if (event.key==='Enter'&&event.target===searchInput) {event.preventDefault();items[searchIndex]?.click();}
  });
  search.addEventListener('click',event=>{
    const target=event.target.closest('[data-search-app]');
    if(target){closeDialog(search,false);open(target.dataset.searchApp,target.dataset.searchKind==='app'?undefined:target.dataset.searchPayload);}
    if(event.target.closest('[data-space-search-close]'))closeSearch();
    if(event.target.closest('[data-space-search-reset]'))showSearch();
    if(clickedBackdrop(search,event))closeSearch();
  });
  function drawLaunchpad() {
    const focusedApp=launchpad.contains(document.activeElement) ? document.activeElement.dataset.launchpadApp : null;
    const items=findApplications(APPS,labels,launchpadInput.value);
    root.querySelector('[data-space-launchpad-status]').textContent=t(`${items.length} 个应用`,`${items.length} applications`);
    root.querySelector('[data-space-launchpad-list]').innerHTML=items.map(app=>{
      const win=state.windows.find(w=>w.app===app);
      const status=win ? win.minimized?t('已最小化','Minimized'):t('打开中','Open') : t('打开应用','Open app');
      return `<button type="button" class="space-launchpad__app" data-launchpad-app="${app}"${win?' data-running':''}>${icon(app)}<strong>${escapeHTML(labels[app])}</strong><small>${status}</small></button>`;
    }).join('') || `<div class="space-search-empty"><strong>${t('没有找到这个应用','No matching app')}</strong><p>${t(`清空搜索，查看全部 ${APPS.length} 个应用。`,`Clear the search to see all ${APPS.length} applications.`)}</p><button type="button" class="space-button" data-space-launchpad-reset>${t('查看所有应用','Show all apps')}</button></div>`;
    if(focusedApp)launchpad.querySelector(`[data-launchpad-app="${focusedApp}"]`)?.focus({preventScroll:true});
  }
  function showLaunchpad(query = '') {
    launchpadInput.value=query; drawLaunchpad();
    showDialog(launchpad,launchpadInput,menu);
  }
  launchpadInput.addEventListener('input',drawLaunchpad);
  function bindGridKeys(dialog,origin,selector) {
    dialog.addEventListener('keydown',event=>{
      if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(event.target===origin) {
        const launch=origin===launchpadInput&&event.key==='Enter';
        if(!launch&&event.key!=='ArrowDown')return;
        const first=dialog.querySelector(selector);
        if(!first)return;
        event.preventDefault();
        if(launch)first.click();else first.focus();
        return;
      }
      const item=event.target;
      if(!item.matches(selector)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
      const items=[...dialog.querySelectorAll(selector)],index=items.indexOf(item);
      const columns=getComputedStyle(item.parentElement).gridTemplateColumns.trim().split(/\s+/).length;
      event.preventDefault();
      if(event.key==='ArrowUp'&&index<columns){origin.focus();return;}
      const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns,Home:-index,End:items.length-index-1};
      items[resultIndex(index,steps[event.key],items.length)]?.focus();
    });
  }
  bindGridKeys(launchpad,launchpadInput,'[data-launchpad-app]');
  bindGridKeys(overview,overview.querySelector('[data-space-overview-close]'),'[data-overview-id]');
  launchpad.addEventListener('click',event=>{
    const app=event.target.closest('[data-launchpad-app]');
    if(app){closeDialog(launchpad,false);open(app.dataset.launchpadApp);}
    if(event.target.closest('[data-space-launchpad-close]')||clickedBackdrop(launchpad,event))closeDialog(launchpad);
    if(event.target.closest('[data-space-launchpad-reset]'))showLaunchpad();
  });
  function showOverview() {
    root.querySelector('[data-space-overview-list]').innerHTML=state.windows.map(w=>`<button class="space-overview__item" data-overview-id="${escapeHTML(w.id)}">${icon(w.app)}<strong>${escapeHTML(title(w))}</strong><small>${w.minimized?t('已最小化','Minimized'):t('打开中','Open')}</small></button>`).join('') || `<p>${t('桌面很清爽，打开一个应用吧。','A quiet desktop. Open an app.')}</p>`;
    showDialog(overview,null,menu);
  }
  overview.addEventListener('click',event=>{
    const item=event.target.closest('[data-overview-id]');
    if(item){const w=state.windows.find(w=>w.id===item.dataset.overviewId);closeDialog(overview,false);if(w)open(w.app);}
    if(event.target.closest('[data-space-overview-close]')||clickedBackdrop(overview,event))closeDialog(overview);
  });
  function closeMenu(restore=false){const wasOpen=!menuPanel.hidden;menuPanel.hidden=true;menu.setAttribute('aria-expanded','false');if(restore&&wasOpen)menu.focus({preventScroll:true});}
  const menuItems=()=>[...menuPanel.querySelectorAll('button:not(:disabled),a[href]')].filter(item=>!item.hidden&&item.getClientRects().length);
  function openMenu(edge=0) {
    menuPanel.hidden=false;
    menu.setAttribute('aria-expanded','true');
    menuItems().at(edge)?.focus();
  }
  function toggleMenu(){if(menuPanel.hidden)openMenu();else closeMenu(true);}
  menu.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();openMenu(event.key==='ArrowUp'?-1:0);}
  });
  menuPanel.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey)return;
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    const items=menuItems(), index=items.indexOf(document.activeElement);
    if(!items.length)return;
    event.preventDefault();
    const next=event.key==='Home'?0:event.key==='End'?-1:event.key==='ArrowDown'?(index+1)%items.length:index<=0?-1:index-1;
    items.at(next)?.focus();
  });
  let menuPointerDown=false;
  menuPanel.addEventListener('pointerdown',()=>{menuPointerDown=true;});
  for(const eventName of ['pointerup','pointercancel'])document.addEventListener(eventName,()=>{menuPointerDown=false;});
  menuPanel.addEventListener('focusout',event=>{
    // A pointer click can blur the previous menu item before its click event.
    // Keep the target present until pointerup, including non-focusing buttons.
    if(menuPointerDown||menuPanel.contains(event.relatedTarget)||event.relatedTarget===menu)return;
    requestAnimationFrame(()=>{if(!menuPointerDown&&!menuPanel.contains(document.activeElement)&&document.activeElement!==menu)closeMenu();});
  });
  let openingOriginal=false;
  root.addEventListener('click',event=>{
    const target=event.target;
    if(target.closest('[data-reader-focus]')){setReadingFocus(!readingFocus);return;}
    if(target.closest('[data-space-menu-trigger]')){toggleMenu();return;}
    const bookmark=target.closest('[data-bear-bookmark]');
    if(bookmark){
      bookmarkOrigin=bookmark;
      if(root.hasAttribute('data-agent-visible')){
        update({type:'minimize',id:'agent'});
        focusAppControl('agent');
      }else open('agent');
      return;
    }
    if(target.closest('[data-study-lookout]')){
      execute('theme',{value:state.theme==='dark'?'light':'dark'});
      return;
    }
    // Message handoffs may contain draft text. They must never enter
    // Browser history. Respect downloads, explicit exits and modified clicks.
    const link=target.closest(desktopLinkSelector);
    if(link && !event.defaultPrevented && event.button===0 && !event.ctrlKey && !event.metaKey &&
       !event.shiftKey && !event.altKey && !link.closest('[data-space-browser],.space-contact__actions') &&
       !link.hasAttribute('download') && !link.getAttribute('href').startsWith('#')){
      const url=safeURL(link.href,location.origin);
      if(!url)return;
      event.preventDefault();
      const browse=()=>{
        open('browser');
        apps.navigateBrowser('browser',url);
      };
      // The paper reader lives outside the screen. Let its closing animation
      // restore focus first and keep the captured original URL through reset.
      const book=link.closest('[data-desk-journal]');
      if(!book)browse();
      else if(!openingOriginal){
        openingOriginal=true;
        book.addEventListener('close',()=>{
          openingOriginal=false;
          if(!book.open&&!root.hidden)browse();
        },{once:true});
        book.querySelector('.nb-close').click();
      }
      return;
    }
    const opener=target.closest('[data-open]');
    if(opener){
      closeMenu();
      open(opener.dataset.open,opener.hasAttribute('data-payload') ? opener.dataset.payload : undefined);
      return;
    }
    const action=target.closest('[data-window-action]');
    if(action){completeEntry();const id=action.closest('[data-space-window]').dataset.spaceWindow;if(action.dataset.windowAction==='arrange')execute('arrange');else update({type:action.dataset.windowAction,id}); if(action.dataset.windowAction==='close'||action.dataset.windowAction==='minimize')focusAppControl(id);return;}
    if(target.closest('[data-space-arrange]')){closeMenu();execute('arrange');}
    if(target.closest('[data-space-export]')){closeMenu();execute('export');}
    if(target.closest('[data-space-home]')){closeMenu();home();}
    if(target.closest('[data-space-show-desktop]')){
      completeEntry();closeMenu();
      if(state.windows.some(win=>!win.minimized))update({type:'minimize-all'});
      const first=layer.querySelector('[data-mac-desktop-icons] button:not(:disabled)');
      if(first?.getClientRects().length) first.focus({preventScroll:true});
      if(layer.ownerDocument.activeElement!==first) menu.focus({preventScroll:true});
      return;
    }
    if(target.closest('[data-space-overview-trigger]'))showOverview();
    if(target.closest('[data-space-search-trigger]'))showSearch();
    if(target.closest('[data-space-launchpad-trigger]'))showLaunchpad();
  });
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('.space-menu,[data-space-menu-trigger]'))closeMenu();});
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||document.body.classList.contains('search-palette-open'))return;
    if(event.key==='Escape'&&productRoot.dataset.productView==='lab'&&location.hash==='#knowledge'){
      event.preventDefault();setView('lab');lab.querySelector('[data-bks-enter]')?.focus({preventScroll:true});return;
    }
    if(productRoot.dataset.productView!=='bear')return;
    if(event.isComposing||event.keyCode===229)return;
    if(cafe?.modalOpen)return;
    const editing=isEditableTarget(event.target);
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();showSearch();return;}
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='j'){event.preventDefault();closeMenu();for(const dialog of [search,launchpad,overview])if(dialog.open)closeDialog(dialog,false);open('agent');return;}
    if(cafe?.active){if(event.key==='Escape')cafe.escape();return;}
    if(event.key==='Escape'){
      if(state.active==='agent'&&!search.open&&!launchpad.open&&!overview.open&&menuPanel.hidden&&!event.defaultPrevented){
        event.preventDefault();
        update({type:'minimize',id:'agent'});
        focusAppControl('agent');
        return;
      }
      const readerTools=root.querySelector('[data-space-window="reader"][data-active="true"] .space-reader-tools[open]');
      if(readerTools&&!search.open&&!launchpad.open&&!overview.open&&menuPanel.hidden){event.preventDefault();readerTools.open=false;readerTools.querySelector('summary')?.focus({preventScroll:true});return;}
      if(readingFocus&&state.active==='reader'&&!search.open&&!launchpad.open&&!overview.open&&menuPanel.hidden){event.preventDefault();setReadingFocus(false);return;}
      if(cafe?.spatial&&!editing&&!search.open&&!launchpad.open&&!overview.open&&menuPanel.hidden){event.preventDefault();cafe.visit();return;}
      const action=escapeAction({searchOpen:search.open,launchpadOpen:launchpad.open,overviewOpen:overview.open,menuOpen:!menuPanel.hidden,editing,hasActive:Boolean(state.active)});
      if(!action)return;
      event.preventDefault();
      if(action==='menu')closeMenu(true);
      else if(action==='minimize'){const current=state.windows.find(w=>w.id===state.active);if(current){completeEntry();update({type:'minimize',id:current.id});focusAppControl(current.app);}}
      else closeDialog({search,launchpad,overview}[action]);
      return;
    }
    if(search.open||launchpad.open||overview.open||!menuPanel.hidden)return;
    if(!editing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&(event.key==='p'||event.key==='/')){
      // A page owns typing during the handoff to its embedded document too.
      // Keep the explicit workspace search shortcut available in browser chrome.
      if(event.target.closest('[data-space-browser][data-browser-view="page"]'))return;
      event.preventDefault();showSearch();
    }
    if(!editing&&event.altKey&&event.key==='Tab'){event.preventDefault();showOverview();}
    if(!editing&&event.altKey&&event.key.startsWith('Arrow')&&canMove(state.active)){
      const w=state.windows.find(w=>w.id===state.active);
      if(!w||w.maximized)return;
      event.preventDefault();
      const rect=projectedRect(w,viewport());
      update({type:'geometry',id:w.id,rect:{...rect,x:rect.x+(event.key==='ArrowRight'?20:event.key==='ArrowLeft'?-20:0),y:rect.y+(event.key==='ArrowDown'?20:event.key==='ArrowUp'?-20:0)}});
    }
  });
  let resizeTimer;
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{update({type:'viewport'});},100);});
  root.addEventListener('space:surfacechange',render);
  window.addEventListener('storage',event=>{if((event.key===storageKey||event.key===null)&&event.newValue!==store.getStatus().lastWrite){const localEditing=root.contains(document.activeElement)&&isEditableTarget(document.activeElement);if(localEditing){notify(t('另一个标签页更新了工作区。当前输入保留；保存时会核对并保留冲突副本。','Another tab updated the workspace. Your input remains; saving checks and preserves conflicting copies.'));return;}persist();const note=nodes.get('notes');if(note)note.rendered=false;const contact=nodes.get('contact');if(contact)contact.rendered=false;render();root.dispatchEvent(new CustomEvent('bear:workspace-change',{detail:{type:'storage',active:state.active,saved:!saveFailure}}));}});
  function syncPlayerVisibility(){for(const win of state.windows)apps.setVisible(win.id,!document.hidden&&!root.hidden&&root.dataset.cafeMode==='desktop'&&!win.minimized&&(!usesSingleWindow(root.clientWidth)||win.id===state.active));}
  const mediaVisibility=new MutationObserver(syncPlayerVisibility);mediaVisibility.observe(root,{attributes:true,attributeFilter:['hidden','data-cafe-mode']});
  document.addEventListener('visibilitychange',syncPlayerVisibility);
  window.addEventListener('pagehide',()=>{for(const win of state.windows)apps.setVisible(win.id,false);});
  window.addEventListener('pageshow',syncPlayerVisibility);
  function setView(view,writeHash=true){
    knowledgeGeneration++;knowledgePending=false;
    delete productRoot.dataset.knowledgeView;
    const isLab=view==='lab',returning=root.hidden&&!isLab;
    if(isLab){cafe?.enterDesktop();completeEntry();render();closeMenu();for(const dialog of [search,launchpad,overview])if(dialog.open)closeDialog(dialog,false);}
    if(isLab&&!lab){productRoot.append(productRoot.querySelector('[data-product-lab-template]').content.cloneNode(true));lab=productRoot.querySelector('[data-product-panel="lab"]');lab.addEventListener('click',event=>{if(event.target.closest('[data-bks-enter]'))openKnowledge();});}
    productRoot.dataset.productView=isLab?'lab':'bear';root.hidden=isLab;if(lab)lab.hidden=!isLab;
    document.body.classList.toggle('products-view-bear',!isLab);document.body.classList.toggle('products-view-lab',isLab);
    if(returning)render();
    productRoot.querySelectorAll('[data-product-view-button]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.productViewButton===(isLab?'lab':'bear'))));
    productRoot.querySelector('[data-product-view-status]').textContent=isLab?'Product Lab':t('CUBXXW OS 工作区','CUBXXW OS workspace');
    if(lab){lab.querySelector('[data-bks-host]').hidden=true;lab.querySelectorAll('.builds-main,.builds-footer,.builds-hero,[data-bks-entry]').forEach(el=>el.hidden=false);}
    if(writeHash)history.replaceState(null,'',location.pathname+location.search+(isLab?'#product-lab':''));
    window.scrollTo({top:0,behavior:'instant'});
  }
  async function openKnowledge(){
    if(knowledgePending)return;
    setView('lab',false);let host=lab.querySelector('[data-bks-host]');host.hidden=false;lab.querySelectorAll('.builds-main,.builds-footer,.builds-hero,[data-bks-entry]').forEach(el=>el.hidden=true);
    history.replaceState(null,'',location.pathname+location.search+'#knowledge');
    productRoot.dataset.knowledgeView='open';
    if(knowledge)return;
    // Each pending mount owns its host. A cancelled mount can never clear a
    // newer one if the visitor immediately leaves and reopens the space.
    const target=host.cloneNode(false);host.replaceWith(target);host=target;
    const generation=knowledgeGeneration;
    const current=()=>generation===knowledgeGeneration&&host.isConnected&&location.hash==='#knowledge'&&productRoot.dataset.productView==='lab';
    knowledgePending=true;
    try{
      const config=JSON.parse(productRoot.querySelector('[data-space-knowledge]').textContent);
      const module=await import(config.module);if(!current())return;
      const mounted=await module.mountKnowledgeSpace(host,{nodes:config.nodes,isZh:zh,onExit:()=>{if(host.isConnected&&location.hash==='#knowledge'&&productRoot.dataset.productView==='lab')setView('lab');}});
      if(!current()){mounted?.dispose?.();return;}
      knowledge=mounted;
    }
    catch{if(current())host.innerHTML=`<p class="space-app">${t('知识空间暂时无法加载。','The knowledge space could not load.')}</p><button data-product-view-button="lab">${t('返回 Product Lab','Back to Product Lab')}</button>`;}
    finally{if(generation===knowledgeGeneration)knowledgePending=false;}
  }
  productRoot.addEventListener('click',async event=>{
    const b=event.target.closest('[data-product-view-button]');if(!b)return;
    setView(b.dataset.productViewButton);
    if(b.dataset.productViewButton==='bear'){
      // The hidden Lab may have deferred the first real frame. Its controls
      // become focusable only after the spatial workspace is ready.
      const entered=await cafe?.enterDesktop(false,{waitForFrame:true});
      if(entered!==false&&!root.hidden&&(document.activeElement===b||document.activeElement===document.body))menu.focus({preventScroll:true});
    }else productRoot.querySelector('.product-view-switch [data-product-view-button="lab"]')?.focus({preventScroll:true});
  });
  function applyHash(restoreLocale = false){
    const entry=new URLSearchParams(location.search).get('profile')==='about'?'about':'';
    const route=resolveSpaceRoute(location.hash,catalog.products,entry);
    if(route.view==='knowledge')openKnowledge();
    else {setView(route.view,false);if(route.app && !restoreLocale)open(route.app,route.payload);}
  }
  window.addEventListener('hashchange',()=>applyHash());
  const clock=()=>{const text=new Intl.DateTimeFormat(zh?'zh-CN':'en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit'}).format(new Date());root.querySelectorAll('[data-space-clock]').forEach(node=>{node.textContent=text;});};clock();setInterval(clock,60000);
  // Public capability descriptions are data; only the registered operations execute.
  window.BearSpace=Object.freeze({ version:1, tools:Object.freeze([{name:'open',description:'Open an app',apps:[...APPS]},{name:'search',description:'Search public writing'},{name:'launchpad',description:'Browse all workspace applications'},{name:'note',description:'Replace this visitor’s local note'},{name:'arrange',description:'Arrange open windows'},{name:'export',description:'Download workspace state'},{name:'run',description:'Execute in the connected local Docker sandbox; never on the host'}]), execute, snapshot:()=>JSON.parse(serializeWorkspace(state)) });
  const entryRoute = resolveSpaceRoute(location.hash,catalog.products,new URLSearchParams(location.search).get('profile') === 'about' ? 'about' : '');
  const navigationType = performance.getEntriesByType('navigation')[0]?.type;
  let resumeCafe = false;
  try { resumeCafe = navigationType === 'reload' && !entryRoute.app && sessionStorage.getItem('space:cafe:mode') === 'cafe'; } catch {}
  let preferredScene='jiangnan';try{preferredScene=cafeTheme(localStorage.getItem('space:cafe:theme:v2'));}catch{}
  const roomHome=preferredScene==='jiangnan'&&!entryRoute.app&&!localeResume&&(resumeCafe||!['reload','back_forward'].includes(navigationType));
  if (!state.initialized||roomHome) home(preferredScene==='jiangnan'?'':undefined); else render();
  applyHash(localeResume || resumeCafe);
  const initialTarget=entryRoute.app&&!localeResume&&!resumeCafe?nodes.get(entryRoute.app)?.el:null,initialOrigin=document.activeElement;
  const entryFocusManaged=Boolean(initialTarget);
  cafe = mountCafe({ root, route:entryRoute, navigation:navigationType, localeResume, execute, notify, entryFocusManaged,
    onEnter:()=>{completeEntry();render();},
    beforeVisit:()=>{cancelWindowGesture();closeMenu();for(const dialog of [search,launchpad,overview])if(dialog.open)closeDialog(dialog,false);},
    focusDesktop:()=>nodes.get(state.active)?.el || menu
  });
  const focusEntryURL=location.href;
  if(entryFocusManaged)handoffEntryFocus({ready:cafe.ready,target:initialTarget,origin:initialOrigin,document,window,isCurrent:()=>location.href===focusEntryURL&&state.active===entryRoute.app&&root.dataset.cafeMode==='desktop'&&!root.hidden,focus:()=>focusWindow(entryRoute.app)});
  root.dataset.ready='true';
  showStorageStatus({saved:!saveFailure});
  if(saveFailure)notify(t('无法使用浏览器存储。笔记可导出，但刷新后可能丢失。','Browser storage is unavailable. Export notes before reloading.'));
}
