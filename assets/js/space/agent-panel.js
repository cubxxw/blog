// BEAR OS standalone agent task panel.
//
// A calm, bilingual task UI for the bounded agent loop. It renders public
// operational work (model requests, tool calls, approvals) as a real timeline —
// never fake progress, receipts or model answers. Private note and draft text
// stay out of the model context; the only exception is append_note after the
// visitor explicitly approves that exact text.
//
// mountAgent({host, catalog, execute, getState, notify}) -> disposer

import { safeURL } from './state.mjs';
import { contextualQuestion, serviceMessage, planInlineText } from './companion.mjs';
import {createSessionStore,sessionMessages} from './agent-sessions.mjs';
import {
  runAgentTask,
  runPublicResearchTask,
  createToolExecutor,
  createApprovalGate,
  interpretRunResult,
  planAnswerSegments,
  escapeHTML,
  buildPublicContext,
} from './agent-loop.mjs';

const TOOL_LABELS = {
  search_writing: ['搜索文章', 'Search writing'],
  read_writing: ['阅读文章', 'Read article'],
  open_app: ['打开应用', 'Open app'],
  list_photos: ['照片列表', 'List photos'],
  show_place: ['查看地点', 'Show place'],
  append_note: ['追加笔记', 'Append note'],
  sandbox_run: ['本地命令', 'Local command'],
};

const STEP_STATUS_LABELS = {
  running: ['进行中', 'running'],
  ok: ['完成', 'done'],
  error: ['失败', 'failed'],
  declined: ['已拒绝', 'declined'],
  duplicate: ['重复，未再执行', 'duplicate'],
  interrupted: ['已中断', 'interrupted'],
};

function fallbackArticleText(html) {
  // Only used when no DOMParser-based sanitizer is injected.
  return String(html ?? '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function createDOMArticleParser(requireArticle = false) {
  return function parseArticleText(html, source) {
    const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
    const content = doc.querySelector('.post-content') || (!requireArticle && (doc.querySelector('article') || doc.body));
    if (!content) return '';
    // Import article text only; never its scripts or active embeds.
    content.querySelectorAll('script,style,iframe,object,embed,form,input,button,link,meta,svg,math,template,noscript').forEach((el) => el.remove());
    return (content.textContent || '').replace(/\s+/g, ' ').trim();
  };
}

// A model may mention a URL, but only the current public catalog grants the
// reader action. Return canonical catalog paths, never model-supplied payloads.
export function planArticleActions(value, catalog, origin) {
  const site = new URL(origin).origin;
  const articlePath = value => {
    const href = safeURL(value, origin);
    if (!href) return null;
    const parsed = new URL(href);
    return parsed.origin === site ? parsed.pathname : null;
  };
  const known = new Map();
  for (const article of Array.isArray(catalog?.articles) ? catalog.articles : []) {
    if (!article || typeof article.url !== 'string' || typeof article.title !== 'string') continue;
    const path = articlePath(article.url), title = article.title.trim().slice(0, 200);
    if (path && title && !known.has(path)) known.set(path, { url: path, title, date: String(article.date || '').slice(0, 20) });
  }
  const references = new Set();
  const text = String(value ?? '');
  for (const segment of planAnswerSegments(text, origin)) {
    if (segment.href) references.add(articlePath(segment.href));
  }
  // Bare paths are a common agent answer format. Require a token boundary so
  // an external URL's path or a JavaScript string never becomes a local action.
  const pattern = /(?:^|[\s([`：，、])((?:https?:\/\/|\/(?!\/))[^\s<>"'`\\，。；！？、]+)/g;
  for (const match of text.matchAll(pattern)) {
    references.add(articlePath(match[1].replace(/[\])},.;!?，。；！？]+$/u, '')));
  }
  return [...references].filter(path => known.has(path)).slice(0, 6).map(path => known.get(path));
}

