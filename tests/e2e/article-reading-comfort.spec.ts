import { test, expect } from '../helpers/frozen-site';

const article = '/zh/ai-agent/posts/give-ai-tasks-not-directions/';

test('the sole language control switches the same article in both directions', async ({ page }) => {
  await page.goto(article);
  await expect(page.locator('.lang-switch li')).toHaveText(['中文', 'EN']);
  await expect(page.locator('.lang-switch [aria-current]')).toHaveText('中文');
  await expect(page.locator('.marginalia-dialect, .marginalia-dialect-inline, .post-meta .i18n_list')).toHaveCount(0);
  await expect(page.locator('.post-meta')).not.toContainText(/, Me|SUGGEST CHANGES|语言:/);
  await page.locator('.lang-switch a[hreflang="en"]').click();
  await expect(page).toHaveURL(/\/ai-agent\/posts\/give-ai-tasks-not-directions\/$/);
  expect(new URL(page.url()).pathname).not.toContain('/zh/');
  await expect(page.locator('.lang-switch [aria-current]')).toHaveText('EN');
  await expect(page.locator('.lang-switch li')).toHaveText(['中文', 'EN']);
  const chinese = page.locator('.lang-switch a[hreflang="zh"]');
  await chinese.focus();
  expect(await chinese.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(article + '$'));
});

