import { test, expect, type Page } from '../helpers/frozen-site';
import { readFile, writeFile } from 'node:fs/promises';

// These URLs were shared before the reading registry existed. They must
// survive a new homepage feature, including with JavaScript turned off.
const base = '/growth/posts/';
const old = base + '2026-05-thought-notes/';
const recent = base + '2026-annual-review/';
const zh = '/zh' + recent + '#passage-b67ec6c9dbd9';
const en = recent + '#passage-8ffcdf13687f';
for (const url of [zh,en]) {
  test.describe('Archived link ' + url, () => {
    test.use({ javaScriptEnabled: false });
    test('the later passage leads back to a note with the matching quote', async ({ page }) => {
      await page.goto(url);
      const paragraph = page.locator('.post-content :target');
      await expect(paragraph).toBeInViewport({ratio:1});
      const full = await paragraph.innerText();
      const backlink = page.locator('.reading-note--earlier a');
      await backlink.click();
      await page.waitForLoadState('load');
      await expect(page.locator('.reading-passage:target')).toBeInViewport({ratio:1});
      const note = page.locator('.reading-note:not(.reading-note--earlier) a');
      await expect(note).toHaveAttribute('href', url);
      const quoted = await note.locator('.reading-note-quote').innerText();
      expect(quoted.length).toBeGreaterThan(0);
      expect(full).toContain(quoted);
      await note.click();
      await expect(page).toHaveURL(url);
      await expect(paragraph).toBeInViewport({ratio:1});
    });
  });
}

async function pick(page: Page, excerpt: string) {
  const p = page.locator('.post-content p').filter({ hasText: excerpt }).first();
  await p.evaluate((block, text) => {
    block.scrollIntoView({block:'center'});
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let selected: Node | null;
    while ((selected = walker.nextNode())) {
      const offset = selected.textContent!.indexOf(text);
      if (offset === -1) continue;
      const range = document.createRange();
      range.setStart(selected, offset);
      range.setEnd(selected, offset + text.length);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      return;
    }
    throw new Error('Missing text in paragraph');
  }, excerpt);
  await page.getByRole('toolbar').getByRole('button',{ name:/更多|More/ }).click();
  await page.getByRole('menuitem',{ name:/摘到草稿|Save to draft/ }).click();
}
async function download(page: Page) {
  const file = page.waitForEvent('download');
  await page.getByRole('button',{name:/下载草稿|Download draft/}).click();
  const result = await file;
  expect(result.suggestedFilename()).toMatch(/^(zh|en)-[a-z0-9-]+\.json$/);
  return JSON.parse(await readFile(await result.path(), 'utf8'));
}

test('a private draft pairs exact selections in either order and exports data without changing the site', async ({page,isMobile}) => {
  if (isMobile) {
    await page.setViewportSize({width:375,height:667});
    await page.addInitScript(() => localStorage.setItem('pref-theme','dark'));
  }
  const network: string[] = [];
  page.on('request', r => { if (r.method() !== 'GET' && r.postData()?.includes('试排引子')) network.push(r.url()); });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(zh);
  await expect(page.locator('.reading-draft-open')).toBeHidden();
  const later = '那天想往前走的是我，跟朋友一起往回走的也是我。';
  const first = '我是不是只有在不确定、在边缘、在探险中，才真正地活着？';
  await pick(page,later);
  const dialog = page.getByRole('dialog',{name:'选摘草稿'});
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.rd-quote')).toHaveText(later);
  const single = await download(page);
  expect(single.to.quote).toBe(later);
  expect(single.from).toBeUndefined();
  await dialog.locator('textarea').fill('试排引子');
  await dialog.locator('select').selectOption({index:1});
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.locator('.reading-note--earlier a').click();
  await expect(page).toHaveURL(new RegExp(old));
  await pick(page,first);
  await expect(dialog.locator('.rd-item')).toHaveCount(2);
  await expect(dialog.locator('.rd-item').first()).toContainText(first);
  await expect(dialog.locator('textarea')).toHaveValue('试排引子');
  await expect(dialog.locator('select')).not.toHaveValue('');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  if (process.env.READING_EVIDENCE) await page.screenshot({path:process.env.READING_EVIDENCE + (isMobile ? '/phone.png':'/desktop.png')});
  await dialog.getByRole('button', {name:'预览首页'}).click();
  await expect(page.locator('.rd-paper')).toContainText(later);
  await expect(page.locator('.rd-paper img')).toBeVisible();
  await page.getByRole('button', {name:'返回编辑'}).click();
  const pair = await download(page);
  expect(pair).toMatchObject({lang:'zh',from:{quote:first},to:{quote:later},lead:'试排引子'});
  expect(pair.image).toMatch(/^\/images\//);
  expect(pair.from.path).not.toBe(pair.to.path);
  if (process.env.READING_EVIDENCE && !isMobile) {
    for (const [name,value] of Object.entries({single,pair}))
      await writeFile(process.env.READING_EVIDENCE + '/' + name + '.json', JSON.stringify(value));
  }
  await page.reload();
  await page.getByRole('button',{name:'打开选摘草稿'}).click();
  await expect(dialog.locator('.rd-item')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.goto('/zh/growth/posts/2026-07-14-what-remains-when-taken-apart/');
  const third = '先从一个意象讲起，它是这场讨论里最美的一块。';
  await pick(page, third);
  await expect(dialog.locator('.rd-swap')).toHaveCount(2);
  await dialog.getByRole('button',{name:'保留原草稿'}).click();
  expect(await download(page)).toEqual(pair);
  await page.keyboard.press('Escape');
  await pick(page, third);
  await dialog.locator('.rd-swap').first().click();
  expect((await download(page)).from.quote).toBe(third);
  await page.keyboard.press('Escape');
  await page.goto(en);
  await expect(page.locator('.reading-draft-open')).toBeHidden();
  await pick(page,'I was the one who wanted to keep going that day.');
  await expect(page.getByRole('dialog',{name:'Excerpt draft'}).locator('.rd-item')).toHaveCount(1);
  await page.goto('/zh/');
  await expect(page.locator('#hp-reading')).not.toContainText('试排引子');
  expect(network).toEqual([]);
});

test('a blocked browser store still allows an offline file export', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k,v) {
      if (k.startsWith('bear:reading-draft:')) throw new DOMException('quota','QuotaExceededError');
      original.call(this,k,v);
    };
  });
  await page.goto(en);
  const phrase = 'I was the one who wanted to keep going that day.';
  await pick(page, phrase);
  await expect(page.getByRole('dialog',{name:'Excerpt draft'})).toContainText('Download before closing');
  expect((await download(page)).to.quote).toEqual(phrase);
});
