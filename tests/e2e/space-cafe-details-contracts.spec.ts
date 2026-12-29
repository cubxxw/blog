import {test,expect,type Page,type Locator} from '../helpers/frozen-site';
import {enterWorkspace,reserveWorldJourney} from '../helpers/space-entry';
import {clickStaticRoomControl} from '../helpers/static-room-control';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';

test.use({channel:'chromium',reducedMotion:'reduce',launchOptions:{args:process.env.SPACE_SOFTWARE_QA==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader']}});
const root=(page:Page)=>page.locator('[data-bear-workspace]');
const detail=(page:Page,kind:string)=>page.locator(`[data-cafe-inspect="${kind}"]`);
const exit=(page:Page)=>page.locator('[data-cafe-inspect-exit]');
const frames=(page:Page,count=2)=>page.evaluate(count=>new Promise<void>(done=>{const next=()=>--count?requestAnimationFrame(next):done();requestAnimationFrame(next);}),count);
async function settled(page:Page,mode:string){
  const handle=await page.waitForFunction(mode=>{const el=document.querySelector<HTMLElement>('[data-bear-workspace]');return !!el&&el.dataset.worldMode===mode&&el.dataset.worldRenderedMode===mode&&el.dataset.worldTravel==='false';},mode,{timeout:5000,polling:50});
  await handle.dispose();
}
async function ready(page:Page,lang='zh'){
  await reserveWorldJourney(page);
  await page.goto(`${lang==='zh'?'/zh':''}/space/`);await page.waitForFunction(()=>{const d=document.querySelector<HTMLElement>('[data-bear-workspace]')?.dataset;return d?.worldReady==='true'&&d.bootState==='complete'&&!d.worldLoading;},undefined,{timeout:30_000});await settled(page,'roam');
}
async function hit(button:Locator){
  await expect(button).toBeVisible();const b=(await button.boundingBox())!;expect(b.width).toBeGreaterThanOrEqual(44);expect(b.height).toBeGreaterThanOrEqual(44);expect(await button.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
}
async function pose(page:Page){return JSON.parse((await root(page).getAttribute('data-world-pose'))!);}
async function inspect(page:Page,kind:string){await hit(detail(page,kind));await detail(page,kind).click();await settled(page,'inspect');await expect(root(page)).toHaveAttribute('data-world-inspect',kind);await hit(exit(page));}
async function samePose(page:Page,value:unknown){await settled(page,'roam');expect(await pose(page)).toEqual(value);await expect(root(page)).not.toHaveAttribute('data-world-inspect');}
async function point(page:Page,position:number[]){
  return page.evaluate(async position=>{
    const imports=JSON.parse(document.querySelector('script[type="importmap"]')!.textContent!).imports;
    const THREE=await import(imports.three),el=document.querySelector<HTMLElement>('[data-bear-workspace]')!,p=JSON.parse(el.dataset.worldPose!),r=el.getBoundingClientRect();
    const camera=new THREE.PerspectiveCamera(p.fov,r.width/r.height,.08,220);camera.position.set(p.x,p.y,p.z);camera.rotation.set(p.pitch,p.yaw,0,'YXZ');camera.updateMatrixWorld();const v=new THREE.Vector3(...position).project(camera);return {x:r.x+(v.x+1)*r.width/2,y:r.y+(1-v.y)*r.height/2};
  },position);
}

for(const view of [{width:1440,height:900,lang:'zh'},{width:390,height:844,lang:'en'},{width:320,height:740,lang:'zh'}])test.describe(`${view.width}px true café detail entry`,()=>{
  test.use({viewport:{width:view.width,height:view.height},isMobile:view.width<640,hasTouch:view.width<640});
  test('the ten real source books and coffee views have reachable exits and restore their exact roam pose and native trigger',async({page})=>{
    await ready(page,view.lang);
    const raster=await page.locator('.space-world__canvas').evaluate((canvas:HTMLCanvasElement)=>{
      // An initialized canvas returns its existing context; a different context
      // type returns null. Do not create a probe canvas or a second renderer.
      const gl=(canvas.getContext('webgl2')||canvas.getContext('webgl')) as WebGL2RenderingContext|WebGLRenderingContext|null;
      let renderer='';try{const debug=gl?.getExtension('WEBGL_debug_renderer_info');if(debug)renderer=String(gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL)||'');}catch{}
      const root=canvas.closest<HTMLElement>('[data-bear-workspace]')!;
      return {renderer,software:/SwiftShader|llvmpipe|softpipe|swrast|software rasterizer/i.test(renderer),width:canvas.width,height:canvas.height,cssWidth:canvas.clientWidth,cssHeight:canvas.clientHeight,rootWidth:root.clientWidth,rootHeight:root.clientHeight,dpr:devicePixelRatio};
    });
    expect(raster.cssWidth).toBe(raster.rootWidth);expect(raster.cssHeight).toBe(raster.rootHeight);
    if(raster.software)expect(raster.width*raster.height,raster.renderer).toBeLessThanOrEqual(384000);
    else{expect(raster.width).toBe(Math.floor(raster.cssWidth*Math.min(raster.dpr,1.5)));expect(raster.height).toBe(Math.floor(raster.cssHeight*Math.min(raster.dpr,1.5)));}
    const source=parse(readFileSync('data/travel.yml','utf8')).books,books=await page.locator('[data-cafe-catalog]').evaluate(el=>JSON.parse(el.textContent!).books);
    expect(books).toEqual(source.map((b:any,index:number)=>({id:`book-${index}`,title:b[`title_${view.lang}`],author:b[`author_${view.lang}`],note:b[`note_${view.lang}`],own:b.own===true,url:b.url||''})));expect(books).toHaveLength(10);
    const osBooks=await page.locator('[data-space-catalog]').evaluate(el=>JSON.parse(el.textContent!).books);expect(osBooks).toHaveLength(4);expect(osBooks.map((b:any)=>b.title)).toEqual(books.filter((b:any)=>b.own).map((b:any)=>b.title));
    await expect(root(page)).toHaveAttribute('data-world-reflection','room');const before=await pose(page);expect(before.y).toBe(1.39);expect(before.pitch).toBeGreaterThan(-.35);await inspect(page,'coffee');await expect(exit(page)).toBeFocused();await expect(page.locator('[data-cafe-inspect-coffee]')).toBeVisible();await page.keyboard.press('Escape');await samePose(page,before);await expect(detail(page,'coffee')).toBeFocused();
    await inspect(page,'books');const zoom=page.locator('[data-cafe-bookzoom]');await hit(zoom);await zoom.click();await settled(page,'inspect');await expect(root(page)).toHaveAttribute('data-world-inspect','spines');await expect(zoom).toBeFocused();await expect(zoom).toHaveAttribute('aria-pressed','true');await expect(detail(page,'books')).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Escape');await samePose(page,before);await expect(detail(page,'books')).toBeFocused();await inspect(page,'books');await zoom.click();await settled(page,'inspect');await zoom.click();await settled(page,'inspect');await expect(root(page)).toHaveAttribute('data-world-inspect','books');await expect(zoom).toBeFocused();await expect(zoom).toHaveAttribute('aria-pressed','false');const list=page.locator('[data-cafe-inspect-books] ul'),toggle=page.locator('[data-cafe-booklist-toggle]');await expect(list).toBeHidden();await expect(toggle).toHaveAttribute('aria-expanded','false');await expect(toggle).toHaveAttribute('aria-controls','space-cafe-booklist');await hit(toggle);await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(list.locator('li strong')).toHaveText(books.map((b:any)=>b.title));await expect(list.locator('li span')).toHaveText(books.map((b:any)=>b.author));await expect(list.locator('a')).toHaveCount(0);
    for(const title of books.filter((b:any)=>b.own).map((b:any)=>b.title)){const label=list.locator('strong').filter({hasText:title}).first();await label.scrollIntoViewIfNeeded();await expect(label).toBeVisible();}
    await list.locator('li').last().scrollIntoViewIfNeeded();await expect(list.locator('li').last()).toBeVisible();await hit(exit(page));await exit(page).click();await samePose(page,before);await expect(detail(page,'books')).toBeFocused();await inspect(page,'books');await expect(list).toBeHidden();await expect(toggle).toHaveAttribute('aria-expanded','false');await exit(page).click();await samePose(page,before);expect(await root(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  });
});

test('the real cup and diary return to the same seat and dragging still reaches the computer',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await ready(page);const before=await pose(page),coffee=await point(page,[-.05,.865,1.3]);await page.mouse.click(coffee.x,coffee.y);await settled(page,'inspect');await expect(root(page)).toHaveAttribute('data-world-inspect','coffee');await page.keyboard.press('Escape');await samePose(page,before);await expect(page.locator('.space-world__canvas')).toBeFocused();
  const notebook=await point(page,[-.37,.809,1.5]);
  await page.mouse.click(notebook.x,notebook.y);
  const book=page.locator('[data-desk-journal]');
  await expect(book).toBeVisible();
  await book.locator('.nb-close').click();
  await expect(book).toBeHidden();
  await samePose(page,before);
  await expect(page.locator('.space-world__canvas')).toBeFocused();
  const p=await pose(page),yaw=Math.atan2(-(3.65-p.x),-(-2.63-p.z)),pitch=Math.atan2(1.86-p.y,Math.hypot(3.65-p.x,-2.63-p.z)),b=(await root(page).boundingBox())!,x=b.x+b.width*.55,y=b.y+b.height*.55;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-(yaw-p.yaw)/.0035,y-(pitch-p.pitch)/.003,{steps:6});await page.mouse.up();await settled(page,'roam');const monitor=await point(page,[3.65,1.86,-2.63]);await page.mouse.click(monitor.x,monitor.y);await settled(page,'workspace');await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');
});

test('portrait workspace returns to the same seat and reframes the next room',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await ready(page);
  const before=await pose(page);
  expect(before.fov).toBeGreaterThan(60);
  await enterWorkspace(page);
  await page.locator('.space-world-hud [data-cafe-visit]').click();
  await samePose(page,before);

  await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
  await page.locator('button[data-cafe-theme="mountain"]').click();
  await expect(root(page)).toHaveAttribute('data-world-theme','mountain');
  await frames(page);
  const after=await pose(page);
  expect(after.fov).toBeGreaterThan(60);
  expect(after.yaw).toBeLessThan(0);
  expect(after.x).not.toBe(before.x);
  await enterWorkspace(page);
  await page.locator('.space-world-hud [data-cafe-visit]').click();
  await samePose(page,after);
});

test('Nagawa turns from the hearth to a working computer on the side wall',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('space:cafe:theme:v2','mountain'));
  await page.setViewportSize({width:1440,height:900});
  await ready(page);
  await expect(root(page)).toHaveAttribute('data-world-theme','mountain');
  const p=await pose(page);
  const coffee=await point(page,[-.05,.865,1.30]);
  await page.mouse.click(coffee.x,coffee.y);
  await settled(page,'inspect');
  await expect(root(page)).toHaveAttribute('data-world-inspect','coffee');
  await page.keyboard.press('Escape');
  await samePose(page,p);

  const target=[5.947,1.4364,.95];
  const [x,y,z]=target;
  const yaw=Math.atan2(p.x-x,p.z-z),pitch=Math.atan2(y-p.y,Math.hypot(x-p.x,z-p.z));
  const b=(await root(page).boundingBox())!,cx=b.x+b.width*.46,cy=b.y+b.height*.55;
  await page.mouse.move(cx,cy);
  await page.mouse.down();
  await page.mouse.move(cx-(yaw-p.yaw)/.0035,cy-(pitch-p.pitch)/.003,{steps:7});
  await page.mouse.up();
  await frames(page);
  await settled(page,'roam');
  const facing=await pose(page),monitor=await point(page,target);
  await page.mouse.click(monitor.x,monitor.y);
  await settled(page,'workspace');
  expect((await pose(page)).yaw).toBeCloseTo(-Math.PI/2,2);
  await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');
  await page.locator('.space-world-hud [data-cafe-visit]').click();
  await samePose(page,facing);
});

