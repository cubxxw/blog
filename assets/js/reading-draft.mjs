// Loaded only on request. Public pages never have a write path to the site.
const normal = str => str.replace(/\s+/g, ' ').trim();
const node = (tag, cls, text) => {
  const item = document.createElement(tag);
  if (cls) item.className = 'rd-' + cls;
  if (text) item.textContent = text;
  return item;
};
function action(text, cls, run) {
  const button = node('button', cls, text);
  button.type = 'button';
  button.addEventListener('click', run);
  return button;
}

function capture(range, content, config) {
  const parent = range.commonAncestorContainer;
  const block = (parent.nodeType === 1 ? parent : parent.parentElement).closest('p');
  const quote = normal(range.toString());
  if (!quote || !block || !content.contains(block) ||
      block.closest('figure,table,li,blockquote,details,[data-ib-root],[data-asel-ignore]') ||
      !normal(block.textContent).includes(quote)) return null;
  // A distinct selection travels with its words even when paragraphs move.
  // Do not guess a target by taking the first occurrence.
  let matches = 0;
  for (const p of content.querySelectorAll('p')) {
    matches += normal(p.textContent).split(quote).length - 1;
    if (matches > 1) return null;
  }
  const { path, date, photos } = config.reading;
  return { path, date, quote, title: config.title, photos };
}

function record(draft, lang) {
  const pick = ({ path, quote }) => ({ path, quote });
  const last = draft.items.at(-1);
  return {
    lang,
    ...(draft.items.length === 2 && { from: pick(draft.items[0]) }),
    to: pick(last),
    ...(draft.lead.trim() && { lead: draft.lead.trim() }),
    ...last.photos.find(p => p.image === draft.image)
  };
}

