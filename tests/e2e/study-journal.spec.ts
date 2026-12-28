import {test,expect} from '../helpers/frozen-site';

test.use({reducedMotion:'reduce',launchOptions:{args:['--disable-webgl']}});

for (const locale of ['zh','en']) {
  const base=locale==='zh'?'/zh/':'/';
  test(locale+' profile bookmark keeps the profile and opens an accessible companion',async({page})=>{
    await page.setViewportSize(locale==='zh'?{width:1440,height:900}:{width:390,height:844});
    let requests=0;
    await page.route('**/.netlify/functions/public-journal',route=>{requests++;return route.fulfill({json:{revision:0,notes:[]}});});
    await page.goto(base+'projects/?profile=about');
    const profile=page.locator('[data-finder-view="profile"]');
    const mark=profile.locator('[data-bear-bookmark]');
    await expect(page.locator('[data-space-window="welcome"] [data-window-drag]')).toHaveCount(1);
    await profile.locator('.field-photo').click();
    await expect(profile.locator('.field-photo')).toHaveAttribute('aria-pressed','true');
    await mark.click();
    const agent=page.locator('[data-space-window="agent"]');
    await expect(agent.locator('[data-agent-input]')).toBeFocused();
    const a=(await agent.boundingBox())!, p=(await profile.boundingBox())!;
    if (locale==='zh') expect(a.x-p.x-p.width).toBeGreaterThanOrEqual(18);
    else expect(a.y-p.y).toBeGreaterThan(42);
    await page.keyboard.press('Escape');
    await expect(mark).toBeFocused();
    await expect(agent).toBeHidden();
    await expect(profile.locator('.field-photo')).toHaveAttribute('aria-pressed','true');
    expect(requests).toBe(0);
    await profile.locator('[data-profile-target="thoughts"]').click();
    await expect(profile.locator('[data-journal-status]')).toContainText(locale==='zh'?'还没有':'No notes');
    await expect(profile.locator('[data-monthly-note]')).toHaveCount(3);
    await expect(profile.locator('[data-monthly-note]').first()).toHaveAttribute('href',new RegExp('^'+base+'growth/posts/'));
  });
  test(locale+' public notes handle edits, two question paths and withdrawal',async({page})=>{
    const id='b7b91a8b-3e41-4294-b138-60846771a863';
    let revision=1, posted:unknown;
    await page.route('**/.netlify/functions/public-journal',route=>route.fulfill({json:{
      tormie:true,revision,notes:revision===4?[]:[...(revision===3?[{id:'00000000-0000-0000-0000-000000000002',published:'2026-11-04T12:00:00Z',text:'another'}]:[]),{id,published:'2026-11-03T12:00:00Z',text:revision===1?'<b>note</b>':'edited'}],
    }}));
    await page.route('**/.netlify/functions/ask-journal',route=>{
      posted=route.request().postDataJSON();
      return route.fulfill({json:{answer:'<b>answer</b>'}});
    });
    await page.goto(base+'projects/#thoughts');
    const list=page.locator('[data-journal-entries]');
    await expect(list).toContainText('<b>note</b>');
    await expect(list.locator('b')).toHaveCount(0);
    revision=2;
    await page.locator('[data-refresh-journal]').click();
    await expect(list).toContainText('edited');
    await list.locator('summary').click();
    await list.locator('textarea').fill('Why?');
    revision=3;
    await page.locator('[data-refresh-journal]').click();
    await expect(list.locator('li')).toHaveCount(2);
    await expect(list.locator('textarea:visible')).toHaveValue('Why?');
    await list.locator('[type=submit]:visible').click();
    await expect(list).toContainText('Tormie · <b>answer</b>');
    expect(posted).toEqual({question:'Why?',revision:3,id,language:locale});
    const ask=list.locator('[data-open=agent]').last();
    await ask.click();
    await expect(page.locator('[data-agent-input]')).toHaveValue(/#b7b91a8b/);
    await page.locator('[data-agent-input]').fill('An unsent draft');
    await page.keyboard.press('Escape');
    await expect(ask).toBeFocused();
    await ask.click();
    await expect(page.locator('[data-agent-input]')).toHaveValue('An unsent draft');
    await page.keyboard.press('Escape');
    revision=4;
    await page.locator('[data-refresh-journal]').click();
    await expect(list.locator('li')).toHaveCount(0);
  });
}
test('the homepage companion moves on desktop and docks on phones without remounting the study',async({page})=>{
  await page.goto('/zh/');
  const mark=page.locator('#hp-bear-ai [data-bear-bookmark]');
  const chat=page.locator('#hp-bear-popover');
  await mark.click();
  const viewport=page.viewportSize()!;
  if (viewport.width<=700) {
    await expect(chat).toBeVisible();
    await expect(chat.locator('#hp-chat-side')).toBeHidden();
    expect(await chat.evaluate(el=>el.matches(':modal'))).toBe(true);
    const rect=(await chat.boundingBox())!;
    expect(rect.width).toBeCloseTo(viewport.width,0);
    expect(rect.y+rect.height).toBeCloseTo(viewport.height,0);
  } else {
    await expect(page.locator('#hp-avatar-btn')).toBeVisible();
    const x=(await chat.boundingBox())!.x;
    await chat.locator('#hp-chat-side').click();
    expect((await chat.boundingBox())!.x).toBeLessThan(x-200);
  }
  await chat.locator('#hp-chat-close').click();
  await expect(mark).toBeFocused();
});

test('the desktop stylesheet retries a dropped connection once and keeps its integrity check',async({page})=>{
  const urls:string[]=[];
  await page.route(/\/css\/bear-os\.min\.[0-9a-f]+\.css(?:\?.*)?$/,route=>{
    urls.push(route.request().url());
    return urls.length===1 ? route.abort('connectionclosed') : route.fallback();
  });
  await page.route('**/.netlify/functions/public-journal',route=>route.fulfill({json:{revision:0,notes:[]}}));
  await page.goto('/zh/projects/#thoughts');
  const css=page.locator('link[rel="stylesheet"][href*="/css/bear-os.min."]');
  await expect(css).toHaveAttribute('integrity',/^sha256-/);
  await expect.poll(()=>urls.length).toBe(2);
  await expect(page.locator('.space-window-layer')).toHaveCSS('position','absolute');
  expect(urls).toEqual([urls[0],urls[0]+'?retry=1']);
  expect(await css.evaluate((el:HTMLLinkElement)=>el.onerror===null)).toBe(true);
  await expect(page.locator('[data-finder-view="profile"] [data-bear-bookmark]')).toBeVisible();
});
