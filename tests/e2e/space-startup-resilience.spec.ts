import {test,expect,type Page} from '../helpers/frozen-site';
import fs from 'node:fs/promises';
test.use({reducedMotion:'reduce',channel:'chromium',launchOptions:{args:process.platform==='darwin'&&process.env.SPACE_SOFTWARE_QA!=='1'?['--enable-gpu','--use-angle=metal']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}});
const root=(page:Page)=>page.locator('[data-bear-workspace]');
async function openNotes(page:Page){
  await page.locator('[data-mac-menu="file"]').click();
  await page.locator('[data-mac-panel="file"] [data-open="notes"]').click();
}
test.beforeEach(async({page})=>{
  test.setTimeout(60_000);
  await page.addInitScript(()=>{if(!localStorage.getItem('space:cafe:theme:v2'))localStorage.setItem('space:cafe:theme:v2','jiangnan');});
});
async function hold(page:Page,pattern:RegExp){
  let release!:()=>void;const pending=new Promise<void>(resolve=>{release=resolve;}),done:Promise<unknown>[]=[];
  await page.route(pattern,route=>{const task=(async()=>{await pending;await route.continue();})();done.push(task);return task;});
  return async()=>{release();await Promise.all(done);};
}

for(const lang of ['zh','en'])test(`a hanging primary still paints the current photograph and later restores full quality (${lang})`,async({page})=>{
  const release=await hold(page,/jiangnan-vista-study-v\d+.*\.webp/);
  try{
    await page.goto(lang==='zh'?'/zh/space/':'/space/',{waitUntil:'domcontentloaded'});
    await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:10000});
    await expect(root(page)).toHaveAttribute('data-world-vista','image-preview');
    await expect(root(page)).not.toHaveAttribute('data-world-failed');
    const observation=await page.evaluate(()=>({observedReadyMs:Math.round(performance.now()),stageTimes:[...document.querySelectorAll('[data-boot-time]')].map(node=>node.textContent),note:'Local Chromium observation, not a field percentile.'}));
    await fs.mkdir(test.info().outputDir,{recursive:true});
    await fs.writeFile(test.info().outputPath('entry-observation.json'),JSON.stringify(observation,null,2));
    const pose=await root(page).getAttribute('data-world-pose');
    await page.screenshot({path:test.info().outputPath('preview-room.png')});
    if(lang==='zh')await expect(root(page)).toHaveAttribute('data-room-diagnostics',/vista-timeout/,{timeout:9000});
    await release();await expect(root(page)).toHaveAttribute('data-world-vista','image',{timeout:10000});
    expect(await root(page).getAttribute('data-world-pose')).toBe(pose);
    await page.screenshot({path:test.info().outputPath('full-room.png')});
  }finally{await release();}
});

test('a failed primary retains the photographic room instead of failing entry',async({page})=>{
  await page.route(/jiangnan-vista-study-v\d+.*\.webp/,route=>route.fulfill({status:404,body:''}));
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:10000});
  await expect(root(page)).toHaveAttribute('data-world-vista','image-preview');
  await expect(root(page)).toHaveAttribute('data-room-diagnostics',/vista-load/);
  await expect(root(page)).not.toHaveAttribute('data-world-failed');
});

test('the high-priority primary preload is reused by the texture loader without a duplicate request',async({page})=>{
  let requests=0;const warnings:string[]=[];
  page.on('request',request=>{if(/jiangnan-vista-study-v\d+.*\.webp/.test(request.url()))requests++;});
  page.on('console',message=>{if(/preload.*credentials|credentials.*match/i.test(message.text()))warnings.push(message.text());});
  const release=await hold(page,/jiangnan-vista-study-v\d+.*\.webp/);
  try{
    await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
    await expect(root(page)).toHaveAttribute('data-world-vista','image-preview',{timeout:10000});
    await release();await expect(root(page)).toHaveAttribute('data-world-vista','image');
    expect(requests).toBe(1);expect(warnings).toEqual([]);
  }finally{await release();}
});

test('held material maps do not prevent a real room from becoming usable',async({page})=>{
  const release=await hold(page,/\/materials-v1\/.*\.jpg/);
  try{
    await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
    await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:10000});
    await expect(root(page)).toHaveAttribute('data-world-pbr-maps','0');
    await expect(page.locator('.space-world__canvas')).toBeVisible();
    await expect(root(page)).not.toHaveAttribute('data-world-failed');
  }finally{await release();}
});

test('workspace entry cancels a held renderer import and a deliberate later visit can retry',async({page})=>{
  const release=await hold(page,/\/world-jiangnan\.[a-f0-9]+\.js/);
  try{
    await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
    const action=page.locator('[data-boot-skip]');await expect(action).toBeEnabled();await action.click();
    await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop',{timeout:1500});
    await expect(page.locator('[data-space-boot]')).toBeHidden();
    await expect(root(page)).not.toHaveAttribute('data-world-failed');
    await openNotes(page);
    const note=page.locator('[data-note-editor]');await note.fill('The same note survives a late renderer.');const original=await note.elementHandle();
    await release();
    await expect(page.locator('.space-world__canvas')).toHaveCount(0);
    await expect(note).toHaveValue('The same note survives a late renderer.');
    await page.locator('[data-space-menu-trigger]').click();
    await page.locator('.space-menu [data-cafe-visit]').click();
    await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:10000});
    await expect(root(page)).toHaveAttribute('data-world-renderer','jiangnan');
    expect(await note.evaluate((node,before)=>node===before,original)).toBe(true);
  }finally{await release();}
});

