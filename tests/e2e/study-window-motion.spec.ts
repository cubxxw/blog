import { test, expect } from '../helpers/frozen-site';

test('the study keeps its targets fixed and retires motion outside the viewport', async ({ page, isMobile }) => {
  // Keep the good-connection path deterministic. A busy local runner can
  // otherwise be classified as 3G by Chromium's network quality estimator.
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
    configurable: true, value: { effectiveType: '4g', saveData: false },
  }));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/zh/');
  const study = page.locator('.study-window');
  const picture = study.locator('.study-picture');
  const spot = study.locator('.study-computer');
  await page.keyboard.press('Escape');
  await expect(page.locator('.study-flight')).toHaveCount(0);
  await expect(study.locator('img')).toBeVisible();
  await expect(study.locator('.study-shower').first()).toHaveCSS('animation-name', 'study-rain');
  if (!isMobile) {
    const before = await spot.boundingBox();
    await expect(study).not.toHaveAttribute('data-still', '');
    await study.locator('.study-view').hover({position: {x: 85, y: 65}});
    await expect(picture).not.toHaveCSS('transform', 'none');
    expect(await spot.boundingBox()).toEqual(before);
  }
  await page.evaluate(() => window.scrollTo({top: document.body.scrollHeight, behavior: 'instant'}));
  await expect(study.locator('.study-shower').first()).toHaveCSS('animation-play-state', 'paused');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await study.scrollIntoViewIfNeeded();
  await expect(picture).toHaveCSS('transform', 'none');
  await expect(study.locator('.study-shower').first()).toHaveCSS('animation-name', 'none');
  await expect(study.locator('.study-caption a')).toHaveAttribute('href', '/zh/space/');
});

test('a reading link bypasses the opening shot and leaves the shelf operable', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver(records => {
      if (records.some(record => Array.from(record.addedNodes).some(node =>
        node instanceof Element && node.matches('.study-flight')))) {
        document.documentElement.dataset.sawFlight = 'true';
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/#hp-posts');
  await expect(page.locator('#hp-posts')).toBeInViewport();
  await page.locator('.study-shelf summary').click();
  await expect(page.locator('.study-shelf a').last()).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-saw-flight', 'true');
});

test('the study never keeps a slow image in front of the reader', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true, value: { effectiveType: '4g', saveData: false },
    });
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (!this.closest('.study-picture')) return decode.call(this);
      document.documentElement.dataset.hadBackdrop = String(!!document.querySelector('.study-flight'));
      return new Promise<void>(() => {});
    };
  });
  await page.goto('/zh/');
  await expect(page.locator('html')).toHaveAttribute('data-had-backdrop', String(!isMobile));
  await expect(page.locator('.study-flight')).toHaveCount(0, {timeout: 2000});
  await page.locator('.study-shelf summary').click();
  await expect(page.locator('.study-shelf a').first()).toBeVisible();
});
