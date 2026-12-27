import { test, expect } from '../helpers/frozen-site';

type Post = { date: string; title: string; url: string; next?: string; revisit?: string; excerpt?: string };
const home = { zh: '/zh/', en: '/' } as const;

for (const language of ['zh', 'en'] as const) {
  test(language + ' choices lead to dated passages in both published articles', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (isMobile) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.addInitScript(() => localStorage.setItem('pref-theme', 'dark'));
    }
    await page.goto(home[language]);
    const trigger = page.locator('.hp-hero-links [data-revisit]');
    const dialog = page.locator('#hp-reader');
    await expect(dialog).toBeHidden();
    await expect(dialog.locator('img[src]')).toHaveCount(0);
    await trigger.click();
    await expect(dialog).toBeVisible();
    const tabs = dialog.locator('.hp-reader-index button');
    const sources: { href: string; text: string }[] = [];
    expect(await tabs.count()).toBeGreaterThan(1);
    for (const tab of await tabs.all()) {
      await tab.click();
      const active = dialog.locator('.hp-scene:not([hidden])');
      await expect(active).toHaveId((await tab.getAttribute('aria-controls'))!);
      const options = active.locator('.hp-scene-choices button');
      const answer = active.locator('.hp-scene-answer');
      await expect(answer).toBeHidden();
      const replies = new Set<string>();
      const inline = await active.locator('.hp-scene-choices.is-inline').count();
      for (const option of await options.all()) {
        await option.click();
        await expect(option).toHaveAttribute('aria-pressed', 'true');
        await expect(answer).toBeVisible();
        await expect(answer.locator('.hp-scene-feedback')).not.toBeEmpty();
        if (inline) await expect(active.locator('.hp-scene-media u')).toHaveText((await option.innerText()).trim());
        replies.add((await answer.locator('.hp-scene-feedback').textContent())!);
        const overflow = await dialog.evaluate(el => [...el.querySelectorAll('.hp-reader-body,.hp-scene-page')]
          .some(item => item.scrollWidth > item.clientWidth + 1));
        expect(overflow).toBe(false);
        await expect(answer.locator('blockquote[aria-hidden=false]')).toBeInViewport();
      }
      expect(replies.size).toBe(await options.count());
      const times = active.locator('.hp-scene-times button[aria-controls]');
      const dates = await times.locator('time').evaluateAll(nodes => nodes.map(el => el.getAttribute('datetime')!));
      expect(dates.length).toBe(2);
      expect(dates[0] < dates[1]).toBeTruthy();
      for (const i of [0, 1]) {
        await times.nth(i).click();
        const quote = answer.locator('blockquote[aria-hidden=false]');
        await expect(quote).toHaveId((await times.nth(i).getAttribute('aria-controls'))!);
        const href = (await active.locator('.hp-scene-links a').nth(i).getAttribute('href'))!;
        await expect(quote).toHaveAttribute('cite', href);
        sources.push({ href, text: (await quote.textContent())! });
      }
      await active.locator('.hp-scene-reset').click();
      await expect(answer).toBeHidden();
      await expect(active.locator('.hp-scene-media u')).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    for (const { href, text } of sources) {
      const response = await page.goto(href, { waitUntil: 'domcontentloaded' });
      if (response) expect(response.ok()).toBe(true);
      // Check the section, rather than accepting a match elsewhere on the page.
      const result = await page.evaluate(needle => {
        const id = decodeURIComponent(location.hash.slice(1));
        const body = document.querySelector('.post-content')!;
        let section = '';
        for (const element of body.querySelectorAll('h2,h3,h4,h5,h6,p')) {
          if (element.tagName !== 'P') section = element.id;
          else if (section === id && element.textContent?.includes(needle)) return true;
        }
        return false;
      }, text);
      expect(result, href).toBe(true);
    }
  });

  test(language + ' calendar filters the real list, including next parts and paired readings', async ({ page }) => {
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
    const serial = posts.find(p => p.next && !p.revisit)!;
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
    const paired = posts.find(p => p.revisit)!;
    await (await pickMonth(paired)).locator('button').click();
    await expect(page.locator('#hp-reader .hp-scene:not([hidden])')).toHaveId(paired.revisit!);
    await page.locator('.hp-reader-close').click();
    await section.locator('[data-latest]').click();
    expect(await urls()).toEqual(original);
    await expect(section.locator('[data-month][aria-pressed=true]')).toHaveCount(0);
  });
}

