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
