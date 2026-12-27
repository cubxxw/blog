import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { parse } from 'parse5';
import { attribute, htmlElements } from './lib/content-page-map.mjs';

const root = path.resolve(process.env.SITE_OUTPUT_DIR || 'public');
const html = fs.readFileSync(path.join(root, 'zh/growth/posts/2025-annual-review/index.html'), 'utf8');
const nodes = htmlElements(parse(html, { scriptingEnabled: false }));
const linkNode = nodes.find(node => node.tagName === 'link' && attribute(node, 'id') === 'zh-prose-fonts');
const scriptNode = nodes.find(node => node.tagName === 'script' && attribute(node, 'data-reading-fonts') !== undefined);

function fontLink({ connection, mobile = false, frames = true, completedPreload = false, responseStatus = 200 } = {}) {
  const link = new EventTarget();
  link.rel = attribute(linkNode, 'rel');
  link.as = attribute(linkNode, 'as');
  link.media = attribute(linkNode, 'media');
  link.href = `https://example.test${attribute(linkNode, 'href')}`;
  link.removeAttribute = name => { link[name] = ''; };
  const callbacks = [];
  const script = scriptNode?.childNodes.map(node => node.value || '').join('') || '';
  const environment = {
    document: { getElementById: id => id === 'zh-prose-fonts' ? link : null },
    window: {
      navigator: { connection },
      matchMedia: () => ({ matches: mobile }),
      requestAnimationFrame: frames ? callback => callbacks.push(callback) : undefined,
      performance: { getEntriesByName: href => completedPreload && href === link.href
        ? [{ responseEnd: 12, decodedBodySize: 190896, responseStatus }] : [] },
    },
    link,
  };
  runInNewContext(script, environment);
  const handler = attribute(linkNode, 'onload');
  if (handler) link.addEventListener('load', () => {
    runInNewContext(`(function(){${handler}}).call(link)`, environment);
  }, { once: true });
  return { link, firstFrame: () => callbacks.forEach(callback => callback()) };
}

test('Chinese font CSS can download without blocking the initial render', () => {
  assert.equal(attribute(linkNode, 'rel'), 'preload');
  assert.equal(attribute(linkNode, 'as'), 'style');
});

test('font CSS arriving after the first frame never changes the reading font', () => {
  const { link, firstFrame } = fontLink();
  firstFrame();
  link.dispatchEvent(new Event('load'));
  assert.equal(link.rel, 'preload');
});

test('cached font CSS can apply before the first frame', () => {
  const { link, firstFrame } = fontLink();
  link.dispatchEvent(new Event('load'));
  assert.equal(link.rel, 'stylesheet');
  assert.equal(link.as, '');
  assert.equal(link.media, '', 'rotating the device must not detach an active font');
  firstFrame();
  link.dispatchEvent(new Event('load'));
  assert.equal(link.rel, 'stylesheet');
});

test('a completed preload whose load event is still queued applies at the first frame', () => {
  const { link, firstFrame } = fontLink({ completedPreload: true });
  firstFrame();
  assert.equal(link.rel, 'stylesheet');
  assert.equal(link.as, '');
  assert.equal(link.media, '', 'rotating the device must not detach an active font');
});

test('an HTTP error body never becomes a render-blocking stylesheet', () => {
  const { link, firstFrame } = fontLink({ completedPreload: true, responseStatus: 404 });
  firstFrame();
  assert.equal(link.rel, 'preload');
});

test('failed font CSS keeps the readable platform fallback', () => {
  const { link, firstFrame } = fontLink();
  link.dispatchEvent(new Event('error'));
  firstFrame();
  assert.equal(link.rel, 'preload');
});

test('without a frame API font enhancement fails closed', () => {
  const { link } = fontLink({ frames: false });
  link.dispatchEvent(new Event('load'));
  assert.equal(link.rel, 'preload');
});

test('without JavaScript the same optional font CSS remains a direct stylesheet', () => {
  const noscripts = nodes.filter(node => node.tagName === 'noscript');
  const fallback = noscripts.flatMap(node => htmlElements(node)).find(node =>
    node.tagName === 'link' && attribute(node, 'href') === attribute(linkNode, 'href'));
  assert.ok(fallback);
  assert.equal(attribute(fallback, 'rel'), 'stylesheet');
  const css = fs.readFileSync(path.join(root, attribute(fallback, 'href')), 'utf8');
  assert.match(css, /font-display:optional/);
  assert.doesNotMatch(css, /font-display:swap/);
});

test('phone, Save-Data and slow connections never activate even a cached CJK manifest', () => {
  for (const options of [{mobile:true}, {connection:{saveData:true}},
      ...['slow-2g', '2g', '3g'].map(effectiveType => ({connection:{effectiveType}}))]) {
    const { link, firstFrame } = fontLink({ ...options, completedPreload: true });
    link.dispatchEvent(new Event('load'));
    firstFrame();
    assert.equal(link.rel, 'preload');
  }
});

test('only the root can redirect and it preserves links and language choices before styles', () => {
  const home = fs.readFileSync(path.join(root,'index.html'), 'utf8');
  const head = htmlElements(parse(home));
  const script = head.find(node => node.tagName === 'script' && attribute(node,'data-home-language') !== undefined);
  assert.ok(script);
  assert.ok(head.indexOf(script) < head.findIndex(n => n.tagName === 'link' && attribute(n,'as') === 'style'));
  assert.doesNotMatch(home + html, /src=["']?\/js\/lang-redirect/);
  assert.doesNotMatch(html + fs.readFileSync(path.join(root,'zh/index.html'),'utf8'), /data-home-language/);
  const code = script.childNodes.map(n => n.value || '').join('');
  for (const [language, preference, pathname, expected] of [
    ['zh-CN',null,'/',true], ['zh-Hant',null,'/index.html',true],
    ['en',null,'/',false], ['zh','en','/',false], ['zh','zh','/',false],
    ['zh',null,'/zh/',false], ['zh',null,'/blog/',false], ['zh','blocked','/',false]
  ]) {
    const redirects = [];
    const localStorage = {
      getItem() { if (preference === 'blocked') throw Error('blocked'); return preference; },
      setItem(key, value) { assert.equal(key, 'lang-preference'); assert.equal(value, language.split('-')[0]); }
    };
    runInNewContext(code, { navigator: {language}, localStorage,
      location: {pathname, search:'?from=share', hash:'#hp-posts', replace:url => redirects.push(url)} });
    assert.deepEqual(redirects, expected ? ['/zh/?from=share#hp-posts'] : []);
  }
});
