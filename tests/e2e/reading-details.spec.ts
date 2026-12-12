import { test, expect } from '../helpers/frozen-site';

const post = '/ai-agent/posts/muse-personal-agent-architecture/';

for (const lang of ['/zh', '']) {
  test(`one tap dismisses contents and marks the destination ${lang || 'en'}`, async ({ page }) => {
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(lang + post);
    await page.evaluate(() => scrollTo(0, 900));
    const fab = page.locator('#article-fab');
    await fab.click();
    const link = page.locator('.abs-toc-item a').nth(4);
    const hash = await link.getAttribute('href');
    await link.click();
    await expect(fab).toHaveAttribute('aria-expanded','false');
    await expect.poll(() => page.evaluate(() => document.activeElement?.id))
      .toBe(decodeURIComponent(hash!.slice(1)));
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    await fab.click();
    await expect(link).toHaveAttribute('aria-current','location');
    await expect(link).toBeInViewport();
  });
}

test('reading place is opt-in on return and clears at the end', async ({ page }) => {
  await page.goto('/zh' + post);
  const resume = page.locator('.reading-resume');
  await expect(resume).toBeHidden();
  await page.locator('.post-content h2').nth(2).evaluate(el => el.scrollIntoView({behavior:'instant'}));
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bear:reading-places:v1'))).toBeTruthy();
  await page.goto('/zh/');
  await page.goto('/zh' + post);
  await expect(resume).toBeVisible();
  await resume.click();
  await expect(page.locator('.post-content h2').nth(2)).toBeInViewport();
  await page.locator('.reading-stamp').evaluate(el => el.scrollIntoView({behavior:'instant',block:'center'}));
  await expect(page.locator('.reading-stamp time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bear:reading-places:v1'))).toBe('[]');
});

test('book photos work with focus and preserve the link', async ({page}) => {
  await page.goto('/zh/');
  const books = page.locator('.hp-book');
  await expect(books).toHaveCount(2);
  for (const book of await books.all()) {
    await book.focus();
    const photo = book.locator('.hp-book-photo');
    await expect(photo).toHaveCSS('opacity','1');
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(book).toHaveAttribute('href', /^https:\/\/(vietnam|angkor)\.cubxxw\.com\//);
  }
});