test('six scene changes and both detail views preserve the original Notes node, draft and selection through the live workspace',async({page})=>{
  const renderErrors:string[]=[];
  page.on('console',message=>{
    if(message.type()==='error'&&/WebGLProgram|shader error|WebGL: INVALID/i.test(message.text()))renderErrors.push(message.text().slice(0,400));
  });
  await reserveWorldJourney(page,120_000);
  await page.setViewportSize({width:1440,height:900});await ready(page);await enterWorkspace(page);await page.locator('[data-space-dock] [data-open="notes"]').click();const editor=page.locator('[data-note-editor]'),original=await editor.elementHandle(),draft='Coffee on the table.\nContinue this same notebook.';await editor.fill(draft);await editor.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(3,18,'backward'));const selection=await editor.evaluate((el:HTMLTextAreaElement)=>[el.selectionStart,el.selectionEnd,el.selectionDirection]);
  await page.locator('.space-world-hud [data-cafe-visit]').click();await settled(page,'roam');const before=await pose(page);await inspect(page,'coffee');await exit(page).click();await samePose(page,before);await inspect(page,'books');await page.keyboard.press('Escape');await samePose(page,before);
  const seats=new Set<string>();
  for(const id of ['mountain','coast','mountain','coast','mountain','coast']){
    await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
    const choice=page.locator('[data-cafe-dialog]').locator(`button[data-cafe-theme="${id}"]`);
    await expect(choice).toHaveCount(1);
    await choice.click();
    await expect(root(page)).toHaveAttribute('data-world-theme',id);
    await expect(page.locator('[data-cafe-dialog]')).not.toHaveAttribute('open');
    await frames(page);
    await expect(root(page).locator('canvas.space-world__canvas')).toHaveCount(1);
    expect(renderErrors,id).toEqual([]);
    const seat=await pose(page);
    seats.add(JSON.stringify(seat));
    const diary=await point(page,[-.37,.809,1.5]);
    await page.mouse.click(diary.x,diary.y);
    await expect(page.locator('[data-desk-journal]')).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-world-mode','roam');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-desk-journal]')).toBeHidden();
    await samePose(page,seat);
  }
  expect(seats.size).toBe(2);
  await page.mouse.move(650,420);
  await page.mouse.down();
  await page.mouse.move(725,447,{steps:5});
  await page.mouse.up();
  await frames(page);
  const turned=await pose(page);
  expect(seats.has(JSON.stringify(turned))).toBe(false);
  await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
  await page.locator('[data-cafe-dialog] button[data-cafe-theme="mountain"]').click();
  await expect(root(page)).toHaveAttribute('data-world-theme','mountain');
  await frames(page);
  await samePose(page,turned);
  await page.locator('[data-cafe-enter]').click();await settled(page,'workspace');expect(await editor.evaluate((el,old)=>el===old,original)).toBe(true);await expect(editor).toHaveValue(draft);expect(await editor.evaluate((el:HTMLTextAreaElement)=>[el.selectionStart,el.selectionEnd,el.selectionDirection])).toEqual(selection);
});