export function open({config, key, range, content, notify, onChange, onAccept}) {
  if (document.querySelector('dialog.reading-draft')) return;
  const lang = config.language;
  const t = (zh, en) => lang === 'zh' ? zh : en;
  const selection = range && capture(range, content, config);
  if (range && !selection) {
    notify(t('请在同一正文段落里选一段不重复的文字。', 'Select a unique phrase within one paragraph.'));
    return;
  }
  let saved, temporary = false;
  try { saved = localStorage.getItem(key); } catch { temporary = true; }
  let draft = saved && JSON.parse(saved);
  if (!draft) draft = { items: [], lead: '', image: '' };
  if (!draft.items.length && !selection) { onChange(); return; }

  const box = node('dialog');
  box.className = 'reading-draft';
  box.setAttribute('aria-labelledby', 'rd-heading');
  const header = node('div', 'head');
  const heading = node('h2', '', t('选摘草稿', 'Excerpt draft'));
  heading.id = 'rd-heading';
  const close = action('×', 'close', () => box.close());
  close.setAttribute('aria-label', t('关闭', 'Close'));
  header.append(heading, close);
  const state = node('p', 'state');
  state.setAttribute('role', 'status');
  const body = node('div', 'body');
  const footer = node('div', 'foot');
  box.append(header, state, body, footer);

  function status() {
    state.textContent = temporary
      ? t('本地存储不可用或已变化。请在关闭前下载。', 'Storage unavailable or changed. Download before closing.')
      : t('仅存于当前浏览器，未发布。', 'Saved in this browser only. Nothing is published.');
  }
  function save() {
    if (!temporary) {
      try {
        if (saved !== localStorage.getItem(key)) temporary = true;
        else {
          saved = draft.items.length ? JSON.stringify(draft) : null;
          if (saved) localStorage.setItem(key, saved);
          else localStorage.removeItem(key);
          onChange();
        }
      } catch { temporary = true; }
    }
    status();
  }

  function download() {
    const data = JSON.stringify(record(draft, lang), null, 2) + '\n';
    const link = node('a');
    const url = URL.createObjectURL(new Blob([data], {type:'application/json'}));
    link.href = url;
    link.download = draft.name + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function change(items) {
    const last = draft.items.at(-1);
    draft.items = items.sort((a,b) => Date.parse(a.date) - Date.parse(b.date));
    if (last?.path !== draft.items.at(-1)?.path) draft.image = '';
    draft.name = lang + '-' + (crypto.randomUUID?.() || Date.now().toString(36));
    save();
    if (!draft.items.length) { box.close(); return; }
    render();
  }

  function render() {
    body.replaceChildren();
    footer.replaceChildren();
    const paired = draft.items.length === 2;
    draft.items.forEach((item, i) => {
      const card = node('section', 'item');
      const line = node('div', 'line');
      const label = item.date.slice(0,10) + ' · ' + item.title;
      const remove = action(t('移除','Remove'), 'remove', () => {
        if (confirm(t('从草稿移除这段摘录？', 'Remove this excerpt from your draft?'))) {
          change(draft.items.filter(x => x !== item));
          if (box.open) close.focus();
        }
      });
      remove.setAttribute('aria-label', t('移除摘录','Remove excerpt') + ' · ' + item.title);
      line.append(node('span','meta',label), remove);
      card.append(line, node('p', i === 0 && paired ? 'early' : 'quote', item.quote));
      body.append(card);
    });
    const intro = node('label', 'field', t('写一段引子（可选）', 'Introduction (optional)'));
    const lead = node('textarea');
    lead.rows = 3;
    lead.value = draft.lead;
    lead.placeholder = t('当时发生了什么？', 'What happened at the time?');
    lead.oninput = () => { draft.lead = lead.value; save(); };
    intro.append(lead);
    body.append(intro);
    const photos = draft.items.at(-1).photos;
    if (photos.length) {
      const label = node('label', 'field', t('原文配图', 'Photo from the article'));
      const select = node('select');
      select.add(new Option(t('纯文字', 'Text only'), ''));
      for (const p of photos) select.add(new Option(p.alt, p.image));
      select.value = draft.image;
      select.onchange = () => { draft.image = select.value; save(); preview(); };
      label.append(select);
      body.append(label);
    }
    const surface = node('div', 'paper');
    surface.hidden = true;
    surface.id = 'rd-paper';
    const toggle = action(t('预览首页', 'Preview'), 'toggle', () => {
      surface.hidden = !surface.hidden;
      for (const el of body.children) {
        if (el !== surface) el.hidden = !surface.hidden;
      }
      toggle.setAttribute('aria-expanded', String(!surface.hidden));
      toggle.textContent = surface.hidden ? t('预览首页', 'Preview') : t('返回编辑', 'Edit');
      heading.textContent = surface.hidden ? t('选摘草稿', 'Excerpt draft') : t('首页选摘预览', 'Homepage preview');
      body.scrollTop = 0;
      preview();
    });
    toggle.setAttribute('aria-controls', surface.id);
    toggle.setAttribute('aria-expanded', 'false');
    function preview() {
      if (surface.hidden) return;
      const data = record(draft, lang);
      surface.replaceChildren();
      if (data.image) {
        const img = node('img');
        img.src = data.image;
        img.alt = data.alt;
        surface.append(img);
      }
      if (paired) surface.append(node('div','meta',draft.items[0].date.slice(0,7)));
      if (data.lead) surface.append(node('p','early',data.lead));
      const label = paired ? t('重读旧文','Reading it again') : t('文章选摘','From the archive');
      const title = draft.items.at(-1).title;
      surface.append(node('div','meta',draft.items.at(-1).date.slice(0,7) + '　' + label),
        node('p','quote',data.to.quote), node('div','meta',t('接着读《' + title + '》', 'Read on in ' + title) + ' →'));
    }
    body.append(surface);
    const tip = paired
      ? t('较早的文章旁会引出新段落，新文章也能回看原话。', 'The early article will show the later quote, with a link back in the newer article.')
      : t('这一段可以单独使用。也可以去另一篇文章划线，再选「摘到草稿」。', 'Use this excerpt alone or save a selection from another article to pair them.');
    body.append(node('p','tip',tip));
    const browse = node('a','browse',t('找另一篇文章','Find another article'));
    browse.href = config.reading.articles;
    if (!paired && !temporary) body.append(browse);
    footer.append(toggle, action(t('下载草稿','Download draft'), 'primary', download));
  }

  function propose() {
    const same = draft.items.find(x => x.path === selection.path);
    if (same?.quote === selection.quote) return;
    if (!same && draft.items.length < 2 && !draft.items.some(x => Date.parse(x.date) === Date.parse(selection.date))) {
      change([...draft.items, selection]);
      return;
    }
    const prompt = node('div', 'replace');
    prompt.append(node('p','tip',t('保留原草稿，或用新选段替换下面的一段。', 'Keep your draft or replace one excerpt with the selection.')),
      node('p','early',selection.quote));
    for (const item of same ? [same] : draft.items) {
      const rest = draft.items.filter(x => x !== item);
      if (rest.some(x => Date.parse(x.date) === Date.parse(selection.date))) continue;
      prompt.append(action(t('替换 · ', 'Replace · ') + item.title, 'swap', () => {
        change([...rest, selection]); close.focus();
      }));
    }
    prompt.append(action(t('保留原草稿', 'Keep draft'), 'keep', () => {prompt.remove(); close.focus();}));
    body.prepend(prompt);
  }

  if (draft.items.length) render();
  if (selection) { propose(); onAccept(); }
  status();
  document.body.append(box);
  box.addEventListener('close', () => box.remove(), {once:true});
  box.showModal();
}
