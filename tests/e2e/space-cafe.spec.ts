import {test,expect} from '../helpers/frozen-site';
import {enterWorkspace,reserveWorldJourney} from '../helpers/space-entry';
test.use({reducedMotion:'reduce',channel:'chromium',launchOptions:{args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader']}});
test.beforeEach(({page})=>reserveWorldJourney(page));

test.describe('Space café',()=>{
  test('the café entry offers the night room and two terrace scenes, then opens the real workspace search',async({page})=>{
    await page.goto('/zh/space/');const space=page.locator('[data-bear-workspace]');
    await expect(space).toHaveAttribute('data-ready','true');await expect(space).toHaveAttribute('data-cafe-mode','cafe');
    await expect(page.locator('[data-space-dock]')).toBeHidden();
    expect(await page.locator('[data-space-windows]').evaluate(el=>(el as HTMLElement).inert)).toBe(true);
    await expect(page.locator('[data-cafe-image]')).toHaveCount(0);
    const prints=page.locator('[data-cafe-choices] img');
    await expect(prints).toHaveCount(0);
    const compact=await page.evaluate(()=>matchMedia('(max-width:640px)').matches);
    await expect(page.locator('.space-cafe__utilities [data-cafe-picker]')).toHaveAccessibleName(compact?'换景':'换个地方');
    await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
    await expect(page.locator('button[data-cafe-theme]')).toHaveCount(3);
    await expect(prints).toHaveCount(3);
    await expect.poll(()=>prints.evaluateAll(images=>images.filter(el=>(el as HTMLImageElement).naturalWidth===480&&(el as HTMLImageElement).naturalHeight===320).length)).toBe(3);
    await expect(page.locator('[data-cafe-choices] [aria-pressed="true"]')).toBeFocused();
    expect(await page.locator('[data-cafe-dialog]').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await page.locator('button[data-cafe-theme="mountain"]').click();await expect(space).toHaveAttribute('data-cafe-theme','mountain');
    await expect(page.locator('[data-cafe-dialog]')).toBeHidden();
    await page.keyboard.press('Control+k');await expect(space).toHaveAttribute('data-cafe-mode','desktop');
    await expect(page.locator('[data-space-search]')).toBeVisible();
  });

  test('the landscape room controls stay clickable at low height',async({page})=>{
    await page.setViewportSize({width:568,height:320});await page.goto('/zh/space/');
    const space=page.locator('[data-bear-workspace]');
    await page.waitForFunction(()=>{const d=document.querySelector<HTMLElement>('[data-bear-workspace]')?.dataset;return d?.worldFailed==='true'||d?.bootState==='complete';},undefined,{timeout:30_000});
    test.skip(await space.getAttribute('data-world-failed')==='true','This engine has no WebGL; ordinary workspace fallback is tested separately.');
    await expect(space).toHaveAttribute('data-world-rendered-mode','roam');
    for(const control of ['[data-cafe-read]','[data-cafe-enter]'])expect(await page.locator(control).evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));})).toBe(true);
    await page.setViewportSize({width:568,height:480});
    await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
    const cards=page.locator('[data-cafe-choices] button');
    await expect(cards).toHaveCount(3);
    expect(await cards.evaluateAll(nodes=>nodes.every(card=>
      card.querySelector('strong')!.getBoundingClientRect().top>=card.querySelector('img')!.getBoundingClientRect().bottom
    ))).toBe(true);
    await page.keyboard.press('Escape');
    // Open the composer without sending a model request in frozen-site QA.
    await page.keyboard.press('Control+j');await expect(space).toHaveAttribute('data-cafe-mode','desktop');
    await expect(page.locator('[data-agent-input]')).toBeFocused();
    // Reproduce a queued close notification arriving after the shortcut.
    await page.locator('[data-cafe-dialog]').dispatchEvent('close');
    await expect(page.locator('[data-agent-input]')).toBeFocused();
  });

  test('an old About route can return to the room across language and reload',async({page})=>{
    await page.goto('/zh/space/?profile=about#identity');const space=page.locator('[data-bear-workspace]');
    await expect(space).toHaveAttribute('data-ready','true');await expect(space).toHaveAttribute('data-cafe-mode','desktop');
    await page.locator('[data-space-menu-trigger]').click();await page.locator('.space-menu [data-cafe-visit]').click();
    await page.locator('.space-cafe__utilities [data-cafe-picker]').click();await page.locator('button[data-cafe-theme="mountain"]').click();
    await expect(space).toHaveAttribute('data-cafe-theme','mountain');await page.locator('[data-cafe-language]').click();
    await expect(page).toHaveURL(/\/space\/$/);await expect(space).toHaveAttribute('data-cafe-mode','cafe');
    const compact=await page.evaluate(()=>matchMedia('(max-width:640px)').matches);
    await expect(page.locator('.space-cafe__utilities [data-cafe-picker]')).toHaveAccessibleName(compact?'Scenes':'Change the scene');
    await expect(page.locator('[data-cafe-name]')).toHaveText('First Light in Nagawa');await page.reload();
    await expect(space).toHaveAttribute('data-cafe-mode','cafe');await expect(space).toHaveAttribute('data-cafe-theme','mountain');
  });

  test('visiting the room preserves the exact note editor and private workspace',async({page})=>{
    await page.goto('/zh/space/');await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-ready','true');await enterWorkspace(page);
    await page.evaluate(()=>(window as unknown as {BearSpace:{execute:(name:string,args:object)=>unknown}}).BearSpace.execute('open',{app:'notes'}));
    await page.locator('[data-note-editor]').fill('A private note beside the window.');
    await page.locator('[data-note-editor]').evaluate(el=>(el as HTMLElement).dataset.instance='original');
    const snapshot=()=>page.evaluate(()=>(window as unknown as {BearSpace:{snapshot:()=>unknown}}).BearSpace.snapshot());
    const before=await snapshot();await page.locator('[data-space-menu-trigger]').click();await page.locator('.space-menu [data-cafe-visit]').click();
    expect(await snapshot()).toEqual(before);await enterWorkspace(page);
    await expect(page.locator('[data-note-editor]')).toHaveAttribute('data-instance','original');expect(await snapshot()).toEqual(before);
    await page.reload();await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-cafe-mode','cafe');await enterWorkspace(page);
    await expect(page.locator('[data-note-editor]')).toHaveValue('A private note beside the window.');
  });
});