test('runtime quiet/reduce and resize settle inspection without a late focus grab or an idle render loop',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'no-preference'});await ready(page,'en');const before=await pose(page);await clickStaticRoomControl(page,'[data-cafe-inspect="coffee"]');await expect(exit(page)).toBeFocused();const quiet=page.locator('.space-cafe__utilities [data-cafe-quiet]');await clickStaticRoomControl(page,'.space-cafe__utilities [data-cafe-quiet]');await expect(quiet).toHaveAttribute('aria-pressed','true');await settled(page,'inspect');await expect(quiet).toBeFocused();await page.setViewportSize({width:390,height:844});await frames(page);await expect(root(page)).toHaveAttribute('data-world-inspect','coffee');await expect(quiet).toBeFocused();
  await expect.poll(()=>page.evaluate(()=>new Promise<boolean>(resolve=>{
    const el=document.querySelector('[data-bear-workspace]'),before=el?.getAttribute('data-world-frames');
    let remaining=6;const next=()=>{if(--remaining)requestAnimationFrame(next);else resolve(!!el&&before!==null&&before!==undefined&&document.querySelector('[data-bear-workspace]')===el&&el.getAttribute('data-world-frames')===before);};
    requestAnimationFrame(next);
  })),{timeout:5000}).toBe(true);await page.keyboard.press('Escape');await samePose(page,before);await expect(quiet).toBeFocused();
  await clickStaticRoomControl(page,'.space-cafe__utilities [data-cafe-quiet]');await clickStaticRoomControl(page,'[data-cafe-inspect="books"]');await expect(exit(page)).toBeFocused();await page.keyboard.press('Tab');const zoom=page.locator('[data-cafe-bookzoom]');await expect(zoom).toBeFocused();await zoom.press('Enter');await expect(root(page)).toHaveAttribute('data-world-inspect','spines');await expect(zoom).toBeFocused();await zoom.press('Enter');await expect(root(page)).toHaveAttribute('data-world-inspect','books');await page.keyboard.press('Tab');const toggle=page.locator('[data-cafe-booklist-toggle]');await expect(toggle).toBeFocused();await toggle.press('Enter');await expect(toggle).toHaveAttribute('aria-expanded','true');await page.keyboard.press('Tab');const list=page.locator('[data-cafe-inspect-books] ul');await expect(list).toBeFocused();await page.emulateMedia({reducedMotion:'reduce'});await settled(page,'inspect');await expect(list).toBeFocused();await page.setViewportSize({width:320,height:740});await frames(page);await expect(list).toBeFocused();await page.keyboard.press('Escape');await samePose(page,before);await expect(detail(page,'books')).toBeFocused();
});

