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
  await expect(bar.locator('[data-room-name]')).toHaveText(isMobile?'Seasons in Jiangnan':'江南四季');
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
  await expect(page.locator('[data-cafe-choices] button')).toHaveCount(3);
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
  let resume!: () => void;
  const held = new Promise<void>(resolve => { resume = resolve; });
  let visits = 0;
  // Hold the initial preparation too. The first click must join that same GET.
  await page.route(url => url.pathname === prefix, async route => {
    visits++;
    await held;
    await route.continue().catch(() => {});
  });
  try {
    await page.goto(prefix + 'space/', {waitUntil:'domcontentloaded'});
    const room = page.locator('[data-bear-workspace]');
    await expect(room).toHaveAttribute('data-world-ready','true',{timeout:30000});
    await page.locator('.space-cafe__brand').click();
    const layer = page.locator('.space-listening-page');
    // Cover the old 1.25s timeout while the network is deliberately held.
    await page.waitForTimeout(1600);
    await expect(layer).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(layer.locator('iframe')).toBeHidden();
    await expect(room).toBeVisible();
    expect(visits).toBe(1);
    await layer.getByRole('button', {name: /取消|Cancel/}).click();
    await expect(page).toHaveURL(prefix+'space/');
    await expect(layer).toBeHidden();
    await expect(room).toHaveAttribute('data-room-page-open','false');
  } finally {
    resume();
  }
});

test('six offline study round trips keep one home, canvas and navigation per click', async ({page, isMobile}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const prefix = isMobile ? '/' : '/zh/';
  let visits = 0;
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if (r.isNavigationRequest() && new URL(r.url()).pathname === prefix) visits++;
  });
  await page.goto(prefix+'space/');
  const room = page.locator('[data-bear-workspace]');
  await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:30000});
  const canvas = page.locator('.space-world__canvas');
  const original = await canvas.elementHandle();
  await canvas.evaluate(node => node.addEventListener('webglcontextlost', () => node.setAttribute('data-lost','')));
  const layer = page.locator('.space-listening-page');
  const child = page.frameLocator('.space-listening-page iframe');
  const study = child.locator('.study-window[data-ready]');
  const prepared = await study.elementHandle();
  const door = child.locator('.study-caption a');
  const idle = () => expect(page.locator('html[data-study-shot]')).toHaveCount(0);
  await page.context().setOffline(true);
  try {
    for (let i=0; i<6; i++) {
      if (i===4) await page.emulateMedia({reducedMotion:'reduce'});
      const before = await page.evaluate(() => history.length);
      await page.locator('.space-cafe__brand').click();
      await expect(door).toBeVisible();
      await idle();
      await expect(page).toHaveURL(prefix);
      expect(await study.evaluate((node, first) => node===first, prepared)).toBe(true);
      const frames = await room.getAttribute('data-world-frames');
      if (i===0) {
        await page.waitForTimeout(150);
        expect(await room.getAttribute('data-world-frames')).toBe(frames);
      }
      if (i===1) {
        // Browser traversal must retire the current handoff without a new GET.
        await page.goBack();
        await expect(layer).toBeHidden();
        await page.goForward();
        await expect(door).toBeVisible();
        await idle();
      }
      if (i===2) {
        await door.press('Escape');
        await page.keyboard.press('Escape');
      } else await door.click();
      await expect(page).toHaveURL(prefix+'space/');
      await expect(layer).toBeHidden();
      await idle();
      expect(await page.evaluate(() => history.length)).toBe(before+2);
      expect(await canvas.evaluate((node, first) => node===first, original)).toBe(true);
      await expect(canvas).not.toHaveAttribute('data-lost','');
    }
    expect(visits).toBe(1);
    expect(errors).toEqual([]);
  } finally {
    await page.context().setOffline(false);
  }
});