test('a slow Atlantic view cannot replace the snow after the visitor moves',async({page})=>{
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const coast=/\/coast-vista\.[a-f0-9]+\.webp$/;
  const loading=page.waitForRequest(coast);
  await page.route(coast,async route=>{await gate;await route.continue();});
  const room=page.locator('[data-bear-workspace]');
  try{
    await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
    await loading;
    await expect(room).toHaveAttribute('data-terrace-vista','preview',{timeout:20_000});
    await expect(room).toHaveAttribute('data-world-rendered-mode','roam');
    await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
    await page.locator('button[data-cafe-theme="mountain"]').click();
    await expect(room).toHaveAttribute('data-cafe-theme','mountain');
    await expect(room).toHaveAttribute('data-terrace-vista','ready');
    await expect(page.locator('.space-world__canvas')).toHaveCount(1);
    const finished=page.waitForResponse(coast);
    release();
    await (await finished).finished();
    await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    await expect(room).toHaveAttribute('data-world-theme','mountain');
    await expect(room).toHaveAttribute('data-terrace-vista','ready');
    await expect(page.locator('[data-cafe-name]')).toHaveText('奈川雪晨');
  }finally{release();}
});

test('each room keeps its own inline print if the gallery images are unavailable',async({page})=>{
  await page.route('**/space-cafe/views/*.webp',route=>route.abort());
  await page.goto('/zh/space/');
  await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
  const prints=page.locator('[data-cafe-choices] img');
  await expect(prints).toHaveCount(3);
  await expect.poll(()=>prints.evaluateAll(images=>new Set(images.filter(img=>
    (img as HTMLImageElement).naturalWidth===96 && (img as HTMLImageElement).src.startsWith('data:image/webp')
  ).map(img=>(img as HTMLImageElement).src)).size)).toBe(3);
  await page.locator('button[data-cafe-theme="mountain"]').click();
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-cafe-theme','mountain');
});

test('the picker warms a single window request and keeps the current seat intact',async({page})=>{
  // Chromium can reclassify localhost as 3G during the preceding slow-request
  // scenario. Pin the unmetered branch just as the next test pins Save-Data.
  await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',saveData:false}}));
  const snow=/\/mountain-vista\.[a-f0-9]+\.webp$/;
  let requests=0;
  page.on('request',r=>{if(snow.test(r.url()))requests++;});
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  const room=page.locator('[data-bear-workspace]');
  await expect(room).toHaveAttribute('data-boot-state','complete');
  const pose=await room.getAttribute('data-world-pose');
  const picker=page.locator('.space-cafe__utilities [data-cafe-picker]');
  expect(requests).toBe(0);
  await picker.click();
  await expect.poll(()=>requests).toBe(1);
  await expect(room).toHaveAttribute('data-world-theme','coast');
  await page.locator('button[data-cafe-theme="coast"]').click();
  await expect(page.locator('[data-cafe-dialog]')).toBeHidden();
  expect(await room.getAttribute('data-world-pose')).toBe(pose);
  await picker.click();
  await page.locator('button[data-cafe-theme="mountain"]').click();
  await expect(room).toHaveAttribute('data-world-theme','mountain');
  await expect(room).toHaveAttribute('data-terrace-vista','ready');
  await expect(page.locator('.space-world__canvas')).toHaveCount(1);
  expect(requests).toBe(1);
});

test('on a metered connection the gallery waits for a choice before fetching scenery',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
  const requests:string[]=[];
  page.on('request',r=>{if(/\/(?:mountain-vista|jiangnan-vista-study|world-jiangnan)/.test(r.url()))requests.push(r.url());});
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
  await page.locator('button[data-cafe-theme="mountain"]').focus();
  await expect.poll(()=>page.locator('[data-cafe-choices] img').evaluateAll(list=>list.every(el=>(el as HTMLImageElement).complete))).toBe(true);
  expect(requests).toEqual([]);
  await page.locator('button[data-cafe-theme="mountain"]').click();
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-terrace-vista','ready');
  expect(requests).toHaveLength(1);
});
