import { labelJacket, catalogue, featured, shelfUrl, embedCode, projectFrom, resolveShelf } from './shelf-data.js';

const zh = document.documentElement.lang === 'zh';
const t = (cn, en) => zh ? cn : en;
const $ = s => document.querySelector(s);
const main = $('#shelf');
const originals = $('#volumes');
const dialog = $('dialog');
const share = $('[data-share]');
const create = $('[data-create]');
const own = JSON.parse($('#author-books').textContent);
const pageTitle = document.title;
let controller, current, draft;
function node(tag, cls = '', text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function button(text, action, cls) {
  const el = node('button', cls, text);
  el.type = 'button';
  el.addEventListener('click',action);
  return el;
}
function link(text, href, cls) {
  const el = node('a',cls,text);
  el.href = href;
  return el;
}
function status() {
  const el = node('p', 'status');
  el.setAttribute('role','status');
  return el;
}

function displayTitle(book) {
  return zh ? book.title : book.originalTitle;
}
function cover(book) {
  const binding = node('span','binding');
  const img = node('img');
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => img.remove();
  img.src = book.cover;
  binding.append(img);
  labelJacket(binding,book,zh);
  return binding;
}

function displayBooks(books) {
  const group = node('div','classics');
  if (books.length <= 4) group.classList.add('collection');
  for (const book of books) {
    const item = link('',book.url,'volume');
    item.target = '_blank';
    item.rel = 'noopener noreferrer';
    item.append(cover(book),node('strong','',displayTitle(book)),node('small','',book.author.split(' · ')[0]));
    group.append(item);
  }
  main.append(group);
}
function title(text, subtitle) {
  const lead = node('div','lead');
  lead.append(node('h1','',text));
  if (subtitle) lead.append(node('p','',subtitle));
  main.append(lead);
}

function shareSheet() {
  const project = current.mode === 'project' ? current : null;
  const href = shelfUrl(zh, current.mode, project);
  const code = embedCode(zh, current.mode, project);
  const sheet = $('#sheet');
  const head = node('div','section-head');
  const heading = node('h2','',t('分享书架','Share bookshelf'));
  heading.id = 'dialog-title';
  const close = button('×',() => dialog.close(),'close');
  close.setAttribute('aria-label',t('关闭','Close'));
  head.append(heading,close);
  const preview = node('leafhour-shelf');
  preview.setAttribute('src', href);
  preview.append(link(current.title + ' ↗',href));
  const message = status();
  const actions = node('div','actions');
  const field = node('textarea');
  field.readOnly = field.hidden = true;
  async function copy(text, name) {
    field.value = text;
    field.setAttribute('aria-label',name);
    field.hidden = text !== code;
    try {
      await navigator.clipboard.writeText(text);
      message.textContent = t('已复制','Copied');
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
      message.textContent = t('请手动复制选中的内容','Copy the selected text.');
    }
  }
  const copyButton = (text,name,cls) => button(name,() => copy(text,name),cls);
  actions.append(copyButton(href,t('复制链接','Copy link'),'ink'),copyButton(code,t('复制嵌入代码','Copy embed code'),'soft'));
  if (navigator.share) actions.append(button(t('更多分享','More options'),async () => {
    try { await navigator.share({title:current.title, url:href}); }
    catch (error) { if (error.name !== 'AbortError') message.textContent = t('请改用复制链接','Use Copy link instead.'); }
  }));
  sheet.replaceChildren(head,preview);
  if (project) sheet.append(node('p','caption',project.id ?
    t('跟随 Leafhour 更新，撤销后链接和嵌入同时失效。','Synced with Leafhour. Revoking disables both links and embeds.') :
    t('这是固定书单。拥有链接的人都能查看、转发，已发出的版本无法撤回。','This is a fixed list. Anyone with the link can view and forward it. It cannot be revoked.')));
  sheet.append(actions,field,message);
  dialog.showModal();
  import(document.body.dataset.widget).catch(() => {
    message.textContent = t('暂时无法显示嵌入预览','Preview unavailable.');
  });
}

function editor() {
  draft ??= {title:'',byline:'',ids:[]};
  title(t('创建书架','Create a bookshelf'),t('从 Leafhour 公版书中挑选，按选中顺序展示。','Choose public editions from Leafhour in the order you want them displayed.'));
  const form = node('form','editor');
  const fields = node('div','fields');
  function field(name,prop,max) {
    const wrapper = node('label','',name);
    const input = node('input');
    input.name = prop;
    input.autocomplete = 'off';
    input.required = prop === 'title';
    input.value = draft[prop];
    const validate = () => {
      draft[prop] = input.value;
      const error = [...input.value].length > max ? t('最多 ' + max + ' 个字','Maximum ' + max + ' characters') :
        input.required && !input.value.trim() ? t('请填写书架名','Enter a title') : '';
      input.setCustomValidity(error);
    };
    input.addEventListener('input',validate);
    validate();
    wrapper.append(input);
    fields.append(wrapper);
  }
  field(t('书架名','Title'),'title',64);
  field(t('署名（选填）','Byline (optional)'),'byline',40);
  const toolbar = node('div','picker-tools');
  const search = node('input');
  search.type = 'search';
  search.placeholder = t('搜书名或作者','Search titles or authors');
  search.setAttribute('aria-label',search.placeholder);
  const count = node('output');
  const done = node('button','ink',t('预览书架','Preview'));
  done.type = 'submit';
  toolbar.append(search,count,done);
  const picked = node('div','picked');
  const message = status();
  const grid = node('div','picker');
  const items = new Map();
  const ids = draft.ids;
  function update() {
    count.value = ids.length + ' / 24';
    message.textContent = '';
    picked.replaceChildren();
    for (const [id,item] of items) {
      const n = ids.indexOf(id);
      item.setAttribute('aria-pressed',String(n >= 0));
      item.lastChild.textContent = n >= 0 ? n + 1 : '+';
    }
    ids.forEach((id,index) => {
      const book = catalogue.find(b=>b.id === id);
      const chip = button((index+1) + ' · ' + displayTitle(book) + ' ×',() => {
        ids.splice(index,1);
        update();
        (picked.children[index] || picked.lastElementChild || search).focus();
      },'soft');
      chip.setAttribute('aria-label',t('移除','Remove ') + displayTitle(book));
      picked.append(chip);
    });
  }
  for (const book of catalogue) {
    const item = button('',() => {
      const i = ids.indexOf(book.id);
      if (i >= 0) ids.splice(i,1);
      else if (ids.length < 24) ids.push(book.id);
      else { message.textContent = t('每个书架最多选 24 本','Choose up to 24 books.'); return; }
      update();
    });
    const info = node('span','info');
    info.append(node('strong','',displayTitle(book)),node('small','',book.author.split(' · ')[0]));
    const mark = node('span','check');
    mark.setAttribute('aria-hidden','true');
    item.append(cover(book),info,mark);
    items.set(book.id,item);
    grid.append(item);
  }
  const empty = node('p','caption',t('没有找到，试试其他书名或作者。','No results. Try another title or author.'));
  empty.hidden = true;
  search.addEventListener('keydown',event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    grid.querySelector('button:not([hidden])')?.focus();
  });
  search.addEventListener('input',() => {
    const query = search.value.trim().toLowerCase();
    let matches = 0;
    for (const b of catalogue) {
      const match = [b.title,b.originalTitle,b.author].some(v=>v.toLowerCase().includes(query));
      items.get(b.id).hidden = !match;
      if (match) matches++;
    }
    empty.hidden = Boolean(matches);
  });
  update();
  form.append(fields,node('p','caption',t('仅生成固定链接，内容可转发，无法撤回。请勿填写私人信息。','Links are fixed, shareable and cannot be revoked. Leave out private details.')),picked,toolbar,message,empty,grid);
  form.onsubmit = e => {
    e.preventDefault();
    if (!ids.length) { message.textContent = t('请至少选择一本书','Choose at least one book.'); return; }
    try { location.assign(shelfUrl(zh,'project',projectFrom(draft))); }
    catch { message.textContent = t('请检查书架名和署名','Check the title and byline.'); }
  };
  main.append(form);
}