export function mountAgent({ host, catalog, execute, getState, notify, getContext } = {}) {
  if (!host || typeof host.querySelector !== 'function') throw new TypeError('mountAgent needs a host element');
  const zh = catalog?.language === 'zh';
  const t = (cn, en) => (zh ? cn : en);
  const origin = typeof location !== 'undefined' ? location.origin : 'https://cubxxw.com';
  const touchComposer = typeof matchMedia === 'function' ? matchMedia('(max-width: 640px), (pointer: coarse)') : null;
  const idleHint = () => touchComposer?.matches
    ? t('点击 ↑ 发送 · 回车换行', 'Tap ↑ to send · Return for a new line')
    : t('⌘ / Ctrl J 唤起 · Enter 发送 · Shift Enter 换行', '⌘ / Ctrl J to open · Enter to send · Shift Enter for a new line');
  const publicContext = buildPublicContext(catalog);
  const sessions = createSessionStore({ storage: (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } })() });
  let session = sessions.active(), draftTimer, draftDirty=false, draftRevision=session.draftRevision;

  const executeTool = createToolExecutor({
    catalog,
    execute,
    getState,
    origin,
    parseArticleText: typeof DOMParser !== 'undefined' ? createDOMArticleParser() : fallbackArticleText,
    fetchImpl: (...args) => fetch(...args),
  });
  const researchTool = createToolExecutor({catalog,origin,policy:'public-research',parseArticleText:typeof DOMParser!=='undefined'?createDOMArticleParser(true):fallbackArticleText,fetchImpl:(...args)=>fetch(...args)});

  let disposed = false;
  let busy = false;
  let controller = null;
  let pendingApproval = null;
  const passageQuestion = value => /^(解释下面选中的段落。|Explain this selected passage\.)$/.test(String(value || '').trim());
  // Drafts store only their question. A reader open now is not evidence of
  // which passage an earlier selection-based draft meant to explain.
  let focus = passageQuestion(session.draft) ? null : getContext?.() || null;
  let selectedText = '';
  let recognition = null;
  const workspace = host.closest('[data-bear-workspace]');
  const announce = state => { if(!disposed || state==='idle')workspace?.dispatchEvent(new CustomEvent('bear:agent-status', { detail:{state} })); };
  const expand = () => host.closest('[data-space-window]')?.setAttribute('data-companion-mode','expanded');

  // ── Markup (structure only; every dynamic value goes through textContent) ──
  host.innerHTML = `
    <div class="bear-agent" data-agent-root>
      <header class="bear-agent__header">
        <div class="bear-agent__identity"><span class="bear-agent__orb" aria-hidden="true">✳</span><div><strong>${t('空间助手','Space companion')}</strong><small data-agent-provider>DeepSeek Flash</small></div><button type="button" data-agent-new aria-label="${t('新对话','New conversation')}">＋</button><button type="button" data-agent-history aria-label="${t('会话历史','Conversation history')}" aria-expanded="false">◷</button></div>
        <p class="bear-agent__session-title" data-agent-session-title></p>
        <p class="bear-agent__persistence" data-agent-persistence hidden role="status"></p>
        <h2>${t('接下来，想探索什么？','Where shall we go next?')}</h2>
        <p>${t('找文章、了解作品，或者一起去旅途中看看。','Find a thought, discover a project, or revisit a journey.')}</p>
      </header>
      <div class="bear-agent__body">
        <div class="bear-agent__log" data-chat-log role="log" aria-label="${t('任务记录', 'Task log')}"></div>
        <div class="bear-agent__composer">
          <div class="bear-agent__context-bar" data-agent-context-bar hidden>
            <details class="bear-agent__context-source" data-agent-context-details>
              <summary data-agent-context-toggle><span><strong data-agent-context-title></strong><small data-agent-context-preview></small></span></summary>
              <div class="bear-agent__context-body"><p data-agent-context-reference></p><blockquote data-agent-context-quote hidden></blockquote></div>
            </details>
            <button type="button" class="bear-agent__context" data-agent-context hidden aria-label="${t('移除引用来源', 'Remove quoted source')}"><span class="space-sr-only" data-agent-context-label></span><span aria-hidden="true">×</span></button>
          </div>
          <label class="bear-agent__mode">${t('模式','Mode')} <select data-agent-mode aria-describedby="bear-agent-mode-hint"><option value="conversation">${t('对话 · DeepSeek','Conversation · DeepSeek')}</option><option value="public-research">${t('公开资料 · 不调用模型','Public sources · No model')}</option></select></label>
          <p class="bear-agent__mode-hint" id="bear-agent-mode-hint" data-agent-mode-hint hidden>${t('输入关键词（最多 200 字符）。只查公开目录，最多读取一篇本站文章；不调用模型、不改工作区。','Enter keywords (up to 200 characters). Search the public catalog and read at most one site article. No model call or workspace changes.')}</p>
          <form>
            <textarea data-agent-input rows="2" maxlength="4000" aria-label="${t('给空间助手的任务', 'Task for the space companion')}" placeholder="${t('说说你的想法…', 'What’s on your mind?')}"></textarea>
            <div class="bear-agent__controls">
              <button type="button" class="bear-agent__voice" data-agent-voice aria-label="${t('语音输入','Voice input')}" title="${t('语音输入','Voice input')}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11v1a6 6 0 0 0 12 0v-1M12 18v3M9 21h6"/></svg></button>
              <button type="submit" class="bear-agent__send" data-agent-send aria-label="${t('发送','Send')}">↑</button>
              <button type="button" class="bear-agent__stop" data-agent-stop hidden>${t('停止', 'Stop')}</button>
            </div>
          </form>
          <p class="bear-agent__status" data-agent-status role="status" aria-live="polite">${idleHint()}</p>
        </div>
      </div>
      <section class="bear-agent__sessions" data-agent-sessions hidden aria-label="${t('会话历史','Conversation history')}">
        <header><div><p>YOUR CONVERSATIONS</p><h3>${t('之前的对话','Previous conversations')}</h3></div><button type="button" data-agent-history-close aria-label="${t('关闭会话历史','Close conversation history')}">×</button></header>
        <button type="button" class="bear-agent__session-new" data-agent-session-new>＋ ${t('开始新对话','Start a new conversation')}</button>
        <label class="bear-agent__session-search"><span class="space-sr-only">${t('查找对话','Find a conversation')}</span><input type="search" data-agent-session-search placeholder="${t('查找之前聊过的内容…','Find something we talked about…')}"></label>
        <div class="bear-agent__session-list" data-agent-session-list></div>
        <footer><p data-agent-session-save></p><button type="button" data-agent-session-export>${t('导出记录','Export conversations')} ↗</button></footer>
      </section>
    </div>`;

  const root = host.querySelector('[data-agent-root]');
  const log = host.querySelector('[data-chat-log]');
  const form = host.querySelector('form');
  const input = host.querySelector('[data-agent-input]');
  const send = host.querySelector('[data-agent-send]');
  const stop = host.querySelector('[data-agent-stop]');
  const status = host.querySelector('[data-agent-status]');
  const contextButton = host.querySelector('[data-agent-context]');
  const contextBar = host.querySelector('[data-agent-context-bar]'), contextDetails = host.querySelector('[data-agent-context-details]');
  const contextTitle = host.querySelector('[data-agent-context-title]'), contextPreview = host.querySelector('[data-agent-context-preview]');
  const contextReference = host.querySelector('[data-agent-context-reference]'), contextQuote = host.querySelector('[data-agent-context-quote]');
  const historyPanel=host.querySelector('[data-agent-sessions]'),historyButton=host.querySelector('[data-agent-history]');
  const sessionList=host.querySelector('[data-agent-session-list]'),sessionSearch=host.querySelector('[data-agent-session-search]');
  const sessionTitle=host.querySelector('[data-agent-session-title]'),sessionSave=host.querySelector('[data-agent-session-save]');
  const saveWarning=host.querySelector('[data-agent-persistence]');
  const modeSelect=host.querySelector('[data-agent-mode]');
  function syncMode(){
    const research=modeSelect.value==='public-research';
    host.querySelector('[data-agent-provider]').textContent=research?t('公开资料 · 不调用模型','Public sources · No model'):'DeepSeek Flash';
    host.querySelector('[data-agent-mode-hint]').hidden=!research;
    input.placeholder=research?t('搜索公开文章的关键词…','Keywords for public writing…'):t('说说你的想法…','What’s on your mind?');
    host.querySelectorAll('.bear-agent__chips').forEach(node=>{node.hidden=research;});
  }
  const nameOf=value=>value.legacy?t('之前的对话','Previous conversation'):value.title||t('新对话','New conversation');
  function drawSave(){sessionSave.textContent=sessions.persisted?t('仅保存在当前浏览器。换风景、切语言都还在。','Saved in this browser. Scenery and language changes keep it.'):t('浏览器未能保存，请先导出记录。当前页面仍保留你的对话。','Browser storage failed. Export your conversations; this page still retains them.');sessionSave.dataset.saved=String(sessions.persisted);saveWarning.hidden=sessions.persisted;saveWarning.textContent=sessions.persisted?'':t('记录未能保存，建议先导出。','History could not save. Export it before leaving.');}
  function saveDraft(){clearTimeout(draftTimer);if(!draftDirty)return;const saved=sessions.saveDraft(session.id,input.value,{expectedRevision:draftRevision});draftRevision=sessions.lastDraftRevision;if(saved)draftDirty=false;drawSave();}
  function drawSessions(){
    sessionList.replaceChildren();const query=sessionSearch.value.trim().toLowerCase();
    for(const value of sessions.list()){
      const name=nameOf(value);if(query&&!`${name} ${value.tasks.map(task=>task.question+' '+task.answer).join(' ')}`.toLowerCase().includes(query))continue;
      const button=el('button','bear-agent__session-item');button.type='button';button.dataset.agentSession=value.id;
      button.setAttribute('aria-current',String(value.id===session.id));button.disabled=busy;
      button.append(el('strong','',name));
      const latest=value.tasks.at(-1);button.append(el('span','',String(latest?.answer||latest?.question||t('还没开始，想聊什么？','What shall we talk about?')).replace(/\s+/g,' ').slice(0,85)));
      const date=new Intl.DateTimeFormat(zh?'zh-CN':'en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value.updatedAt||value.createdAt));
      button.append(el('small','',`${date} · ${value.tasks.length} ${t('轮对话','turns')}`));sessionList.append(button);
    }
    if(!sessionList.children.length)sessionList.append(el('p','bear-agent__session-empty',t('没有找到这段对话。','No matching conversation.')));
    drawSave();
  }
  function closeHistory(){historyPanel.hidden=true;historyButton.setAttribute('aria-expanded','false');input.focus({preventScroll:true});}
  function showHistory(){expand();drawSessions();historyPanel.hidden=false;historyButton.setAttribute('aria-expanded','true');sessionSearch.focus({preventScroll:true});}
  function drawSession(){
    session=sessions.active();sessionTitle.textContent=nameOf(session);log.replaceChildren();
    for(const record of session.tasks)renderRecord(record,{restored:true});
    input.value=session.draft;draftRevision=session.draftRevision;draftDirty=false;if(session.tasks.length||session.draft)expand();drawStart();drawSave();
  }
  function newSession(){if(busy)return;saveDraft();session=sessions.create();focus=null;selectedText='';drawContext();drawSession();closeHistory();setStatus(t('已开始新对话。之前的记录保留在历史里。','New conversation. Earlier conversations remain in history.'));}
  historyButton.addEventListener('click',()=>historyPanel.hidden?showHistory():closeHistory());
  host.querySelector('[data-agent-history-close]').addEventListener('click',closeHistory);
  host.querySelector('[data-agent-new]').addEventListener('click',newSession);
  host.querySelector('[data-agent-session-new]').addEventListener('click',newSession);
  sessionSearch.addEventListener('input',drawSessions);
  sessionList.addEventListener('click',event=>{const button=event.target.closest('[data-agent-session]');if(!button||busy)return;saveDraft();if(!sessions.select(button.dataset.agentSession))return;focus=null;selectedText='';drawContext();drawSession();closeHistory();setStatus(t('已恢复这段对话，可以接着聊。','Conversation restored. You can continue.'));});
  historyPanel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeHistory();}});
  host.querySelector('[data-agent-session-export]').addEventListener('click',()=>{
    saveDraft();const url=URL.createObjectURL(new Blob([sessions.export()],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='space-conversations.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  input.addEventListener('input',()=>{draftDirty=true;clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,250);if(passageQuestion(input.value)&&!String(selectedText).trim()){focus=null;drawContext();}updateStartHint();});
  const flushDraft=()=>{if(!disposed)saveDraft();};window.addEventListener('pagehide',flushDraft);
  const drawContext = () => {
    contextBar.hidden = contextButton.hidden = !focus || modeSelect.value==='public-research';
    const title = focus ? `${selectedText ? t('选中文字','Selected passage') : t('引用来源','Source')} · ${String(focus.title || '').slice(0,200)}` : '';
    contextTitle.textContent = title;
    host.querySelector('[data-agent-context-label]').textContent = title;
    contextPreview.textContent = selectedText ? String(selectedText).replace(/\s+/g,' ').slice(0,88) : t('展开查看来源', 'Expand to view source');
    contextReference.textContent = focus ? String(focus.reference || '').slice(0,600) : '';
    contextQuote.textContent = focus ? String(selectedText || '').slice(0,1200) : '';
    contextQuote.hidden = !focus || !selectedText;
    if (!focus) contextDetails.open = false;
    updateStartHint();
  };
  drawContext();
  modeSelect.addEventListener('change',()=>{syncMode();drawContext();});
  contextButton.addEventListener('click',()=>{focus=null;selectedText='';drawContext();input.focus();});
  contextDetails.addEventListener('keydown',event=>{if(event.key==='Escape'&&contextDetails.open){event.preventDefault();event.stopPropagation();contextDetails.open=false;contextDetails.querySelector('summary').focus({preventScroll:true});}});
  const prefill = event => {
    if (disposed) return;
    if (event.detail?.fromJournal && (busy || input.value.trim())) {
      notify?.(t('保留了当前对话。完成后再从手记提问。','Your current conversation is intact. Finish it before asking about the note.'));
      input.focus({preventScroll:true});
      return;
    }
    if (!event.detail?.question && input.value.trim()) { input.focus({preventScroll:true});return; }
    selectedText = event.detail?.selection || '';
    focus = passageQuestion(event.detail?.question || input.value) && !String(selectedText).trim() ? null : event.detail?.focus || null; drawContext();
    if (event.detail?.question) {input.value = event.detail.question.slice(0,4000);draftDirty=true;}
    saveDraft();updateStartHint();
    input.focus({preventScroll:true});
  };
  workspace?.addEventListener('bear:agent-prefill',prefill);

  let showingIdleHint = true;
  const updateIdleHint = () => { if (showingIdleHint) status.textContent = idleHint(); };
  touchComposer?.addEventListener('change', updateIdleHint);
  const setStatus = (text) => { showingIdleHint = false; status.textContent = text; };
  const setBusy = (value) => {
    busy = value;
    send.disabled = value;
    modeSelect.disabled = value;
    stop.hidden = !value;
    host.querySelectorAll('[data-agent-new],[data-agent-session-new],[data-agent-session],[data-agent-prompt]').forEach(button=>{button.disabled=value;});
  };

  // ── Rendering helpers (textContent / safe links only) ──────────────────────

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function updateStartHint() {
    const hint = log.querySelector('[data-agent-start-hint]');
    if (!hint) return;
    const missingPassage = passageQuestion(input.value) && !String(selectedText).trim();
    hint.textContent = missingPassage
      ? t('这份草稿没有附带原文。请回文章重新选段，或直接写下问题。', 'This draft has no attached passage. Select it again in the article, or type your question.')
      : focus ? t('引用已放在下方。可以先展开确认，再写下想了解的部分。', 'Your source is attached below. Check it, then ask what you would like to understand.')
      : t('可以从一篇文章开始，也可以直接写下你的问题。', 'Start with an article, or write down a question.');
  }

  function drawStart() {
    root.dataset.empty = String(!session.tasks.length);
    if (session.tasks.length) return;
    const start = el('div','bear-agent__start');start.dataset.agentStart='';
    const hint = el('p','');hint.dataset.agentStartHint='';start.append(hint);
    const actions = el('div','bear-agent__start-actions');
    const browse = el('button','',t('找一篇文章 →','Find an article →'));browse.type='button';browse.dataset.agentBrowse='';
    const openReader = async payload => {
      if (disposed) return;
      try {
        if(payload)await executeTool('open_app',{app:'reader',payload});
        else {
          // An explicit empty payload opens the directory. The agent tool's
          // omitted payload intentionally restores an existing article instead.
          await execute('open',{app:'reader',payload:''});
          const after=getState?.();
          if(Array.isArray(after?.windows)&&!after.windows.some(win=>win.app==='reader'&&!win.payload))throw new Error('library-unavailable');
        }
      }
      catch { if(!disposed)setStatus(t('文章目录未能打开。请关闭一个窗口后重试。','The library could not open. Close a window and try again.')); }
    };
    browse.addEventListener('click',()=>openReader(''));actions.append(browse);
    const latest = (catalog?.articles || []).find(article=>typeof article?.url==='string'&&planArticleActions(article.url,catalog,origin).length);
    if(latest){const read=el('button','',t('读最新一篇 →','Read the latest →'));read.type='button';read.dataset.agentLatest='';read.addEventListener('click',()=>{const action=planArticleActions(latest.url,catalog,origin)[0];if(action)openReader(action.url);});actions.append(read);}
    start.append(actions);log.append(start);updateStartHint();
  }

  function previewFor(name, args) {
    if (name === 'append_note') return args?.text ?? '';
    if (name === 'sandbox_run') return args?.command ?? '';
    const parts = [];
    for (const [key, value] of Object.entries(args || {})) {
      if (typeof value === 'string' && value) parts.push(`${key}: ${value}`);
    }
    return parts.join('  ');
  }

  function toolLabel(name) {
    const labels = TOOL_LABELS[name];
    return labels ? t(labels[0], labels[1]) : name;
  }

  function renderAnswer(container, text) {
    container.replaceChildren();
    for (const segment of planAnswerSegments(text, origin)) {
      if (segment.href && safeURL(segment.href, origin)) {
        const anchor = el('a', 'bear-agent__link', `${segment.text} ↗`);
        anchor.href = segment.href;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        container.append(anchor);
      } else {
        for(const part of planInlineText(segment.text)) {
          container.append(part.kind==='strong' ? el('strong','',part.text) : document.createTextNode(part.text));
        }
      }
    }
    const articles = planArticleActions(text, catalog, origin);
    if (!articles.length) return;
    const actions = el('div', 'bear-agent__articles');
    actions.setAttribute('aria-label', t('回答中提到的本站文章', 'Blog articles mentioned in this answer'));
    for (const article of articles) {
      const button = el('button', 'bear-agent__article');
      button.type = 'button';
      button.dataset.agentArticle = article.url;
      button.setAttribute('aria-label', `${t('打开文章：', 'Open article: ')}${article.title}`);
      button.append(el('strong', '', article.title), el('small', '', `${t('本站文章', 'Blog article')}${article.date ? ` · ${article.date}` : ''}`), el('span', '', t('打开文章 →', 'Open article →')));
      button.addEventListener('click', async () => {
        if (disposed || button.disabled) return;
        const current = planArticleActions(article.url, catalog, origin).find(value => value.url === article.url);
        if (!current) { setStatus(t('这篇文章已不在当前目录中，请重新搜索。', 'This article is no longer in the current catalog. Search again.')); return; }
        button.disabled = true;
        try {
          await executeTool('open_app', { app: 'reader', payload: current.url });
          if (!disposed) setStatus(t('文章已打开。回到助手后可以接着聊。', 'Article opened. Return to the companion to continue.'));
        } catch {
          if (!disposed) setStatus(t('文章未能打开。请关闭一个窗口后重试。', 'The article could not open. Close a window and try again.'));
        } finally { if (!disposed) button.disabled = false; }
      });
      actions.append(button);
    }
    container.append(actions);
  }

  function createStepNode(taskNode, step) {
    const li = el('li', 'bear-agent__step');
    li.dataset.agentStep = step.type;
    li.dataset.status = step.status || '';
    li.dataset.agentCallId = step.id || '';
    li.append(el('span', 'bear-agent__dot'));
    const body = el('div', 'bear-agent__step-body');
    body.append(el('strong', '', step.title));
    if (step.detail) body.append(el('small', '', step.detail));
    if (step.preview) body.append(el('pre', 'bear-agent__preview', step.preview));
    li.append(body);
    taskNode.querySelector('[data-agent-timeline]').append(li);
    return li;
  }

  function createTaskNode(question, record) {
    log.querySelector('[data-agent-start]')?.remove();root.dataset.empty='false';
    const section = el('section', 'bear-agent__task');
    section.dataset.agentTask = record?.id || '';
    const head = el('div', 'bear-agent__task-head');
    head.append(el('p', 'bear-agent__question', question.split('\n\n[Public ')[0]));
    const badge = el('span', 'bear-agent__badge');
    badge.dataset.agentBadge = '';
    head.append(badge);
    section.append(head);
    const timeline = el('ol', 'bear-agent__timeline');
    timeline.dataset.agentTimeline = '';
    const activity = el('details','bear-agent__activity');
    activity.dataset.agentActivity = '';
    activity.append(el('summary','',t('操作记录','Activity')));
    activity.append(timeline);
    const answer = el('div', 'bear-agent__answer');
    answer.dataset.agentAnswer = '';
    section.append(answer);
    section.append(activity);
    log.append(section);
    section.scrollIntoView({ block: 'nearest' });
    return section;
  }

  function setBadge(taskNode, record) {
    const badge = taskNode.querySelector('[data-agent-badge]');
    const labels = {
      running: [t('执行中', 'running')],
      'awaiting-approval': [t('等待确认', 'awaiting approval')],
      completed: [t('已完成', 'completed')],
      interrupted: [t('已中断', 'interrupted')],
      failed: [t('未完成', 'failed')],
    };
    badge.textContent = (labels[record.status] || [record.status])[0];
    badge.dataset.status = record.status;
  }

  function addRetry(taskNode, question, mode = 'conversation') {
    if (!question) return;
    const retry = el('button', 'bear-agent__retry', t('作为新任务重试', 'Retry as a new task'));
    retry.type = 'button';
    retry.dataset.agentRetry = '';
    retry.addEventListener('click', () => { if (!busy) runTask(question,{context:false,mode}); });
    taskNode.append(retry);
  }

  function renderRecord(record, { restored = false } = {}) {
    const taskNode = createTaskNode(record.question, record);
    labelTaskMode(taskNode,record.mode);
    setBadge(taskNode, record);
    const timeline = taskNode.querySelector('[data-agent-timeline]');
    for (const step of record.steps || []) {
      const li = el('li', 'bear-agent__step');
      li.dataset.agentStep = step.type;
      li.dataset.status = step.status || '';
      li.append(el('span', 'bear-agent__dot'));
      const body = el('div', 'bear-agent__step-body');
      if (step.type === 'model') {
        body.append(el('strong', '', `${t('模型请求', 'Model request')} #${step.round || 1}`));
      } else if (step.type === 'tool') {
        body.append(el('strong', '', toolLabel(step.name)));
        const statusLabel = STEP_STATUS_LABELS[step.status] || [step.status || '', ''];
        body.append(el('small', '', t(statusLabel[0], statusLabel[1])));
        const preview = previewFor(step.name, step.args);
        if (preview && (step.name === 'append_note' || step.name === 'sandbox_run')) body.append(el('pre', 'bear-agent__preview', preview));
        if (step.result && step.status !== 'ok') body.append(el('small', 'bear-agent__step-result', step.result.slice(0, 300)));
      } else if (step.type === 'approval') {
        body.append(el('strong', '', `${t('确认', 'Approval')}: ${toolLabel(step.name)}`));
        body.append(el('small', '', step.approved ? t('已批准', 'approved') : t('已拒绝', 'declined')));
      } else if (step.type === 'error') {
        body.append(el('strong', '', t('任务出错', 'Task error')));
        body.append(el('small', '', step.message || ''));
      }
      li.append(body);
      timeline.append(li);
    }
    if (record.answer) renderAnswer(taskNode.querySelector('[data-agent-answer]'), record.answer);
    if (restored && record.status === 'interrupted') {
      taskNode.querySelector('[data-agent-answer]').append(el('p', 'bear-agent__note', t('这个任务在上次会话中被中断，不会自动重跑。', 'This task was interrupted in an earlier session and is never rerun automatically.')));
    }
    if (record.question && (record.status === 'failed' || record.status === 'interrupted')) addRetry(taskNode, record.question,record.mode);
    return taskNode;
  }

  // ── Approval: inline preview of the exact note text or command ─────────────

  function requestApproval({ taskId, name, args }) {
    const taskNode = taskId ? host.querySelector(`[data-agent-task="${taskId}"]`) : log.lastElementChild;
    const gate = createApprovalGate();
    if (taskNode) taskNode.querySelector('[data-agent-activity]').open = true;
    expand(); announce('waiting');
    const li = taskNode ? createStepNode(taskNode, {
      type: 'approval',
      title: `${t('请确认', 'Approval needed')}: ${toolLabel(name)}`,
      detail: t('只有你批准后才会执行。', 'Nothing runs without your approval.'),
      preview: previewFor(name, args),
      status: 'running',
    }) : null;
    const body = li?.querySelector('.bear-agent__step-body');
    const buttons = el('div', 'bear-agent__approval-actions');
    const approve = el('button', 'bear-agent__approve', t('批准执行', 'Approve'));
    approve.type = 'button';
    approve.dataset.agentApprove = '';
    const decline = el('button', 'bear-agent__decline', t('拒绝', 'Decline'));
    decline.type = 'button';
    decline.dataset.agentDecline = '';
    buttons.append(approve, decline);
    // The gate settles exactly once. After Stop, timeout or dispose the prompt
    // is cancelled: late clicks or a late verdict can neither run the action nor
    // mutate the global status of a newer task.
    const refresh = (approved, cancelled) => {
      if (li) {
        li.dataset.status = cancelled ? 'interrupted' : approved ? 'ok' : 'declined';
        body.append(el('small', '', cancelled ? t('已取消，未执行。', 'Cancelled; nothing ran.') : approved ? t('已批准执行', 'approved') : t('已拒绝，未执行', 'declined')));
      }
      buttons.remove();
      if (!cancelled) { announce('working'); setStatus(approved ? t('已批准，正在执行…', 'Approved. Running…') : t('已拒绝这次操作。', 'Action declined.')); }
    };
    approve.addEventListener('click', () => { if (gate.decide(true)) refresh(true, false); });
    decline.addEventListener('click', () => { if (gate.decide(false)) refresh(false, false); });
    body?.append(buttons);
    setStatus(t('有一个操作等待你确认。', 'An action is waiting for your approval.'));
    approve.focus({ preventScroll: true });
    const pending = { cancel: () => { if (gate.cancel()) refresh(false, true); } };
    pendingApproval = pending;
    return gate.promise;
  }

  // ── Model turn adapter: server-side authoritative turn, one request ────────

  async function requestTurn({ messages, language, context, signal }) {
    const response = await fetch('/.netlify/functions/bear-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language, messages, publicContext: context || publicContext }),
      signal,
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (!response.ok || !data || typeof data.message !== 'string') {
      throw new Error(/^ai-[a-z-]+$/.test(data?.error) ? data.error : 'ai-unavailable');
    }
    return { message: data.message, toolCalls: Array.isArray(data.toolCalls) ? data.toolCalls : [] };
  }

  // ── Task lifecycle ─────────────────────────────────────────────────────────

  function labelTaskMode(taskNode,mode){
    taskNode.dataset.agentTaskMode=mode==='public-research'?'public-research':'conversation';
    if(mode==='public-research')taskNode.prepend(el('p','bear-agent__note',t('公开资料任务 · 不调用模型','Public-source task · No model call')));
  }
  async function runTask(question, {context = true,mode = modeSelect.value} = {}) {
    if (busy || disposed) return null;
    const raw = String(question ?? '').trim().slice(0, 4000);
    if (!raw) return null;
    const research=mode==='public-research';
    modeSelect.value=research?'public-research':'conversation';syncMode();drawContext();
    const useContext = !research && context && !(passageQuestion(raw) && !String(selectedText).trim());
    const text = research?raw:contextualQuestion(raw,useContext ? focus : null,useContext ? selectedText : '');
    if (!text) return null;
    const sessionId=session.id,history=sessionMessages(sessions.active());
    closeHistory();
    recognition?.abort(); expand(); announce('working');
    const taskNode = createTaskNode(text, null);
    labelTaskMode(taskNode,mode);
    const live = {
      id: `pending-${Date.now().toString(36)}`,
      question: text,
      ...(research?{mode:'public-research'}:{}),
      status: 'running',
      steps: [],
      answer: '',
      startedAt: new Date().toISOString(),
      endedAt: null,
      stopReason: null,
    };
    setBadge(taskNode, live);
    const timeline = taskNode.querySelector('[data-agent-timeline]');
    controller = new AbortController();
    setBusy(true);
    setStatus(t('任务执行中…', 'Working on the task…'));

    const persist = (record = live) => {sessions.saveTask(sessionId,record);sessionTitle.textContent=nameOf(sessions.active());drawSave();};
    const onEvent = (event) => {
      if (disposed) return;
      if (event.type === 'task-start') {
        live.id = event.taskId;
        taskNode.dataset.agentTask = event.taskId;
      } else if (event.type === 'model-request') {
        const step = { type: 'model', round: event.round };
        live.steps.push(step);
        createStepNode(taskNode, { type: 'model', title: t('理解请求','Understanding the request'), status: 'running' });
        setStatus(t('正在思考下一步…', 'Considering the next step…'));
      } else if (event.type === 'tool-start') {
        const step = { type: 'tool', id: event.step.id, name: event.step.name, args: event.step.args, status: 'running', result: '' };
        live.steps.push(step);
        createStepNode(taskNode, {
          type: 'tool',
          id: event.step.id,
          title: toolLabel(event.step.name),
          detail: t('执行中…', 'running…'),
          preview: (event.step.name === 'append_note' || event.step.name === 'sandbox_run') ? previewFor(event.step.name, event.step.args) : '',
          status: 'running',
        });
      } else if (event.type === 'approval') {
        if (event.step.phase === 'decided') {
          const step = { type: 'approval', id: event.step.id, name: event.step.name, args: event.step.args, approved: !!event.step.approved };
          live.steps.push(step);
          live.status = 'running';
          setBadge(taskNode, live);
        } else {
          live.status = 'awaiting-approval';
          setBadge(taskNode, live);
        }
      } else if (event.type === 'tool-result') {
        const step = [...live.steps].reverse().find((s) => s.type === 'tool' && s.id === event.step.id);
        if (step) { step.status = event.step.status; step.result = event.step.result; }
        const nodes = [...timeline.querySelectorAll('[data-agent-step="tool"]')];
        const li = nodes.reverse().find((node) => node.dataset.agentCallId === event.step.id);
        if (li) {
          li.dataset.status = event.step.status;
          const detail = li.querySelector('small');
          const label = STEP_STATUS_LABELS[event.step.status] || [event.step.status, ''];
          if (detail) detail.textContent = t(label[0], label[1]);
        }
        setStatus(t('一个步骤完成，继续任务…', 'A step finished. Continuing…'));
      } else if (event.type === 'end') {
        live.status = event.status;
        live.answer = event.answer;
        live.stopReason = event.stopReason;
        live.endedAt = new Date().toISOString();
      }
      persist();
    };

    try {
      const record = await (research?runPublicResearchTask:runAgentTask)({
        question: text,
        ...(research?{catalog,origin}:{}),
        history,
        language: catalog?.language || 'zh',
        publicContext,
        requestTurn,
        executeTool:research?researchTool:executeTool,
        approveTool: ({ taskId, name, args }) => requestApproval({ taskId, name, args }),
        signal: controller.signal,
        onEvent,
      });
      if(!disposed)renderRecordInto(taskNode, record);
      persist(record);
      if(!disposed)applyFinalStatus(record);
      return record;
    } catch (error) {
      const record = { ...live, status: 'failed', stopReason: 'error', steps:[...live.steps,{type:'error',message:error?.message}], endedAt: new Date().toISOString() };
      live.status = 'failed';
      if(!disposed)renderRecordInto(taskNode, record);
      persist(record);
      if(!disposed)applyFinalStatus(record);
      return record;
    } finally {
      controller = null;
      // Cancel (never merely forget) a pending approval: its buttons must not
      // survive the task or mutate the status of the next one.
      if (pendingApproval) { pendingApproval.cancel(); pendingApproval = null; }
      if(!disposed)setBusy(false);else busy=false;
      announce(live.status === 'completed' ? 'done' : live.status === 'failed' ? 'error' : 'stopped');
    }
  }

  function renderRecordInto(taskNode, record) {
    setBadge(taskNode, record);
    for (const node of taskNode.querySelectorAll('[data-agent-step="model"][data-status="running"]')) node.dataset.status = record.status === 'failed' ? 'error' : record.status === 'completed' ? 'ok' : 'interrupted';
    renderAnswer(taskNode.querySelector('[data-agent-answer]'), record.answer || '');
    if (record.status === 'failed') {
      taskNode.querySelector('[data-agent-answer]').append(el('p', 'bear-agent__note', record.mode==='public-research'?t('公开资料任务未完成：','Public-source task incomplete: ')+(record.steps?.findLast(s=>s.type==='error')?.message||''):serviceMessage(record.steps?.findLast(s=>s.type==='error')?.message,zh)));
      addRetry(taskNode, record.question,record.mode);
    } else if (record.status === 'interrupted') {
      taskNode.querySelector('[data-agent-answer]').append(el('p', 'bear-agent__note', t('任务被中断，没有标记为完成，也不会自动重跑。', 'The task was interrupted, not marked complete, and will not rerun automatically.')));
      addRetry(taskNode, record.question,record.mode);
    }
  }

  function applyFinalStatus(record) {
    if (record.status === 'completed') {
      setStatus(record.mode==='public-research'?t('公开资料检索结束，未调用模型。','Public-source lookup finished. No model was called.'):t('任务完成。可以继续提问。', 'Task complete. Ask another question.'));
      return;
    }
    if (record.stopReason === 'aborted' || record.stopReason === 'timeout') {
      setStatus(t('已停止或超时。', 'Stopped or timed out.'));
      return;
    }
    if (record.stopReason === 'round-limit' || record.stopReason === 'tool-limit') {
      setStatus(t('任务达到了它的步骤上限，未标记为完成。', 'The task reached its step limit and was not marked complete.'));
      return;
    }
    setStatus(record.mode==='public-research'?t('公开资料任务未完成，可查看记录后重试。','Public-source lookup did not complete. Review the activity before retrying.'):serviceMessage(record.steps?.findLast(s=>s.type==='error')?.message,zh));
  }

  // Resume the selected conversation, preserving old task records on migration.
  drawSession();

  // ── Composer ───────────────────────────────────────────────────────────────
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || busy) return;
    input.value = '';
    draftDirty=true;
    saveDraft();
    runTask(question);
    input.focus({ preventScroll: true });
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      // Mobile keyboards need their ordinary newline key. Sending remains an
      // explicit visible action; a hardware Ctrl/Cmd Enter can still submit.
      if (touchComposer?.matches && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      form.requestSubmit();
    }
  });
  stop.addEventListener('click', () => {
    controller?.abort();
    if (pendingApproval) { pendingApproval.cancel(); pendingApproval = null; }
    setStatus(t('已停止或超时。', 'Stopped or timed out.'));
  });

  const voice = host.querySelector('[data-agent-voice]');
  const SpeechInput = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  voice.addEventListener('click',()=>{
    if (busy) return;
    if (!SpeechInput) { setStatus(t('这个浏览器暂不支持语音输入，请直接输入文字。','Voice input is unavailable in this browser. You can type instead.')); return; }
    if (recognition) { recognition.stop(); return; }
    const session = new SpeechInput(); recognition = session;
    session.lang = zh ? 'zh-CN' : 'en-US'; session.interimResults = true;
    const before = input.value;
    session.onresult = event => { if (!disposed) {input.value = (before + Array.from(event.results).map(r=>r[0].transcript).join('')).slice(0,4000);draftDirty=true;saveDraft();} };
    session.onerror = () => { if (!disposed) setStatus(t('没有收到语音，可以继续输入文字。','Voice input did not arrive. You can continue typing.')); };
    session.onend = () => { if(recognition===session)recognition=null;voice.removeAttribute('data-listening'); };
    voice.dataset.listening='true'; setStatus(t('正在听。结束后可编辑，再发送。','Listening. Edit the text before sending.'));
    try {session.start();} catch {session.onend();setStatus(t('语音输入没有启动，请直接输入文字。','Voice input could not start. You can type instead.'));}
  });

  // Prompt chips grounded in the public catalog.
  const chips = [];
  const product = (catalog?.products || [])[0];
  if (product?.name) chips.push({ label: t(`聊聊 ${product.name}`, `About ${product.name}`), question: t(`用三句话介绍 ${product.name}，并给我一个入口。`, `Introduce ${product.name} in three sentences and give me a link.`) });
  const latest = (catalog?.articles || [])[0];
  if (latest?.title) chips.push({ label: t('最近写了什么', 'What’s new'), question: t('最近写了什么？推荐一篇并说明为什么值得读。', 'What did you write recently? Recommend one piece and say why it is worth reading.') });
  const place = (catalog?.places || [])[0];
  if (place?.name) chips.push({ label: t(`聊聊 ${place.name}`, `About ${place.name}`), question: t(`讲讲 ${place.name} 的旅途，配一张照片。`, `Tell me about the trip to ${place.name}, with a photo.`) });
  if (latest?.title) chips.unshift({
    label:t('帮我排个 Agent 阅读顺序','Plan an agent reading list'),
    question:t('请从站内找三篇 Agent 文章，按从入门到实践的顺序列出标题、链接和每一步的理由。','Find three posts here about agents. Give me a reading order from concepts to practice with links and a reason for each step.'),
  });
  if (chips.length) {
    const chipRow = el('div', 'bear-agent__chips');
    chipRow.append(el('p', 'bear-agent__prompt-hint', t('点击问题，立即开始提问', 'Choose a question to ask it now')));
    for (const chip of chips) {
      const button = el('button', 'bear-agent__chip', `${chip.label} ↑`);
      button.type = 'button';
      button.dataset.agentPrompt = '';
      button.setAttribute('aria-label', `${t('立即提问：', 'Ask now: ')}${chip.label}`);
      button.title = `${t('立即提问：', 'Ask now: ')}${chip.question}`;
      button.addEventListener('click', () => { if (!busy) runTask(chip.question,{context:false}); });
      chipRow.append(button);
    }
    host.querySelector('.bear-agent__header').append(chipRow);
  }
  const mark = workspace?.querySelector('[data-space-profile-template]')?.content.querySelector('.bear-mark');
  if (mark) root.querySelector('.bear-agent__orb').replaceChildren(mark.cloneNode(true));
  root.dataset.ready = 'true';
  syncMode();

  return function dispose() {
    if (disposed) return;
    saveDraft();window.removeEventListener('pagehide',flushDraft);clearTimeout(draftTimer);
    touchComposer?.removeEventListener('change', updateIdleHint);
    disposed = true;
    controller?.abort();
    recognition?.abort();
    workspace?.removeEventListener('bear:agent-prefill',prefill);
    announce('idle');
    if (pendingApproval) { pendingApproval.cancel(); pendingApproval = null; }
    host.replaceChildren();
  };
}

// Re-exported for wiring code and tests.
export { interpretRunResult, planAnswerSegments, buildPublicContext, escapeHTML };