test('phone lists match the prose size and all header controls fit the viewport', async ({ page }) => {
  for (const width of [320, 375, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(article);
    const metrics = await page.evaluate(() => {
      const paragraph = document.querySelector('.post-content > p')!;
      const list = document.querySelector('.post-content li')!;
      const prose = getComputedStyle(paragraph), item = getComputedStyle(list);
      return {
        prose: prose.fontSize, item: item.fontSize, line: parseFloat(prose.lineHeight) / parseFloat(prose.fontSize),
        edge: paragraph.getBoundingClientRect().left,
        controls: [...document.querySelectorAll('.nav .logo a, .nav .logo-switches > button, .lang-switch a, .lang-switch span, .nav .hamburger-menu')].map(el => {
          const rect = el.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        }),
      };
    });
    expect(metrics.prose, `${width}px prose`).toBe('16px');
    expect(metrics.item, `${width}px list`).toBe(metrics.prose);
    expect(metrics.line).toBeCloseTo(1.75);
    expect(metrics.edge).toBe(20);
    for (const rect of metrics.controls) {
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.right, `${width}px header`).toBeLessThanOrEqual(width);
    }
    for (const el of await page.locator('.lang-switch a, .lang-switch span').all()) {
      const rect = await el.boundingBox();
      expect(rect!.width).toBeGreaterThanOrEqual(44);
      expect(rect!.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test('desktop prose has a bounded measure and theme colors remain legible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(article);
  const paragraph = page.locator('.post-content > p').first();
  const metrics = await paragraph.evaluate(el => {
    const c = getComputedStyle(el);
    return { size: c.fontSize, width: el.getBoundingClientRect().width, line: c.lineHeight, gap: c.marginBottom, color: c.color };
  });
  expect(metrics.size).toBe('18px');
  expect(metrics.width).toBe(648);
  expect(parseFloat(metrics.line)).toBeCloseTo(32.4);
  // WebKit rounds layout lengths to a 1/64px grid.
  expect(parseFloat(metrics.gap)).toBeCloseTo(20.7, 1);
  expect(metrics.color).toBe('rgb(46, 35, 32)');
  await page.locator('#theme-toggle').click();
  await expect(page.locator('body')).toHaveClass(/dark/);
  await expect(paragraph).toHaveCSS('color', 'rgb(245, 243, 238)');
});

test('a slow Chinese font cannot displace an established reading position', async ({ page }) => {
  let releaseFonts = () => {};
  const gate = new Promise<void>(done => { releaseFonts = done; });
  const pending: string[] = [];
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/fonts/noto-serif-sc/**/*.woff2', async route => {
    pending.push(route.request().url());
    await gate;
    await route.continue();
  });
  try {
    // Load in landscape so a touch device opts into webfonts. Restore its
    // narrow reading width while the actual font requests are still gated.
    const viewport = page.viewportSize();
    if (viewport && viewport.width <= 768) await page.setViewportSize({width:844, height:390});
    await page.goto(article, { waitUntil: 'domcontentloaded' });
    await expect.poll(() => pending.length).toBeGreaterThan(0);
    if (viewport) await page.setViewportSize(viewport);
    // Explicit network stimulus: the optional font's short block period expires.
    await page.waitForTimeout(1200);
    const marker = page.locator('.post-content > p').nth(2);
    await marker.scrollIntoViewIfNeeded();
    const before = await marker.evaluate(el => ({ top: el.getBoundingClientRect().top, scroll: scrollY }));
    releaseFonts();
    await page.evaluate(() => document.fonts.ready);
    const after = await marker.evaluate(el => ({ top: el.getBoundingClientRect().top, scroll: scrollY }));
    expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(0.5);
    expect(after.scroll).toBe(before.scroll);
  } finally {
    releaseFonts();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

// Regression: WebKit's "pretty" line breaking balances entire CJK paragraphs,
// leaving conspicuously uneven margins. This fixture uses the real article
// stylesheet and separates long prose from intentionally balanced headings.
test('Chinese prose fills its reading measure without balancing every line', async ({ page }) => {
  const annual = '/zh/growth/posts/2026-annual-review/';
  await page.goto(annual, { waitUntil: 'domcontentloaded' });

  // Keep the user's failing paragraphs as stable test data instead of making
  // the assertion depend on their future copy edits in the published article.
  await page.locator('.post-content').evaluate(el => {
    const text = '六月回国之后，我仍然会迷茫。我会寻找一个更好的职业方向、产品方向，或者寻找一个更能解释自己的框架。一件事情总是可以先研究得更透彻，再做决定。五月的经历却给了我一个相反的提醒：不行动，选择的代价就永远只是抽象推演。';
    const paragraph = document.createElement('p');
    paragraph.dataset.wrapRegression = 'paragraph';
    paragraph.textContent = text;
    const list = document.createElement('ul');
    const item = document.createElement('li');
    item.dataset.wrapRegression = 'list';
    item.textContent = text;
    list.append(item);
    const definition = document.createElement('dl');
    const term = document.createElement('dt');
    term.textContent = '阅读';
    const dd = document.createElement('dd');
    dd.dataset.wrapRegression = 'definition';
    dd.textContent = text;
    definition.append(term, dd);
    const token = document.createElement('p');
    token.dataset.wrapRegression = 'long-token';
    token.textContent = '中文与 English： https://example.com/' + 'unbroken'.repeat(35);
    el.append(paragraph, list, definition, token);
  });
  for (const width of [320, 375, 402, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 874 });
    await page.evaluate(() => document.fonts.ready);
    const metrics = await page.locator('[data-wrap-regression]').evaluateAll(nodes => nodes.map(node => {
      const paragraph = node as HTMLElement;
      const style = getComputedStyle(paragraph);
      const fontSize = parseFloat(style.fontSize);
      const bounds = paragraph.getBoundingClientRect();
      const range = document.createRange();
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      const lines: { center: number; right: number }[] = [];
      while (walker.nextNode()) {
        const text = walker.currentNode as Text;
        for (let i = 0; i < text.length; i++) {
          range.setStart(text, i);
          range.setEnd(text, i + 1);
          const rect = range.getBoundingClientRect();
          if (!rect.width) continue;
          const center = (rect.top + rect.bottom) / 2;
          // Group by visual line, allowing fallback fonts with different
          // ascent/descent to share a line without fabricating line endings.
          const existing = lines.find(line => Math.abs(line.center - center) < fontSize * 0.65);
          if (existing) existing.right = Math.max(existing.right, rect.right);
          else lines.push({ center, right: rect.right });
        }
      }
      lines.sort((a, b) => a.center - b.center);
      return {
        kind: paragraph.dataset.wrapRegression,
        wrapStyle: style.getPropertyValue('text-wrap-style'),
        wrapMode: style.getPropertyValue('text-wrap-mode'),
        fontSize,
        available: paragraph.clientWidth,
        overflow: paragraph.scrollWidth - paragraph.clientWidth,
        gaps: lines.slice(0, -1).map(line => bounds.left + paragraph.clientWidth - line.right),
      };
    }));
    expect(metrics).toHaveLength(4);
    for (const m of metrics) {
      expect(m.wrapStyle, width + 'px ' + m.kind).toBe('auto');
      expect(m.wrapMode).toBe('wrap');
      expect(m.available).toBeLessThanOrEqual(width);
      expect(m.overflow).toBeLessThanOrEqual(1);
      expect(m.gaps.length, 'Must exercise actual multi-line layout').toBeGreaterThan(0);
      // CJK prohibited line starts/ends can legitimately leave a glyph or two.
      // The final line is naturally ragged and intentionally not checked.
      if (m.kind !== 'long-token') {
        for (const gap of m.gaps) expect(gap, width + 'px ' + m.kind).toBeLessThanOrEqual(2 * m.fontSize + 2);
      }
    }
  }
  await expect(page.locator('.post-title')).toHaveCSS('text-wrap-style', 'balance');
  await expect(page.locator('.post-content h2').first()).toHaveCSS('text-wrap-style', 'pretty');
});
