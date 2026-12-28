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
