import {test,expect,type Page,type Locator} from '../helpers/frozen-site';
import {hitRoomObject,lookAtRoomObject} from '../helpers/room-interaction';

test.use({channel:'chromium',launchOptions:{args:process.platform==='darwin'&&process.env.SPACE_SOFTWARE_QA!=='1'
  ? ['--enable-gpu','--use-angle=metal']
  : ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}});

const root=(page:Page)=>page.locator('[data-bear-workspace]');
const phase=(page:Page,value:string)=>expect(root(page)).toHaveAttribute('data-room-door-state',value,{timeout:30_000});
const pose=async(page:Page)=>JSON.parse((await root(page).getAttribute('data-world-pose'))!);
const walk=async(page:Page)=>{
  await page.keyboard.down('w');
  try{await phase(page,'falling');}finally{await page.keyboard.up('w');}
};
async function arrived(page:Page,theme:string){
  await expect(root(page)).toHaveAttribute('data-cafe-theme',theme,{timeout:30_000});
  await expect(root(page)).not.toHaveAttribute('data-water-passage',/.+/,{timeout:20_000});
  await expect(root(page)).toHaveAttribute('data-world-theme',theme);
  await expect(root(page)).toHaveAttribute('data-world-mode','roam');
  await expect(root(page)).toHaveAttribute('data-boot-state','complete');
  await expect(root(page).locator('.space-world__canvas')).toHaveCount(1);
  await expect(root(page).locator('.space-cafe-door-water')).toHaveCSS('opacity','0');
  expect(await page.evaluate(()=>localStorage.getItem('space:cafe:theme:v2'))).toBe(theme);
}
const safeExit=(page:Page)=>root(page).locator('.space-cafe-door-exit');
const failures=new WeakMap<Page,string[]>();

test.beforeEach(async({page})=>{
  test.setTimeout(150_000);
  const errors:string[]=[];failures.set(page,errors);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&/THREE.WebGLProgram|Shader Error|GL_INVALID/.test(message.text()))errors.push(message.text());});
  await page.addInitScript(()=>{
    localStorage.setItem('space:cafe:theme:v2','jiangnan');
    localStorage.setItem('space:cafe:onboarding:v1','seen');
    localStorage.setItem('space:cafe:quiet:v1','no');
    sessionStorage.removeItem('space:cafe:mode');
  });
});
test.afterEach(async({page})=>{expect(failures.get(page)).toEqual([]);});

async function ready(page:Page) {
  await page.goto('/zh/space/?room-hour=22');
  await expect(root(page)).toHaveAttribute('data-world-renderer','jiangnan',{timeout:30_000});
  await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
  await expect(root(page)).toHaveAttribute('data-world-ready','true',{timeout:30_000});
  await expect(root(page)).toHaveAttribute('data-cafe-mode','cafe');
  await expect(root(page)).toHaveAttribute('data-world-mode','roam');
  await expect(root(page)).toHaveAttribute('data-world-travel','false');
  await phase(page,'indoor');
}

async function savedScreenshot(page:Page,name:string) {
  // Human review artifacts must observe the live journey without finishing or
  // cancelling its animations. These deliberately are not pixel baselines.
  const path=test.info().outputPath(`${name}.png`);
  await root(page).screenshot({path,animations:'allow'});
  await test.info().attach(name,{path,contentType:'image/png'});
}

async function clickPhysicalDoor(page:Page,{touch=false,double=false}={}) {
  const point=await lookAtRoomObject(page,'door');
  // Stored positions deliberately exclude the small mouse parallax. Move
  // to the neutral point and let the view settle before recording it.
  const size=page.viewportSize()!;
  await page.mouse.move(size.width/2,size.height/2);
  await page.waitForTimeout(760);
  const before=await pose(page);
  if(touch) {
    await page.touchscreen.tap(point.x,point.y);
    if(double)await page.touchscreen.tap(point.x,point.y);
  } else if(double) await page.mouse.dblclick(point.x,point.y);
  else await page.mouse.click(point.x,point.y);
  return before;
}

async function threshold(page:Page) {
  await phase(page,'threshold');
  await expect(root(page)).toHaveAttribute('data-world-travel','false',{timeout:30_000});
  await expect(root(page).locator('[data-door-panel]')).toHaveCount(0);
  for(const selector of ['.space-cafe__header','.space-world-hud__roam','.space-world-hud__workspace'])await expect(root(page).locator(selector)).toBeHidden();
  await expect(safeExit(page)).toBeVisible();
  await expect(safeExit(page)).toHaveCSS('color','rgb(255, 248, 232)');
  await expect(safeExit(page)).toHaveAccessibleName('回到房间');
  await expect(safeExit(page)).toHaveText('↶');
}

