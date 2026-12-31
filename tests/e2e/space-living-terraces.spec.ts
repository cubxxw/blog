import {test,expect,type Page} from '../helpers/frozen-site';
import {reserveWorldJourney} from '../helpers/space-entry';

test.use({channel:'chromium',reducedMotion:'reduce',launchOptions:{args:process.platform==='darwin'
  ?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader']}});
const room=(page:Page)=>page.locator('[data-bear-workspace]');
const control=(page:Page,name:string)=>page.locator('[data-cafe-inspect="'+name+'"]');
const preset=(page:Page,hour:number)=>page.locator('[data-clock-hour="'+hour+'"]');
async function start(page:Page){
  await reserveWorldJourney(page);
  await page.addInitScript(()=>localStorage.setItem('space:cafe:onboarding:v1','seen'));
  await page.goto('/zh/space/',{waitUntil:'domcontentloaded'});
  await expect(room(page)).toHaveAttribute('data-boot-state','complete',{timeout:45_000});
  await expect(room(page)).toHaveAttribute('data-world-rendered-mode','roam');
  await expect(room(page)).toHaveAttribute('data-terrace-vista','ready');
}
async function choose(page:Page,id:string){
  await page.locator('.space-cafe__utilities [data-cafe-picker]').click();
  await page.locator('button[data-cafe-theme="'+id+'"]').click();
  await expect(room(page)).toHaveAttribute('data-world-theme',id);
  await expect(room(page)).toHaveAttribute('data-world-travel','false');
}
async function point(page:Page,kind:string){
  return page.evaluate(async kind=>{
    const imports=JSON.parse(document.querySelector('script[type="importmap"]')!.textContent!).imports;
    const T=await import(imports.three),el=document.querySelector<HTMLElement>('[data-bear-workspace]')!;
    const p=JSON.parse(el.dataset.worldPose!),r=el.getBoundingClientRect();
    const camera=new T.PerspectiveCamera(p.fov,r.width/r.height,.08,220);
    camera.position.set(p.x,p.y,p.z);camera.rotation.set(p.pitch,p.yaw,0,'YXZ');camera.updateMatrixWorld();
    const v=new T.Vector3(...JSON.parse(el.dataset.worldTargets!)[kind]).project(camera);
    const x=r.left+(v.x+1)*r.width/2,y=r.top+(1-v.y)*r.height/2;
    return {x,y,clear:document.elementFromPoint(x,y)?.matches('.space-world__canvas')};
  },kind);
}
// A portrait seat shows only the centre of the terrace. Turn toward
// off-screen objects before checking their actual canvas hit targets.
async function faceObject(page:Page,kind:string){
  const {width,height}=page.viewportSize()!;
  if(width>=height)return;
  const {x}=await point(page,kind);
  if(x>=0&&x<width)return;
  const pose=JSON.parse((await room(page).getAttribute('data-world-pose'))!);
  const focal=height/(2*Math.tan(pose.fov*Math.PI/360));
  const dx=Math.atan((x-width/2)/focal)/.0035;
  const start=dx>0?32:width-32;
  await page.mouse.move(start,height*.42);
  await page.mouse.down();
  await page.mouse.move(start+dx,height*.42,{steps:5});
  await page.mouse.up();
}
async function hit(page:Page,kind:string){
  const p=await point(page,kind);
  expect(p.clear,kind).toBe(true);
  await page.mouse.click(p.x,p.y);
}
async function timeAt(page:Page,hour:number){
  await expect.poll(async()=>{
    const actual=JSON.parse((await room(page).getAttribute('data-room-time'))!).hour;
    return Math.abs(actual-hour);
  }).toBeLessThan(.14);
}

test('both physical clocks change the light, restore the seat and remember independent days',async({page})=>{
  await start(page);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const [id,hour] of [['coast',22],['mountain',12]] as const){
    if(id==='mountain')await choose(page,id);
    await faceObject(page,'clock');
    const seat=await room(page).getAttribute('data-world-pose');
    await hit(page,'clock');
    await expect(page.locator('[data-clock-dial]')).toBeFocused();
    await expect(room(page)).toHaveAttribute('data-world-inspect','clock');
    const clip={x:Math.min(440,page.viewportSize()!.width-220),y:170,width:220,height:160};
    const before=await page.screenshot({clip});
    await page.keyboard.press('Home');
    await timeAt(page,0);
    expect((await page.screenshot({clip})).equals(before)).toBe(false);
    await page.keyboard.press('PageUp');await timeAt(page,1);
    const dial=(await page.locator('[data-clock-dial]').boundingBox())!;
    const cx=dial.x+dial.width/2,cy=dial.y+dial.height/2,r=dial.width*.4;
    await page.mouse.move(cx,cy-r);await page.mouse.down();
    await page.mouse.move(cx+r,cy,{steps:7});await page.mouse.up();await timeAt(page,7);
    await page.mouse.click(cx,cy+r);await timeAt(page,12);
    await preset(page,hour).click();await timeAt(page,hour);
    await page.keyboard.press('Escape');
    await expect(room(page)).toHaveAttribute('data-world-rendered-mode','roam');
    expect(await room(page).getAttribute('data-world-pose')).toBe(seat);
  }
  await choose(page,'coast');await timeAt(page,22);
  await control(page,'clock').click();
  await page.locator('[data-clock-present]').click();await timeAt(page,17.32);
  await page.keyboard.press('Escape');
  await expect(control(page,'clock')).toBeFocused();
  await choose(page,'mountain');await timeAt(page,12);
  expect(errors).toEqual([]);
});

test('the two stereos play only on request, respond to their real knobs and release the terrace audio',async({page})=>{
  const requests:string[]=[];
  page.on('request',r=>{if(/\/audio\/space\//.test(r.url()))requests.push(r.url());});
  await start(page);
  await control(page,'speaker').click();
  await expect(page.locator('[data-room-playback]')).toBeVisible();
  expect(requests).toEqual([]);
  await page.locator('[data-room-player-close]').click();
  await expect(control(page,'speaker')).toBeFocused();
  for(const id of ['coast','mountain']){
    if(id==='mountain')await choose(page,id);
    await faceObject(page,'speaker');
    await hit(page,'speaker');
    await expect(room(page)).toHaveAttribute('data-world-inspect','speaker');
    await expect(room(page)).toHaveAttribute('data-room-sound','playing',{timeout:20_000});
    const volume=await point(page,'volume');
    expect(volume.clear).toBe(true);
    await page.mouse.move(volume.x,volume.y);await page.mouse.down();
    await page.mouse.move(volume.x,volume.y+30,{steps:5});await page.mouse.up();
    const value=Number(await page.locator('input[data-room-volume]').inputValue());
    expect(value).toBeLessThan(id==='coast'?55:35);
    const track=await room(page).getAttribute('data-room-track');
    await hit(page,'tuner');
    await expect(room(page)).not.toHaveAttribute('data-room-track',track!);
    await expect(room(page)).toHaveAttribute('data-room-sound','playing',{timeout:20_000});
    await page.locator('[data-room-playback]').click();
    await expect(room(page)).toHaveAttribute('data-room-sound','paused');
    await page.keyboard.press('Escape');
    await expect(room(page)).toHaveAttribute('data-world-rendered-mode','roam');
  }
  expect(requests.length).toBeGreaterThan(1);
  expect(requests.some(url=>url.includes('rain'))).toBe(false);
  expect(await page.evaluate(()=>localStorage.getItem('space:cafe:music-enabled:v1'))).toBeNull();
  await choose(page,'jiangnan');
  await expect(room(page)).not.toHaveAttribute('data-terrace-vista');
  await expect(page.locator('[data-magic-clock]')).toHaveCount(1);
  await expect(page.locator('.magic-clock__presets')).toHaveCount(0);
});

test.describe('handheld daylight',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'no-preference'});
  test('a swipe turns the view, a tap enters the window and the dial keeps moving over live snowfall',async({page})=>{
    await start(page);
    await choose(page,'mountain');
    const canvas=page.locator('.space-world__canvas');
    const before=await room(page).getAttribute('data-world-pose');
    const session=await page.context().newCDPSession(page);
    for(const x of [150,165,181,200]){
      await session.send('Input.dispatchTouchEvent',{type:x===150?'touchStart':'touchMove',touchPoints:[{x,y:247}]});
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await session.detach();
    await expect(room(page)).not.toHaveAttribute('data-world-pose',before!);
    await expect(room(page)).toHaveAttribute('data-world-mode','roam');
    await canvas.tap({position:{x:94,y:249}});
    await expect(room(page)).toHaveAttribute('data-world-inspect','window');
    await expect(room(page)).toHaveAttribute('data-world-travel','false');
    await canvas.tap({position:{x:180,y:300}});
    await expect(room(page)).toHaveAttribute('data-world-travel','false');
    await control(page,'clock').tap();
    await expect(room(page)).toHaveAttribute('data-world-travel','false');
    await preset(page,22).tap();await timeAt(page,22);
    const clip={x:90,y:246,width:208,height:232};
    const photo=await page.screenshot({clip});await page.waitForTimeout(350);
    expect((await page.screenshot({clip})).equals(photo)).toBe(false);
    await preset(page,6.7).tap();await timeAt(page,6.7);
    await page.locator('[data-cafe-inspect-exit]').tap();
    await expect(room(page)).toHaveAttribute('data-world-travel','false');
    await control(page,'speaker').tap();
    await expect(page.locator('input[data-room-volume]')).toBeInViewport();
    await page.locator('[data-room-player-close]').tap();
    await expect(room(page)).toHaveAttribute('data-world-rendered-mode','roam');
  });
});

test('short landscape players leave both physical knobs and the volume slider reachable',async({page})=>{
  await page.setViewportSize({width:568,height:320});
  await start(page);
  for(const id of ['coast','mountain']){
    if(id==='mountain')await choose(page,id);
    await control(page,'speaker').click();
    await expect(room(page)).toHaveAttribute('data-world-rendered-mode','inspect');
    for(const [width,height] of [[568,320],[640,360],[812,375]]){
      await page.setViewportSize({width,height});
      // ResizeObserver updates the canvas before the next render publishes
      // the reframed camera. Project the knobs from that completed frame.
      await page.evaluate(()=>new Promise<void>(done=>{
        requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
      }));
      for(const name of ['volume','tuner'])await expect.poll(async()=>(await point(page,name)).clear).toBe(true);
      const slider=page.locator('input[data-room-volume]');
      await expect(slider).toBeInViewport({ratio:.99});
      expect(await slider.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.width>=72&&document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===el;
      })).toBe(true);
      const knob=await point(page,'volume');
      const old=Number(await slider.inputValue());
      await page.mouse.move(knob.x,knob.y);
      await expect(page.locator('.space-world__canvas')).toHaveCSS('cursor','ns-resize');
      await page.mouse.down();
      await page.mouse.move(knob.x,knob.y+(old<50?-30:30),{steps:3});await page.mouse.up();
      expect(Number(await slider.inputValue())).not.toBe(old);
    }
    await page.locator('[data-room-player-close]').click();
  }
});
