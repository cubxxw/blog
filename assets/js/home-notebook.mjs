import { watchJournal, directQuestion } from './space/public-journal.mjs';

// Reuse the article's original memo boundaries. Only text leaves this inert template.
function readMonth(html) {
  const source = document.createElement('template');
  source.innerHTML = html;
  const entries = [];
  for (const block of source.content.querySelectorAll('article.note-block')) {
    const heading = block.querySelector('h3');
    const meta = block.querySelector('.note-block-meta');
    const date = meta?.textContent.match(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/)?.[0];
    if (!date || !/^memo-[a-f0-9]+$/.test(block.id)) continue;
    block.querySelectorAll('script,style,[hidden],.anchor,button').forEach(el=>el.remove());
    const title = heading?.textContent.trim();
    heading?.remove();
    meta.remove();
    const images = [];
    for (const img of block.querySelectorAll('img')) {
      const src = img.getAttribute('src');
      // Never copy markup or request third-party media from the monthly page.
      if (src) {
        try {
          const url = new URL(src,location.origin);
          if (url.origin===location.origin && /^\/(?:blog\/)?images\/notes\//.test(url.pathname)) {
            images.push({src:url.href,alt:img.alt});
            img.remove();
            continue;
          }
        } catch { /* Keep the alternative text below. */ }
      }
      img.replaceWith(img.alt);
    }
    block.querySelectorAll('p,br,li,h4,blockquote,pre,tr').forEach(el=>el.after('\n'));
    entries.push({
      id:block.id, title, images, published:date.replace(' ','T')+'+08:00',
      text:block.textContent.trim().replace(/\n{3,}/g,'\n\n'),
    });
  }
  return entries.sort((a,b)=>b.published.localeCompare(a.published));
}

