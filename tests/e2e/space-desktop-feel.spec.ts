import { test, expect, type Page } from '../helpers/frozen-site';
import { dragRoomTouch } from '../helpers/room-interaction';

test.use({reducedMotion:'reduce',channel:'chromium',launchOptions:{
  args:process.platform==='darwin' && process.env.SPACE_SOFTWARE_QA!=='1'
    ? ['--enable-gpu','--use-angle=metal']
    : ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
}});

const root=(page:Page)=>page.locator('[data-bear-workspace]');
test.beforeEach(async({page,isMobile})=>{
  test.setTimeout(90_000);
  if(!isMobile)await page.setViewportSize({width:1440,height:900});
  await page.addInitScript(()=>localStorage.setItem('space:cafe:onboarding:v1','seen'));
  await page.goto(isMobile?'/space/':'/zh/space/');
  await expect(root(page)).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
  await page.locator('[data-room-desk]').click();
  await expect(root(page)).toHaveAttribute('data-cafe-mode','desktop');
  await expect(page.locator('[data-finder-home] .finder-object')).toHaveCount(6);
});

test('automatic centering, native touch and interrupted wheel motion preserve control of the computer',async({page,isMobile})=>{
  if(!isMobile){
    await page.locator('[data-mac-menu="view"]').click();
    await page.locator('[data-mac-panel="view"] [data-computer-display="framed"]').click();
    await expect(root(page)).toHaveAttribute('data-computer-view','framed');
    const finder=page.locator('[data-space-window="welcome"]');
    await expect.poll(()=>finder.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return Math.abs(box.x+box.width/2-innerWidth/2);
    })).toBeLessThan(2);
  }
  await page.locator('.space-finder-home__item[data-open="reader"]').click();
  const list=page.locator('[data-library-list]');
  await expect(list).toBeVisible();
  const top=()=>list.evaluate(el=>el.scrollTop);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const b=(await list.boundingBox())!;
  const x=b.x+b.width*.54, y=b.y+b.height*.72;
  if(isMobile){
    await dragRoomTouch(page,{x,y},{x,y:y-b.height*.46});
    await expect.poll(top).toBeGreaterThan(20);
  }else{
    await page.mouse.move(x,y);
    await page.mouse.wheel(0,100);
    await expect.poll(top).toBe(100);
    const result=await list.evaluate(async el=>{
      const wheel=(deltaY:number,props:WheelEventInit={})=>el.dispatchEvent(new WheelEvent('wheel',{
        deltaMode:1,deltaY,cancelable:true,bubbles:true,...props,
      }));
      const paint=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
      const native=[wheel(2,{ctrlKey:true}),wheel(2,{shiftKey:true}),wheel(2,{deltaX:1}),wheel(.84,{deltaMode:0})];
      const intercepted=!wheel(5);
      for(let i=0;i<10&&el.scrollTop===100;i++)await paint();
      const turn=el.scrollTop;
      wheel(-2);
      for(let i=0;i<10&&el.scrollTop===turn;i++)await paint();
      el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
      return {native,intercepted,turn,stop:el.scrollTop};
    });
    expect(result.native.every(Boolean)).toBe(true);
    expect(result.intercepted).toBe(true);
    expect(result.turn).toBeGreaterThan(100);
    expect(result.stop).toBeLessThan(result.turn);
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('bear-library:v1')!).scroll)).toBe(result.stop);
    expect(await top()).toBe(result.stop);
    await page.emulateMedia({reducedMotion:'reduce'});
    expect(await list.evaluate(el=>el.dispatchEvent(new WheelEvent('wheel',{deltaMode:1,deltaY:3,cancelable:true,bubbles:true})))).toBe(true);
    await list.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await page.mouse.wheel(0,120);
    await page.mouse.move(12,12);
    await page.mouse.wheel(0,3);
  }
  await expect(root(page)).toHaveAttribute('data-world-mode','workspace');
});

test('a second tab can move Finder without the first tab recentering it',async({page,isMobile})=>{
  test.skip(isMobile,'Phones use a single fixed window.');
  const other=await page.context().newPage();
  const x=(tab:Page)=>tab.locator('[data-space-window="welcome"]').evaluate(el=>el.getBoundingClientRect().x);
  try{
    await other.setViewportSize({width:1440,height:900});
    await other.goto('/zh/space/');
    await expect(root(other)).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
    await other.keyboard.press('Control+k');
    await other.locator('[data-space-search-close]').click();
    const finder=other.locator('[data-space-window="welcome"]');
    await finder.focus();
    const start=await x(other);
    await other.keyboard.press('Alt+ArrowRight');
    await expect.poll(()=>x(other)).toBe(start+20);
    await page.bringToFront();
    await expect.poll(()=>x(page)).toBe(start+20);
    await page.locator('[data-space-window="welcome"]').focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(()=>x(page)).toBe(start+40);
  }finally{
    await other.close();
  }
});
