import { books } from './shelf-catalog.js';

const leaf = 'https://leafhour.com';
const blog = 'https://cubxxw.com';
const projectKey = /^[a-zA-Z0-9_-]{22,64}$/;
const localOrigin = () => globalThis.location?.origin || blog;
const invalid = () => { throw new Error('Invalid shelf'); };
export const catalogue = books.map(book => ({
  ...book, cover: leaf + book.cover, url: leaf + '/read?book=' + encodeURIComponent(book.id),
}));
const byId = new Map(catalogue.map(b => [b.id, b]));
export const featured = ['meditations', 'walden', 'book-of-tea', 'zhuangzi-zh', 'tao-te-ching-zh', 'alice']
  .map(id => byId.get('gutenberg-' + id));

export function defaultBooks(originals) {
  return [...originals.map(book => ({...book, original:true})), ...featured];
}

function label(value, limit) {
  if (typeof value !== 'string' || [...value].length > limit ||
      /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(value)) invalid();
  return value.trim();
}

// Both shared links and the hosted API may only refer to public catalogue IDs.
// Never use a book URL, cover, account name or other field from a link.
export function projectFrom({ title, byline = '', ids }) {
  title = label(title, 64);
  byline = label(byline, 40);
  if (!title || !Array.isArray(ids) || ids.length < 1 || ids.length > 24 ||
      new Set(ids).size !== ids.length || !ids.every(id => byId.has(id))) invalid();
  return { title, byline, ids: [...ids], books: ids.map(id => byId.get(id)) };
}

function encodeProject(project) {
  const { title, byline, ids } = projectFrom(project);
  const json = JSON.stringify({v: 1, title, byline, ids});
  return 'v1.' + btoa(String.fromCharCode(...new TextEncoder().encode(json)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodeProject(hash) {
  if (!/^#v1\.[\w-]{1,3072}$/.test(hash)) invalid();
  const bytes = Uint8Array.from(atob(hash.slice(4).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const data = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
  if (data?.v !== 1 || Object.keys(data).some(k => !['v','title','byline','ids'].includes(k))) invalid();
  return projectFrom(data);
}

export function shelfUrl(zh, mode = 'own', project = null) {
  const url = new URL(zh ? '/zh/shelf/' : '/shelf/', localOrigin());
  if (project?.id) {
    if (!projectKey.test(project.id)) invalid();
    url.searchParams.set('id', project.id);
  } else if (project) url.hash = encodeProject(project);
  else if (mode === 'leafhour' || mode === 'create') url.hash = mode;
  return url.href;
}
export function embedCode(zh, mode, project = null) {
  const src = shelfUrl(zh, mode, project);
  return '<leafhour-shelf src="' + src + '"><a href="' + src + '">' +
    (zh ? '打开书架' : 'Open bookshelf') + '</a></leafhour-shelf>\n' +
    '<script defer referrerpolicy="no-referrer" src="' + localOrigin() + '/js/leafhour-shelf.js"></script>';
}

function source(input, origin) {
  const url = new URL(input);
  if (url.username || url.password) invalid();
  if (url.origin === leaf && url.pathname === '/shelf.html') {
    if (!url.searchParams.has('id')) invalid();
  } else if (![blog, origin].includes(url.origin) || !/^\/(zh\/)?shelf\/$/.test(url.pathname)) invalid();
  return url;
}
export async function openProject(input, {signal, origin = localOrigin()} = {}) {
  const url = source(input, origin);
  if (url.hash && !url.search) return decodeProject(url.hash);
  const id = url.searchParams.get('id');
  if (url.hash || url.searchParams.size !== 1 || !id || !projectKey.test(id)) invalid();
  if ((!signal || signal instanceof AbortSignal) && typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function') {
    const timeout = AbortSignal.timeout(12000);
    signal = signal ? AbortSignal.any([signal,timeout]) : timeout;
  }
  const response = await fetch(leaf + '/api/shelf-projects/' + id, {
    credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error', signal,
  });
  if (!response.ok) throw new Error(response.status === 404 ? 'Revoked' : 'Unavailable');
  const {project} = await response.json();
  if (project?.id !== id) invalid();
  return {id, ...projectFrom(project)};
}

export async function resolveShelf(src, {signal, origin = localOrigin(), own} = {}) {
  const url = source(src, origin);
  const zh = url.pathname.startsWith('/zh/');
  if (!url.search && url.hash === '#leafhour') {
    return {zh, mode:'leafhour', title:zh ? 'Leafhour 公版选读' : 'Leafhour classics', byline:'Leafhour', books:featured};
  }
  if (url.hash || url.search) {
    return {zh, mode:'project', ...await openProject(src, {origin, signal})};
  }
  if (!Array.isArray(own) || !own.length) invalid();
  return {zh, mode:'own', title:zh ? '熊鑫伟的书架' : 'Xinwei’s bookshelf', byline:zh ? '熊鑫伟' : 'Xinwei Xiong',
    books:defaultBooks(own.map(b => ({...b, cover:new URL(b.cover, url).href})))};
}

// Leafhour illustrations reserve space for a language-specific title. Use
// only catalogue colours, including for a remotely shared bookshelf.
export function labelJacket(binding, book, zh) {
  const edition = byId.get(book.id);
  if (!edition) return;
  binding.style.backgroundColor = edition.paper;
  const label = binding.ownerDocument.createElement('span');
  label.className = 'leaf-title';
  label.setAttribute('aria-hidden','true');
  label.style.color = edition.ink;
  label.textContent = zh ? edition.title.replace('（中文原典）','') : edition.originalTitle.split(/[,;:]/)[0];
  if ([...label.textContent].length > (zh ? 7 : 18)) label.classList.add('long');
  binding.append(label);
}