export function openNotebook(book, link) {
  const t = (zh,en) => book.lang==='zh' ? zh : en;
  const get = selector => book.querySelector(selector);
  const month = get('select'), cards = get('ol'), toggle = get('.nb-toggle');
  const search = get('.nb-search'), query = get('input'), empty = get('.nb-empty');
  const page = get('.nb-scroll'), article = get('article'), discuss = get('.nb-discuss');
  const body = get('.nb-body'), pictures = get('.nb-pictures');
  const source = get('.nb-source'), state = get('.nb-state'), retry = get('.nb-retry');
  const prev = get('.nb-prev'), next = get('.nb-next');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const listen = (el,name,fn) => el.addEventListener(name,fn,{signal});
  const format = opts=>new Intl.DateTimeFormat(t('zh-CN','en-GB'),{timeZone:'Asia/Shanghai',...opts});
  const full = format({dateStyle:'long'});
  const short = format({month:'short',day:'numeric'});
  const clock = format({hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const drafts = new Map(), questions = new Map();
  let archive = [], notes = [], position = -1, revision, agent, request, latestId;

  function showIndex(open) {
    book.toggleAttribute('data-index',open);
    toggle.setAttribute('aria-expanded',String(open));
    if (open) cards.querySelector('[aria-current]')?.focus();
  }
  function clear(message, failed=false) {
    notes = [];
    position = -1;
    revision = undefined;
    cards.replaceChildren();
    toggle.disabled = true;
    showIndex(false);
    page.scrollTop = 0;
    state.hidden = false;
    retry.hidden = !failed;
    state.querySelector('[role=status]').textContent = message;
    article.hidden = get('.nb-pager').hidden = true;
    body.textContent = get('h3').textContent = '';
    pictures.replaceChildren();
    discuss.replaceChildren();
    source.href = month.value || link.href;
    source.textContent = month.value ? t('整月原文 ↗','Full month ↗') : t('在空间打开 ↗','Open in Space ↗');
  }

  function actions(note) {
    discuss.replaceChildren();
    if (month.value) return;
    if (document.querySelector('#hp-avatar-btn:not([hidden])')) {
      const ask = document.createElement('button');
      ask.type = 'button';
      ask.textContent = t('和 Bear 聊聊 ↗','Ask Bear ↗');
      ask.onclick = () => {
        close();
        const detail = t('帮我读读这条 Tormie 手记，作者在思考什么？','What is Bear exploring in this Tormie note?') + '  #' + note.id.slice(0,8);
        link.dispatchEvent(new CustomEvent('notebook:ask',{bubbles:true,detail}));
      };
      discuss.append(ask);
    }
    if (agent) {
      if (!questions.has(note.id)) {
        const question = directQuestion(note.id,()=>revision,drafts,t,signal);
        question.ontoggle = () => {
          if (question.open && question.isConnected) question.scrollIntoView({block:'nearest'});
        };
        questions.set(note.id,{text:note.text,question});
      }
      discuss.append(questions.get(note.id).question);
    }
  }

  function turn(index, keepPage=false) {
    if (!notes[index]) return;
    const note = notes[index];
    const animate = !keepPage && position>=0 && index!==position;
    const direction = index>position ? 1 : -1;
    position = index;
    if (!month.value) latestId = note.id;
    const previous = cards.querySelector('[aria-current]');
    if (previous) {
      previous.removeAttribute('aria-current');
      previous.tabIndex = -1;
    }
    const current = cards.children[index].firstElementChild;
    current.tabIndex = 0;
    current.setAttribute('aria-current','true');
    if (cards.clientHeight) current.scrollIntoView({block:'nearest'});
    prev.disabled = index===0;
    next.disabled = index===notes.length-1;
    get('output').value = (index+1)+' / '+notes.length;
    if (keepPage) return;
    state.hidden = true;
    article.hidden = get('.nb-pager').hidden = false;
    const date = new Date(note.published);
    get('time').dateTime = note.published;
    get('time').textContent = full.format(date);
    get('.nb-byline').textContent = (month.value?t('记录于 ','Written at '):t('Tormie · 发布于 ','Tormie · Published at '))+clock.format(date);
    const standalone = note.title===note.text;
    get('h3').hidden = !note.title || standalone;
    get('h3').textContent = standalone ? '' : note.title || '';
    body.textContent = note.text;
    body.classList.toggle('nb-line', standalone && note.text.length<=84 && !note.images?.length);
    pictures.replaceChildren();
    for (const {src,alt} of note.images || []) {
      const original = document.createElement('a');
      original.href = src;
      original.target = '_blank';
      original.rel = 'noopener noreferrer';
      const img = document.createElement('img');
      img.alt = alt || t('查看大图','Open full image');
      img.decoding = 'async';
      img.loading = 'lazy';
      img.src = src;
      img.onerror = () => { original.textContent = img.alt+' ↗'; };
      original.append(img);
      pictures.append(original);
    }
    if (month.value) {
      source.href = month.value+'#'+note.id;
      source.textContent = t('查看原文 ↗','Original entry ↗');
    }
    actions(note);
    page.scrollTop = 0;
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      article.animate?.([{opacity:.5,transform:`translateX(${direction*12}px)`},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
    }
  }

  function render(entries, keepPage=false) {
    const oldId = month.value ? notes[position]?.id : latestId;
    const focus = cards.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    notes = entries;
    const list = document.createDocumentFragment();
    for (const note of notes) {
      const row = document.createElement('li');
      const card = document.createElement('button');
      card.type = 'button';
      card.tabIndex = -1;
      card.dataset.id = note.id;
      const date = new Date(note.published);
      const label = document.createElement('small');
      label.textContent = short.format(date)+'  ·  '+clock.format(date);
      const text = document.createElement('span');
      text.dir = 'auto';
      text.textContent = note.title || Array.from(note.text).slice(0,96).join('');
      card.append(label,text);
      row.append(card);
      list.append(row);
    }
    cards.replaceChildren(list);
    toggle.disabled = false;
    const same = notes.findIndex(note=>note.id===oldId);
    turn(same<0 ? 0 : same,keepPage && same>=0);
    if (focus) (cards.children[notes.findIndex(n=>n.id===focus)]?.firstElementChild || cards.querySelector('[aria-current]')).focus();
  }

  // Filtering stays local to the selected month. Keep the index open on small screens.
  function filter() {
    const term = query.value.trim().toLowerCase();
    const entries = term ? archive.filter(note=>[note.title,note.text,note.published.slice(0,10),...note.images.map(img=>img.alt)]
      .some(text=>text?.toLowerCase().includes(term))) : archive;
    empty.hidden = entries.length>0;
    if (!entries.length) {
      const readingIndex = book.hasAttribute('data-index');
      clear(empty.textContent);
      toggle.disabled = false;
      showIndex(readingIndex);
      return;
    }
    render(entries);
  }

  const failure = t('暂时读不到手记。可以重试，或选另一个月份。','Couldn’t load these notes. Try again or choose another month.');
  const select = watchJournal(book,signal,feed=>{
    if (!feed) return clear(failure,true);
    if (revision===feed.revision && agent===feed.tormie) return;
    // A reply can arrive while the reader is browsing the archive. Reattach it
    // only if this exact note is still publicly available and unchanged.
    for (const [id,saved] of questions) {
      const entry = feed.notes.find(n=>n.id===id);
      if (!feed.tormie || entry?.text!==saved.text) {
        questions.delete(id);
        drafts.delete(id);
      }
    }
    if (!feed.notes.length) return clear(t('还没有新手记，选一个月份读读往期吧。','No recent notes yet. Choose a month to read the archive.'));
    const old = notes[position], current = old && feed.notes.find(n=>n.id===old.id);
    const keep = current && current.text===old.text && current.published===old.published && agent===feed.tormie;
    revision = feed.revision;
    agent = feed.tormie;
    render(feed.notes,keep);
  });

  async function load() {
    request?.abort();
    archive = [];
    query.value = '';
    empty.hidden = search.hidden = true;
    clear(t('正在翻开手记…','Opening the journal…'));
    select(!month.value);
    if (!month.value) return;
    const controller = request = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),15000);
    try {
      const response = await fetch(month.value,{mode:'same-origin',redirect:'error',signal:controller.signal});
      if (!response.ok) throw Error();
      const html = await response.text();
      if (signal.aborted || request!==controller || !month.value) return;
      const entries = readMonth(html);
      if (!entries.length) throw Error();
      archive = entries;
      search.hidden = entries.length<2;
      render(entries);
      if (toggle.offsetWidth && entries.length>1) showIndex(true);
    } catch {
      if (!signal.aborted && request===controller && month.value) clear(failure,true);
    } finally { clearTimeout(timeout); }
  }
  listen(query,'input',filter);
  listen(month,'change',load);
  listen(retry,'click',load);
  listen(toggle,'click',()=>showIndex(!book.hasAttribute('data-index')));
  listen(cards,'click',event=>{
    const button = event.target.closest('button');
    if (!button) return;
    showIndex(false);
    turn(notes.findIndex(n=>n.id===button.dataset.id));
    if (toggle.offsetWidth) page.focus();
  });
  listen(prev,'click',()=>turn(position-1));
  listen(next,'click',()=>turn(position+1));
  listen(book,'keydown',event=>{
    if (event.target.matches('textarea,select,input') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const inIndex = cards.contains(event.target);
    const moves = {ArrowLeft:position-1,ArrowRight:position+1};
    if (inIndex) Object.assign(moves,{ArrowDown:position+1,ArrowUp:position-1,Home:0,End:notes.length-1});
    if (!Object.hasOwn(moves,event.key)) return;
    event.preventDefault();
    turn(moves[event.key]);
    if (inIndex) cards.querySelector('[aria-current]')?.focus();
  });
  let start;
  listen(page,'touchstart',event=>{
    start = !event.target.closest('.nb-discuss') && event.touches.length===1 && event.touches[0];
  });
  listen(page,'touchend',event=>{
    if (!start || event.touches.length || !window.getSelection()?.isCollapsed) return;
    const end = event.changedTouches[0], dx = end.clientX-start.clientX;
    if (Math.abs(dx)>60 && Math.abs(dx)>2*Math.abs(end.clientY-start.clientY)) turn(position+(dx<0?1:-1));
    start = null;
  });
  function close() {
    // The native close event is queued. Stop polling synchronously on dismissal.
    lifetime.abort();
    book.close();
    request?.abort();
    clear('');
    month.selectedIndex = 0;
    if (document.activeElement===document.body) link.focus({preventScroll:true});
  }
  listen(get('.nb-close'),'click',close);
  listen(book,'click',event=>{if (event.target===book) close();});
  listen(book,'cancel',event=>{event.preventDefault();close();});
  listen(book,'close',()=>{if (!book.open) close();});
  book.showModal();
  load();
}