test.describe('English study opened directly from a Chinese browser', () => {
  test.use({locale:'zh-CN'});
  test('a prepared home preserves its language and each visit restores its own scroll', async ({page}) => {
    await page.goto('/space/');
    const room = page.locator('[data-bear-workspace]');
    await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:30000});
    const layer = page.locator('.space-listening-page');
    const home = page.frameLocator('.space-listening-page iframe').locator('.study-window[data-ready]');
    await home.waitFor({state:'attached',timeout:10000});
    expect(await home.evaluate(node => node.ownerDocument.location.pathname)).toBe('/');
    expect(await page.evaluate(() => localStorage.getItem('lang-preference'))).toBeNull();
    const scroll = () => home.evaluate(node => node.ownerDocument.defaultView!.scrollY);
    for (const y of [600,1400]) {
      await page.locator('.space-cafe__brand').click();
      await expect(home).toBeVisible();
      await expect.poll(scroll).toBe(0);
      await home.evaluate((node,y) => node.ownerDocument.defaultView!.scrollTo({top:y,behavior:'instant'}),y);
      await expect.poll(scroll).toBe(y);
      await page.keyboard.press('Escape');
      await expect(layer).toBeHidden();
    }
    await page.goBack();
    await expect(home).toBeVisible();
    await expect.poll(scroll).toBe(1400);
    await page.goBack();
    await expect(layer).toBeHidden();
    await page.goBack();
    await expect(home).toBeVisible();
    await expect.poll(scroll).toBe(600);
  });
});

for (const when of ['early','during import']) test(`a dropped engine preload recovers once (${when})`, async ({page}) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release=resolve; });
  const attempts: string[] = [];
  await page.route(url => /\/three\.module\.min\.[a-f0-9]+\.js$/.test(url.pathname),async route => {
    const query = new URL(route.request().url()).search;
    attempts.push(query);
    if(query)return route.continue();
    if(when==='during import')await held;
    await route.abort('connectionclosed');
  });
  const room = page.locator('[data-bear-workspace]');
  try {
    await page.goto('/zh/space/',{waitUntil:'commit'});
    if(when==='during import'){
      await expect(page.locator('[data-space-world-module]')).toHaveAttribute('data-requested-renderer','jiangnan',{timeout:15000});
    }
  } finally {
    release();
  }
  await expect(room).toHaveAttribute('data-world-ready','true',{timeout:30000});
  await expect(room).toHaveAttribute('data-boot-state','complete');
  await expect(room).toHaveAttribute('data-world-renderer','jiangnan');
  await expect(room.locator('.space-world__canvas')).toHaveCount(1);
  expect(attempts).toEqual(['','?retry=1']);
});

test('the cold study prepares home before room CSS and keeps the desk when the image drops', async ({page,isMobile}) => {
  const prefix = isMobile ? '/zh/' : '/';
  let release!: () => void;
  const held = new Promise<void>(resolve => { release=resolve; });
  await page.route(url => /\/(bear-os|projects-stylesheet)\.min\..*\.css$/.test(url.pathname),async route => {
    await held;
    await route.continue();
  });
  await page.route('**/images/study-window.avif',route => route.abort('connectionclosed'));
  const prepared = page.waitForRequest(r => r.isNavigationRequest() && new URL(r.url()).pathname === prefix,{timeout:12000});
  try {
    await page.goto(prefix+'space/',{waitUntil:'commit'});
    await prepared;
  } finally {
    release();
  }
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-boot-state','complete',{timeout:30000});
  await page.locator('.space-cafe__brand').click();
  const home = page.frameLocator('.space-listening-page iframe');
  const picture = home.locator('.study-picture');
  await expect(picture).toBeVisible();
  await expect(picture.locator('img')).toHaveCSS('opacity','0');
  const size = await picture.evaluate(async el => {
    const url = getComputedStyle(el).backgroundImage.match(/data:image\/avif;base64,[A-Za-z0-9+/=]+/)?.[0];
    if(!url)return null;
    const image = new Image();
    image.src = url;
    await image.decode();
    return [image.naturalWidth,image.naturalHeight];
  });
  expect(size).toEqual([300,200]);
  await home.locator('.study-caption a').click();
  await expect(page.locator('.space-listening-page')).toBeHidden();
});

