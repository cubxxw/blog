// A public projection only. No account, notebook or assistant context crosses this boundary.
// Both locales share the author's original notes. Only the UI and answers
// follow the site language. Use Chinese glyphs for Chinese text on either site.
export const containsHan = text => /\p{Script=Han}/u.test(text);

export function mountJournal(panel, t, signal) {
  const status = panel.querySelector('[data-journal-status]');
  const list = panel.querySelector('[data-journal-entries]');
  const refresh = panel.querySelector('[data-refresh-journal]');
  const format = new Intl.DateTimeFormat(t('zh-CN','en-GB'), { dateStyle:'medium',timeStyle:'short' });
  const drafts = new Map();
  let revision, agent;
  const find=panel.querySelector('[data-journal-find]');
  function filter(){
    const term=find?.value.trim().toLowerCase();
    let matches=0;
    for (const row of list.children) {
      const time=row.querySelector('time');
      row.hidden=Boolean(term && ![row.querySelector('p').textContent,time.dateTime,time.textContent]
        .some(value=>value.toLowerCase().includes(term)));
      if (!row.hidden) matches++;
    }
    if (revision===undefined) return;
    status.textContent = !list.childElementCount
      ? t('暂时还没有公开手记。','No notes have been shared yet.')
      : !term ? t('有新手记时，这里会自动更新。','New notes appear here automatically.')
      : matches ? t(`找到 ${matches} 条手记`,`Matches · ${matches}`)
      : t('没有匹配的手记，试试别的词。','No matches. Try another word.');
  }
  find?.addEventListener('input',filter,{signal});
  const select = watchJournal(panel,signal,feed=>{
    if (!feed) {
      list.replaceChildren();
      revision = undefined;
      status.textContent = t('暂时无法读取手记，请稍后再试。','Notes are unavailable. Please try again shortly.');
      return;
    }
    if (revision !== feed.revision || agent !== feed.tormie) {
      const old = new Map([...list.children].map(item=>[item.dataset.noteId,item]));
      const next = [];
      for (const note of feed.notes) {
        let item = old.get(note.id);
        if (item && agent===feed.tormie && item.querySelector('time').dateTime===note.published &&
            item.querySelector('p').textContent===note.text) {
          next.push(item);
          continue;
        }
        const wasOpen = item?.querySelector('details')?.open;
        item = document.createElement('li');
        item.dataset.noteId = note.id;
        const date = document.createElement('time');
        date.dateTime = note.published;
        date.textContent = format.format(new Date(note.published));
        const text = document.createElement('p');
        text.textContent = note.text;
        if (containsHan(note.text)) text.lang='zh-Hans';
        item.append(date, text);
        if (feed.tormie === true) {
          const form = directQuestion(note.id, () => revision, drafts, t, signal);
          form.open = wasOpen || drafts.has(note.id);
          item.append(form);
        }
        next.push(item);
      }
      for (const item of old.values()) if (!next.includes(item)) item.remove();
      const focused = list.contains(document.activeElement) ? document.activeElement : null;
      next.forEach((item,i)=>{
        if (list.children[i]!==item) list.insertBefore(item,list.children[i] || null);
      });
      if (focused && document.activeElement!==focused) focused.focus({preventScroll:true});
      for (const id of drafts.keys()) if (!feed.notes.some(note=>note.id===id)) drafts.delete(id);
      revision = feed.revision;
      agent = feed.tormie;
    }
    filter();
  },loading=>{
    refresh.disabled = loading;
    if (loading && !revision) status.textContent = t('正在取回手记…','Loading notes…');
  });
  refresh.addEventListener('click',()=>select(true),{signal});
  return select;
}

// Only the open, visible reader polls. Deactivation also cancels a slow response.
export function watchJournal(panel,signal,receive,busy=()=>{}) {
  let timer, request, selected = false, visible = true;
  // A modal on top of Finder stays in the viewport. Pause the covered feed too.
  const cover = panel.matches('[data-desk-journal]') ? null : panel.closest('[data-bear-workspace]')?.querySelector('[data-desk-journal]');
  const active = () => selected && visible && !cover?.open && !document.hidden && !signal.aborted;
  function pause() {
    clearTimeout(timer);
    request?.abort();
    request = null;
    busy(false);
  }
  async function update() {
    pause();
    if (!active()) return;
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 10000);
    busy(true);
    try {
      const response = await fetch('/.netlify/functions/public-journal', {
        credentials:'omit', cache:'no-store', signal:controller.signal, redirect:'error',
      });
      if (!response.ok) throw Error();
      const feed = await response.json();
      if (request !== controller || !active()) return;
      if (!Number.isSafeInteger(feed.revision) || !Array.isArray(feed.notes)) throw Error();
      receive(feed);
    } catch {
      if (request === controller) receive(null);
    } finally {
      clearTimeout(timeout);
      if (request === controller) {
        request = null;
        busy(false);
        if (active()) timer = setTimeout(update, 30000);
      }
    }
  }
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting !== visible) { visible = entry.isIntersecting; update(); }
  });
  observer?.observe(panel);
  cover?.addEventListener('toggle',update,{signal});
  document.addEventListener('visibilitychange', update, {signal});
  window.addEventListener('pagehide',pause,{signal});
  window.addEventListener('pageshow',update,{signal});
  signal.addEventListener('abort',()=>{pause();observer?.disconnect();},{once:true});
  return enabled => { selected = enabled; update(); };
}

export function directQuestion(id, currentRevision, drafts, t, signal) {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = t('问 Tormie Agent','Ask Tormie Agent');
  const form = document.createElement('form');
  const disclosure = document.createElement('p');
  disclosure.textContent = t('这条手记和问答会保存在作者的 Tormie 账号中，作者可查看。请勿填写私人信息。','This note and conversation will be saved in the author’s Tormie account and visible to the author. Leave out private details.');
  const input = document.createElement('textarea');
  input.maxLength = 500;
  input.required = true;
  input.value = drafts.get(id) || '';
  input.addEventListener('input',()=>drafts.set(id,input.value));
  input.placeholder = t('想深入了解哪一点？','What would you like to explore?');
  input.setAttribute('aria-label', input.placeholder);
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = t('发送给 Tormie ↗','Send to Tormie ↗');
  const result = document.createElement('p');
  result.setAttribute('role','status');
  form.append(disclosure,input,submit,result);
  details.append(summary,form);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const question = input.value.trim();
    const revision = currentRevision();
    if (!question || submit.disabled || signal.aborted) return;
    submit.disabled = input.disabled = true;
    result.textContent = t('Tormie 正在读这条手记…','Tormie is reading this note…');
    try {
      const response = await fetch('/.netlify/functions/ask-journal',{
        method:'POST',credentials:'omit',redirect:'error',signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({question,id,revision,language:t('zh','en')}),
      });
      if (response.status===429) {
        result.textContent=t('今天的提问次数或请求频率已达上限，请稍后再试。','The question limit has been reached. Please try later.');
        return;
      }
      if (!response.ok) throw Error();
      const {answer} = await response.json();
      if (!answer) throw Error();
      result.textContent = 'Tormie · ' + answer;
    } catch {
      result.textContent=t('这次没有收到回复。问题可能已送达，也可以换用 Bear。','No answer arrived. The question may already have been sent. You can also ask Bear.');
    } finally { submit.disabled = input.disabled = false; }
  });
  return details;
}
