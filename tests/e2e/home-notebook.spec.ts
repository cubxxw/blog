import {test, expect} from '../helpers/frozen-site';

test.use({reducedMotion:'reduce'});

const first = {id:'a1234abc-9321-4bb1-9143-15b995a34000', published:'2026-11-02T10:00:00Z', text:'<b>first</b>\nSecond line'};
const second = {id:'b2345def-9321-4bb1-9143-15b995a34001', published:'2026-11-01T11:00:00Z', text:'Another day'};

for (const lang of ['zh','en']) {
  const home = lang==='zh'?'/zh/':'/';
  test(lang+' opens on demand and offers only Tormie for each public entry',async({page})=>{
    const requests:string[] = [];
    page.on('request',req=>{ if (/home-notebook|public-journal|thought-notes/.test(req.url())) requests.push(req.url()); });
    let posted:unknown;
    await page.route('**/.netlify/functions/public-journal?lang=*',route=>route.fulfill({json:{language:lang,revision:1,tormie:true,notes:[first,second]}}));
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
    await expect(book.locator('[data-current] .nb-body')).toHaveText(first.text);
    await expect(book.locator('b')).toHaveCount(0);
    expect(requests.filter(s=>s.includes('public-journal'))[0]).toContain('?lang='+lang);
    await expect(book.locator('.nb-prev')).toBeDisabled();
    await page.keyboard.press('ArrowRight');
    await expect(book.locator('[data-current] .nb-body')).toHaveText(second.text);
    await book.locator('[data-current] summary').click();
    const field=book.locator('[data-current] textarea');
    await field.fill('Why?');
    await field.press('ArrowLeft');
    await expect(book.locator('[data-current] .nb-body')).toHaveText(second.text);
    await book.locator('.nb-prev').click();
    await book.locator('.nb-next').click();
    await expect(field).toHaveValue('Why?');
    expect(posted).toBeUndefined();
    await book.locator('[data-current] button[type=submit]').click();
    await expect(book.locator('[data-current] form')).toContainText('Tormie · <b>reply</b>');
    expect(posted).toEqual({question:'Why?',id:second.id,revision:1,language:lang});
    await expect(book.locator('.nb-discuss > button')).toHaveCount(0);
    await expect(book.locator('[data-current] summary')).toHaveText(lang==='zh'?'问 Tormie Agent':'Ask Tormie Agent');
    await book.locator('.nb-close').click();
    await expect(link).toBeFocused();
  });

  test(lang+' reads individual monthly cards and searches without another download',async({page})=>{
    await page.setViewportSize(lang==='zh'?{width:1440,height:900}:{width:320,height:600});
    let archives=0;
    page.on('request',req=>{if(req.url().includes('thought-notes/'))archives++;});
    await page.route('**/.netlify/functions/public-journal?lang=*',route=>route.fulfill({status:503}));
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
    await expect(book.locator('[data-current] .nb-body')).not.toBeEmpty();
    await expect(book.locator('.nb-source')).toHaveAttribute('href',new RegExp('^'+url+'#memo-[0-9a-f]+$'));
    await expect(book.locator('[data-current] .nb-discuss')).toBeEmpty();
    expect(archives).toBe(1);
    expect(await book.evaluate(b=>[b,...b.querySelectorAll('.nb-page,.nb-scroll,.nb-foot')].every(el=>el.scrollWidth<=el.clientWidth))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(link).toBeFocused();
  });
}

test('refresh preserves the selected card and removes a withdrawal, then stops on close',async({page})=>{
  await page.clock.install();
  let revision=1, reads=0;
  await page.route('**/.netlify/functions/public-journal?lang=*',route=>{
    reads++;
    const notes=revision===1?[first]:revision===2?[second,first]:[];
    return route.fulfill({json:{language:"zh",revision,notes,tormie:true}});
  });
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook');
  await book.locator('[data-current] summary').click();
  await book.locator('[data-current] textarea').fill('draft');
  revision++;
  await page.clock.fastForward(31000);
  await expect(book.locator('output')).toHaveText('2 / 2');
  await expect(book.locator('[data-current] textarea')).toHaveValue('draft');
  revision++;
  await page.clock.fastForward(31000);
  await expect(book.locator('select')).toHaveValue(/2026-10-thought-notes/);
  await expect(book.locator('article[data-id="'+first.id+'"]')).toHaveCount(0);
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
  await page.route('**/.netlify/functions/public-journal?lang=*',async route=>{
    await delayedFeed;
    await route.fulfill({json:{language:"zh",revision:1,tormie:true,notes:[first,second]}});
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
    await book.locator('[data-current] summary').click();
    await book.locator('[data-current] textarea').fill('Question about note two');
    const send=book.locator('[data-current] button[type=submit]');
    await send.click();
    await expect.poll(()=>requests).toBe(1);
    await book.locator('select').selectOption('/zh/growth/posts/2026-07-thought-notes/');
    await expect(book.locator('ol button')).toHaveCount(17);
    await expect(book.locator('form')).toHaveCount(0);
    await book.locator('select').selectOption({value:''});
    await expect(book.locator('[data-current] .nb-body')).toHaveText(second.text);
    await expect(send).toBeDisabled();
    answer();
    await expect(book.locator('[data-current] form')).toContainText('Saved reply');
    expect(requests).toBe(1);
  } finally { showNotes(); answer(); }
});

test('a single sentence appears once and only the selected card loads its illustration',async({page})=>{
  const images:string[]=[];
  page.on('request',req=>{if(req.url().includes('/images/notes/')) images.push(req.url());});
  await page.route('**/.netlify/functions/public-journal?lang=*',r=>r.fulfill({json:{language:"zh",revision:1,notes:[]}}));
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook'), select=book.locator('select');
  await select.selectOption('/zh/growth/posts/2026-10-thought-notes/');
  await book.locator('ol button').filter({hasText:'大部分的时候人们都在表演'}).first().click();
  await expect(book.locator('[data-current] .nb-line')).toHaveText('大部分的时候人们都在表演');
  await expect(book.locator('[data-current] h3')).toBeHidden();
  await expect(book.locator('[data-current] .nb-sprig')).toBeVisible();
  await select.selectOption('/zh/growth/posts/2026-09-thought-notes/');
  const screenshot=book.locator('ol button').filter({hasText:'智力、情商与社交能力'}).first();
  await expect(screenshot).toBeAttached();
  expect(images).toEqual([]);
  await screenshot.click();
  const image=book.locator('[data-current] .nb-pictures img');
  await expect(image).toHaveAttribute('alt',/智力、情商/);
  await image.scrollIntoViewIfNeeded();
  await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  await expect(book.locator('[data-current] .nb-pictures a')).toHaveAttribute('href',/\/images\/notes\/2026-09\/intelligence-and-social-skills(?:_hu_[a-f0-9]+)?\.png$/);
  expect(await book.locator('[data-current] .nb-pictures a').getAttribute('href')).toBe(images[0]);
  expect(images).toHaveLength(1);
  await book.locator('.nb-next').click();
  await expect(image).toHaveCount(0);
  await expect(book.locator('.nb-pictures img')).toHaveCount(1);
});

test('native scrolling crosses the live/archive boundary in both directions and keeps the draft',async({page})=>{
  await page.route('**/.netlify/functions/public-journal?lang=zh',route=>route.fulfill({json:{language:'zh',revision:1,tormie:true,notes:[first,second]}}));
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook'), scroll=book.locator('.nb-scroll');
  const articles=scroll.locator('.nb-stream article');
  const month=book.locator('select');
  await expect(articles.first()).toBeInViewport();
  await expect(articles.nth(2)).toBeAttached();
  await articles.first().locator('summary').click();
  await articles.first().locator('textarea').fill('still reading');
  const jump=async(index:number)=>articles.nth(index).evaluate((el:HTMLElement)=>{
    el.closest('.nb-scroll')!.scrollTo(0,el.offsetTop);
  });
  await jump(2);
  await expect(month).toHaveValue(/2026-10-thought-notes/);
  await expect(book.locator('.nb-source')).toHaveAttribute('href',/2026-10-thought-notes\/#memo-/);
  await expect(book.locator('output')).toHaveText(/^1 \/ \d+$/);
  await expect(book.locator('[data-current] .nb-discuss')).toBeEmpty();
  const offset=await scroll.evaluate(el=>{el.scrollTop+=36;return el.scrollTop;});
  const index=book.locator('.nb-toggle');
  if (await index.isVisible()) await index.click();
  const search=book.getByRole('searchbox');
  await search.fill('no-such-entry-in-the-journal');
  await expect(articles).toHaveCount(0);
  await search.clear();
  if (await index.isVisible()) await index.click();
  await expect.poll(()=>scroll.evaluate(el=>el.scrollTop)).toBe(offset);
  await expect(book.locator('.nb-prev')).toBeEnabled();
  await jump(0);
  await expect(month).toHaveValue('');
  await expect(book.locator('[data-current] textarea')).toHaveValue('still reading');
  await expect(book.locator('output')).toHaveText('1 / 2');
});

test('a failed continuation retries in place and follows the scroll into the previous month',async({page})=>{
  let attempts=0;
  await page.route('**/.netlify/functions/public-journal?lang=zh',r=>r.fulfill({status:503}));
  await page.route('**/2026-04-thought-notes/',r=>++attempts===1?r.fulfill({status:503}):r.continue());
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook'), month=book.locator('select');
  const articles=book.locator('.nb-stream article');
  await month.selectOption('/zh/growth/posts/2026-05-thought-notes/');
  await expect(articles.first()).toBeVisible();
  const scroll=book.locator('.nb-scroll');
  await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await expect(book.locator('.nb-retry-month')).toBeVisible();
  await expect(book.locator('output')).toHaveText('1 / 1');
  await book.locator('.nb-retry-month').click();
  await expect(articles.nth(1)).toBeAttached();
  expect(attempts).toBe(2);
  await expect(month).toHaveValue(/2026-05-thought-notes/);
  await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await expect(month).toHaveValue(/2026-04-thought-notes/);
  await expect(articles.nth(11)).toBeAttached();
  await scroll.evaluate(el=>{el.scrollTop=0;});
  await expect(month).toHaveValue(/2026-05-thought-notes/);
});

test('English refuses a mismatched feed and starts reading the English archive if empty',async({page})=>{
  let locale='zh';
  await page.route('**/.netlify/functions/public-journal?lang=en',r=>r.fulfill({
    json:{language:locale,revision:1,tormie:true,notes:locale==='zh'?[first]:[]},
  }));
  await page.goto('/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook');
  await expect(book.locator('.nb-retry')).toBeVisible();
  await expect(book.locator('article')).toHaveCount(0);
  locale='en';
  await book.locator('.nb-retry').click();
  await expect(book.locator('[data-current] .nb-body')).toBeVisible();
  await expect(book.locator('select')).toHaveValue(/^\/growth\/posts\//);
  await expect(book.locator('.nb-discuss summary')).toHaveCount(0);
  await expect(book).not.toContainText(first.text);
});

test('long January text uses a regular system face with no inline weight changes',async({page})=>{
  await page.route('**/.netlify/functions/public-journal?lang=zh',r=>r.fulfill({status:503}));
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook');
  await book.locator('select').selectOption('/zh/growth/posts/2026-01-thought-notes/');
  const card=book.locator('ol button').first();
  await expect(card).toContainText('科技制度文化三角财富观');
  await card.click();
  const body=book.locator('[data-current] .nb-body');
  await expect(body).toContainText('我有在想');
  await expect(body).toHaveCSS('font-weight','400');
  await expect(body).not.toHaveCSS('font-family',/Noto Serif|Songti|Georgia/);
  await expect(body.locator('*')).toHaveCount(0);
});

test('next on a long final entry brings the continuation status and retry into view',async({page})=>{
  let fail!:()=>void;
  const pending=new Promise<void>(r=>{fail=r;});
  await page.route('**/.netlify/functions/public-journal?lang=zh',r=>r.fulfill({
    json:{language:'zh',revision:1,notes:[{...first,text:'阅读长文。'.repeat(300)}]},
  }));
  await page.route('**/2026-10-thought-notes/',async r=>{await pending;await r.fulfill({status:503});});
  await page.goto('/zh/');
  await page.locator('.study-notebook').click();
  const book=page.locator('#notebook');
  try {
    await book.locator('.nb-next').click();
    await expect(book.locator('.nb-tail [role=status]')).toBeInViewport();
  } finally { fail(); }
  await expect(book.locator('.nb-retry-month')).toBeInViewport();
  await expect(book.locator('.nb-body')).toBeAttached();
});