test('a held then failed latte image never blocks the first room; simulated context loss restores the same Notes document',async({page})=>{
  await page.setViewportSize({width:1440,height:900});let release=()=>{},requests=0;const gate=new Promise<void>(done=>{release=done;});await page.route('**/images/space/cafe/latte-rosetta-v1.jpg',async route=>{requests++;await gate;await route.abort('failed');});
  try{await ready(page);expect(requests).toBe(1);await inspect(page,'coffee');await expect(root(page)).not.toHaveAttribute('data-world-failed');expect(Number(await root(page).getAttribute('data-world-triangles'))).toBeGreaterThan(10000);release();await frames(page);await exit(page).click();await enterWorkspace(page);await page.locator('[data-space-dock] [data-open="notes"]').click();const editor=page.locator('[data-note-editor]'),old=await editor.elementHandle();await editor.fill('This document survives a renderer failure.');await page.locator('.space-world-hud [data-cafe-visit]').click();await settled(page,'roam');await inspect(page,'books');await page.locator('.space-world__canvas').evaluate(el=>el.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));await expect(root(page)).toHaveAttribute('data-world-failed','true');await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');await expect(page.locator('[data-cafe-inspect-panel]')).toBeHidden();expect(await page.locator('[data-space-window="notes"]').evaluate(el=>el.contains(document.activeElement))).toBe(true);expect(await editor.evaluate((el,old)=>el===old,old)).toBe(true);await expect(editor).toHaveValue('This document survives a renderer failure.');}
  finally{release();await page.unrouteAll({behavior:'wait'});}
});