test('the return shot works while home styles and nonessential scripts are stalled',async({page,isMobile})=>{
  const prefix=isMobile?'/zh/':'/';
  await page.emulateMedia({reducedMotion:'no-preference'});
  let release!:()=>void;
  const held=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/*',async route=>{
    const request=route.request();
    if(['stylesheet','script'].includes(request.resourceType()) && request.frame()!==page.mainFrame()){
      await held;
    }
    await route.fallback();
  });
  try{
    await page.goto(prefix+'space/',{waitUntil:'commit'});
    const room=page.locator('[data-bear-workspace]');
    await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:30000});
    await page.locator('.space-cafe__brand').click({noWaitAfter:true});
    const home=page.frameLocator('.space-listening-page iframe');
    const desk=home.locator('.study-view');
    await expect(desk).toBeVisible({timeout:3500});
    // The deployment minifier previously invalidated percentage-alpha
    // borders and moved the target up one pixel.
    await expect(home.locator('.header-wrapper')).toHaveCSS('border-bottom-width','1px');
    const box=await desk.boundingBox();
    expect(box!.width/box!.height).toBeCloseTo(1.5,1);
    await expect(home.locator('.hp-post-card').first()).toHaveCSS('opacity','1');
    await home.locator('.study-caption a').click({noWaitAfter:true});
    await expect(room).toHaveAttribute('data-room-page-open','false');
  }finally{
    release();
  }
});

test('a simultaneous module disconnect recovers the chosen room before a second visit',async({page})=>{
  const interrupted=new Set<string>();
  const pattern=/\/(three\.module\.min|world-jiangnan|cafe-scene|bear-workspace)\.[a-f0-9]+\.js$/;
  await page.route(url=>pattern.test(url.pathname),route=>{
    const url=new URL(route.request().url());
    const module=url.pathname.match(pattern)![1];
    if(url.search||interrupted.has(module))return route.continue();
    interrupted.add(module);
    return route.abort('connectionclosed');
  });
  await page.goto('/zh/space/',{waitUntil:'commit'});
  const room=page.locator('[data-bear-workspace]');
  await expect(room).toHaveAttribute('data-world-ready','true',{timeout:20000});
  expect(interrupted.size).toBe(4);
  await expect(room).toHaveAttribute('data-world-renderer','jiangnan');
  await expect(room.locator('.space-world__canvas')).toHaveCount(1);
  await page.locator('.space-cafe__brand').click();
  await page.frameLocator('.space-listening-page iframe').locator('.study-caption a').click();
  await expect(room).toHaveAttribute('data-room-page-open','false');
  await expect(room.locator('.space-world__canvas')).toHaveCount(1);
});

for(const slow of ['connection','response'])test(`slow room entry opens home only on demand (${slow})`,async({page})=>{
  const homes:string[]=[];
  page.on('request',request=>{
    if(request.isNavigationRequest()&&new URL(request.url()).pathname==='/zh/')homes.push(request.url());
  });
  await page.addInitScript(type=>{
    Object.defineProperty(navigator,'connection',{value:{effectiveType:type,saveData:false}});
    localStorage.setItem('space:cafe:theme:v2','coast');
  },slow==='connection'?'3g':'4g');
  if(slow==='response')await page.route('**/zh/space/',async route=>{
    // Exercise an actual slow document, even with a nominally fast link.
    await new Promise(resolve=>setTimeout(resolve,1100));
    await route.continue();
  });
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-boot-state','complete',{timeout:30000});
  expect(homes).toHaveLength(0);
  await page.locator('.space-cafe__brand').click();
  await expect(page.frameLocator('.space-listening-page iframe').locator('.study-window[data-ready]')).toBeVisible();
  expect(homes).toHaveLength(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.space-listening-page')).toBeHidden();
  await expect(page.locator('canvas.space-world__canvas')).toHaveCount(1);
});
