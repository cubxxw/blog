import {test,expect} from '../helpers/frozen-site';
import {lookAtRoomObject,dragRoomTouch} from '../helpers/room-interaction';

test.use({reducedMotion:'reduce',channel:'chromium',launchOptions:{
  args:process.platform==='darwin' && process.env.SPACE_SOFTWARE_QA!=='1'
    ? ['--enable-gpu','--use-angle=metal']
    : ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
}});
test.beforeEach(async({page})=>{
  test.setTimeout(90_000);
  await page.addInitScript(()=>{
    localStorage.setItem('space:cafe:theme:v2','jiangnan');
    localStorage.setItem('space:cafe:onboarding:v1','seen');
  });
  await page.route('**/.netlify/functions/public-journal',route=>route.fulfill({json:{
    revision:1,tormie:true,notes:[
      {id:'b7b91a8b-3e41-4294-b138-60846771a863',published:'2026-11-04T12:00:00Z',text:'池塘边的柳树'},
      {id:'00000000-0000-0000-0000-000000000002',published:'2026-11-03T12:00:00Z',text:'山里的风'},
    ],
  }}));
});

test('the physical notebook opens and turns in place without entering the computer',async({page,isMobile})=>{
  await page.goto(isMobile?'/space/':'/zh/space/');
  const room=page.locator('[data-bear-workspace]'),book=room.locator('[data-desk-journal]');
  await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
  await expect(room).toHaveAttribute('data-world-renderer','jiangnan');
  await expect(room).toHaveAttribute('data-world-travel','false');
  const p=await lookAtRoomObject(page,'notebook');
  const pose=await room.getAttribute('data-world-pose');
  if (isMobile) await page.touchscreen.tap(p.x,p.y);
  else await page.mouse.click(p.x,p.y);
  await expect(book.locator('[data-current] .nb-body')).toHaveText('池塘边的柳树');
  await expect(room).toHaveAttribute('data-cafe-mode','cafe');
  await expect(room.locator('[data-space-window="notes"]')).toBeHidden();
  await expect(book.locator('.nb-case')).toBeHidden();
  if (isMobile) {
    const box=(await book.locator('.nb-scroll').boundingBox())!;
    await dragRoomTouch(page,{x:box.x+box.width*.8,y:box.y+60},{x:box.x+box.width*.2,y:box.y+60});
  } else await book.locator('.nb-next').click();
  await expect(book.locator('output')).toHaveText('2 / 2');
  await expect(book.locator('.desk-leaf')).toHaveCount(0);
  await book.locator('.nb-scroll').press('ArrowLeft');
  await expect(book.locator('output')).toHaveText('1 / 2');
  await page.keyboard.press('Escape');
  await expect(book).toBeHidden();
  await expect(room).toHaveAttribute('data-world-mode','roam');
  await expect(room).toHaveAttribute('data-world-pose',pose!);
  if (isMobile) {
    await page.touchscreen.tap(p.x,p.y+19);
    await expect(book).toBeVisible();
    await book.locator('.nb-close').click();
    await expect(book).toBeHidden();
  }
  const shortcut=room.locator('[data-room-object="notebook"]');
  // Hold the first month in flight while the reader explicitly asks for it.
  let downloads=0, liveReads=0, release!:()=>void;
  page.on('request',req=>{if (req.url().endsWith('/.netlify/functions/public-journal')) liveReads++;});
  const held=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/growth/posts/*-thought-notes/',async route=>{
    downloads++;
    await held;
    await route.continue();
  });
  await shortcut.press('Enter');
  await expect(book.locator('output')).toHaveText('1 / 2');
  const initialReads=liveReads;
  try {
    await expect.poll(()=>downloads).toBe(1);
    await book.locator('.nb-monthly').click();
    // A tab becoming visible normally refreshes the feed just like the poll.
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  } finally { release(); }
  await expect(page).toHaveURL(/\/space\/$/);
  await expect(book.locator('.nb-source')).toHaveAttribute('href',/growth\/posts\/.*#/);
  expect(downloads).toBe(1);
  expect(liveReads).toBe(initialReads);
  await book.locator('.nb-prev').click();
  await expect(book.locator('output')).toHaveText('2 / 2');
  await expect.poll(()=>liveReads).toBeGreaterThan(initialReads);
  await book.locator('.nb-close').click();
  await expect(shortcut).toBeFocused();
});

test('the computer preserves private text and selection, searches public entries and can reopen the book',async({page,isMobile})=>{
  await page.goto((isMobile?'/':'/zh/')+'space/#thoughts');
  const finder=page.locator('.space-journal');
  await expect(finder.locator('[data-journal-entries] li')).toHaveCount(2,{timeout:30_000});
  const openNotes=()=>page.evaluate(()=>(window as any).BearSpace.execute('open',{app:'notes'}));
  await openNotes();
  const notes=page.locator('.space-notes'),editor=notes.locator('[data-note-editor]');
  const draft='a private draft';
  await editor.fill(draft);
  await editor.evaluate(el=>(el as HTMLTextAreaElement).setSelectionRange(2,6));
  const rule=notes.locator('[data-note-rule]');
  const state=await rule.getAttribute('aria-pressed');
  await rule.click();
  await expect(rule).not.toHaveAttribute('aria-pressed',state!);
  await notes.locator('[data-note-clips]').click();
  await expect(notes.locator('[data-excerpt-shelf]')).toBeFocused();
  await notes.locator('[data-note-write]').click();
  await expect(editor).toBeFocused();
  expect(await editor.evaluate((el:HTMLTextAreaElement)=>[el.selectionStart,el.selectionEnd])).toEqual([2,6]);
  await notes.locator('[data-open="welcome"]').click();
  const search=finder.locator('[data-journal-find]');
  await search.fill('山里');
  await expect(finder.locator('[data-journal-entries] li:visible p').first()).toHaveText('山里的风');
  await expect(finder.locator('[data-journal-entries] li:visible')).toHaveCount(1);
  await search.fill(draft);
  await expect(finder.locator('[data-journal-entries] li:visible')).toHaveCount(0);
  await search.fill('');
  await expect(finder.locator('[data-journal-entries] li:visible')).toHaveCount(2);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const trigger=finder.locator('[data-paper-journal]');
  await trigger.click();
  const book=page.locator('[data-desk-journal]');
  await expect(book.locator('output')).toHaveText('1 / 2');
  await expect(book).not.toContainText(draft);
  expect(await book.locator('.nb-next').evaluate((el:HTMLButtonElement)=>{
    el.click();
    const sheet=document.querySelector<HTMLElement>('.desk-leaf');
    return sheet?.inert && !sheet.querySelector('textarea,form,input,[id]');
  })).toBe(true);
  await expect(book.locator('output')).toHaveText('2 / 2');
  await expect(book.locator('.desk-leaf')).toHaveCount(0);
  await book.locator('.nb-close').click();
  await expect(trigger).toBeFocused();
  await openNotes();
  await expect(editor).toHaveValue(draft);
});

test('one Finder click reads the latest journal and closes back to the same desk',async({page,isMobile})=>{
  await page.goto(isMobile?'/space/':'/zh/space/');
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
  await page.locator('[data-room-desk]').click();
  const entry=page.locator('.space-finder-home__item[data-paper-journal]');
  await expect(entry).toBeInViewport();
  await entry.click();
  const book=page.locator('[data-desk-journal]');
  await expect(book.locator('[data-current] .nb-body')).toHaveText('池塘边的柳树');
  await expect(page.locator('[data-note-editor],.space-journal:visible')).toHaveCount(0);
  await book.locator('.nb-close').click();
  await expect(book).toBeHidden();
  await expect(entry).toBeFocused();
  await entry.click();
  await book.locator('.nb-monthly').click();
  const source=book.locator('.nb-source');
  await expect(source).toHaveAttribute('href',/growth\/posts\/.*#/);
  const url=await source.evaluate((node:HTMLAnchorElement)=>node.href);
  await source.click();
  await expect(book).toBeHidden();
  await expect(page.locator('[data-browser-address]')).toHaveValue(url);
  await expect(page.locator('[data-space-browser] iframe')).toHaveAttribute('src',url);
  await expect(page).toHaveURL(/\/space\/$/);
  await expect(page.locator('[data-bear-workspace]')).toHaveAttribute('data-world-mode','workspace');
});

test('a highlight set during monthly search survives clearing the filter',async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/zh/space/');
  const room=page.locator('[data-bear-workspace]'),book=room.locator('[data-desk-journal]');
  await expect(room).toHaveAttribute('data-boot-state','complete',{timeout:30_000});
  await room.locator('[data-room-object="notebook"]').press('Enter');
  await book.locator('.nb-monthly').click();
  const search=book.locator('.nb-search input');
  await expect(search).toBeVisible();
  const card=book.locator('.nb-index button[aria-current]');
  const term=(await card.locator('span').innerText()).trim().slice(0,8);
  const id=await card.getAttribute('data-id');
  await search.fill(term);
  const mark=book.locator('[data-current] .nb-flag');
  await mark.click();
  await expect(mark).toHaveAttribute('aria-pressed','true');
  await search.clear();
  await expect(card).toHaveAttribute('data-id',id!);
  await expect(card).toHaveAttribute('data-important','');
  await expect(mark).toHaveAttribute('aria-pressed','true');
  await mark.click();
  await expect(card).not.toHaveAttribute('data-important');
});