async function touchObject(page:Page,name:string){
  const targets=JSON.parse((await root(page).getAttribute('data-world-targets'))!);
  const p=await point(page,targets[name]);
  expect(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.matches('canvas'),p),name).toBe(true);
  await page.touchscreen.tap(p.x,p.y);
}

test.describe('diary on the table',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  test('the pen writes by date, flags follow the public entry between rooms and neither posts a message',async({page})=>{
    await page.addInitScript(()=>localStorage.setItem('space:cafe:onboarding:v1','seen'));
    const marker='desk-local-only-4365',outgoing:string[]=[];
    page.on('request',r=>{
      if(r.url().includes(marker)||r.postData()?.includes(marker)||r.url().includes('/ask-journal'))outgoing.push(r.method());
    });
    await page.route('**/.netlify/functions/public-journal',route=>route.fulfill({json:{
      revision:1,tormie:true,notes:[
        {id:'00000000-0000-0000-0000-000000000001',published:'2026-11-04T12:00:00Z',text:'Morning tide'},
        {id:'00000000-0000-0000-0000-000000000002',published:'2026-11-03T12:00:00Z',text:'First snow'}
      ],
    }}));
    await ready(page);
    const sheet=page.locator('#diary-sheet'),ink=sheet.locator('textarea'),date=sheet.locator('input');
    const book=page.locator('[data-desk-journal]'),flag=book.locator('[data-current] .nb-flag');
    const lamp=page.locator('[data-terrace-lamp]');
    const before=await pose(page);
    await touchObject(page,'lamp');
    await expect(lamp).toHaveAttribute('aria-pressed','false');
    await lamp.tap();
    await expect(lamp).toHaveAttribute('aria-pressed','true');
    await touchObject(page,'pen');
    await expect(ink).toBeFocused();
    const today=await date.inputValue();
    await ink.fill(marker);
    await sheet.locator('[data-diary-pin]').tap();
    await date.fill('2024-02-29');
    await expect(ink).toHaveValue('');
    await ink.fill('February');
    await sheet.locator('select').selectOption(today);
    await expect(ink).toHaveValue(marker);
    await sheet.locator('[data-diary-close]').tap();
    await expect(ink).toHaveValue('');
    await samePose(page,before);
    await touchObject(page,'notebook');
    await flag.tap();
    await expect(flag).toHaveAttribute('aria-pressed','true');
    await book.locator('.nb-next').tap();
    await expect(flag).toHaveAttribute('aria-pressed','false');
    await book.locator('.nb-toggle').tap();
    await expect(book.locator('.nb-index [data-important]')).toHaveText(/Morning tide/);
    await book.locator('.nb-close').tap();
    await samePose(page,before);
    await page.locator('.space-cafe__utilities [data-cafe-picker]').tap();
    await page.locator('[data-cafe-dialog] [data-cafe-theme="mountain"]').tap();
    await expect(root(page)).toHaveAttribute('data-world-theme','mountain');
    await ready(page);
    await expect(root(page)).toHaveAttribute('data-world-theme','mountain');
    await touchObject(page,'lamp');
    await expect(lamp).toHaveAttribute('aria-pressed','false');
    await touchObject(page,'notebook');
    await expect(flag).toHaveAttribute('aria-pressed','true');
    await flag.tap();
    await expect(book.locator('.nb-index [data-important]')).toHaveCount(0);
    await book.locator('.nb-write').tap();
    await expect(ink).toHaveValue(marker);
    await expect(sheet.locator('[data-diary-pin]')).toHaveAttribute('aria-pressed','true');
    await expect(sheet.locator('select option:checked')).toContainText('★');
    await date.fill('2024-02-29');
    await expect(ink).toHaveValue('February');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(book.locator('.nb-write')).toBeFocused();
    await expect(book).not.toContainText(marker);
    await page.keyboard.press('Escape');
    await expect(book).toBeHidden();
    expect(outgoing).toEqual([]);
  });

  test('the compact toolbar stays reachable and a failed save is explicit',async({page})=>{
    await page.setViewportSize({width:320,height:680});
    await page.addInitScript(()=>{
      localStorage.setItem('space:cafe:onboarding:v1','seen');
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key.startsWith('space:diary:'))throw new DOMException('full','QuotaExceededError');
        set.call(this,key,value);
      };
    });
    await ready(page,'en');
    const journal=page.locator('.space-world-hud__roam [data-paper-journal]');
    for(const target of [journal,page.locator('[data-terrace-lamp]'),page.locator('[data-world-walk="right"]')])await hit(target);
    await journal.tap();
    const write=page.locator('#notebook .nb-write'),sheet=page.locator('#diary-sheet');
    await write.tap();
    await sheet.locator('textarea').fill('kept in this tab');
    await expect(sheet.getByRole('status')).toContainText('until reload');
    await sheet.locator('[data-diary-close]').tap();
    await write.tap();
    await expect(sheet.locator('textarea')).toHaveValue('kept in this tab');
    await sheet.locator('[data-diary-close]').tap();
    await page.locator('#notebook .nb-close').tap();
    await expect(journal).toBeFocused();
  });
});

