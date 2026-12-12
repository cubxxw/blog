import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { shelfUrl } from '../assets/js/space/shelf-data.js';

const {window} = new JSDOM('<main></main>', {url:'https://publisher.example/post/'});
const {document} = window;
const originals = new Map();
for (const name of ['HTMLElement', 'document', 'customElements', 'fetch']) {
  originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  if (name !== 'fetch') globalThis[name] = window[name];
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const create = src => {
  const el = document.createElement('leafhour-shelf');
  el.setAttribute('src', src);
  document.querySelector('main').append(el);
  return el;
};
const base = 'https://cubxxw.com/zh/shelf/';
test.afterEach(() => {
  document.querySelector('main').replaceChildren();
  globalThis.fetch = originals.get('fetch').value;
});
test.after(() => {
  window.close();
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

test('upgrading an existing embed uses only bundled public metadata and keeps the original fallback', async () => {
  globalThis.fetch = async () => assert.fail('static author shelf must not request the blog');
  const zh = [
      {title:'越南', author:'熊鑫伟', url:'https://vietnam.cubxxw.com/', cover:'/images/about/journey/11-danang-480.webp'},
      {title:'<img onerror="attack()">', url:'javascript:attack()', cover:'https://tracker.invalid/a.webp'},
  ];
  const embed = create(base);
  const fallback = document.createElement('a');
  fallback.href = base;
  embed.append(fallback);
  const {registerShelves} = await import('../assets/js/space/shelf-embed.js');
  registerShelves({zh});
  await tick();
  const shadow = embed.shadowRoot;
  assert.equal(embed.firstElementChild, fallback);
  assert.equal(shadow.querySelector('li a').href, 'https://vietnam.cubxxw.com/');
  assert.equal(shadow.querySelector('.jacket').textContent,'越南');
  assert.equal(shadow.querySelectorAll('img').length,7);
  assert.equal(shadow.querySelector('li:nth-child(2) a').href,base);
  assert.equal(shadow.querySelector('li:nth-child(2) .jacket').textContent,'<img onerror="attack()">');
});

test('featured covers link directly to Leafhour and keyboard navigation stays inside the shelf', async () => {
  const embed = create('https://cubxxw.com/shelf/#leafhour');
  await tick();
  const shadow = embed.shadowRoot;
  const links = [...shadow.querySelectorAll('li a')];
  assert.equal(links.length,6);
  assert.equal(shadow.querySelector('section').lang,'en');
  assert.equal(links[0].href,'https://leafhour.com/read?book=gutenberg-meditations');
  assert.equal(links[0].querySelector('strong').textContent,'Meditations');
  assert.ok(links.every(link=>link.rel==='noopener noreferrer' && link.target==='_blank'));
  links[0].focus();
  links[0].dispatchEvent(new window.KeyboardEvent('keydown',{key:'End',bubbles:true}));
  assert.equal(shadow.activeElement,links.at(-1));
  links[0].querySelector('img').dispatchEvent(new window.Event('error'));
  assert.equal(links[0].querySelector('img'),null);
  assert.equal(links[0].querySelector('.jacket').textContent,'Meditations');
  links[1].querySelector('img').dispatchEvent(new window.Event('load'));
  assert.equal(links[1].querySelector('.jacket'),null);
});

test('portable shelf titles are text, with no hosted lookup or private project fields', async () => {
  let requests = 0;
  globalThis.fetch = async () => { requests++; };
  const title = '<script>attack()</script>', byline = '<svg onload="attack()">';
  const project = {title,byline,ids:['gutenberg-alice'],privateNotes:'private value'};
  const embed = create(shelfUrl(true,'project',project));
  await tick();
  const shadow = embed.shadowRoot;
  assert.equal(requests,0);
  assert.equal(shadow.querySelector('h2').textContent,title);
  assert.ok(shadow.querySelector('footer').textContent.includes(byline));
  assert.equal(shadow.querySelector('script,svg'),null);
  assert.ok(!shadow.textContent.includes('private value'));
  assert.equal(shadow.querySelector('li a').href,'https://leafhour.com/read?book=gutenberg-alice');
});

test('a malformed or unrelated source never triggers a fetch or generates a link', async () => {
  let requests = 0;
  globalThis.fetch = async () => { requests++; };
  for (const src of ['https://other.invalid/shelf/', 'https://user@cubxxw.com/shelf/', 'javascript:alert(1)', 'https://cubxxw.com/zh/projects/', 'https://leafhour.com/shelf.html?id='+'A'.repeat(24)]) {
    const embed = create(src);
    await tick();
    assert.ok(embed.shadowRoot.querySelector('slot'));
    assert.equal(embed.shadowRoot.querySelector('a,img'),null);
  }
  assert.equal(requests,0);
});

test('revocation, changed sources and detachment never leave stale data on display', async () => {
  const id = 'A'.repeat(24);
  const src = base+'?id='+id;
  globalThis.fetch = async () => ({ok:false,status:404});
  const embed = create(src);
  await tick();
  assert.equal(embed.shadowRoot.querySelector('a').href,src);
  assert.equal(embed.shadowRoot.querySelector('section'),null);
  const requests = [];
  globalThis.fetch = async (url,{signal}) => new Promise(resolve => requests.push({url,signal,resolve}));
  embed.setAttribute('src',base+'?id='+'B'.repeat(24));
  embed.setAttribute('src',src);
  assert.equal(requests[0].signal.aborted,true);
  assert.equal(requests[1].url,'https://leafhour.com/api/shelf-projects/'+id);
  embed.setAttribute('src',base+'#leafhour');
  assert.equal(requests[1].signal.aborted,true);
  for (const request of requests) request.resolve({ok:false});
  await tick();
  assert.equal(embed.shadowRoot.querySelectorAll('li').length,6);
  embed.setAttribute('src',src);
  embed.remove();
  assert.equal(requests[2].signal.aborted,true);
});