async function returned(page:Page,before:Record<string,number>) {
  await phase(page,'indoor');
  await expect(root(page)).toHaveAttribute('data-world-mode','roam');
  await expect(root(page)).toHaveAttribute('data-world-travel','false');
  await expect(root(page).locator('.space-cafe-door')).toHaveCount(0);
  await expect(safeExit(page)).toBeHidden();
  await expect(root(page).locator('.space-cafe-door-water')).toHaveCSS('opacity','0');
  expect(await pose(page)).toEqual(before);
}

async function isReachable(node:Locator,minimum=44) {
  await expect(node).toBeInViewport();
  const measured=await node.evaluate(el=>{
    const box=el.getBoundingClientRect(),hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
    return {width:box.width,height:box.height,hit:hit!==null&&el.contains(hit)};
  });
  expect(measured.width).toBeGreaterThanOrEqual(minimum);
  expect(measured.height).toBeGreaterThanOrEqual(minimum);
  expect(measured.hit).toBe(true);
}

for(const width of [1440,390]) for(const motion of ['no-preference','reduce'] as const) {
  test.describe(`${width}px / ${motion}`,()=>{
    const touch=width===390;
    test.use({viewport:{width,height:touch?844:900},isMobile:touch,hasTouch:touch,reducedMotion:motion});

    test('walk through the physical door, sink and emerge in a playable courtyard',async({page})=>{
      await ready(page);
      await lookAtRoomObject(page,'door');
      await savedScreenshot(page,'closed-rear-door');
      const before=await clickPhysicalDoor(page,{touch,double:true});
      await threshold(page);
      await savedScreenshot(page,'threshold');
      const initial=await pose(page);
      if(touch)await safeExit(page).tap();else await safeExit(page).click();
      await returned(page,before);
      if(touch)await clickPhysicalDoor(page,{touch});
      else {
        const control=root(page).locator('.jiangnan-object-controls [data-room-object="door"]');
        await control.focus();await control.press('Enter');
      }
      await threshold(page);
      await expect.poll(()=>pose(page)).toEqual(initial);
      // Sample the actual rendered cover inside the page. A slow test
      // runner can otherwise miss the entire submerged interval between polls.
      if(motion==='no-preference')await page.evaluate(()=>{
        const room=document.querySelector<HTMLElement>('[data-bear-workspace]')!;
        const water=room.querySelector<HTMLElement>('.space-cafe-door-water')!;
        const phases:string[]=[];
        (window as any).__waterFrames=phases;
        const sample=()=>{
          const phase=room.dataset.roomDoorState;
          if(phase==='falling'&&!phases.length)phases.push(phase);
          if(phase==='submerged'&&getComputedStyle(water).opacity==='1'){phases.push(phase);return;}
          if(room.dataset.cafeTheme==='jiangnan')requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      if(touch){
        await isReachable(root(page).locator('[data-world-walk="forward"]'));
        await isReachable(safeExit(page));
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.touchscreen.tap(width/2,500);
      }else{
        await page.keyboard.down('ArrowUp');
        await page.waitForFunction(()=>JSON.parse(document.querySelector<HTMLElement>('[data-bear-workspace]')!.dataset.worldPose!).z>1.5);
        await page.keyboard.up('ArrowUp');
        await phase(page,'threshold');
        const partial=await pose(page);
        await page.waitForTimeout(220);
        expect(await pose(page)).toEqual(partial);
        await page.keyboard.down('w');
      }
      if(motion==='no-preference'){
        await page.waitForFunction(()=>(window as any).__waterFrames.includes('submerged'));
        expect(await page.evaluate(()=>(window as any).__waterFrames)).toEqual(['falling','submerged']);
        await savedScreenshot(page,'underwater');
      }
      await arrived(page,'zen');
      await page.keyboard.up('w');
      const courtyard=await pose(page);
      expect(courtyard.z).toBeCloseTo(3.05);
      await savedScreenshot(page,'arrived');
      await page.keyboard.down('d');
      try{await expect.poll(async()=>(await pose(page)).x).toBeGreaterThan(courtyard.x+.1);}
      finally{await page.keyboard.up('d');}
    });
  });
}

test.describe('walking up to the closed door',()=>{
  test.use({viewport:{width:1440,height:900},isMobile:false,hasTouch:false,reducedMotion:'reduce'});
  test('walk along the wall, turn the camera at the open door and cross without clicking',async({page})=>{
    await ready(page);
    const start=await pose(page);
    const turn=Math.atan2(Math.sin(start.yaw+Math.PI),Math.cos(start.yaw+Math.PI))/.0035;
    const x=turn<0?1260:180;
    await page.mouse.move(x,360);await page.mouse.down();await page.mouse.move(x+turn,360);await page.mouse.up();
    await page.mouse.move(720,450);await page.waitForTimeout(500);
    // Approach the blank wall first. Hardware and software renderers
    // start on different sides of the physical opening.
    const left=start.x<1.8;
    const away=left?'d':'a';
    await page.keyboard.down(away);
    try{await page.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector<HTMLElement>('[data-bear-workspace]')!.dataset.worldPose!).x-1.8)>.63);}
    finally{await page.keyboard.up(away);}
    await page.keyboard.down('w');
    try{await expect.poll(async()=>(await pose(page)).z).toBeCloseTo(1.82);}
    finally{await page.keyboard.up('w');}
    await phase(page,'indoor');
    const towardsDoor=left?'a':'d';
    await page.keyboard.down(towardsDoor);
    try{await page.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector<HTMLElement>('[data-bear-workspace]')!.dataset.worldPose!).x-1.8)<.29);}
    finally{await page.keyboard.up(towardsDoor);}
    expect(Math.abs((await pose(page)).x-1.8)).toBeLessThan(.38);
    await phase(page,'indoor');
    await page.keyboard.down('w');
    try{await phase(page,'threshold');}finally{await page.keyboard.up('w');}
    await page.waitForTimeout(250);
    const frames=Number(await root(page).getAttribute('data-world-frames'));
    const looking=await pose(page);
    await page.mouse.down();await page.mouse.move(765,465);await page.mouse.up();
    await expect.poll(async()=>Number(await root(page).getAttribute('data-world-frames'))).toBeGreaterThan(frames);
    expect((await pose(page)).yaw).not.toBe(looking.yaw);
    await page.keyboard.down('w');
    try{await arrived(page,'zen');}finally{await page.keyboard.up('w');}
  });
});

