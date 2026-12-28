import {test, expect} from '../helpers/frozen-site';

test.use({reducedMotion:'reduce'});

const first = {id:'a1234abc-9321-4bb1-9143-15b995a34000', published:'2026-11-02T10:00:00Z', text:'<b>first</b>\nSecond line'};
const second = {id:'b2345def-9321-4bb1-9143-15b995a34001', published:'2026-11-01T11:00:00Z', text:'Another day'};

for (const lang of ['zh','en']) {
  const home = lang==='zh'?'/zh/':'/';
  test(lang+' opens the book on demand and hands the selected entry to either assistant',async({page})=>{
    const requests:string[] = [];
    page.on('request',req=>{ if (/home-notebook|public-journal|thought-notes/.test(req.url())) requests.push(req.url()); });
    let posted:unknown;
    await page.route('**/.netlify/functions/public-journal',route=>route.fulfill({json:{revision:1,tormie:true,notes:[first,second]}}));
    await page.route('**/.netlify/functions/ask-journal',route=>{
      posted=route.request().postDataJSON();
      return route.fulfill({json:{answer:'<b>reply</b>'}});
    });
    await page.goto(home);
    const link=page.locator('.study-notebook'), book=page.locator('#notebook');
    await expect(link).toHaveAttribute('aria-haspopup','dialog');
    expect(requests).toEqual([]);
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(book.locator('.nb-body')).toHaveText(first.text);
    await expect(book.locator('b')).toHaveCount(0);
    await expect(book.locator('.nb-prev')).toBeDisabled();
    await page.keyboard.press('ArrowRight');
    await expect(book.locator('.nb-body')).toHaveText(second.text);
    await book.locator('summary').click();
    const field=book.locator('textarea');
    await field.fill('Why?');
    await field.press('ArrowLeft');
    await expect(book.locator('.nb-body')).toHaveText(second.text);
    await book.locator('.nb-prev').click();
    await book.locator('.nb-next').click();
    await expect(field).toHaveValue('Why?');
    expect(posted).toBeUndefined();
    await book.locator('button[type=submit]').click();
    await expect(book.locator('form')).toContainText('Tormie · <b>reply</b>');
    expect(posted).toEqual({question:'Why?',id:second.id,revision:1,language:lang});
    await book.locator('.nb-discuss > button').click();
    await expect(book).toBeHidden();
    const draft=page.locator('#hp-chat-input');
    await expect(draft).toHaveValue(/#b2345def/);
    await page.locator('#hp-chat-close').click();
    await link.click();
    await book.locator('.nb-discuss > button').click();
    await expect(draft).toHaveValue(/#a1234abc/);
    await draft.fill('My unsent question');
    await page.locator('#hp-chat-close').click();
    await expect(link).toBeFocused();
    await link.click();
    await book.locator('.nb-next').click();
    await book.locator('.nb-discuss > button').click();
    await expect(draft).toHaveValue('My unsent question');
  });

  test(lang+' reads individual monthly cards and searches without another download',async({page})=>{
    await page.setViewportSize(lang==='zh'?{width:1440,height:900}:{width:320,height:600});
    let archives=0;
    page.on('request',req=>{if(req.url().includes('thought-notes/'))archives++;});
    await page.route('**/.netlify/functions/public-journal',route=>route.fulfill({status:503}));
    await page.goto(home);
    const link=page.locator('.study-notebook'), book=page.locator('#notebook');
    await link.click();
    await expect(book.locator('.nb-retry')).toBeVisible();
    await expect(book.locator('.nb-state [role=status]')).toContainText(lang==='zh'?'暂时读不到':'Couldn’t load');
    const month=book.locator('select');
    const labels=await month.locator('option').allTextContents();
    expect(labels.length).toBeGreaterThan(20);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toContain(lang==='zh'?'2026 年 7 月':'July 2026');
    expect(archives).toBe(0);
    const url=home+'growth/posts/2026-10-thought-notes/';
    await month.selectOption(url);
    const entries=book.locator('ol button');
    await expect(entries.first()).toBeVisible();
    const count=await entries.count();
    expect(count).toBeGreaterThan(200);
    const search=book.getByRole('searchbox');
    await search.fill('not-a-real-memo-762374');
    await expect(entries).toHaveCount(0);
    await expect(book.locator('.nb-retry')).toBeHidden();
    await expect(book.locator('.nb-empty:visible,.nb-state [role=status]:visible')).toHaveText(lang==='zh'?'本月没有匹配的手记。':'No matches this month.');
    await search.fill('2026-10-30');
    await expect(entries.first()).toBeVisible();
    expect(await entries.count()).toBeLessThan(count);
    await search.fill('');
    await expect(entries).toHaveCount(count);
    await entries.first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(entries.nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(book.locator('output')).toHaveText('2 / '+count);
    await expect(book.locator('.nb-body')).not.toBeEmpty();
    await expect(book.locator('.nb-source')).toHaveAttribute('href',new RegExp('^'+url+'#memo-[0-9a-f]+$'));
    await expect(book.locator('.nb-discuss')).toBeEmpty();
    expect(archives).toBe(1);
    expect(await book.evaluate(b=>[b,...b.querySelectorAll('.nb-page,.nb-scroll,.nb-foot')].every(el=>el.scrollWidth<=el.clientWidth))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(link).toBeFocused();
  });
}

test('refresh preserves the selected card and removes a withdrawal, then stops on close',async({page})=>{
  await page.clock.install();
  let revision=1, reads=0;
  await page.route('**/.netlify/functions/public-journal',route=>{
    reads++;
    const notes=revision===1?[first]:revision===2?[second,first]:[];
    return route.fulfill({json:{revision,notes,tormie:true}});
  });
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook');
  await book.locator('summary').click();
  await book.locator('textarea').fill('draft');
  revision++;
  await page.clock.fastForward(31000);
  await expect(book.locator('output')).toHaveText('2 / 2');
  await expect(book.locator('textarea')).toHaveValue('draft');
  revision++;
  await page.clock.fastForward(31000);
  await expect(book.locator('ol button')).toHaveCount(0);
  await expect(book.locator('.nb-state [role=status]')).toContainText('还没有新手记');
  await expect(book.locator('.nb-body')).toBeEmpty();
  await expect(book.locator('textarea')).toHaveCount(0);
  await book.locator('.nb-close').click();
  const before=reads;
  await page.clock.fastForward(65000);
  expect(reads).toBe(before);
});

test('loading is visible and the selected question survives a trip to the archive',async({page})=>{
  let showNotes!:()=>void, answer!:()=>void;
  const delayedFeed=new Promise<void>(r=>{ showNotes=r; });
  const delayedAnswer=new Promise<void>(r=>{ answer=r; });
  let requests=0;
  await page.route('**/.netlify/functions/public-journal',async route=>{
    await delayedFeed;
    await route.fulfill({json:{revision:1,tormie:true,notes:[first,second]}});
  });
  await page.route('**/.netlify/functions/ask-journal',async route=>{
    requests++;
    await delayedAnswer;
    await route.fulfill({json:{answer:'Saved reply'}});
  });
  try {
    await page.goto('/zh/');
    await page.locator('.study-notebook').click();
    const book=page.locator('#notebook');
    await expect(book.locator('.nb-state [role=status]')).toHaveText('正在翻开手记…');
    showNotes();
    await book.locator('.nb-next').click();
    await book.locator('summary').click();
    await book.locator('textarea').fill('Question about note two');
    const send=book.locator('button[type=submit]');
    await send.click();
    await expect.poll(()=>requests).toBe(1);
    await book.locator('select').selectOption('/zh/growth/posts/2026-07-thought-notes/');
    await expect(book.locator('ol button')).toHaveCount(17);
    await expect(book.locator('form')).toHaveCount(0);
    await book.locator('select').selectOption({value:''});
    await expect(book.locator('.nb-body')).toHaveText(second.text);
    await expect(send).toBeDisabled();
    answer();
    await expect(book.locator('form')).toContainText('Saved reply');
    expect(requests).toBe(1);
  } finally { showNotes(); answer(); }
});

test('a single sentence appears once and only the selected card loads its illustration',async({page})=>{
  const images:string[]=[];
  page.on('request',req=>{if(req.url().includes('/images/notes/')) images.push(req.url());});
  await page.route('**/.netlify/functions/public-journal',r=>r.fulfill({json:{revision:1,notes:[]}}));
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook'), select=book.locator('select');
  await select.selectOption('/zh/growth/posts/2026-10-thought-notes/');
  await book.locator('ol button').filter({hasText:'大部分的时候人们都在表演'}).first().click();
  await expect(book.locator('.nb-line')).toHaveText('大部分的时候人们都在表演');
  await expect(book.locator('h3')).toBeHidden();
  await expect(book.locator('.nb-sprig')).toBeVisible();
  await select.selectOption('/zh/growth/posts/2026-09-thought-notes/');
  const screenshot=book.locator('ol button').filter({hasText:'智力、情商与社交能力'}).first();
  await expect(screenshot).toBeAttached();
  expect(images).toEqual([]);
  await screenshot.click();
  const image=book.locator('.nb-pictures img');
  await expect(image).toHaveAttribute('alt',/智力、情商/);
  await image.scrollIntoViewIfNeeded();
  await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  await expect(book.locator('.nb-pictures a')).toHaveAttribute('href',/\/images\/notes\/2026-09\/intelligence-and-social-skills(?:_hu_[a-f0-9]+)?\.png$/);
  expect(await book.locator('.nb-pictures a').getAttribute('href')).toBe(images[0]);
  expect(images).toHaveLength(1);
  await book.locator('.nb-next').click();
  await expect(image).toHaveCount(0);
});
