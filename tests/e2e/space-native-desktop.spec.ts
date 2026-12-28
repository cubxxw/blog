import {test, expect, type Locator, type Page} from '../helpers/frozen-site';
import {enterWorkspace} from '../helpers/space-entry';

// Exercise the same HTML controls without a GPU. The projected 3D screen has
// its own coverage in space-classic-mac and space-arrangement-contracts.
test.use({channel:'chromium', reducedMotion:'reduce'});
test.beforeEach(async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'These gestures require a mouse and a wide workspace.');
  await page.setViewportSize({width:1440,height:960});
  await page.addInitScript(() => {
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,type:string,...args:unknown[]) {
      if (type.includes('webgl')) return null;
      return Reflect.apply(original,this,[type,...args]);
    } as typeof original;
  });
  await page.goto('/zh/space/');
  await enterWorkspace(page);
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-world-failed','true');
});

async function point(page:Page, control:Locator) {
  const rect=await control.boundingBox();
  if (!rect) throw new Error('Expected a visible control');
  const x=rect.x+rect.width/2, y=rect.y+rect.height/2;
  await page.mouse.move(x,y);
  return {x,y};
}

test('a held menu press follows the pointer, then activates one item on release',async ({page}) => {
  await point(page,page.locator('[data-mac-menu="file"]'));
  await page.mouse.down();
  await expect(page.locator('[data-mac-panel="file"]')).toBeVisible();
  await point(page,page.locator('[data-mac-menu="view"]'));
  const dark=page.locator('[data-mac-theme="dark"]');
  await expect(dark).toBeVisible();
  await point(page,dark);
  await expect(dark).toHaveAttribute('data-mac-highlighted', /.*/);
  await page.mouse.up();
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-theme','dark');
  await expect(dark).toBeHidden();
  await page.screenshot({path:test.info().outputPath('finder-dark.png')});
});

test('the overview and Dock keep the same live browser document and editing state',async ({page}) => {
  const browser=page.locator('[data-space-dock] [data-open="browser"]');
  await browser.click();
  await page.locator('[data-browser-visit][href="/zh/articles/"]').click();
  const frame=page.locator('[data-browser-content] iframe');
  await expect(frame).toBeVisible();
  const original=await frame.elementHandle();
  const address=page.locator('[data-browser-address]');
  const url=await address.inputValue();
  expect(url).toContain('/zh/articles/');
  await page.locator('[data-mac-menu="window"]').click();
  await page.locator('[data-mac-panel="window"] [data-space-overview-trigger]').click();
  await page.locator('[data-overview-id="browser"]').click();
  await expect(frame).toBeVisible();
  await browser.click({button:'right'});
  await page.locator('.space-dock-menu button').nth(1).click();
  await expect(frame).toBeHidden();
  await browser.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(frame).toBeVisible();
  expect(await frame.evaluate((el,saved)=>el===saved,original)).toBe(true);
  await expect(address).toHaveValue(url);
  await address.fill('unsent');
  await address.press('Escape');
  await expect(address).toHaveValue(url);
});