test('two open pens preserve both versions of a day after reload',async({page,context})=>{
  await context.addInitScript(()=>{
    localStorage.setItem('space:cafe:onboarding:v1','seen');
    localStorage.setItem('space:cafe:theme:v2','coast');
  });
  async function openPen(tab:Page){
    await ready(tab);
    const pen=JSON.parse((await root(tab).getAttribute('data-world-targets'))!).pen;
    const p=await point(tab,pen);
    await tab.mouse.click(p.x,p.y);
    const sheet=tab.locator('#diary-sheet');
    await expect(sheet).toBeVisible();
    return sheet;
  }
  const first=await openPen(page);
  const other=await context.newPage();
  try{
    const second=await openPen(other);
    const date=await second.locator('input').inputValue();
    await first.locator('textarea').fill('A day by the sea');
    await expect(second.getByRole('status')).toContainText('另存副本');
    await second.locator('textarea').fill('On the mountain');
    await expect(second.getByRole('status')).toContainText('本机副本');
    await other.close();
    await page.bringToFront();
    const fresh=await openPen(page);
    await expect(fresh.locator('textarea')).toHaveValue('A day by the sea');
    const menu=fresh.locator('select');
    const copy=menu.locator('option').filter({hasText:'副本'});
    await expect(copy).toHaveCount(1);
    await menu.selectOption((await copy.getAttribute('value'))!);
    await expect(fresh.locator('textarea')).toHaveValue('On the mountain');
    await fresh.locator('input').fill('');
    await expect(fresh.locator('input')).toHaveValue(date);
    await fresh.locator('textarea').fill('');
    await expect(copy).toHaveCount(0);
    await menu.selectOption(date);
    await expect(fresh.locator('textarea')).toHaveValue('A day by the sea');
  }finally{if(!other.isClosed())await other.close();}
});

