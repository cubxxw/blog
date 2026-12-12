import { labelJacket, resolveShelf } from './shelf-data.js';

// The embedding site's origin is never a source of catalogue or account data.
const origin = new URL(document.currentScript?.src || globalThis.location?.href || 'https://cubxxw.com').origin;
let catalogues;
const blog = 'https://cubxxw.com';
const leaf = 'https://leafhour.com';
const volumes = new Set(['vietnam', 'angkor', 'tibet', 'wudai'].map(id => 'https://' + id + '.cubxxw.com'));

function allowed(value, kind) {
  if (typeof value !== 'string') return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  const local = url.origin === blog || url.origin === origin;
  if (kind === 'shelf') return local && /^\/(?:zh\/)?shelf\/$/.test(url.pathname) ? url : null;
  if (kind === 'cover') {
    const path = url.origin === leaf ? '/book-covers/' : local ? '/images/about/journey/' : null;
    return path && url.pathname.startsWith(path) ? url : null;
  }
  if (volumes.has(url.origin) && url.pathname === '/') return url;
  return url.origin === leaf && url.pathname === '/read' && url.searchParams.has('book') ? url : null;
}

const styles = `
:host { display:block; min-width:0; max-width:100% }
:host([hidden]), [hidden] { display:none!important }
*,:before,:after { box-sizing:border-box }
section {
  all:initial; display:block; direction:ltr; container-type:inline-size; color-scheme:light dark;
  --ink:#302a23; --sub:#706357; --paper:#fcfaf5; --edge:#e7dfd2; --accent:#315e4e;
  --wood:#b68b5f; --lip:#ead2ae; --serif:"Iowan Old Style",Georgia,"Songti SC","Noto Serif CJK SC",serif;
  border:1px solid var(--edge); border-radius:12px; overflow:hidden; text-align:left;
  background:var(--paper); color:var(--ink); font:14px/1.55 system-ui,-apple-system,"PingFang SC",sans-serif;
}
@media (prefers-color-scheme:dark) {
  section { --ink:#f4ede2; --sub:#c4b8a8; --paper:#24231f; --edge:#454037; --accent:#abd1bc; --wood:#79573c; --lip:#b5936e }
}
header,footer { display:flex; align-items:center; justify-content:space-between; gap:6px 14px; padding-inline:clamp(16px,4cqi,28px) }
header { padding-top:13px; flex-wrap:wrap }
h2 { flex:1 1 9em; margin:0; font:600 clamp(20px,3.6cqi,25px)/1.35 var(--serif); overflow-wrap:anywhere; text-wrap:balance }
a { color:inherit; text-decoration:none }
header a { display:inline-flex; min-height:44px; align-items:center; color:var(--accent); text-decoration:underline; text-decoration-color:currentColor; text-underline-offset:4px }
a:focus-visible,button:focus-visible { outline:2px solid var(--accent); outline-offset:3px; border-radius:3px }
.viewport { overflow:auto hidden; overscroll-behavior-x:contain; scroll-snap-type:x proximity; scroll-padding-inline:clamp(16px,4cqi,28px); scrollbar-width:thin; scrollbar-color:var(--edge) transparent }
ul {
  --w:clamp(102px,17cqi,142px); --height:calc(var(--w) * 1.5);
  display:flex; position:relative; isolation:isolate; justify-content:space-around; gap:clamp(20px,3.7cqi,35px);
  list-style:none; width:max-content; min-width:100%; margin:0; padding:16px clamp(16px,4cqi,28px) 8px;
}
ul:before {
  content:""; position:absolute; z-index:-1; top:calc(14px + var(--height)); inset-inline:0; height:7px;
  background:linear-gradient(var(--lip) 0 3px,var(--wood) 3px); box-shadow:0 4px 7px #351e0d25,inset 0 -1px #4026143d;
}
li { width:var(--w); scroll-snap-align:start }
li a { display:block }
.cover {
  display:block; position:relative; container-type:inline-size; width:100%; height:var(--height); border-radius:2px 4px 4px 2px; overflow:hidden;
  background:#485f50; box-shadow:1px 2px 3px #281a0c4a,4px 5px 10px #281a0c23; transition:transform .18s ease-out,box-shadow .18s;
}
li:nth-child(3n+2) .cover { background:#74533f }
li:nth-child(3n) .cover { background:#405667 }
.cover:after { content:""; position:absolute; inset:0; background:linear-gradient(90deg,#0004,#fff3 2%,#0003 5%,#fff2 6%,transparent 9%,transparent 98%,#0002); box-shadow:inset 0 0 0 1px #25181021 }
img { display:block; width:100%; height:100%; object-fit:cover }
.leaf-title { position:absolute; inset:9% 7% auto 12%; font:500 10.6cqi/1.15 var(--serif); text-wrap:balance; overflow-wrap:anywhere; max-height:35%; overflow:hidden }
.leaf-title.long { font-size:7.6cqi }
.jacket {
  position:absolute; inset:0; display:flex; align-items:flex-end; padding:12% 8% 14% 13%; overflow-wrap:anywhere;
  color:#fffaf0; background:linear-gradient(transparent 12%,#12170f50 44%,#100f0bdd); text-shadow:0 1px 3px #0008;
  font:600 clamp(15px,2.4cqi,19px)/1.3 var(--serif); text-wrap:balance;
}
.jacket:lang(zh) { font-size:clamp(18px,3cqi,25px); letter-spacing:.06em }
strong,small { display:-webkit-box; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere }
strong { margin-top:18px; font-weight:600; -webkit-line-clamp:2 }
small { margin-top:3px; color:var(--sub); font-size:13px; -webkit-line-clamp:1 }
footer { min-height:54px; padding-block:5px; color:var(--sub); font-size:13px; overflow-wrap:anywhere }
.controls { display:flex; flex-shrink:0 }
button { width:44px; height:44px; display:grid; place-items:center; border:none; color:var(--ink); background:transparent; cursor:pointer; border-radius:50% }
button:before { content:""; width:10px; height:10px; border:solid currentColor; border-width:0 1.6px 1.6px 0; transform:rotate(135deg) }
button+button:before { transform:rotate(-45deg) }
button[aria-disabled=true] { opacity:.3; cursor:default }
@media (hover:hover) {
  li a:hover .cover { transform:translateY(-5px); box-shadow:2px 6px 7px #281a0c35,5px 10px 15px #281a0c23 }
  li a:hover strong { color:var(--accent) }
  button[aria-disabled=false]:hover { background:var(--edge) }
}
li a:active .cover { transform:translateY(-1px) scale(.985) }
@media (prefers-reduced-motion:reduce) {
  .cover { transition:none; transform:none!important }
}
@media (forced-colors:active) { .cover { outline:1px solid CanvasText } }
`;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(url, label) {
  const anchor = node('a', label);
  anchor.href = url.href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function volume(book, source, {zh, mode}) {
  const title = (!zh && book.originalTitle) || book.title;
  const item = node('li');
  const anchor = link(allowed(book.url, 'book') || source);
  anchor.title = [title, book.author].filter(Boolean).join(' · ');
  const cover = node('span', '', 'cover');
  const jacket = node('span', title, 'jacket');
  const image = allowed(book.cover, 'cover');
  const own = mode === 'own' && book.original;
  if (image) {
    const img = node('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    if (!own) img.addEventListener('load', () => jacket.remove(), {once:true});
    img.addEventListener('error', () => img.remove(), {once:true});
    img.src = image.href;
    cover.append(img);
  }
  cover.append(jacket);
  if (!own) labelJacket(cover,book,zh);
  anchor.append(cover);
  if (!own) {
    jacket.setAttribute('aria-hidden', 'true');
    anchor.append(node('strong', title), node('small', book.author));
  } else {
    anchor.setAttribute('aria-label', anchor.title);
  }
  item.append(anchor);
  return item;
}

function connectScroll(viewport, controls, zh, signal) {
  const links = [...viewport.querySelectorAll('a')];
  viewport.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const index = links.indexOf(event.target);
    if (index < 0) return;
    const next = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:links.length-1}[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    links[next]?.focus();
  });
  function control(step, label) {
    const button = node('button');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      const stride = links[1].offsetLeft - links[0].offsetLeft;
      if (stride <= 0) return;
      const count = Math.max(1, Math.floor(viewport.clientWidth / stride));
      viewport.scrollBy({left:step * stride * count, behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'});
    });
    controls.append(button);
    return button;
  }
  controls.hidden = true;
  if (links.length < 2) return;
  const previous = control(-1, zh ? '查看前面的书' : 'Previous books');
  const next = control(1, zh ? '查看更多书' : 'Next books');
  function sync() {
    const max = viewport.scrollWidth - viewport.clientWidth;
    controls.hidden = max <= 1;
    previous.setAttribute('aria-disabled', String(viewport.scrollLeft <= 1));
    next.setAttribute('aria-disabled', String(viewport.scrollLeft >= max - 1));
  }
  viewport.addEventListener('scroll', sync, {passive:true});
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(sync);
    observer.observe(viewport);
    signal.addEventListener('abort', () => observer.disconnect(), {once:true});
  }
  sync();
}