test('a corner resize keeps opposite edges fixed and Escape cancels a snap preview',async ({page}) => {
  const finder=page.locator('[data-space-window="welcome"]');
  const before=(await finder.boundingBox())!;
  const corner=await point(page,finder.locator('[data-window-resize="nw"]'));
  await page.mouse.down();
  await page.mouse.move(corner.x+120,corner.y+60,{steps:4});
  await page.mouse.up();
  const after=(await finder.boundingBox())!;
  expect(after.width).toBeCloseTo(before.width-120,0);
  expect(after.height).toBeCloseTo(before.height-60,0);
  expect(after.x+after.width).toBeCloseTo(before.x+before.width,0);
  expect(after.y+after.height).toBeCloseTo(before.y+before.height,0);
  const bar=finder.locator('[data-window-drag]');
  await point(page,bar);
  await page.mouse.down();
  await page.mouse.move(4,220,{steps:5});
  await expect(page.locator('[data-space-snap]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('[data-space-snap]')).toBeHidden();
  expect(await finder.boundingBox()).toEqual(after);
  await bar.dblclick();
  expect((await finder.boundingBox())!.width).toBeGreaterThan(before.width);
  const grab=await point(page,bar);
  await page.mouse.down();
  await page.mouse.move(grab.x+36,grab.y+140,{steps:4});
  await page.mouse.up();
  expect((await finder.boundingBox())!.width).toBeCloseTo(after.width,0);
});

test('short menus stay above the Dock and a hidden desktop measures its layout on Lab return',async ({page}) => {
  await page.setViewportSize({width:1200,height:320});
  await page.locator('[data-mac-menu="go"]').click();
  const contact=page.locator('[data-mac-panel="go"] [data-open="contact"]');
  await contact.scrollIntoViewIfNeeded();
  await contact.click({timeout:5000});
  await expect(page.locator('[data-space-window="contact"]')).toBeVisible();
  await page.locator('[data-space-menu-trigger]').click();
  await page.locator('#space-menu [data-product-view-button="lab"]').click();
  await page.setViewportSize({width:1340,height:780});
  const workspace=page.locator('[data-bear-workspace]');
  await expect(workspace).toBeHidden();
  // Allow the resize debounce to run while the desktop has no rendered width.
  await page.waitForTimeout(160);
  await page.locator('[data-product-view-button="bear"]').click();
  await expect(workspace).toHaveAttribute('data-workspace-layout','windows');
  await expect(page.locator('[data-space-window="contact"] [data-window-action="maximize"]')).toBeEnabled();
});

test('Spotlight reserves modified Enter and opens a result on plain Enter',async ({page}) => {
  await page.keyboard.press('Control+k');
  const field=page.locator('[data-space-search-input]');
  await field.fill('笔记');
  await expect(page.locator('[data-search-app]').first()).toBeVisible();
  await field.press('Shift+Enter');
  await expect(field).toBeFocused();
  await field.press('Enter');
  await expect(field).toBeHidden();
});

test('in-page history follows the local URL and keeps the same form through anchor navigation',async ({page}) => {
  await page.route('**/zh/articles/',route=>route.fulfill({contentType:'text/html',body:`
    <button onclick="history.replaceState(null,'','?cat=travel')">Filter</button>
    <input aria-label="Draft">
    <a href="#itinerary">Itinerary</a><section id="itinerary">Stops</section>
  `}));
  await page.locator('[data-space-dock] [data-open="browser"]').click();
  await page.locator('[data-browser-visit][href="/zh/articles/"]').click();
  const content=page.locator('[data-browser-content]');
  const frame=content.locator('iframe').contentFrame();
  const address=page.locator('[data-browser-address]');
  const external=page.locator('[data-browser-external]');
  await expect(frame.getByRole('button')).toBeVisible();
  await content.focus();
  await page.keyboard.press('p');
  await expect(page.locator('[data-space-search]')).toBeHidden();
  await frame.getByRole('button').click();
  await expect(address).toHaveValue(/articles\/\?cat=travel$/);
  await expect(external).toHaveAttribute('href',/articles\/\?cat=travel$/);
  const draft=frame.getByRole('textbox');
  await draft.fill('My plans for tomorrow');
  await frame.getByRole('link').click();
  await expect(address).toHaveValue(/travel#itinerary$/);
  await page.locator('[data-browser-back]').click();
  await expect(address).toHaveValue(/travel$/);
  await expect(draft).toHaveValue('My plans for tomorrow');
  await page.locator('[data-browser-forward]').click();
  await expect(address).toHaveValue(/travel#itinerary$/);
  await expect(draft).toHaveValue('My plans for tomorrow');
});

test('contact actions keep draft text out of the desktop browser',async({page})=>{
  await page.evaluate(()=>(window as any).BearSpace.execute('open',{app:'contact'}));
  await page.locator('[data-message-draft]').fill('Local draft');
  const link=page.locator('[data-contact-github]');
  // Observe the decision after the workspace handler but before the default
  // navigation. Do not send the test text to any external service.
  expect(await link.evaluate(node=>{
    let handled;
    document.addEventListener('click',event=>{
      handled=event.defaultPrevented;
      event.preventDefault();
    },{once:true});
    (node as HTMLAnchorElement).click();
    return handled;
  })).toBe(false);
  await expect(page.locator('[data-space-browser]')).toHaveCount(0);
  await expect(page.locator('[data-message-draft]')).toHaveValue('Local draft');
});
