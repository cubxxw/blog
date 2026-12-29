import {test,expect,type Page} from './frozen-site';
// A real room can cold-start again after language navigation or reload.
// Budget the whole journey while preserving the original per-operation cap.
export async function reserveWorldJourney(page:Page,timeout=90_000) {
  const info=test.info();
  if(info.timeout>0&&info.timeout<timeout)info.setTimeout(timeout);
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(30_000);
  // These legacy contracts intentionally exercise the two navigable 3D rooms.
  // The Jiangnan default has its own geometry, navigation and interaction suite.
  await page.addInitScript(()=>{if(!localStorage.getItem('space:cafe:theme:v2'))localStorage.setItem('space:cafe:theme:v2','coast');});
}
export async function enterWorkspace(page:Page) {
  await reserveWorldJourney(page);
  await page.waitForFunction(()=>{const d=document.querySelector<HTMLElement>('[data-bear-workspace]')?.dataset;return d?.ready==='true'&&(d.worldFailed==='true'||(Number(d.worldFrames)>0&&!d.worldLoading&&d.bootState==='complete'));},undefined,{timeout:30_000});
  if(await page.locator('[data-bear-workspace]').getAttribute('data-world-failed')==='true'&&await page.locator('[data-boot-skip]').isVisible())await page.locator('[data-boot-skip]').click();
  if(await page.locator('[data-bear-workspace]').getAttribute('data-cafe-mode')!=='desktop'){
    await page.keyboard.press('Control+k');
    await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-cafe-mode','desktop');
    await page.locator('[data-space-search-close]').click();
  }
  // These contracts inspect the native reading surface; the physical monitor
  // has a separate exact-input/whole-bezel suite.
  if(await page.locator('[data-bear-workspace]').getAttribute('data-computer-view')==='framed'){
    // Change the fixture's presentation without taking focus from its entry
    // route. Dedicated classic-Mac cases exercise the real menu hit targets.
    await page.locator('[data-mac-panel="view"] [data-computer-display="expanded"]').evaluate((el:HTMLButtonElement)=>el.click());
    await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-computer-view','expanded');
  }
}