class LeafhourShelf extends HTMLElement {
  static get observedAttributes() { return ['src']; }
  connectedCallback() { this.refresh(); }
  disconnectedCallback() { this.request?.abort(); }
  attributeChangedCallback(name, before, after) {
    // Upgrading pre-existing HTML also emits an initial attribute change.
    if (before !== after && this.isConnected && this.shadowRoot) this.refresh();
  }
  async refresh() {
    this.request?.abort();
    const shadow = this.shadowRoot || this.attachShadow({mode:'open'});
    const source = allowed(this.getAttribute('src'), 'shelf');
    if (!source) {
      shadow.replaceChildren(node('slot'));
      return;
    }
    const {signal} = this.request = new AbortController();
    // The original light-DOM link also works when the script is blocked entirely.
    const open = link(source, source.pathname.startsWith('/zh/') ? '打开书架' : 'Open bookshelf');
    shadow.replaceChildren(open);
    try {
      const data = await resolveShelf(source.href, {signal, origin, own:catalogues[source.pathname.startsWith('/zh/') ? 'zh' : 'en']});
      if (signal.aborted || !data.books.length) return;
      const {zh, title, byline, books} = data;
      const section = node('section'), header = node('header'), footer = node('footer');
      section.lang = zh ? 'zh-CN' : 'en';
      section.setAttribute('aria-labelledby', 'title');
      const heading = node('h2', title);
      heading.id = 'title';
      header.append(heading, open);
      const viewport = node('div', '', 'viewport'), list = node('ul');
      list.setAttribute('role', 'list');
      for (const book of books) list.append(volume(book, source, data));
      viewport.append(list);
      const controls = node('div', '', 'controls');
      const count = zh ? books.length + ' 本' : books.length + (books.length === 1 ? ' book' : ' books');
      footer.append(node('span', [byline && !title.includes(byline) && byline, count].filter(Boolean).join(' · ')), controls);
      section.append(header, viewport, footer);
      shadow.replaceChildren(node('style', styles), section);
      connectScroll(viewport, controls, zh, signal);
    } catch {
      // Invalid, revoked or unavailable shelves degrade to a normal link.
      if (!signal.aborted) shadow.replaceChildren(open);
    }
  }
}

export function registerShelves(publicBooks) {
  if (customElements.get('leafhour-shelf')) return;
  catalogues = publicBooks;
  customElements.define('leafhour-shelf', LeafhourShelf);
}