test('all six terraces lead to the next room and the last returns to the study',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await ready(page);
  await root(page).locator('[data-cafe-picker]:visible').first().click();
  await root(page).locator('button[data-cafe-theme="zen"]').click();
  await arrived(page,'zen');
  for(const theme of ['garden','coast','mountain','lake','rain','jiangnan']){
    if(theme==='jiangnan')await page.emulateMedia({reducedMotion:'no-preference'});
    await root(page).locator('[data-cafe-picker]:visible').first().click();
    await root(page).locator('[data-cafe-outside]').click();
    await expect(root(page)).toHaveAttribute('data-world-travel','false');
    await expect.poll(async()=>(await pose(page)).z).toBeLessThan(-8);
    if(theme==='garden'){
      const size=page.viewportSize()!;
      await page.mouse.click(size.width/2,size.height*.725);
      await arrived(page,theme);
    }else{
      await page.keyboard.down('w');
      try{await arrived(page,theme);}finally{await page.keyboard.up('w');}
    }
  }
  await clickPhysicalDoor(page);await threshold(page);
  // The second lap must cover the old room before swapping renderers.
  await walk(page);await phase(page,'submerged');
  await page.waitForFunction(()=>{
    const room=document.querySelector<HTMLElement>('[data-bear-workspace]')!;
    return !room.dataset.waterPassage&&room.querySelector<HTMLElement>('.space-cafe-door-water')!.style.opacity==='1';
  },undefined,{timeout:3000});
  await arrived(page,'zen');
});