async function route(event) {
  controller?.abort();
  controller = new AbortController();
  const {signal} = controller;
  if (dialog.open) dialog.close();
  document.title = pageTitle;
  const {search,hash} = location;
  const clean = shelfUrl(zh);
  const lang = $('[data-lang]');
  lang.search = search;
  lang.hash = hash;
  const url = location.href;
  const editing = !search && hash === '#create';
  create.href = editing ? clean : shelfUrl(zh,'create');
  create.textContent = editing ? t('返回书架','Back') : t('＋ 创建书架','＋ Create');
  create.onclick = null;
  originals.hidden = !!(search || hash);
  main.replaceChildren();
  share.hidden = true;
  $('#loading').hidden = editing || !originals.hidden;
  document.documentElement.classList.remove('loading');
  if (event) {
    window.scrollTo(0,0);
    $('#main-content').focus({preventScroll:true});
  }
  if (editing) { editor(); return; }
  try {
    const result = await resolveShelf(url, {signal,own});
    if (signal.aborted) return;
    current = result;
    document.title = current.title + ' · Leafhour';
    if (current.mode === 'own') {
      const section = node('div','section-head');
      const heading = node('h2','',t('Leafhour 公版选读','Leafhour classics'));
      heading.append(node('small','',featured.length));
      section.append(heading,link(t('单独打开','Open separately')+' ↗','#leafhour'));
      main.append(section);
      displayBooks(featured);
    } else {
      const by = current.mode === 'project' ? current.byline : '';
      title(current.title,[by, current.books.length + t(' 本',current.books.length === 1 ? ' book' : ' books')].filter(Boolean).join('  ·  '));
      displayBooks(current.books);
      if (current.mode === 'project' && !current.id) {
        create.textContent = t('编辑副本','Remix');
        create.onclick = () => { draft = {title:current.title,byline:current.byline,ids:[...current.ids]}; };
      }
    }
    share.hidden = false;
  } catch (error) {
    if (signal.aborted) return;
    title(t('无法打开书架','Bookshelf unavailable'), error.message === 'Revoked' ?
      t('链接不存在，或主人已撤销分享。','The link is missing or has been revoked.') :
      t('请确认链接完整，或稍后重试。','Check the full link or try again later.'));
    if (search) main.append(button(t('重试','Retry'),route,'ink'));
    main.append(link(t('回到书架','Back to bookshelf'),clean,'soft'));
  } finally { if (!signal.aborted) $('#loading').hidden = true; }
}

share.addEventListener('click',shareSheet);
dialog.addEventListener('click',event => { if (event.target === dialog) dialog.close(); });
window.addEventListener('hashchange',route);
route();
