import { test, expect, type Page } from '../helpers/frozen-site';

// Exercise real fingerprinted search code; only network timing and the local
// index are controlled. The body-only marker catches accidental truncation.
const engine = /\/js\/(?:vendor\/fuse|search-palette|search-controller)[^/]*\.js(?:\?.*)?$/;
const marker = 'quasiharmonicidentifier';
async function indexFixture(page: Page, prefix: string) {
  let requests = 0;
  await page.route('**/index.json', route => {
    requests++;
    return route.fulfill({ json: [{
      title: 'Body search proof', summary: 'A short introduction.', tags: [],
      content: 'Unrelated opening. '.repeat(1500) + marker,
      permalink: `${prefix}/engineering/posts/body-proof/`,
    }] });
  });
  return () => requests;
}

for (const prefix of ['', '/zh']) {
  test(`cold search opens before its engine arrives and a closed dialog stays closed: ${prefix || 'en'}`, async ({ page }) => {
    const indexRequests = await indexFixture(page, prefix);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let engineRequests = 0;
    await page.route(engine, async route => { engineRequests++; await gate; await route.fallback(); });
    try {
      await page.goto(`${prefix}/`, { waitUntil: 'domcontentloaded' });
      expect(engineRequests).toBe(0);
      const trigger = page.locator('[data-search-trigger="nav"]:visible').first();
      await trigger.click();
      const panel = page.locator('#search-command-palette'), input = panel.locator('input[type="search"]');
      await expect(panel).toBeVisible({ timeout: 5_000 });
      await expect(input).toBeFocused();
      await input.fill(marker);
      const close = panel.locator('.search-palette__close');
      await input.press('Shift+Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(page.locator('#search-full-link')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await input.focus();
      await page.keyboard.press('Control+k');
      await expect(panel).toBeVisible();
      await expect.poll(() => engineRequests).toBe(1);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();
      release();
      await page.waitForFunction(() => (window as any).__searchPaletteReady);
      await expect(panel).toBeHidden();
      await trigger.click();
      await input.fill(marker);
      await expect(page.locator('#search-results-list [role="option"]')).toHaveCount(1);
      await expect(page.locator('#search-results-list [role="option"]').first()).toContainText('Body search proof');
      expect(indexRequests()).toBe(1);
    } finally { release(); }
  });

  test(`failed search engine preserves the query and an explicit retry recovers: ${prefix || 'en'}`, async ({ page }, testInfo) => {
    const indexRequests = await indexFixture(page, prefix);
    let engineRequests = 0;
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(engine, async route => {
      if (++engineRequests === 1) await route.abort('failed');
      else { await gate; await route.fallback(); }
    });
    try {
    await page.goto(`${prefix}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-search-trigger="nav"]:visible').first().click();
    const panel = page.locator('#search-command-palette'), input = panel.locator('input[type="search"]');
    await expect(panel).toBeVisible({ timeout: 5_000 });
    await input.fill(marker);
    const retry = page.locator('#search-index-retry');
    await expect(retry).toBeVisible();
    await expect(input).toHaveAttribute('aria-busy', 'false');
    await expect(input).toHaveValue(marker);
    await page.locator('#search-empty').evaluate(node => {
      const status = node as HTMLElement;
      status.style.fontSize = `${parseFloat(getComputedStyle(node).fontSize) * 2}px`;
      // Preserve layout-unit precision as well as multiline text: computed
      // height strings may round down before being assigned as a minimum.
      const height = status.getBoundingClientRect().height;
      const padding = parseFloat(getComputedStyle(status).paddingBottom);
      status.style.paddingBottom = `${padding + Math.ceil(height) + 0.328125 - height}px`;
    });
    // Compare layout after the normal entry animation has completed.
    await panel.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
    const before = await retry.boundingBox();
    await testInfo.attach('retry-geometry-before', { contentType: 'application/json', body: JSON.stringify(await page.locator('#search-empty').evaluate(node => ({
      rect: node.getBoundingClientRect().toJSON(), height: getComputedStyle(node).height,
      boxSizing: getComputedStyle(node).boxSizing, minHeight: (node as HTMLElement).style.minHeight,
    }))) });
    await retry.click();
    await expect(retry).toBeFocused();
    await testInfo.attach('retry-geometry-after', { contentType: 'application/json', body: JSON.stringify(await page.locator('#search-empty').evaluate(node => ({
      rect: node.getBoundingClientRect().toJSON(), height: getComputedStyle(node).height,
      boxSizing: getComputedStyle(node).boxSizing, minHeight: (node as HTMLElement).style.minHeight,
    }))) });
    expect(await retry.boundingBox()).toEqual(before);
    await expect.poll(() => engineRequests).toBe(2);
    // A locator click waits for aria-disabled to clear. Use the physical
    // target to exercise an actual repeated tap while the retry is pending.
    const hit = (await retry.boundingBox())!;
    await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
    expect(engineRequests).toBe(2);
    release();
    await expect(page.locator('#search-results-list [role="option"]')).toHaveCount(1);
    await expect(input).toHaveValue(marker);
    expect(indexRequests()).toBe(1);
    expect(engineRequests).toBe(2);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    } finally { release(); }
  });
}

test('a stalled engine has a bounded failure and can be retried without duplicate initialization', async ({ page }, testInfo) => {
  const indexRequests = await indexFixture(page, '');
  await page.clock.install();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let requests = 0;
  await page.route(engine, async route => { requests++; await gate; await route.fallback(); });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.locator('[data-search-trigger="nav"]:visible').first().click();
    const input = page.locator('.search-palette__input'), retry = page.locator('#search-index-retry');
    await expect(input).toBeVisible({ timeout: 5_000 });
    await input.fill(marker);
    await expect.poll(() => requests).toBe(1);
    await page.clock.fastForward(15_000);
    await expect(retry).toBeVisible();
    await expect(input).toHaveAttribute('aria-busy', 'false');
    await retry.click();
    await testInfo.attach('loader-retry-state', { contentType: 'application/json', body: JSON.stringify({
      requests, scripts: await page.locator('script[src]').evaluateAll(nodes => nodes.map(node => (node as HTMLScriptElement).src)),
    }) });
    await expect.poll(() => requests).toBe(2);
    release();
    await expect(page.locator('#search-results-list [role="option"]')).toHaveCount(1);
    expect(indexRequests()).toBe(1);
    await expect(input).toHaveValue(marker);
  } finally { release(); }
});

test('an idle Chinese index stays silent and is reused by the first shortcut', async ({ page }) => {
  const requests = await indexFixture(page, '/zh');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {value: {effectiveType: '4g', saveData: false}});
  });
  await page.goto('/zh/');
  expect(requests()).toBe(0);
  await expect.poll(requests, { timeout: 14000 }).toBe(1);
  await expect(page.locator('#search-command-palette')).toBeHidden();
  await page.keyboard.press('Control+k');
  const input = page.locator('.search-palette__input');
  await expect(input).toBeFocused();
  await input.fill(marker);
  await expect(page.locator('#search-results-list [role="option"]')).toHaveCount(1);
  expect(requests()).toBe(1);
});

test('a failed background index does not leave the reader in an error state', async ({ page }) => {
  const requests = await indexFixture(page, '');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {value: {effectiveType: '4g', saveData: false}});
  });
  await page.route('**/index.json', route => route.fulfill({status: 503}), {times:1});
  const failed = page.waitForResponse(r => r.url().endsWith('/index.json') && r.status() === 503);
  await page.goto('/');
  await failed;
  await expect(page.locator('#search-command-palette')).toBeHidden();
  await page.keyboard.press('Control+k');
  await page.locator('.search-palette__input').fill(marker);
  await expect(page.locator('#search-results-list [role="option"]')).toHaveCount(1);
  expect(requests()).toBe(1);
});

for (const policy of ['saveData', '3g']) {
  test(`recheck ${policy} when the idle controller finishes loading`, async ({ page }) => {
    const requests = await indexFixture(page, '');
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', {value: {effectiveType: '4g', saveData: false}});
      document.addEventListener('search:warm', () => document.body.dataset.warmed = 'yes');
    });
    await page.route(engine, async route => {
      await page.evaluate(policy => Object.assign((navigator as any).connection,
        policy === '3g' ? {effectiveType:'3g'} : {saveData:true}), policy);
      await route.fallback();
    });
    await page.goto('/');
    await page.waitForFunction(() => (window as any).__searchPaletteReady, undefined, {timeout:14000});
    await expect(page.locator('body')).not.toHaveAttribute('data-warmed', 'yes');
    expect(requests()).toBe(0);
    await page.keyboard.press('Control+k');
    await page.locator('.search-palette__input').fill(marker);
    await expect(page.locator('#search-results-list [role="option"]')).toHaveCount(1);
    expect(requests()).toBe(1);
  });
}

for (const prefix of ['', '/zh']) {
  test(`title shortcuts work before the controller and give way to full text: ${prefix || 'en'}`, async ({page}) => {
    const requests = await indexFixture(page, prefix);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(engine, async route => { await gate; await route.fallback(); });
    try {
      await page.goto(prefix+'/');
      await page.keyboard.press('Control+k');
      const input = page.locator('.search-palette__input');
      const matches = page.locator('#search-title-shortcuts');
      await expect(matches).toHaveCount(0);
      await input.fill('Agent');
      await expect(matches).toBeVisible();
      await expect(matches).toContainText(prefix ? '仅匹配标题' : 'Title matches only');
      const first = matches.locator('a').first();
      await expect(first).toHaveText(/^agent/i);
      expect((await first.getAttribute('href'))?.startsWith('/zh/')).toBe(Boolean(prefix));
      expect(requests()).toBe(0);
      await input.press('ArrowDown');
      await expect(first).toBeFocused();
      await first.press('ArrowUp');
      await expect(input).toBeFocused();
      await input.fill(marker);
      await expect(matches).toBeHidden();
      await input.fill('Agent');
      await expect(matches).toBeVisible();
      release();
      await expect.poll(requests).toBe(1);
      await expect(matches).toBeHidden();
      await input.fill(marker);
      await expect(page.locator('#search-results-list [role="option"]')).toHaveCount(1);
      await expect(matches).toBeHidden();
    } finally {release();}
  });
}

test('title shortcuts persist through an index failure and reset on close', async ({page}) => {
  await page.route('**/index.json', route => route.fulfill({status:503}));
  await page.goto('/zh/');
  await page.keyboard.press('Control+k');
  const input = page.locator('.search-palette__input');
  const links = page.locator('#search-title-shortcuts a');
  await input.fill('Agent');
  await expect(page.locator('#search-index-retry')).toBeVisible();
  await expect(links.first()).toBeVisible();
  await expect(page.locator('#search-result-summary')).toBeHidden();
  await links.first().focus();
  await page.keyboard.press('Escape');
  await expect(links).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await expect(input).toHaveValue('');
  await expect(links).toHaveCount(0);
});

test('a selected title retains its destination when both downloads finish', async ({page}) => {
  let allowEngine!: () => void, allowIndex!: () => void;
  const engineGate = new Promise<void>(resolve => { allowEngine = resolve; });
  const indexGate = new Promise<void>(resolve => { allowIndex = resolve; });
  await page.route(engine, async route => { await engineGate; await route.fallback(); });
  await page.route('**/index.json', async route => {
    await indexGate;
    await route.fulfill({json:[{title:'Agent alternate first result', permalink:'/articles/', content:'Agent'}]});
  });
  try {
    await page.goto('/');
    await page.keyboard.press('Control+k');
    const input = page.locator('.search-palette__input');
    await input.fill('Agent');
    const second = page.locator('#search-title-shortcuts a').nth(1);
    await expect(second).toBeVisible();
    await input.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(second).toBeFocused();
    const destination = await second.getAttribute('href');
    const request = page.waitForRequest('**/index.json');
    allowEngine();
    await request;
    await expect(second).toBeFocused();
    allowIndex();
    await expect(page.locator('#search-results-list [role="option"]').first()).toContainText('alternate first result');
    await expect(second).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(url => url.pathname === destination);
  } finally { allowEngine(); allowIndex(); }
});

test('choosing an AI suggestion clears title matches for the previous query', async ({page}) => {
  await page.route('**/index.json', route => route.fulfill({status:503}));
  await page.route('**/.netlify/functions/blog-ai', route => route.fulfill({json:{answer:'sample',candidates:[]}}));
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const input = page.locator('.search-palette__input');
  await input.fill('Agent');
  await expect(page.locator('#search-index-retry')).toBeVisible();
  await expect(page.locator('#search-title-shortcuts a').first()).toBeVisible();
  const suggestion = page.locator('.search-palette__ai-suggestion').first();
  const question = await suggestion.getAttribute('data-q');
  await suggestion.evaluate((node: HTMLButtonElement) => node.click());
  await expect(input).toHaveValue(question!);
  await expect(page.locator('#search-title-shortcuts')).toBeHidden();
  expect(new URL((await page.locator('#search-full-link').getAttribute('href'))!,page.url()).searchParams.get('q')).toBe(question);
});

test('AI suggestions release a focused shortcut when the full index has arrived', async ({page}) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/index.json', async route => {
    await gate;
    await route.fulfill({json:[{title:'Agent alternate result', permalink:'/articles/', content:'Agent'}]});
  });
  await page.route('**/.netlify/functions/blog-ai', route => route.fulfill({json:{answer:'sample',candidates:[]}}));
  try {
    await page.goto('/');
    await page.keyboard.press('Control+k');
    const input = page.locator('.search-palette__input');
    await input.fill('Agent');
    const shortcut = page.locator('#search-title-shortcuts a').first();
    await expect(shortcut).toBeVisible();
    await input.press('ArrowDown');
    await expect(shortcut).toBeFocused();
    release();
    await expect(page.locator('#search-results-list [role="option"]').first()).toContainText('alternate result');
    await expect(shortcut).toBeFocused();
    const suggestion = page.locator('.search-palette__ai-suggestion').first();
    const question = await suggestion.getAttribute('data-q');
    await suggestion.evaluate((node: HTMLButtonElement) => node.click());
    await expect(input).toHaveValue(question!);
    await expect(page.locator('#search-title-shortcuts')).toBeHidden();
    await expect(input).toBeFocused();
  } finally { release(); }
});
