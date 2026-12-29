// Slide the existing room over the live home, keeping its canvas, camera,
// fonts and audio in place. One animation owns the handoff in both directions.
export function createStudyFold(root, signal) {
  const doc = root.ownerDocument, win = doc.defaultView, html = doc.documentElement;
  const still = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let shot;

  function end(commit) {
    const current = shot;
    if (!current) return;
    shot = null;
    delete html.dataset.studyShot;
    delete current.home.dataset.studyHandoff;
    current.animation.cancel();
    if (commit) current.finish?.();
  }

  const settle = () => end(true);
  win.addEventListener('resize', settle, {signal});
  win.addEventListener('pagehide', settle, {signal});
  doc.addEventListener('visibilitychange', settle, {signal});
  still?.addEventListener('change', settle, {signal});
  signal.addEventListener('abort', () => end(false), {once:true});

  function play(child, enter, change) {
    if (shot?.enter === enter) return;
    // Escape can arrive before the desk has settled into the illustration.
    // Reverse the same timeline, so neither the crop nor the light jumps.
    if (enter && shot && shot.home===child?.documentElement && shot.animation.reverse) {
      shot.enter = true;
      shot.finish = change;
      if (!shot.animation.currentTime) return settle();
      html.dataset.studyShot = shot.home.dataset.studyHandoff = 'enter';
      try { shot.animation.reverse(); } catch { settle(); }
      return;
    }
    end(false);
    const home = child?.documentElement;
    const box = child?.querySelector('.study-view')?.getBoundingClientRect();
    const width = win.innerWidth, height = win.innerHeight;
    if (!box?.width || !box.height || !width || !height || box.top < 0 || box.bottom > height ||
        !root.animate || still?.matches || doc.hidden || root.hidden || root.dataset.worldReady !== 'true' || root.dataset.cafeMode !== 'cafe') {
      change();
      return;
    }
    const scale = Math.max(box.width / width, box.height / height);
    const x = box.left + box.width / 2 - width / 2;
    const y = box.top + box.height / 2 - height / 2;
    const crop = (size, target) => Math.max(0, (size - target / scale) / 2);
    const full = {transform:'translate3d(0,0,0) scale(1)', clipPath:'inset(0px 0px round 0px)'};
    const framed = {
      transform:`translate3d(${x}px,${y}px,0) scale(${scale})`,
      clipPath:`inset(${crop(height,box.height)}px ${crop(width,box.width)}px round ${11/scale}px)`,
    };
    // Ease the camera separately from the light: only dissolve when the
    // desks coincide. No synchronous WebGL readback or page-sized snapshots.
    const duration = width < 760 ? 450 : 610;
    const keys = enter ? [
      {...framed, opacity:0, easing:'ease-in'},
      {...framed, opacity:1, offset:.18, easing:'cubic-bezier(.4,.02,.19,1)'},
      {...full, opacity:1},
    ] : [
      {...full, opacity:1, easing:'cubic-bezier(.38,.02,.2,1)'},
      {...framed, opacity:1, offset:.76, easing:'ease-in-out'},
      {...framed, opacity:0},
    ];
    const direction = enter ? 'enter' : 'return';
    let animation;
    try {
      animation = root.animate(keys,{duration,fill:'both'});
    } catch {
      // A missing animation implementation must never own navigation.
      change();
      return;
    }
    html.dataset.studyShot = home.dataset.studyHandoff = direction;
    shot = {animation, home, enter, finish:enter ? change : null};
    if (!enter) change();
    const done = () => { if (shot?.animation===animation) settle(); };
    animation.finished.then(done,done);
  }
  return {play, cancel:() => end(false), get entering(){return shot?.enter===true;}};
}
