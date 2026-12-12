import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { mountApps } from '../assets/js/space/apps.js';

function workspace(t, language = 'en') {
  const dom = new JSDOM(`<main><template data-space-profile-template>
    <details data-space-profile><section data-profile-section="identity" id="identity">Profile</section></details>
  </template></main>`, { url: 'https://blog.test/projects/', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  const previous = new Map();
  const globals = { window, document, fetch: async () => new Response('offline', { status: 404 }) };
  for (const key of ['location', 'localStorage', 'MutationObserver', 'AbortController', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    globals[key] = window[key];
  }
  for (const [key, value] of Object.entries(globals)) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const root = document.querySelector('main');
  const catalog = {
    language, articles: ['One', 'Two', 'Three'].map((title, i) => ({
      title: 'Article ' + title, url: '/post/' + i, section: i ? 'growth' : 'engineering', date: '2026.11.0' + (i + 1),
    })),
    products: [{ id: 'first', name: 'First' }, { id: 'second', name: 'Second' }],
    books: [], photos: [], places: [],
  };
  const state = { windows: [], active: null, favorites: [] };
  const find = selector => root.querySelector(selector);
  const region = app => find(`[data-space-window="${app}"]`);
  const open = (app, payload = '') => {
    let win = state.windows.find(win => win.id === app);
    if (!win) {
      win = { id: app, app };
      state.windows.push(win);
      root.insertAdjacentHTML('beforeend', `<section data-space-window="${app}" tabindex="-1"><div data-window-body></div></section>`);
    }
    state.active = app;
    if (win.payload !== payload) {
      win.payload = payload;
      apps.render(win, region(app).firstElementChild);
    }
    queueMicrotask(() => { if (state.active === app) region(app)?.focus(); });
  };
  const apps = mountApps({ root, catalog, getState: () => state, icon: () => '',
    execute(name, args) { assert.equal(name, 'open'); open(args.app, args.payload); },
  });
  root.addEventListener('click', event => {
    const route = event.target.closest('[data-open]');
    if (route) open(route.dataset.open, route.dataset.payload);
  });
  t.after(() => {
    state.windows.forEach(win => apps.dispose(win.id));
    window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const key = (key, options) => document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', {
    bubbles: true, cancelable: true, key, ...options,
  }));
  return { document, root, region, find, open, key, apps, frame: () => new Promise(window.requestAnimationFrame) };
}

test('Finder follows the live column layout, cycles initials and leaves IME and window shortcuts alone', async t => {
  const f = workspace(t);
  f.open('welcome');
  await Promise.resolve();
  const items = [...f.root.querySelectorAll('.space-finder-home__item')];
  let columns = 3;
  items.forEach((item, i) => Object.defineProperty(item, 'offsetTop', { get: () => 110 * Math.floor(i / columns) }));
  const focus = (key, index) => {
    assert.equal(f.key(key), false);
    assert.equal(f.document.activeElement, items[index], key);
  };
  assert.equal(f.key('p'), true, 'workspace search shortcut still works outside folder selection');
  focus('ArrowRight', 0);
  focus('ArrowRight', 1);
  focus('ArrowDown', 4);
  columns = 2;
  focus('ArrowUp', 2);
  focus('ArrowLeft', 2);
  columns = 4;
  focus('ArrowDown', 5);
  focus('Home', 0);
  focus('p', 2);
  focus('p', 0);
  focus('End', 5);
  assert.equal(f.key('ArrowUp', { altKey: true }), true);
  assert.equal(f.key('Home', { metaKey: true }), true);
  assert.equal(f.key('ArrowLeft', { isComposing: true }), true);
  assert.equal(f.document.activeElement, items[5]);
  f.apps.dispose('welcome');
  assert.equal(f.key('Home'), true);
});

test('About returns to the originating folder and scroll position, without leaking arrow keys into profile', async t => {
  const f = workspace(t, 'zh');
  f.open('welcome');
  await Promise.resolve();
  const host = f.find('[data-window-body]');
  const about = '.space-finder-home__item[data-payload="identity"]';
  host.scrollTop = 180;
  f.find(about).querySelector('strong').click();
  await Promise.resolve();
  assert.equal(f.find('[data-finder-home]').dataset.finderView, 'profile');
  assert.equal(f.key('ArrowDown'), true);
  host.scrollTop = 450;
  f.find('[data-finder-return]').click();
  await Promise.resolve();
  assert.equal(host.scrollTop, 180);
  assert.equal(f.document.activeElement, f.find(about));
});

test('All writing clears a mounted filter and leaves an open article for the complete list', async t => {
  const f = workspace(t);
  f.open('welcome');
  f.open('reader');
  const reset = f.find('.space-finder-home__body > .space-finder-recent [data-finder-all-writing]');
  const count = () => f.root.querySelectorAll('[data-library-list] .space-list-item').length;
  assert.equal(f.root.querySelectorAll('.space-finder-recent [data-payload]').length, 3);
  f.find('[data-library-filter="growth"]').click();
  assert.equal(count(), 2);
  reset.click();
  assert.equal(count(), 3);
  f.open('reader', 'growth');
  assert.equal(count(), 2);
  reset.click();
  assert.equal(count(), 3);
  const query = f.find('[data-library-query]');
  query.value = 'Two';
  query.dispatchEvent(new window.Event('input'));
  query.focus();
  assert.equal(f.key('Enter', { isComposing: true }), true);
  assert.equal(count(), 1);
  assert.equal(f.key('Enter'), false);
  assert.equal(f.find('.space-reader__title h2').textContent, 'Article Two');
  reset.click();
  assert.equal(count(), 3);
  assert.equal(f.find('[data-library-query]').value, '');
  assert.equal(f.find('[data-library-select]').value, 'all');
  await Promise.resolve();
});

test('search arrows lead into and out of results; reading and returning restores the real result', async t => {
  const f = workspace(t);
  f.open('reader');
  await Promise.resolve();
  const query = f.find('[data-library-query]');
  query.focus();
  f.key('ArrowDown');
  assert.equal(f.document.activeElement.dataset.payload, '/post/0');
  f.key('ArrowUp');
  assert.equal(f.document.activeElement, query);
  f.key('ArrowDown');
  f.key('ArrowDown');
  const list = () => f.find('[data-library-list]');
  list().scrollTop = 155;
  f.document.activeElement.click();
  await Promise.resolve();
  assert.equal(f.find('.space-reader__title h2').textContent, 'Article Two');
  f.find('.space-reader-toolbar [data-open="reader"]').click();
  Object.defineProperties(list(), { clientHeight: { value: 360 }, clientWidth: { value: 380 } });
  await f.frame();
  assert.equal(list().scrollTop, 155);
  assert.equal(f.document.activeElement.dataset.payload, '/post/1');
});

test('opening a project starts at its top and back returns to the selected card and gallery offset', async t => {
  const f = workspace(t);
  f.open('products');
  await Promise.resolve();
  const host = f.find('[data-window-body]');
  host.scrollTop = 560;
  f.key('End');
  assert.equal(f.document.activeElement.dataset.selectProduct, 'second');
  f.document.activeElement.click();
  await Promise.resolve();
  assert.equal(host.scrollTop, 0);
  assert.equal(f.document.activeElement, f.find('[data-product-back]'));
  host.scrollTop = 200;
  f.find('[data-product-back]').click();
  await Promise.resolve();
  assert.equal(f.document.activeElement.dataset.selectProduct, 'second');
  assert.equal(host.scrollTop, 560);
});
