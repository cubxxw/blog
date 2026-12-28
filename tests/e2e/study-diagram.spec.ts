import { test, expect } from '../helpers/frozen-site';

for (const lang of ['/', '/zh/']) {
  const route = lang + 'ai-agent/posts/agent-eval-from-failures/';
  test(route + ' evaluates the trajectory separately from the outcome', async ({page}) => {
    await page.emulateMedia({ reducedMotion:'no-preference' });
    await page.goto(route);
    const diagram = page.locator('.eval-matrix');
    await diagram.scrollIntoViewIfNeeded();
    const cases = diagram.locator('.eval-case:visible');
    await expect(cases).toHaveCount(1);
    await diagram.getByRole('button').nth(1).click();
    await expect(cases.locator('strong')).toHaveText(lang === '/' ? ['Pass','Fail'] : ['通过','失败']);
    await diagram.getByRole('button').last().click();
    await expect(cases.locator('strong').first()).toHaveText(lang === '/' ? 'Incomplete' : '未完成');
    expect((await diagram.boundingBox())!.width).toBeLessThanOrEqual(648);
    await page.emulateMedia({ reducedMotion:'reduce' });
    await expect(cases).toHaveCount(3);
    await expect(diagram.locator('button').first()).toBeHidden();
  });
  test.describe('static field notes ' + lang, () => {
    test.use({javaScriptEnabled:false});
    test('native shelf, study and all three cases remain available', async ({page}) => {
      await page.goto(lang);
      await page.locator('.study-shelf summary').click();
      await expect(page.locator('.study-shelf a').last()).toHaveAttribute('href', lang+'columns/');
      await expect(page.locator('.study-caption a')).toHaveAttribute('href',lang+'projects/');
      await page.goto(route);
      await expect(page.locator('.eval-case:visible')).toHaveCount(3);
    });
  });
}

test('small screens keep all three study targets reachable with the bookshelf open', async ({page}) => {
  for (const width of [320, 390, 810]) {
    await page.setViewportSize({width,height:860});
    await page.goto('/');
    const summary = page.locator('.study-shelf summary');
    const computer = page.locator('.study-computer');
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.study-shelf a').last()).toBeVisible();
    await page.locator('.study-view').scrollIntoViewIfNeeded();
    expect(await computer.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2));
    })).toBe(true);
    await page.locator('.study-shelf a').last().focus();
    await page.keyboard.press('Tab');
    await expect(computer).toBeFocused();
    await expect(page.locator('.study-shelf a').last()).toBeHidden();
  }
});

test('each localized map has reachable saves and keeps the masthead together', async ({page}) => {
  for (const prefix of ['/', '/zh/']) {
    await page.setViewportSize({width:390,height:844});
    await page.goto(prefix+'travel/');
    const targets = await page.locator('.tw-wm__blip').evaluateAll(blips => blips.map(el =>
      document.getElementById((el as HTMLAnchorElement).hash.slice(1))?.querySelectorAll('a').length || 0));
    const anchors = (selector: string) => page.locator(selector).evaluateAll(nodes =>
      nodes.map(el => (el as HTMLAnchorElement).hash).sort());
    await expect(page.locator('.tw-wm__regions')).toBeVisible();
    expect(await anchors('.tw-wm__regions a')).toEqual(await anchors('.tw-wm__blip'));
    expect(targets.length).toBeGreaterThanOrEqual(3);
    expect(targets.every(count=>count>0)).toBe(true);
    for (const width of [320, 390, 768, 1440, 1920]) {
      await page.setViewportSize({width,height:844});
      await page.locator('.tw-wm__stage').scrollIntoViewIfNeeded();
      await expect.poll(() => page.locator('.tw-wm__blip').evaluateAll(nodes => nodes.every(el => {
        const r = el.getBoundingClientRect();
        const dot = el.querySelector('.tw-wm__blip-core')!.getBoundingClientRect();
        return el.contains(document.elementFromPoint(dot.x+dot.width/2, dot.y+dot.height/2)) &&
          nodes.every(other => {
            if (other === el) return true;
            const o = other.getBoundingClientRect();
            return r.right<=o.left || o.right<=r.left || r.bottom<=o.top || o.bottom<=r.top;
          });
      }))).toBe(true);
    }
    await page.setViewportSize({width:390,height:844});
    expect(await page.locator('.tw-hero__server-txt').evaluateAll(nodes => nodes.every(el =>
      el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight)+1 && el.scrollWidth <= el.clientWidth+1))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  }
});
