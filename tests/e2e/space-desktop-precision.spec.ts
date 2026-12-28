import { test, expect, type Locator, type Page } from '../helpers/frozen-site';
import { dragRoomTouch } from '../helpers/room-interaction';

test.use({
  channel:'chromium',reducedMotion:'reduce',
  launchOptions:{args:process.platform==='darwin'&&process.env.SPACE_SOFTWARE_QA!=='1'
    ? ['--enable-gpu','--use-angle=metal']
    : ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']},
});

async function enter(page:Page, path:string) {
  test.setTimeout(90_000);
  await page.addInitScript(()=>localStorage.setItem('space:cafe:onboarding:v1','seen'));
  await page.goto(path);
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
  await page.locator('[data-room-desk]').click();
  await expect(page.locator('[data-finder-home]')).toBeVisible();
}

async function box(el:Locator) {
  const rect=await el.boundingBox();
  if(!rect)throw new Error('Expected a visible '+el);
  return rect;
}
async function drag(page:Page,handle:Locator,dx:number,dy:number,cancel=false) {
  const b=await box(handle),x=b.x+b.width/2,y=b.y+b.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:4});
  if(cancel)await page.keyboard.press('Escape');
  await page.mouse.up();
}
async function inside(panel:Locator,surface:Locator) {
  const p=await box(panel),s=await box(surface);
  expect(p.x-s.x).toBeGreaterThanOrEqual(7);
  expect(p.y-s.y).toBeGreaterThanOrEqual(7);
  expect(s.x+s.width-p.x-p.width).toBeGreaterThanOrEqual(7);
  expect(s.y+s.height-p.y-p.height).toBeGreaterThanOrEqual(7);
}

