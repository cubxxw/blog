import { test, expect } from '../helpers/frozen-site';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

type Post = { date: string; title: string; url: string; next?: string; excerpt?: string };
const home = { zh: '/zh/', en: '/' } as const;
const features = parse(readFileSync('data/homepage.yml', 'utf8')).reading;

for (const language of ['zh', 'en'] as const) {
  const entry = JSON.parse(readFileSync('data/readings/' + features[language] + '.json', 'utf8'));
  for (const scripted of [true, false]) {
    test.describe((scripted ? 'Enhanced' : 'Without JS') + ' · ' + language, () => {
      test.use({ javaScriptEnabled: scripted });
      test('one complete reading leads to the quoted paragraph and back', async ({ page, isMobile }) => {
        if (isMobile) await page.setViewportSize({ width: 375, height: 667 });
        await page.emulateMedia({ reducedMotion: scripted ? 'no-preference' : 'reduce' });
        if (scripted && isMobile) await page.addInitScript(() => localStorage.setItem('pref-theme', 'dark'));
        await page.goto(home[language]);
        const reading = page.locator('#hp-reading');
        await expect(page.locator('#hp-reader, [data-revisit]')).toHaveCount(0);
        await expect(reading.locator('button, [role=button]')).toHaveCount(0);
        await expect(reading.locator('a')).toHaveCount(1);
        const dates = await reading.locator('time').evaluateAll(nodes => nodes.map(el => el.getAttribute('datetime')!));
        expect(dates).toHaveLength(entry.from ? 2 : 1);
        if (entry.from) expect(Date.parse(dates[0])).toBeLessThan(Date.parse(dates[1]));
        const quote = reading.locator('blockquote');
        const link = reading.getByRole('link');
        const text = (await quote.innerText()).trim();
        expect(text).toEqual(entry.to.quote);
        expect(text.length).toBeGreaterThan(0);
        const href = (await link.getAttribute('href'))!;
        await expect(quote).toHaveAttribute('cite', href);
        await reading.scrollIntoViewIfNeeded();
        await expect(quote).toBeInViewport({ ratio: 1 });
        await expect(link).toBeInViewport({ ratio: 1 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
        await link.click();
        await expect(page).toHaveURL(href);
        await page.waitForLoadState('load');
        const target = page.locator('.post-content :target');
        await expect(target).toContainText(text);
        // A valid fragment alone does not establish that readers can see
        // the passage. Measure again after the preceding photos settle.
        await expect.poll(() => page.evaluate(() => {
          const anchor = document.querySelector(':target')!;
          const prior = [...document.querySelectorAll<HTMLImageElement>('.post-content img')]
            .filter(img => img.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING);
          for (const image of prior) if (!image.complete) image.loading = 'eager';
          return document.fonts.status === 'loaded' && prior.every(img => img.complete);
        })).toBe(true);
        await expect(target).toBeInViewport({ ratio: 1 });
        expect((await target.boundingBox())!.y).toBeGreaterThan(55);
        await page.goBack();
        await expect(quote).toHaveText(text);
        await expect(quote).toBeInViewport();
      });
    });
  }

  test(language + ' calendar filters real articles and preserves next parts and single-post summaries', async ({ page }) => {
    await page.goto(home[language]);
    const section = page.locator('#hp-travel');
    const posts = JSON.parse((await section.getAttribute('data-post-dates'))!) as Post[];
    const rows = section.locator('.hp-recent-post-link');
    const urls = () => rows.evaluateAll(nodes => nodes.map(el => el.getAttribute('href')));
    const original = await urls();
    const size = original.length;
    const years = [...new Set(posts.map(p => p.date.slice(0, 4)))];
    const year = years.find(y => posts.filter(p => p.date.startsWith(y)).length > size)!;
    const filtered = posts.filter(p => p.date.startsWith(year));
    await section.locator('[data-year="' + year + '"]').click();
    expect(await urls()).toEqual(filtered.slice(0, size).map(p => p.url));
    await section.locator('[data-next]').click();
    expect(await urls()).toEqual(filtered.slice(size, size * 2).map(p => p.url));
    await section.locator('[data-prev]').click();
    const pickMonth = async (post: Post) => {
      const period = post.date.slice(0, 7);
      await section.locator('[data-year="' + period.slice(0, 4) + '"]').click();
      const month = section.locator('[data-month="' + period + '"]');
      await month.click();
      await expect(month).toHaveAttribute('aria-pressed', 'true');
      const monthPosts = posts.filter(p => p.date.startsWith(period));
      expect(await urls()).toEqual(monthPosts.slice(0, size).map(p => p.url));
      for (let i = size; i <= monthPosts.indexOf(post); i += size) await section.locator('[data-next]').click();
      return section.locator('.hp-recent-post').nth(monthPosts.indexOf(post) % size);
    };
    const serial = posts.find(p => p.next)!;
    const part = (await pickMonth(serial)).locator('.hp-next-part');
    await expect(part).toHaveAttribute('href', serial.next!);
    expect(posts.some(p => p.url === serial.next)).toBe(true);
    const solo = posts.find(p => p.excerpt)!;
    for (const article of posts.filter(p => p.excerpt)) {
      expect(posts.filter(p => p.date.startsWith(article.date.slice(0, 7)))).toHaveLength(1);
    }
    const singleRow = await pickMonth(solo);
    await expect(singleRow.locator('.hp-recent-excerpt')).toHaveText(solo.excerpt!);
    await expect(section.locator('[data-next]')).toBeHidden();
    await section.locator('[data-month][aria-pressed=true]').click();
    await expect(section.locator('[data-month][aria-pressed=true]')).toHaveCount(0);
    await section.locator('[data-latest]').click();
    expect(await urls()).toEqual(original);
    await expect(section.locator('[data-month][aria-pressed=true]')).toHaveCount(0);
  });
}

test('reader and calendar remain usable if chat cannot load', async ({ page }) => {
  await page.route('**/home-chat-utils*.js', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#hp-orbit')).toHaveCount(0);
  await expect(page.locator('#hp-reading blockquote')).not.toBeEmpty();
  const dates = await page.locator('#hp-travel').getAttribute('data-post-dates');
  const firstYear = (JSON.parse(dates!) as Post[])[0].date.slice(0, 4);
  await page.locator('#hp-heatmap-tabs [data-year="' + firstYear + '"]').click();
  await page.locator('#hp-heatmap-months [data-month]:enabled').first().click();
  await expect(page.locator('.hp-recent-pager')).toBeVisible();
});

test('unavailable calendar leaves the reading, direct links and Bear intact', async ({ page }) => {
  await page.route('**/home-activity*.js', route => route.abort());
  await page.goto('/zh/');
  await expect(page.locator('#hp-reading a')).toBeVisible();
  await expect(page.locator('#hp-heatmap-wrap')).toBeHidden();
  await expect(page.locator('.hp-recent-post-link').first()).toBeVisible();
  await expect(page.locator('.hp-featured').first()).toBeVisible();
  await page.locator('#hp-avatar-btn').click();
  await expect(page.locator('#hp-bear-ai')).toHaveClass(/is-chat-open/);
});

test('an unavailable photograph does not block the passage', async ({ page }) => {
  await page.route('**/*', route => route.request().resourceType() === 'image' ? route.abort() : route.fallback());
  await page.goto('/zh/#hp-reading');
  const reading = page.locator('#hp-reading');
  await expect(reading.locator('blockquote')).toBeVisible();
  await expect(reading.getByRole('link')).toBeVisible();
});
