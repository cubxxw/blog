import {test, expect} from '../helpers/frozen-site';

test.use({reducedMotion:'reduce',channel:'chromium',launchOptions:{
  args:process.platform==='darwin' && process.env.SPACE_SOFTWARE_QA!=='1'
    ? ['--enable-gpu','--use-angle=metal']
    : ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
}});
test.beforeEach(async({page})=>{
  test.setTimeout(90_000);
  await page.addInitScript(()=>localStorage.setItem('space:cafe:onboarding:v1','seen'));
});

test('legacy Space bookmarks preserve the language, query and fragment',async({page,isMobile})=>{
  const prefix=isMobile?'/':'/zh/';
  const state=isMobile?'#thoughts':'?profile=about#identity';
  await page.goto(prefix+'projects/'+state,{waitUntil:'commit'});
  await expect(page).toHaveURL(prefix+'space/'+state);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href','https://cubxxw.com'+prefix+'space/');
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-ready','true',{timeout:30_000});
  await expect(page.locator('[data-space-window="welcome"]')).toBeVisible();
});

test('Space navigation opens the shelf, paper journal and real computer in place',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:640});
  const prefix=isMobile?'/':'/zh/';
  await page.goto(prefix+'space/');
  const room=page.locator('[data-bear-workspace]'),bar=room.locator('[data-room-bar]');
  await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
  await expect(room).toHaveAttribute('data-world-travel','false');
  await expect(page.locator('.space-cafe__brand')).toHaveAttribute('href',prefix);
  await expect(bar.locator('[data-room-name]')).toHaveText(isMobile?'Jiangnan at Night':'江南夜雨');
  for(const control of await bar.locator('button').all()){
    expect(await control.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight && r.width>=44 && r.height>=44
        && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })).toBe(true);
  }
  const keyboardObject=room.locator('.jiangnan-object-controls [data-room-object="computer"]');
  await expect(keyboardObject).toHaveCSS('pointer-events','none');
  await keyboardObject.focus();
  await expect(keyboardObject).toHaveCSS('pointer-events','auto');
  await expect(bar).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(bar).toBeVisible();
  const view=bar.locator('[data-cafe-picker]');
  await view.click();
  await expect(page.locator('[data-cafe-choices] button')).toHaveCount(7);
  await page.keyboard.press('Escape');
  await expect(view).toBeFocused();
  await bar.locator('[data-room-library]').click();
  await expect(room).toHaveAttribute('data-world-inspect','books');
  await expect(bar).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(bar).toBeVisible();
  const journal=bar.locator('[data-paper-journal]');
  await journal.click();
  await expect(room.locator('[data-desk-journal]')).toBeVisible();
  await expect(room).toHaveAttribute('data-cafe-mode','cafe');
  await page.keyboard.press('Escape');
  await expect(journal).toBeFocused();
  await bar.locator('[data-room-desk]').click();
  await expect(room).toHaveAttribute('data-world-mode','workspace');
  await expect(bar).toBeHidden();
  await expect(room.locator('[data-space-dock]')).toBeVisible();
});

test('the study folds into the localized home and reopens the same room', async ({page, isMobile}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const prefix = isMobile ? '/' : '/zh/';
  await page.goto(prefix + 'space/');
  const room = page.locator('[data-bear-workspace]');
  await expect(room).toHaveAttribute('data-world-ready', 'true', {timeout: 30000});
  const original = await room.elementHandle();
  const brand = page.locator('.space-cafe__brand');
  const home = page.frameLocator('.space-listening-page iframe');
  const doorway = home.locator('.study-caption a');
  for (const exit of ['link','key']) {
    await brand.click();
    await expect(page).toHaveURL(prefix);
    await expect(doorway).toBeVisible();
    await expect(page.locator('.space-listening-page')).not.toHaveAttribute('data-study-pending','');
    await expect(page.locator('html')).not.toHaveAttribute('data-study-shot','return');
    await expect(home.locator('.study-flight')).toHaveCount(0);
    if (exit === 'link') await doorway.click();
    else await doorway.press('Escape');
    await expect(page).toHaveURL(prefix + 'space/');
    await expect(room).toHaveAttribute('data-room-page-open','false');
    await expect(page.locator('.space-listening-page')).toBeHidden();
    expect(await room.evaluate((node, previous) => node === previous, original)).toBe(true);
  }
});

test('a slow return never exposes the empty frame and can be cancelled', async ({page, isMobile}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const prefix = isMobile ? '/' : '/zh/';
  await page.goto(prefix + 'space/');
  const room = page.locator('[data-bear-workspace]');
  await expect(room).toHaveAttribute('data-world-ready','true',{timeout:30000});
  let resume!: () => void;
  const held = new Promise<void>(resolve => { resume = resolve; });
  await page.route(url => url.pathname === prefix, async route => {
    await held;
    await route.continue().catch(() => {});
  });
  try {
    await page.locator('.space-cafe__brand').click();
    const layer = page.locator('.space-listening-page');
    // Cover the old 1.25s timeout while the network is deliberately held.
    await page.waitForTimeout(1600);
    await expect(layer).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(layer.locator('iframe')).toBeHidden();
    await expect(room).toBeVisible();
    await layer.getByRole('button', {name: /取消|Cancel/}).click();
    await expect(page).toHaveURL(prefix+'space/');
    await expect(layer).toBeHidden();
    await expect(room).toHaveAttribute('data-room-page-open','false');
  } finally {
    resume();
  }
});
