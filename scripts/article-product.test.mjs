import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';

function render(t, body) {
  const dir = mkdtempSync(join(tmpdir(), 'article-product-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ['layouts/shortcodes/product.html', 'layouts/partials/products/url.html',
    'layouts/partials/products/shot.html', 'data/products.yml']) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    copyFileSync(path, join(dir, path));
  }
  mkdirSync(join(dir, 'layouts/_default'));
  mkdirSync(join(dir, 'content'));
  writeFileSync(join(dir, 'hugo.toml'), 'baseURL = "https://example.org/"\n');
  writeFileSync(join(dir, 'layouts/_default/single.html'), '{{ .Content }}');
  writeFileSync(join(dir, 'content/story.md'), '---\nproduct: leafhour\n---\n' + body);
  return { dir, result: spawnSync('hugo', ['--source', dir], { encoding: 'utf8' }) };
}

test('the primary product and additional products render without screenshots', t => {
  const { dir, result } = render(t, '{{< product >}}\n\n{{< product id="tormie" caption="Another tool" >}}\n\n{{< product id="daypage" >}}');
  assert.equal(result.status, 0, result.error?.message || result.stderr);
  const { document } = new JSDOM(readFileSync(join(dir, 'public/story/index.html'), 'utf8')).window;
  const cards = document.querySelectorAll('figure.article-product');
  assert.deepEqual([...cards].map(card => card.dataset.product), ['leafhour', 'tormie', 'daypage']);
  assert.equal(cards[0].querySelector('a').href, 'https://leafhour.com/en');
  assert.ok(cards[0].querySelector('.article-product__mark'));
  assert.equal(document.querySelectorAll('.article-product__shot').length, 0);
  assert.match(cards[1].textContent, /Another tool/);
  assert.equal(cards[2].querySelectorAll('a').length, 1);
  assert.equal(cards[2].querySelector('.article-product__links'), null);
  for (const card of cards) {
    const urls = [...card.querySelectorAll('a')].map(a => a.href);
    assert.equal(urls.length, new Set(urls).size);
    assert.ok(urls.every(url => url.startsWith('https://')));
  }
});

test('unknown products and invalid article images fail the build', t => {
  for (const [params, reason] of [
    ['id="no-such-product"', /expected one catalog entry/],
    ['image="/images/missing.jpg" alt="Missing"', /expected a local image and alt text/],
  ]) {
    const { result } = render(t, '{{< product ' + params + ' >}}');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr + result.stdout, reason);
  }
});
