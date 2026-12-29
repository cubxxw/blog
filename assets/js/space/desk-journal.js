import { mountDiary } from './diary.js';
import { openNotebook } from '../home-notebook.mjs';

// Keep a single dialog outside the Mac's projected screen. It owns neither a
// workspace window nor a camera pose. The room already pauses for open dialogs.
export function mountDeskJournal(root, signal) {
  const book=root.querySelector('[data-desk-journal]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const source=book?.querySelector('.nb-source').href;
  const diary=book&&mountDiary(root,book,signal);
  let leaf, closing;
  const motion=()=>!reduced.matches && root.dataset.environmentPaused!=='true';

  // A leaf is a temporary print of visible public type. Never clone forms,
  // images, IDs or drafts. The real scroll surface and selection stay mounted.
  function turn(row,direction) {
    leaf?.remove();
    if (!motion() || !row.el.offsetHeight || !book.animate) return;
    const page=book.querySelector('.nb-page');
    const scroll=page.querySelector('.nb-scroll');
    const sheet=document.createElement('div');
    sheet.className='desk-leaf';
    sheet.inert=true;
    sheet.setAttribute('aria-hidden','true');
    const print=document.createElement('div');
    print.className='desk-print';
    const top=scroll.getBoundingClientRect().top;
    for (const block of row.el.querySelectorAll('.nb-heading,h3:not([hidden]),.nb-body')) {
      const rect=block.getBoundingClientRect();
      if (rect.bottom<top || rect.top>top+scroll.clientHeight) continue;
      const copy=block.cloneNode(true);
      copy.querySelector('.nb-flag')?.remove();
      copy.style.top=(rect.top-top)+'px';
      print.append(copy);
    }
    sheet.append(print);
    page.append(sheet);
    leaf=sheet;
    const animation=sheet.animate([
      {transform:'perspective(1800px) rotateY(0deg)',opacity:1},
      {transform:'perspective(1800px) rotateY(-54deg) skewY(-2deg)',opacity:1,offset:.38},
      {transform:'perspective(1800px) rotateY(-122deg) skewY(-1deg) scaleX(.88)',opacity:1,offset:.7},
      {transform:'perspective(1800px) rotateY(-174deg) scaleX(.73)',opacity:0},
    ],{duration:420,direction:direction>0?'normal':'reverse',easing:'cubic-bezier(.3,.05,.22,1)'});
    animation.onfinish=animation.oncancel=()=>{sheet.remove();if(leaf===sheet)leaf=null;};
  }

  function open(trigger,point) {
    if (!book || root.hidden || root.querySelector('dialog[open]') || signal.aborted) return;
    const rect=trigger.getBoundingClientRect();
    const x=point?.x??rect.left+rect.width/2, y=point?.y??rect.top+rect.height/2;
    book.style.setProperty('--from-x',(x-innerWidth/2)+'px');
    book.style.setProperty('--from-y',(y-innerHeight/2)+'px');
    book.toggleAttribute('data-still',!motion());
    const focus=()=>{
      if (trigger.isConnected && !trigger.closest('[inert],[hidden]')) trigger.focus({preventScroll:true});
    };
    openNotebook(book,{href:source,focus},{
      turn,mark:diary.mark,
      close(finish) {
        if (closing) return;
        leaf?.remove();
        if (!motion() || !book.animate || !book.open) return finish();
        closing=book.animate([
          {opacity:1,transform:'none'},
          {opacity:0,transform:'translate(var(--from-x),var(--from-y)) scale(.16) rotate(-5deg)'}
        ],{duration:240,easing:'cubic-bezier(.5,0,.9,.6)'});
        closing.onfinish=closing.oncancel=()=>{closing=null;finish();};
      },
    });
  }

  root.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-paper-journal]');
    if (trigger) open(trigger);
  },{signal});
  function dismiss(){
    diary?.close();
    if(book?.open)book.close();
    closing?.cancel();
    leaf?.remove();
  }
  signal.addEventListener('abort',dismiss,{once:true});
  window.addEventListener('hashchange',dismiss,{signal});
  return {open,write:diary?.write,get active(){return Boolean(book?.open||diary?.active);}};
}