test('module failure automatically opens the workspace with a classified local diagnostic',async({page})=>{
  await page.route(/\/world-jiangnan\.[a-f0-9]+\.js/,route=>route.abort('failed'));
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');
  await expect(page.locator('[data-space-boot]')).toBeHidden();
  await expect(root(page)).toHaveAttribute('data-room-diagnostics',/module-load/);
  await openNotes(page);await page.locator('[data-note-editor]').fill('Still usable.');
});

test('a held replacement renderer can also be cancelled immediately without stealing the workspace',async({page})=>{
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:10000});
  const release=await hold(page,/\/world-cafe\.[a-f0-9]+\.js/);
  try{
    await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
    await page.locator('[data-cafe-theme="coast"]').click();
    await expect(page.locator('[data-space-boot]')).toBeVisible();
    await page.locator('[data-boot-skip]').click();
    await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop',{timeout:1500});
    await openNotes(page);await page.locator('[data-note-editor]').fill('A cancelled scene switch keeps my work.');
    await release();await expect(page.locator('.space-world__canvas')).toHaveCount(0);
    await expect(page.locator('[data-note-editor]')).toHaveValue('A cancelled scene switch keeps my work.');
    await expect(root(page)).not.toHaveAttribute('data-world-failed');
  }finally{await release();}
});

test('graphics context loss restores the same editable note without another error-screen click',async({page})=>{
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:10000});
  await page.evaluate(()=>(window as any).BearSpace.execute('open',{app:'notes'}));
  const note=page.locator('[data-note-editor]');await note.fill('Keep this note and selection.');const original=await note.elementHandle();
  await page.locator('.space-world__canvas').evaluate(node=>node.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');await expect(page.locator('[data-space-boot]')).toBeHidden();
  await expect(root(page)).toHaveAttribute('data-room-diagnostics',/context-lost/);
  await expect(note).toHaveValue('Keep this note and selection.');expect(await note.evaluate((node,before)=>node===before,original)).toBe(true);
});

test('a dropped workspace module retries once with the same integrity and starts one room',async({page})=>{
  const requests:string[]=[];
  await page.route(/\/bear-workspace\.[a-f0-9]+\.js(?:\?.*)?$/,async route=>{
    const url=new URL(route.request().url());
    requests.push(url.search);
    if(!url.search)await route.abort('connectionclosed');
    else await route.continue();
  });
  await page.goto('/zh/space/');
  await expect(root(page)).toHaveAttribute('data-world-ready','true',{timeout:30000});
  await expect(root(page)).toHaveAttribute('data-boot-state','complete');
  // Chromium may fetch the original a second time when the parser reaches
  // the script after a failed preload. Only one fresh URL may be requested.
  expect(requests[0]).toBe('');
  expect(requests.filter(Boolean)).toEqual(['?retry=1']);
  const scripts=page.locator('script[src*="/bear-workspace."]');
  await expect(scripts).toHaveCount(2);
  await expect(page.locator('script[src*="/bear-workspace."][src$="?retry=1"]')).toHaveCount(1);
  const integrity=await scripts.evaluateAll(nodes=>nodes.map(n=>(n as HTMLScriptElement).integrity));
  expect(integrity[0]).toMatch(/^sha256-/);
  expect(integrity[1]).toBe(integrity[0]);
  await expect(root(page).locator('.space-world__canvas')).toHaveCount(1);
});

test('a delayed next room leaves the original door usable and a later walk succeeds',async({page})=>{
  test.setTimeout(90000);
  const release=await hold(page,/\/world-cafe\.[a-f0-9]+\.js/);
  const room=root(page);
  const walk=async()=>{
    const door=room.locator('[data-room-object="door"]');
    await door.focus();await door.press('Enter');
    await expect(room).toHaveAttribute('data-room-door-state','threshold');
    await page.keyboard.down('w');
    try{await page.waitForFunction(()=>{
      const data=document.querySelector<HTMLElement>('[data-bear-workspace]')!.dataset;
      return data.roomDoorState==='submerged'||data.cafeTheme==='coast';
    });}finally{await page.keyboard.up('w');}
  };
  try{
    await page.goto('/zh/space/');
    await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:30000});
    await walk();
    await expect(room).toHaveAttribute('data-room-diagnostics',/first-frame-timeout/,{timeout:16000});
    await expect(room).toHaveAttribute('data-room-door-state','indoor');
    await expect(room).toHaveAttribute('data-world-mode','roam');
    await expect(room).not.toHaveAttribute('data-world-failed');
  }finally{await release();}
  await expect(room).toHaveAttribute('data-cafe-theme','jiangnan');
  await walk();
  await expect(room).toHaveAttribute('data-cafe-theme','coast',{timeout:20000});
  await expect(room).toHaveAttribute('data-world-mode','roam');
  await expect(room.locator('.space-world__canvas')).toHaveCount(1);
});

