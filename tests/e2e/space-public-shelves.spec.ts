import {test, expect} from '../helpers/frozen-site';
test.use({channel:"chromium"});

for (const width of [320, 1440]) {
  test.describe(`Shared shelf at ${width}px`, () => {
    test.use({viewport:{width,height:820}, colorScheme:width === 320 ? 'dark' : 'light'});
    test('share a selection, reopen the exact books, inspect the embed and remix', async ({page}) => {
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      await page.goto('/zh/shelf/');
      await expect(page.locator('.originals .volume')).toHaveCount(4);
      await expect(page.locator('.classics .volume')).toHaveCount(6);
      expect(await fits()).toBe(true);
      await page.getByRole('button',{name:'分享',exact:true}).click();
      const sheet = page.getByRole('dialog');
      await expect(sheet.locator('leafhour-shelf li')).toHaveCount(10);
      await page.keyboard.press('Escape');
      await page.getByRole('link',{name:/创建书架/}).click();
      await page.getByLabel('书架名').fill('湖畔 <b>与茶</b>');
      await page.getByLabel('署名').fill('Reader');
      await expect(page.locator('.picker button')).toHaveCount(65);
      await page.getByRole('searchbox').fill('Walden');
      await page.getByRole('searchbox').press('Enter');
      await expect(page.locator('.picker button:visible')).toHaveCount(1);
      await page.getByRole('button',{name:/瓦尔登湖/}).click();
      await page.getByRole('searchbox').fill('茶之书');
      await page.getByRole('button',{name:/茶之书/}).click();
      expect(await fits()).toBe(true);
      await page.getByRole('button',{name:'预览书架'}).click();
      await expect(page).toHaveURL(/\/zh\/shelf\/#v1\./);
      await page.reload();
      await expect(page.locator('h1:visible')).toHaveText('湖畔 <b>与茶</b>');
      await expect(page.locator('h1 b')).toHaveCount(0);
      expect(await page.locator('.classics a').evaluateAll(links => links.map(a=>a.getAttribute('href')))).toEqual([
        'https://leafhour.com/read?book=gutenberg-walden','https://leafhour.com/read?book=gutenberg-book-of-tea'
      ]);
      await page.getByRole('button',{name:'分享',exact:true}).click();
      await expect(sheet.locator('leafhour-shelf li')).toHaveCount(2);
      await sheet.getByRole('button',{name:'复制嵌入代码'}).click();
      await expect(sheet.locator('textarea')).toHaveValue(/<leafhour-shelf src="[^"]+#v1\.[a-z0-9_-]+"[\s\S]+leafhour-shelf\.js/i);
      expect(await fits()).toBe(true);
      await sheet.getByRole('button',{name:'关闭'}).click();
      await page.getByRole('link',{name:'编辑副本'}).click();
      await expect(page.getByLabel('书架名')).toHaveValue('湖畔 <b>与茶</b>');
      await expect(page.locator('.picker [aria-pressed="true"]')).toHaveCount(2);
      await page.goto('/shelf/#v1.invalid');
      await expect(page.getByRole('heading',{name:'Bookshelf unavailable'})).toBeVisible();
      await expect(page.locator('.volume:visible')).toHaveCount(0);
    });
  });
}