test('a pen remains under the pointer while the moving camera settles',async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    localStorage.setItem('space:cafe:theme:v2','mountain');
    localStorage.setItem('space:cafe:onboarding:v1','seen');
  });
  await ready(page);
  const targets=JSON.parse((await root(page).getAttribute('data-world-targets'))!);
  const pen=await point(page,targets.pen),before=await pose(page);
  await page.mouse.move(640,400);
  await page.mouse.move(pen.x,pen.y,{steps:10});
  await frames(page,32);
  await page.mouse.down();
  await frames(page,15);
  await page.mouse.move(pen.x+5,pen.y);
  await page.mouse.up();
  await expect(page.locator('#diary-sheet textarea')).toBeFocused();
  expect(await pose(page)).toEqual(before);
  await expect(page.locator('#notebook')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#diary-sheet')).toBeHidden();
  await page.mouse.move(pen.x,pen.y);
  await page.mouse.down();
  await page.mouse.move(pen.x+90,pen.y-45,{steps:7});
  await page.mouse.up();
  await expect(root(page).locator('dialog[open]')).toHaveCount(0);
});

test('simultaneous edits and a failed draft leave both days readable',async({page,context})=>{
  await context.addInitScript(()=>{
    localStorage.setItem('space:cafe:onboarding:v1','seen');
    localStorage.setItem('space:cafe:theme:v2','coast');
  });
  const second=await context.newPage();
  try{
    for(const tab of [page,second]){
      await ready(tab);
      await tab.locator('.space-world-hud__roam [data-paper-journal]').click();
      await tab.locator('#notebook .nb-write').click();
    }
    const sheet=page.locator('#diary-sheet'),other=second.locator('#diary-sheet');
    const ink=sheet.locator('textarea'),peer=other.locator('textarea');
    const date=await sheet.locator('input').inputValue();
    // Hold the same lock across both input events so neither can
    // observe the other via a storage event before typing.
    const hold=()=>page.evaluate(day=>new Promise<void>(resolve=>{
      void navigator.locks.request('space:diary:day:v1:'+day,()=>new Promise<void>(release=>{
        window.addEventListener('release-test-lock',()=>release(),{once:true});
        resolve();
      }));
    }),date);
    const release=()=>page.evaluate(()=>window.dispatchEvent(new Event('release-test-lock')));
    const waiting=()=>page.evaluate(async day=>(await navigator.locks.query()).pending
      ?.filter(lock=>lock.name==='space:diary:day:v1:'+day).length,date);
    await hold();
    await ink.fill('Porto');
    await expect.poll(waiting).toBe(1);
    await peer.fill('Nagawa');
    await expect.poll(waiting).toBe(2);
    await release();
    await expect(other.getByRole('status')).toContainText('本机副本');
    const days=other.locator('select');
    await days.selectOption(date);
    await expect(peer).toHaveValue('Porto');

    await second.evaluate(()=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key.startsWith('space:diary:day:v1:')){
          Storage.prototype.setItem=set;
          throw new DOMException('full','QuotaExceededError');
        }
        set.call(this,key,value);
      };
    });
    await peer.fill('Temporary draft');
    await expect(other.getByRole('status')).toContainText('保存失败');
    await ink.fill('Porto in the morning');
    await expect.poll(()=>page.evaluate(day=>localStorage.getItem('space:diary:day:v1:'+day),date)).toBe('Porto in the morning');
    await peer.fill('Recovered draft');
    await expect(other.getByRole('status')).toContainText('本机副本');
    const copy=await days.inputValue();
    await days.selectOption(date);
    await expect(peer).toHaveValue('Porto in the morning');
    await days.selectOption(copy);
    await expect(peer).toHaveValue('Recovered draft');

    await sheet.locator('[data-diary-pin]').click();
    await hold();
    await ink.fill('');
    await expect.poll(waiting).toBe(1);
    await sheet.locator('input').fill('2024-02-29');
    await release();
    await expect(sheet.locator(`select option[value="${date}"]`)).toHaveCount(0);
    await expect(ink).toHaveValue('');
    await expect(peer).toHaveValue('Recovered draft');
    await expect(sheet.locator('select option').filter({hasText:'副本'})).toHaveCount(2);

    // A delayed deletion must not erase a newer version from another tab.
    await sheet.locator('input').fill(date);
    await hold();
    await ink.fill('Old page');
    await expect.poll(waiting).toBe(1);
    await sheet.locator('input').fill('2024-02-29');
    await expect(ink).toHaveValue('');
    await release();
    await page.evaluate(day=>navigator.locks.request('space:diary:day:v1:'+day,()=>{}),date);
    await sheet.locator('input').fill(date);
    await expect(ink).toHaveValue('Old page');
    await expect(sheet.locator('select option:checked')).toHaveText(date);
    await hold();
    await ink.fill('');
    await expect.poll(waiting).toBe(1);
    await sheet.locator('[data-diary-close]').click();
    await expect(sheet).toBeHidden();
    await second.evaluate(day=>localStorage.setItem('space:diary:day:v1:'+day,'New page'),date);
    await release();
    await page.evaluate(day=>navigator.locks.request('space:diary:day:v1:'+day,()=>{}),date);
    await days.selectOption(date);
    await expect(peer).toHaveValue('New page');
  }finally{await second.close();}
});