test.describe('escape during a moving excursion',()=>{
  test.use({viewport:{width:1440,height:900},isMobile:false,hasTouch:false,reducedMotion:'no-preference'});

  test('Escape restores the same camera from every phase, including a return already in flight',async({page})=>{
    test.setTimeout(240_000);await ready(page);
    for(const target of ['approaching','opening','threshold','falling','submerged','returning']) {
      await test.step(`Escape from ${target}`,async()=>{
        const before=await clickPhysicalDoor(page);
        if(target==='approaching'||target==='opening')await phase(page,target);
        else {
          await threshold(page);
          if(target==='falling'||target==='submerged') {
            await walk(page);await phase(page,target);
          } else if(target==='returning') {
            await safeExit(page).click();await phase(page,'returning');
          }
        }
        await page.keyboard.press('Escape');
        await returned(page,before);
      });
    }
  });

  test('resizing and enabling reduced motion during opening keeps movement and return reachable',async({page})=>{
    await ready(page);const before=await clickPhysicalDoor(page);await phase(page,'opening');
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await threshold(page);await expect(root(page)).toHaveAttribute('data-room-door-still','true');
    await expect.poll(async()=>(await pose(page)).z).toBeLessThan(.75);
    // Rotation after the approach has settled must use the same lens.
    await page.setViewportSize({width:1440,height:900});
    await expect.poll(async()=>(await pose(page)).z).toBeCloseTo(1.05);
    await page.setViewportSize({width:390,height:844});
    await expect.poll(async()=>(await pose(page)).z).toBeLessThan(.75);
    await page.keyboard.down('s');
    try{await phase(page,'indoor');}finally{await page.keyboard.up('s');}
    await returned(page,before);
  });

  test('a companion shortcut during opening returns from the Mac to the pre-door camera',async({page})=>{
    await ready(page);const before=await clickPhysicalDoor(page);await phase(page,'opening');
    await page.keyboard.press('Control+j');
    await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');
    await expect(root(page)).toHaveAttribute('data-world-mode','workspace');
    await expect(root(page)).toHaveAttribute('data-world-travel','false',{timeout:30_000});
    await expect(root(page).locator('[data-space-window="agent"]')).toBeVisible();
    await phase(page,'indoor');await expect(root(page).locator('.space-cafe-door')).toHaveCount(0);
    await backToRoom(page);await returned(page,before);
  });
});

test.describe('touch recovery before reaching the threshold',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  test('the persistent exit is tappable while the initial camera approach is still moving',async({page})=>{
    await ready(page);const before=await clickPhysicalDoor(page,{touch:true});await phase(page,'approaching');
    await isReachable(safeExit(page));await safeExit(page).tap();
    await returned(page,before);await expect(root(page).locator('.space-cafe-door')).toHaveCount(0);
  });
});

async function openApp(page:Page,app:string) {
  const workspace=root(page),dock=workspace.locator(`[data-space-dock] [data-open="${app}"]`);
  if(await dock.isVisible())await dock.click();
  else {
    await workspace.locator('[data-space-menu-trigger]').click();
    await workspace.locator('.space-menu [data-space-launchpad-trigger]').click();
    await workspace.locator(`[data-launchpad-app="${app}"]`).click();
  }
  const win=workspace.locator(`[data-space-window="${app}"]`);await expect(win).toBeVisible();return win;
}

async function backToRoom(page:Page) {
  await root(page).locator('[data-space-menu-trigger]').click();
  // The workspace HUD also has data-cafe-visit; the menu action is intentional.
  await root(page).locator('.space-menu [data-cafe-visit]').click();
  await expect(root(page)).toHaveAttribute('data-world-mode','roam');
  await expect(root(page)).toHaveAttribute('data-world-travel','false',{timeout:30_000});
}