test('photo supports temporary comparison, persistent taps, keyboard and cancel', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/zh/');
  await page.locator('.hp-hero-links [data-revisit]').click();
  const scene = page.locator('.hp-scene:has(img)').first();
  const id = await scene.getAttribute('id');
  await page.locator('.hp-reader-index [aria-controls="' + id + '"]').click();
  await expect.poll(() => scene.locator('img').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await scene.locator('.hp-scene-choices button').first().click();
  const peek = scene.locator('.hp-scene-peek');
  const then = scene.locator('blockquote').first();
  await expect(then).toBeHidden();
  if (isMobile) await peek.tap();
  else await peek.click();
  await expect(then).toBeVisible();
  await peek.press('Enter');
  await expect(then).toBeHidden();
  await peek.scrollIntoViewIfNeeded();
  const box = (await peek.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(then).toBeVisible();
  // Deliberately exceed the long-press interval.
  await page.waitForTimeout(350);
  await page.mouse.up();
  await expect(then).toBeHidden();
  await page.mouse.down();
  await expect(then).toBeVisible();
  await peek.dispatchEvent('pointercancel');
  await page.mouse.up();
  await expect(then).toBeHidden();
});

test('unavailable image falls back to text with both dates still usable', async ({ page }) => {
  await page.goto('/zh/');
  const withPhoto = page.locator('.hp-scene:has(img[data-src])').first();
  const id = await withPhoto.getAttribute('id');
  const src = await withPhoto.locator('img').getAttribute('data-src');
  await page.route('**' + src, route => route.abort());
  await page.locator('.hp-hero-links [data-revisit]').click();
  await page.locator('.hp-reader-index [aria-controls="' + id + '"]').click();
  const scene = page.locator('.hp-scene:not([hidden])');
  await expect(scene.locator('.hp-scene-media p')).toBeVisible();
  await scene.locator('.hp-scene-choices button').first().click();
  await expect(scene.locator('.hp-scene-peek')).toHaveCount(0);
  await scene.locator('.hp-scene-times button').first().click();
  await expect(scene.locator('blockquote').first()).toBeVisible();
});

test('reader and calendar remain usable if chat cannot load', async ({ page }) => {
  await page.route('**/home-chat-utils*.js', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#hp-orbit')).toHaveCount(0);
  await page.locator('.hp-hero-links [data-revisit]').click();
  await expect(page.locator('#hp-reader')).toBeVisible();
  await page.keyboard.press('Escape');
  const dates = await page.locator('#hp-travel').getAttribute('data-post-dates');
  const firstYear = (JSON.parse(dates!) as Post[])[0].date.slice(0, 4);
  await page.locator('#hp-heatmap-tabs [data-year="' + firstYear + '"]').click();
  await page.locator('#hp-heatmap-months [data-month]:enabled').first().click();
  await expect(page.locator('.hp-recent-pager')).toBeVisible();
});

test('unavailable reader leaves direct links and Bear intact', async ({ page }) => {
  await page.route('**/home-revisits*.js', route => route.abort());
  await page.goto('/zh/');
  await expect(page.locator('[data-revisit]:visible')).toHaveCount(0);
  await expect(page.locator('#hp-heatmap-wrap')).toBeHidden();
  await expect(page.locator('.hp-recent-post-link').first()).toBeVisible();
  await expect(page.locator('.hp-featured').first()).toBeVisible();
  await page.locator('#hp-avatar-btn').click();
  await expect(page.locator('#hp-bear-ai')).toHaveClass(/is-chat-open/);
});
