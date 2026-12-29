import { watchJournal, directQuestion, containsHan } from './space/public-journal.mjs';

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

export function openNotebook(book, link, paper) {
  const t = (zh,en) => book.lang==='zh' ? zh : en;
  const get = selector => book.querySelector(selector);
  const month = get('select'), cards = get('ol'), toggle = get('.nb-toggle');
  const search = get('.nb-search'), query = get('input'), empty = get('.nb-empty');
  const page = get('.nb-scroll'), stream = get('.nb-stream'), template = get('template');
  const tail = get('.nb-tail'), retryMonth = get('.nb-retry-month');
  const monthly = get('.nb-monthly');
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
  const options = Array.from(month.options);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const failure = t('暂时读不到手记。可以重试，或选另一个月份。','Couldn’t load these notes. Try again or choose another month.');
  const opening = t('正在翻开手记…','Opening the journal…');
  let rows = [], current, section, request, frame, revision, agent, latestId;
  let beforeSearch, indexTop;
  let watching = false, failed = false, advance = false;

  function showIndex(open) {
    if (open && page.clientHeight) indexTop=page.scrollTop;
    book.toggleAttribute('data-index',open);
    toggle.setAttribute('aria-expanded',String(open));
    if (open) cards.querySelector('[aria-current]')?.focus();
    else {
      if (indexTop!==undefined) page.scrollTop=indexTop;
      indexTop=undefined;
      schedule();
    }
  }

  function picture({src,alt}) {
    const original = document.createElement('a');
    original.href = src;
    original.target = '_blank';
    original.rel = 'noopener noreferrer';
    const img = document.createElement('img');
    img.alt = alt || t('查看大图','Open full image');
    img.decoding = 'async';
    img.loading = 'lazy';
    img.onerror = () => { original.textContent = img.alt+' ↗'; };
    img.src = src;
    original.append(img);
    return original;
  }

  function articleFor(note, live) {
    const article = template.content.firstElementChild.cloneNode(true);
    const find = selector=>article.querySelector(selector);
    article.dataset.id = note.id;
    paper?.mark(article,note.id);
    const date = new Date(note.published);
    find('time').dateTime = note.published;
    find('time').textContent = full.format(date);
    find('.nb-byline').textContent = (live?t('Tormie · 发布于 ','Tormie · Published at '):t('记录于 ','Written at '))+clock.format(date);
    const standalone = note.title===note.text;
    const title = find('h3');
    title.hidden = !note.title || standalone;
    if (!title.hidden) title.textContent = note.title;
    const body = find('.nb-body');
    body.textContent = note.text;
    if (live && containsHan(note.text)) body.lang='zh-Hans';
    if (standalone && note.text.length<=84 && !note.images?.length) body.classList.add('nb-line');
    if (live && agent) {
      if (!questions.has(note.id)) {
        const question = directQuestion(note.id,()=>revision,drafts,t,signal);
        question.ontoggle = () => {
          if (question.open && question.isConnected) question.scrollIntoView({block:'nearest'});
        };
        questions.set(note.id,{text:note.text,question});
      }
      find('.nb-discuss').append(questions.get(note.id).question);
    }
    return article;
  }

  function renderCards(group) {
    const list = document.createDocumentFragment();
    for (const [index,note] of group.notes.entries()) {
      const row = document.createElement('li');
      const card = document.createElement('button');
      card.type = 'button';
      card.tabIndex = -1;
      card.dataset.id = note.id;
      paper?.mark(card,note.id);
      card.dataset.index = index;
      const date = new Date(note.published);
      const label = document.createElement('small');
      label.textContent = short.format(date)+'  ·  '+clock.format(date);
      const text = document.createElement('span');
      text.dir = 'auto';
      if (group.live && containsHan(note.text)) text.lang='zh-Hans';
      text.textContent = note.title || Array.from(note.text).slice(0,96).join('');
      card.append(label,text);
      row.append(card);
      list.append(row);
    }
    cards.replaceChildren(list);
    month.selectedIndex = group.number;
    toggle.disabled = false;
    search.hidden = group.live || group.all.length<2;
    empty.hidden = group.notes.length>0;
  }

  function setWatch(enabled) {
    if (enabled===watching) return;
    watching=enabled;
    watch(enabled);
  }

  function activate(row) {
    if (!row || current===row) return;
    const {group,index,note,el} = row;
    if (current?.group!==group) renderCards(group);
    current?.el.removeAttribute('data-current');
    advance = false;
    current = row;
    el.dataset.current = '';
    if (group.live) latestId = note.id;
    setWatch(group.live);
    const previous = cards.querySelector('[aria-current]');
    if (previous) {
      previous.removeAttribute('aria-current');
      previous.tabIndex = -1;
    }
    const card = cards.children[index].firstElementChild;
    card.tabIndex = 0;
    card.setAttribute('aria-current','true');
    if (cards.clientHeight) card.scrollIntoView({block:'nearest'});
    prev.disabled = rows[0]===row;
    next.disabled = index===group.notes.length-1 && (group.filtered || group.number===options.length-1);
    get('.nb-pager').hidden = false;
    get('output').value = (index+1)+' / '+group.notes.length;
    source.href = group.live ? link.href : options[group.number].value+'#'+note.id;
    source.textContent = group.live ? t('在空间打开 ↗','Open in Space ↗') : t('查看原文 ↗','Original entry ↗');
    if (monthly) {
      monthly.hidden=!group.live || !options[1];
      source.hidden=group.live;
    }
    if (note.images?.length && !el.querySelector('.nb-pictures a')) {
      el.querySelector('.nb-pictures').append(...note.images.map(picture));
    }
  }

  // Keep the native scroll surface intact. Append in small batches and use
  // the same measured row offsets for wheel, touch, keyboard and index jumps.
  function appendRows(group, end) {
    const batch = document.createDocumentFragment();
    for (let i=group.loaded; i<Math.min(end,group.notes.length); i++) {
      const note=group.notes[i], el=articleFor(note,group.live);
      if (!i) el.dataset.chapter=options[group.number].textContent;
      rows.push({group,index:i,note,el});
      batch.append(el);
      group.loaded++;
    }
    stream.append(batch);
  }

  function reveal(row, animate=false) {
    if (!row) return;
    const direction=paper && animate && current && row!==current ? rows.indexOf(row)-rows.indexOf(current) : 0;
    if (direction>0) paper.turn(current,direction);
    if (page.clientHeight) {
      const top = row.el.offsetTop;
      const smooth = !paper && animate && !reduced.matches && Math.abs(page.scrollTop-top)<page.clientHeight*2;
      page.scrollTo({top,behavior:smooth?'smooth':'instant'});
      // During an animated turn let the scroll position own the active card.
      if (smooth) return;
    }
    activate(row);
    if (direction<0) paper.turn(row,direction);
    schedule();
  }

  function move(delta, animate=true) {
    if (!current) return;
    const target = rows.indexOf(current)+delta;
    if (target>=rows.length) {
      if (section.loaded<section.notes.length) appendRows(section,section.loaded+10);
      else if (!section.filtered && options[section.number+1]) {
        advance=true;
        // An explicit turn owns the in-flight month. A live refresh would reset
        // the stream on visibility changes, or when the next poll arrives.
        if (!request) fetchMonth(section.number+1);
        else if (paper && current.group.live) setWatch(false);
        // Only an explicit turn should move a long entry to its loading status.
        page.scrollTop=page.scrollHeight;
        return;
      }
    }
    reveal(rows[target],animate);
  }

  function track() {
    frame = 0;
    if (!rows.length || !page.clientHeight || signal.aborted) return;
    const top = page.scrollTop+Math.min(92,page.clientHeight*.23);
    let lo=0, hi=rows.length;
    while (lo+1<hi) {
      const middle=(lo+hi)>>1;
      if (rows[middle].el.offsetTop<=top) lo=middle;
      else hi=middle;
    }
    activate(rows[lo]);
    if (advance && page.scrollHeight-page.scrollTop>page.clientHeight+72) {
      advance=false;
      if (paper && current?.group.live) setWatch(true);
    }
    if (request || failed || page.scrollHeight-page.scrollTop>page.clientHeight*2.4) return;
    if (section.loaded<section.notes.length) {
      appendRows(section,section.loaded+10);
      schedule();
    } else if (!section.filtered && options[section.number+1]) {
      fetchMonth(section.number+1);
    }
  }
  function schedule() {
    if (!frame && !signal.aborted) frame=requestAnimationFrame(track);
  }

  function reset() {
    request?.abort();
    request=null;
    advance=failed=false;
    current=section=null;
    rows=[];
    page.scrollTop=0;
    stream.replaceChildren();
    cards.replaceChildren();
    get('.nb-pager').hidden = tail.hidden = empty.hidden = true;
  }

  function status(message,error=false) {
    state.hidden = false;
    retry.hidden = !error;
    state.querySelector('[role=status]').textContent = message;
  }

  function addGroup(number, all, notes=all) {
    section = {number,all,notes,live:!options[number].value,filtered:notes!==all,loaded:0};
    state.hidden = tail.hidden = true;
    const offset=rows.length;
    appendRows(section,10);
    if (!offset || advance) reveal(rows[offset],Boolean(paper && advance));
    advance=false;
    schedule();
  }

  async function fetchMonth(number, manual=false) {
    if (request || !options[number]?.value) return;
    if (paper && advance && current?.group.live) setWatch(false);
    const url=options[number].value;
    const controller=request=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),25000);
    failed=false;
    if (rows.length) {
      tail.hidden=false;
      retryMonth.hidden=tail.querySelector('a').hidden=true;
      tail.querySelector('span').textContent=t('正在翻到上个月…','Loading earlier entries…');
    } else status(opening);
    try {
      const response=await fetch(url,{mode:'same-origin',redirect:'error',signal:controller.signal});
      if (!response.ok) throw Error();
      const html=await response.text();
      if (request!==controller || signal.aborted) return;
      const notes=readMonth(html);
      if (!notes.length) throw Error();
      addGroup(number,notes);
      if (manual && toggle.offsetWidth && notes.length>1) showIndex(true);
    } catch {
      if (request!==controller || signal.aborted) return;
      failed=true;
      if (!rows.length) status(failure,true);
      else {
        tail.querySelector('span').textContent=t('暂时读不到上个月。','Earlier entries are unavailable.');
        retryMonth.hidden=tail.querySelector('a').hidden=false;
        tail.querySelector('a').href=url;
        if (advance) {
          page.scrollTop=page.scrollHeight;
          if (paper && current?.group.live) setWatch(true);
        }
      }
    } finally {
      clearTimeout(timeout);
      if (request===controller) request=null;
    }
  }

  function load(number, manual=false) {
    setWatch(false);
    beforeSearch=indexTop=undefined;
    reset();
    revision=undefined;
    query.value='';
    search.hidden=toggle.disabled=true;
    showIndex(false);
    month.selectedIndex=number;
    if (monthly) {
      monthly.hidden=Boolean(month.value) || !options[1];
      source.hidden=!month.value;
    }
    source.href=month.value || link.href;
    source.textContent=month.value ? t('整月原文 ↗','Full month ↗') : t('在空间打开 ↗','Open in Space ↗');
    if (month.value) fetchMonth(number,manual);
    else {
      status(opening);
      setWatch(true);
    }
  }

  const watch = watchJournal(book,signal,feed=>{
    if (!feed) {
      reset();
      search.hidden=true;
      revision=undefined;
      toggle.disabled=true;
      showIndex(false);
      status(failure,true);
      return;
    }
    if (revision===feed.revision && agent===feed.tormie) return;
    // Keep only conversations whose exact public source still exists.
    for (const [id,saved] of questions) {
      if (!feed.tormie || feed.notes.find(n=>n.id===id)?.text!==saved.text) {
        questions.delete(id);
        drafts.delete(id);
      }
    }
    if (!feed.notes.length) {
      if (options[1]) return load(1);
      reset();
      status(t('还没有公开手记。','No public notes yet.'));
      return;
    }
    const focus=stream.contains(document.activeElement)?document.activeElement:null;
    const focusedCard=cards.contains(document.activeElement);
    const offset=current ? page.scrollTop-current.el.offsetTop : 0;
    const index=feed.notes.findIndex(n=>n.id===latestId);
    reset();
    revision=feed.revision;
    agent=feed.tormie;
    addGroup(0,feed.notes);
    if (index>=0) {
      appendRows(section,index+1);
      reveal(rows[index]);
      page.scrollTop+=offset;
    }
    if (focus?.isConnected) focus.focus({preventScroll:true});
    if (focusedCard) cards.querySelector('[aria-current]')?.focus({preventScroll:true});
  });

  function filter() {
    if (!section) return;
    const {number,all}=current?.group || section;
    const term=query.value.trim().toLowerCase();
    // Keep the unfiltered stream, including previously read months, intact.
    // On phones the index hides the page, so use the position saved on open.
    if (!term) {
      if (!beforeSearch) return;
      reset();
      ({rows,section}=beforeSearch);
      state.hidden=true;
      if (paper) for (const row of rows) paper.mark(row.el,row.note.id);
      stream.replaceChildren(...rows.map(row=>row.el));
      activate(beforeSearch.current);
      if (page.clientHeight) page.scrollTop=beforeSearch.top;
      else indexTop=beforeSearch.top;
      beforeSearch=undefined;
      schedule();
      return;
    }
    beforeSearch ??= {rows,section,current,top:indexTop??page.scrollTop};
    indexTop=undefined;
    const entries=all.filter(note=>[note.title,note.text,note.published.slice(0,10),...note.images.map(img=>img.alt)]
      .some(text=>text?.toLowerCase().includes(term)));
    reset();
    addGroup(number,all,entries);
    if (!entries.length) {
      empty.hidden=false;
      status(empty.textContent);
      source.href=options[number].value;
      source.textContent=t('整月原文 ↗','Full month ↗');
    }
  }

  function pick(index) {
    const group=current?.group;
    if (!group?.notes[index]) return;
    if (index>=group.loaded) appendRows(group,index+4);
    reveal(rows.find(row=>row.group===group && row.index===index),Boolean(paper));
  }
  listen(page,'scroll',schedule);
  listen(window,'resize',schedule);
  listen(query,'input',filter);
  listen(month,'change',()=>load(month.selectedIndex,true));
  if (monthly) listen(monthly,'click',()=>{
    const first=rows.find(row=>!row.group.live);
    if (first) reveal(first,true);
    else if (section?.live && options[1]) {
      // Use the same continuation as Next, including any in-flight prefetch.
      // Keep the live entries (and their Tormie forms) above the month.
      appendRows(section,section.notes.length);
      reveal(rows.at(-1));
      move(1);
    } else if (options[1]) load(1);
    page.focus({preventScroll:true});
  });
  listen(retry,'click',()=>load(month.selectedIndex));
  listen(retryMonth,'click',()=>fetchMonth(section.number+1));
  listen(toggle,'click',()=>showIndex(!book.hasAttribute('data-index')));
  listen(cards,'click',event=>{
    const button=event.target.closest('button');
    if (!button) return;
    showIndex(false);
    pick(Number(button.dataset.index));
    if (toggle.offsetWidth) page.focus({preventScroll:true});
  });
  listen(prev,'click',()=>move(-1));
  listen(next,'click',()=>move(1));
  listen(book,'keydown',event=>{
    if (!current || event.target.matches('textarea,select,input') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const inIndex=cards.contains(event.target);
    if (event.key==='ArrowLeft' || event.key==='ArrowRight') move(event.key==='ArrowRight'?1:-1,!inIndex);
    else if (inIndex) {
      const moves={ArrowDown:current.index+1,ArrowUp:current.index-1,Home:0,End:current.group.notes.length-1};
      if (!Object.hasOwn(moves,event.key)) return;
      pick(moves[event.key]);
    } else return;
    event.preventDefault();
    if (inIndex) cards.querySelector('[aria-current]')?.focus();
  });
  let start;
  listen(page,'touchstart',event=>{
    start=!event.target.closest('.nb-discuss,a,button') && event.touches.length===1 && event.touches[0];
  });
  listen(page,'touchcancel',()=>{start=null;});
  listen(page,'touchend',event=>{
    if (!start || event.touches.length || !window.getSelection()?.isCollapsed) return;
    const end=event.changedTouches[0], dx=end.clientX-start.clientX;
    if (Math.abs(dx)>60 && Math.abs(dx)>2*Math.abs(end.clientY-start.clientY)) move(dx<0?1:-1);
    start=null;
  });
  function close() {
    lifetime.abort();
    cancelAnimationFrame(frame);
    book.close();
    reset();
    month.selectedIndex=0;
    if (paper || document.activeElement===document.body) link.focus({preventScroll:true});
  }
  const dismiss=()=>paper ? paper.close(close) : close();
  listen(get('.nb-close'),'click',dismiss);
  listen(book,'click',event=>{if (event.target===book) dismiss();});
  listen(book,'cancel',event=>{event.preventDefault();dismiss();});
  listen(book,'close',()=>{if (!book.open) close();});
  book.showModal();
  load(0);
}