test.describe('the working Mac survives the excursion',()=>{
  test.use({viewport:{width:1440,height:900},isMobile:false,hasTouch:false,reducedMotion:'reduce'});
  test('Notes keeps its original DOM, draft and backward selection, and the reader keeps its article and scroll',async({page})=>{
    await ready(page);await hitRoomObject(page,'computer');
    await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');
    const notes=await openApp(page,'notes'),editor=notes.locator('[data-note-editor]');
    const draft='这本笔记跟着同一台电脑，出门也不会被水冲走。';await editor.fill(draft);
    const originalEditor=await editor.elementHandle();
    await editor.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(2,11,'backward'));
    await expect(notes.locator('[data-note-save]')).toHaveAttribute('data-saved','true');
    const reader=await openApp(page,'reader');await reader.locator('[data-library-query]').fill('dlv');
    await reader.locator('[data-open="reader"][data-payload="/zh/engineering/posts/use-go-tools-dlv/"]').click();
    const article=reader.locator('[data-reader-body] .post-content');await expect(article).toBeVisible();
    const originalArticle=await article.elementHandle(),scroller=reader.locator('[data-window-body]');
    const originalScroller=await scroller.elementHandle();
    await article.locator('p').first().hover();await page.mouse.wheel(0,700);
    await expect.poll(()=>scroller.evaluate(el=>el.scrollTop)).toBeGreaterThan(200);
    const scrollTop=await scroller.evaluate(el=>el.scrollTop);
    await backToRoom(page);
    await clickPhysicalDoor(page);await threshold(page);
    await page.keyboard.down('w');
    try{await arrived(page,'zen');}finally{await page.keyboard.up('w');}
    await root(page).locator('[data-cafe-enter]:visible').first().click();
    await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');
    expect(await editor.evaluate((el,old)=>el===old,originalEditor)).toBe(true);
    await expect(editor).toHaveValue(draft);
    expect(await editor.evaluate((el:HTMLTextAreaElement)=>[el.selectionStart,el.selectionEnd,el.selectionDirection])).toEqual([2,11,'backward']);
    expect(await article.evaluate((el,old)=>el===old,originalArticle)).toBe(true);
    expect(await scroller.evaluate((el,old)=>el===old,originalScroller)).toBe(true);
    expect(Math.abs(await scroller.evaluate(el=>el.scrollTop)-scrollTop)).toBeLessThanOrEqual(1);
    await openApp(page,'notes');await editor.press(process.platform==='darwin'?'Meta+ArrowDown':'Control+End');await editor.press('Enter');await editor.pressSequentially('继续写。');
    await expect(editor).toHaveValue(`${draft}\n继续写。`);
  });
});

test.describe('stalled renderer presentation',()=>{
  test.use({viewport:{width:1440,height:900},isMobile:false,hasTouch:false,reducedMotion:'no-preference'});
  test('the water fade completes without GPU frames and the real return still reaches a usable workspace',async({page})=>{
    await page.addInitScript(()=>{
      let paused=false,draws=0;
      const pending:FrameRequestCallback[]=[],native=window.requestAnimationFrame.bind(window);
      const probe={paused:false,drawsAtPause:0,get draws(){return draws;},resume(){paused=false;probe.paused=false;for(const callback of pending.splice(0))native(callback);}};
      (window as any).__stalledRoomFrames=probe;
      window.requestAnimationFrame=callback=>native(stamp=>{if(paused)pending.push(callback);else callback(stamp);});
      for(const Type of [WebGLRenderingContext,WebGL2RenderingContext]){
        for(const name of ['drawElements','drawArrays'] as const){const draw=Type.prototype[name];
          (Type.prototype as any)[name]=function(...args:any[]){draws++;return Reflect.apply(draw,this,args);};}
      }
      new MutationObserver(records=>{
        if(!paused&&records.some(record=>(record.target as HTMLElement).dataset?.roomDoorState==='submerged')){
          paused=true;probe.paused=true;probe.drawsAtPause=draws;
        }
      }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-room-door-state']});
    });
    await ready(page);await lookAtRoomObject(page,'door');const before=await clickPhysicalDoor(page,{touch:false});await threshold(page);
    await walk(page);await phase(page,'submerged');
    await expect(root(page).locator('.space-cafe-door-water')).toHaveCSS('opacity','1');
    const state=await page.evaluate(()=>{const p=(window as any).__stalledRoomFrames;return {paused:p.paused,atPause:p.drawsAtPause,current:p.draws};});
    expect(state.paused).toBe(true);expect(state.current).toBe(state.atPause);
    // Hold the GPU past the dive timer, then cancel while frames are
    // still blocked. A late covered frame must not steal the return.
    await page.waitForTimeout(900);
    await page.keyboard.press('Escape');await phase(page,'returning');
    await page.evaluate(()=>(window as any).__stalledRoomFrames.resume());
    await returned(page,before);
    await page.keyboard.press('Control+k');await expect(page.locator('[data-space-search]')).toBeVisible();await page.locator('[data-space-search-close]').click();
    const expand=page.locator('.jiangnan-computer-expand');if(await expand.isVisible())await expand.click();
    await page.locator('[data-mac-menu="file"]').click();await page.locator('[data-mac-panel="file"] [data-open="notes"]').click();
    await page.locator('[data-note-editor]').fill('The same workspace after a stalled frame.');await expect(page.locator('[data-note-editor]')).toHaveValue('The same workspace after a stalled frame.');
  });
});
