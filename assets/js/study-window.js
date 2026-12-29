// A short dolly back to the real, measured window. No scroll lock or timeout
// on navigation. Leave the page alone once the visitor has started reading.
(() => {
  const study = document.querySelector('.study-window');
  if (!study) return;
  const view = study.querySelector('.study-view');
  const picture = study.querySelector('.study-picture');
  const chair = picture.querySelector('.study-chair');
  const shelf = study.querySelector('details');
  const image = picture.querySelector('img');
  const showPreview = () => { image.style.opacity = '0'; };
  if (image.complete && !image.naturalWidth) showPreview();
  image.addEventListener('error', showPreview);
  image.addEventListener('load', () => image.style.removeProperty('opacity'));
  const fine = matchMedia('(pointer:fine) and (hover:hover)');
  const motion = matchMedia('(prefers-reduced-motion:no-preference)');
  const connection = navigator.connection;
  const limited = connection?.saveData || /^(slow-)?[23]g$/.test(connection?.effectiveType);
  let visible = true;
  let flying = false;

  function rest() {
    picture.style.removeProperty('transform');
    chair.style.removeProperty('transform');
  }
  function update() {
    const still = !visible || document.hidden || limited || !motion.matches;
    study.toggleAttribute('data-still', still);
    rest();
  }
  update();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(view);
  }
  document.addEventListener('visibilitychange', update);
  motion.addEventListener('change', update);
  fine.addEventListener('change', rest);
  shelf.addEventListener('toggle', rest);
  view.addEventListener('pointermove', event => {
    if (flying || !fine.matches || study.hasAttribute('data-still') || shelf.open || event.pointerType !== 'mouse') return;
    const box = view.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    picture.style.transform = `rotateX(${-y*6}deg) rotateY(${x*8}deg)`;
    chair.style.transform = `translate3d(${x*4}px,0,10px)`;
  });
  view.addEventListener('pointerleave', rest);
  view.addEventListener('pointercancel', rest);
  window.addEventListener('pagehide', rest);

  // In the room the hero can be readable long before images lower down
  // or third-party scripts finish. The parent still has its load fallback.
  const host = window.frameElement;
  if (host?.parentElement?.classList.contains('space-listening-page')) {
    const ready = () => {
      // The room may still be booting when its child finishes decoding.
      study.dataset.ready = '';
      host.dispatchEvent(new CustomEvent('study-ready', {detail: document}));
    };
    Promise.race([image.decode(), new Promise(resolve => setTimeout(resolve, 600))]).then(ready, ready);
  }
  // Acknowledge the first click even while the browser waits for Space.
  // The link remains native and its hit target never moves.
  if (!host && motion.matches && picture.animate) {
    let approach;
    study.addEventListener('click', event => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey ||
          event.shiftKey || !motion.matches || !event.target.closest('.study-computer, .study-caption a')) return;
      approach?.cancel();
      rest();
      approach = picture.animate([
        {scale:1}, {scale:1.04,offset:.36}, {scale:1.045,offset:.85}, {scale:1}
      ],{duration:1700,easing:'cubic-bezier(.2,.72,.32,1)'});
    });
    const stopApproach = () => approach?.cancel();
    motion.addEventListener('change', stopApproach);
    window.addEventListener('pagehide', stopApproach);
  }
  const navigation = performance.getEntriesByType('navigation')[0];
  if (!motion.matches || limited || document.hidden || location.hash || window !== window.top ||
      navigation?.type === 'back_forward' || !picture.animate ||
      (navigation?.type !== 'reload' && document.referrer.startsWith(location.origin + '/'))) return;

  const events = new AbortController();
  let layer, deadline;
  function end() {
    if (events.signal.aborted) return;
    events.abort();
    clearTimeout(deadline);
    layer?.remove();
    flying = false;
  }
  for (const type of ['keydown','pointerdown','wheel','scroll','resize','pagehide']) {
    window.addEventListener(type, end, {signal: events.signal, passive: true, capture: type !== 'scroll'});
  }
  document.addEventListener('visibilitychange', end, {signal: events.signal});
  motion.addEventListener('change', end, {signal: events.signal});
  // Paint the backdrop with the hero. Waiting for decode here would briefly
  // show the finished page before cutting back to the close-up.
  const wide = innerWidth >= 1000 && innerHeight >= 620 && fine.matches;
  if (wide) {
    if (scrollY || performance.getEntriesByName('first-contentful-paint').length) return end();
    flying = true;
    layer = document.createElement('div');
    layer.className = 'study-flight';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.setProperty('--study-wood',picture.style.getPropertyValue('--study-wood'));
    document.body.append(layer);
  }
  const started = performance.now();
  deadline = setTimeout(end, 350);
  image.decode().then(() => {
    const box = view.getBoundingClientRect();
    if (events.signal.aborted || performance.now() - started > 350 || scrollY || box.top >= innerHeight || !box.width) return end();
    clearTimeout(deadline);
    if (!wide) {
      const arrival = picture.animate([
        {transform: 'translateZ(-55px) rotateX(6deg) rotateY(-6deg)'}, {transform: 'none'}
      ], {duration: 750, easing: 'cubic-bezier(.18,.75,.24,1)'});
      events.signal.addEventListener('abort', () => arrival.cancel());
      arrival.finished.then(end, end);
      return;
    }

    const print = picture.cloneNode(true);
    // Use the original pane mask. Do not duplicate its id or any controls.
    print.querySelector('defs').remove();
    print.querySelector('img').alt = '';
    Object.assign(print.style, {left: box.left+'px', top: box.top+'px', width: box.width+'px'});
    layer.append(print);
    layer.classList.add('is-ready');
    const dx = (innerWidth - box.width) / 2 - box.left;
    const dy = (innerHeight - box.height) / 2 - box.top;
    const zoom = Math.min(innerWidth * .86, innerHeight * 1.2, 1120) / box.width;
    const timing = {duration: 1180, easing: 'cubic-bezier(.43,.02,.18,1)'};
    print.querySelector('.study-chair').animate([
      {transform:'translateZ(56px)'}, {transform:'none'}
    ], timing);
    print.animate([
      {transform:`translate(${dx}px,${dy}px) scale(${zoom}) perspective(1000px) rotateY(-6deg) rotateX(3deg)`},
      {transform:'translate(0,0) scale(1) perspective(1000px) rotateY(0) rotateX(0)'}
    ], timing).finished.then(end, end);
    // Crossfade in wall-clock time once the moving picture and original
    // line up. Camera easing here would expose two desks side by side.
    const fade = {duration: timing.duration};
    layer.animate([{opacity:1,offset:.91},{opacity:0}],fade);
    const reveal = study.closest('.hp-bear-orbit-wrap').animate([
      {opacity:0,offset:0},{opacity:0,offset:.88},{opacity:1,offset:.91},{opacity:1}
    ],fade);
    events.signal.addEventListener('abort', () => reveal.cancel());
  }).catch(end);
})();