test('four shortcuts return on the bare desktop and share the Dock state',async({page,isMobile})=>{
  test.skip(isMobile,'Multi-window desktop');
  await page.setViewportSize({width:1024,height:680});
  await enter(page,'/space/');
  const finder=page.locator('[data-space-window="welcome"]');
  const icons=page.locator('[data-mac-desktop-icons]');
  const list=icons.locator('button');
  await expect(list).toHaveCount(4);
  for(const [width,height] of [[1024,680],[1001,640],[1180,730],[1440,900]]) {
    await page.setViewportSize({width,height});
    await expect(icons).toBeHidden();
    await expect.poll(async()=>{
      const win=await box(finder);
      return Math.abs(win.x+win.width/2-width/2);
    }).toBeLessThanOrEqual(1);
    if(width===1024)expect(await finder.locator('[data-window-body]').evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
    await page.locator('[data-mac-menu="window"]').click();
    await page.locator('[data-mac-panel="window"] [data-space-show-desktop]').click();
    await expect(icons).toBeVisible();
    expect(await list.evaluateAll(nodes=>nodes.every(n=>{
      const b=n.getBoundingClientRect();
      return n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    }))).toBe(true);
    if(width!==1440)await page.locator('[data-space-dock] [data-open="welcome"]').click();
  }
  await list.first().focus();
  await page.keyboard.press('ArrowUp');
  await expect(list.last()).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await expect(list.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-product-home]')).toBeVisible();
  await expect(icons).toBeHidden();
  await expect(list.nth(1)).toHaveAttribute('data-active','');
  await expect(page.locator('[data-space-dock] [data-open="products"]')).toHaveAttribute('data-active','');
  await page.locator('[data-space-window="products"] [data-window-action="minimize"]').click();
  await expect(icons).toBeVisible();
  await expect(list.nth(1)).toHaveAttribute('data-running','');
  await expect(list.nth(1)).not.toHaveAttribute('data-active','');
});

test('framed popups track the pointer in screen pixels, restore and stay on the glass',async({page,isMobile})=>{
  test.skip(isMobile,'Multi-window desktop');
  await page.setViewportSize({width:1440,height:900});
  await enter(page,'/zh/space/');
  await page.locator('[data-mac-menu="view"]').click();
  await page.locator('[data-mac-panel="view"] [data-computer-display="framed"]').click();
  const screen=page.locator('.jiangnan-workspace[data-surface="computer"]');
  await expect(screen).toBeVisible();
  await page.keyboard.press('Control+k');
  const search=page.locator('[data-space-search]'),grip=search.locator('.space-dialog-grip');
  const input=search.locator('input');
  await expect(input).toBeFocused();
  const start=await box(search);
  expect(start.width).toBeLessThan((await box(screen)).width*.85);
  await drag(page,grip,88,26);
  expect((await box(search)).x-start.x).toBeCloseTo(88,0);
  expect((await box(search)).y-start.y).toBeCloseTo(26,0);
  await expect(input).toBeFocused();
  await drag(page,grip,-65,18,true);
  expect((await box(search)).x-start.x).toBeCloseTo(88,0);
  await grip.focus();
  await grip.press('ArrowLeft');
  expect((await box(search)).x-start.x).toBeCloseTo(76,0);
  await grip.press('Home');
  expect(await box(search)).toEqual(start);
  await input.fill('zzzz-no-result-zzzz');
  await drag(page,grip,400,350);
  await inside(search,screen);
  await input.fill('');
  await expect.poll(async()=>(await box(search)).height).toBeCloseTo(start.height,0);
  await inside(search,screen);
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await page.keyboard.press('Control+k');
  expect(await box(search)).toEqual(start);
  await search.locator('[data-space-search-close]').click();
  const drive=page.locator('[data-case-control="drive-lip"]');
  await drive.click();
  const apps=page.locator('[data-space-launchpad]');
  const grid=apps.locator('[data-space-launchpad-list]');
  await expect(grid.locator('[data-launchpad-app]')).toHaveCount(13);
  expect(await grid.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
  for(const [width,height] of [[1001,640],[1001,620],[1440,900]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>grid.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
  }
  await drag(page,apps.locator('.space-dialog-grip'),-520,-100);
  await inside(apps,screen);
  await apps.locator('[data-space-launchpad-close]').click();
  await expect(drive).toBeFocused();
  await page.locator('[data-mac-menu="window"]').click();
  await page.locator('[data-mac-panel="window"] [data-space-overview-trigger]').click();
  const all=page.locator('[data-space-overview]');
  await drag(page,all.locator('h2'),200,160);
  await inside(all,screen);
  await all.locator('[data-space-overview-close]').click();
  await page.keyboard.press('Control+j');
  const agent=page.locator('[data-space-window="agent"]'),bar=agent.locator('.space-dialog-grip');
  await expect(bar).toBeVisible();
  const origin=await box(agent);
  await drag(page,bar,80,-42);
  expect((await box(agent)).x-origin.x).toBeCloseTo(80,0);
  await inside(agent,screen);
  await bar.dblclick();
  expect((await box(agent)).x).toBeCloseTo(origin.x,0);
  await drag(page,bar,-60,-30);
  await page.setViewportSize({width:1180,height:760});
  await expect.poll(()=>agent.evaluate(e=>(e as HTMLElement).style.translate)).toBe('');
  await inside(agent,screen);
  await page.locator('[data-case-control="power-seat"]').click();
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-world-mode','roam');
  await expect(drive).toBeHidden();
});

test('single-window search keeps touch scrolling and a reachable close button',async({page,isMobile})=>{
  test.skip(!isMobile,'Touch layout');
  await enter(page,'/zh/space/');
  await page.locator('[data-finder-home] [data-space-search-trigger]').tap();
  const dialog=page.locator('[data-space-search]'),results=dialog.locator('[data-space-search-results]');
  await expect(dialog.locator('.space-dialog-grip')).toBeHidden();
  const b=await box(results),x=b.x+b.width/2;
  await dragRoomTouch(page,{x,y:b.y+b.height*.8},{x,y:b.y+b.height*.3});
  await expect.poll(()=>results.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await dialog.locator('[data-space-search-close]').tap();
  await expect(dialog).toBeHidden();
  await page.locator('[data-mac-menu="view"]').tap();
  await page.locator('[data-mac-panel="view"] [data-computer-display="framed"]').tap();
  const drive=page.locator('[data-case-control="drive-lip"]');
  const power=page.locator('[data-case-control="power-seat"]');
  await expect(drive).toBeVisible();
  const d=await box(drive),p=await box(power);
  const target=await power.evaluate(el=>{
    const style=getComputedStyle(el,'::before');
    return [parseFloat(style.left),parseFloat(style.width),parseFloat(style.height)];
  });
  expect(target[1]).toBeGreaterThanOrEqual(44);
  expect(target[2]).toBeGreaterThanOrEqual(44);
  expect(p.x+target[0]-target[1]/2).toBeGreaterThan(d.x+d.width);
  await drive.tap();
  const grid=page.locator('[data-space-launchpad-list]');
  expect((await box(grid)).height).toBeGreaterThan(120);
  await grid.locator('[data-launchpad-app="products"]').tap();
  await expect(page.locator('[data-product-home]')).toBeVisible();
  await page.touchscreen.tap(p.x+target[0],p.y+p.height/2+15);
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-world-mode','roam');
});