for(const dropped of [false,true])test(dropped
  ? 'after engine recovery a dropped outdoor renderer can retry with the recovered engine'
  : 'after engine recovery the door and water crossing fetch one outdoor renderer',async({page})=>{
  const urls:string[]=[];
  page.on('request',request=>{
    const url=new URL(request.url());
    if(/\/world-cafe\.[a-f0-9]+\.js$/.test(url.pathname))urls.push(url.search);
  });
  await page.route(/\/three\.module\.min\.[a-f0-9]+\.js$/,route=>route.abort('connectionclosed'));
  if(dropped)await page.route(/\/world-cafe\.[a-f0-9]+\.js\?retry=engine$/,route=>route.abort('connectionclosed'));
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  const room=root(page);
  await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:20000});
  await expect(page.locator('[data-space-world-module]')).toHaveAttribute('data-engine-state','failed');
  expect(urls).toHaveLength(0);
  await room.locator('[data-room-object="door"]').press('Enter');
  await expect(room).toHaveAttribute('data-room-door-state','threshold');
  await expect.poll(()=>urls[0]).toBe('?retry=engine');
  await page.keyboard.down('w');
  try{await expect(room).toHaveAttribute('data-cafe-theme','coast',{timeout:20000});}
  finally{await page.keyboard.up('w');}
  expect(urls).toEqual(dropped?['?retry=engine','?retry=engine-2']:['?retry=engine']);
  await expect(room.locator('.space-world__canvas')).toHaveCount(1);
});

test('the saved room paints before either desktop stylesheet can finish',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>localStorage.setItem('space:cafe:theme:v2','mountain'));
  const images:string[]=[];
  page.on('request',request=>{
    if(/-vista\.|\/(?:interiors|materials)-v1\//.test(request.url()))images.push(request.url());
  });
  const release=await hold(page,/\/(?:projects-stylesheet|bear-os)\.min\.[a-f0-9]+\.css/);
  try{
    await page.goto('/zh/space/',{waitUntil:'commit'});
    await expect(page.locator('[data-boot-title]')).toHaveText('奈川雪晨');
    await expect(page.locator('[data-boot-art="mountain"]')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>performance.getEntriesByName('first-contentful-paint').length)).toBe(1);
    await expect(root(page)).toHaveAttribute('data-boot-state','loading');
    await expect(page.locator('.space-world__canvas')).toHaveCount(0);
    await page.screenshot({path:test.info().outputPath('first-paint.png')});
    expect(images).toEqual([]);
  }finally{await release();}
  await expect(root(page)).toHaveAttribute('data-boot-state','complete');
  await expect(root(page)).toHaveAttribute('data-world-theme','mountain');
});

for(const id of ['jiangnan','coast','mountain'])test(`a dropped window and desk finish recover in place (${id})`,async({page})=>{
  const view=id==='jiangnan'?/jiangnan-vista-study-v\d+.*\.webp/:new RegExp(id+'-vista\\..*\\.webp');
  const desk=/\/(materials|interiors)-v1\/wood_table_001-color\.jpg/;
  const surfaces:Record<string,RegExp>={view,desk};
  if(id==='coast')surfaces.tile=/interiors-v1\/azulejo\.webp/;
  if(id==='mountain')surfaces.mat=/interiors-v1\/rush\.webp/;
  const attempts:Record<string,string[]>={},expected:Record<string,string[]>={};
  let release!:()=>void;
  const held=new Promise<void>(resolve=>release=resolve);
  for(const [key,pattern] of Object.entries(surfaces)){
    attempts[key]=[];
    expected[key]=['','?retry=1'];
    await page.route(pattern,async route=>{
      attempts[key].push(new URL(route.request().url()).search);
      if(attempts[key].length===1)return route.abort('connectionclosed');
      await held;
      return route.continue();
    });
  }
  const attribute=id==='jiangnan'?'data-world-vista':'data-terrace-vista';
  try{
    await page.addInitScript(room=>localStorage.setItem('space:cafe:theme:v2',room),id);
    await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
    await expect(root(page)).toHaveAttribute('data-boot-state','complete');
    await expect(root(page)).toHaveAttribute('data-world-theme',id);
    await expect(root(page)).toHaveAttribute(attribute,id==='jiangnan'?'image-preview':'preview');
    await expect.poll(()=>attempts).toEqual(expected);
  }finally{release();}
  await expect(root(page)).toHaveAttribute(attribute,id==='jiangnan'?'image':'ready');
  await expect(root(page)).toHaveAttribute('data-world-pbr-maps','12');
  await expect(page.locator('canvas.space-world__canvas')).toHaveCount(1);
  expect(attempts).toEqual(expected);
});
