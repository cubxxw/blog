import { createWindow, loadWindow } from './window.mjs';
import { stillTime } from './score.mjs';

const icons = {
  pause: 'M8 5v14m8-14v14',
  play: 'M7 4v16l12-8Z',
  curtain: 'M2 4h20M4 5v15h5l-2-5c3-3 4-6 4-10m9 0v15h-5l2-5c-3-3-4-6-4-10M4 15h3m10 0h3',
  spark: 'M12 2v5m0 10v5M2 12h5m10 0h5M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3M12 11v2m-1-1h2',
};
function button(kind, label, showLabel = false) {
  const el = document.createElement('button');
  el.type = 'button';
  el.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"><path/></svg>';
  el.querySelector('path').setAttribute('d', icons[kind]);
  el.setAttribute('aria-label', label);
  el.title = label;
  if (showLabel) el.append(label);
  return el;
}

export async function mountShow(stage, urls, { zh, quiet = false, signal, startClosed = false }) {
  const images = await loadWindow(urls);
  if (signal.aborted) return;
  const t = (cn, en) => (zh ? cn : en);
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    t(
      '桥上有人提灯过河，岸边一家人陪孩子玩仙女棒。小熊守着热咖啡，看两岸的烟花。',
      'Lanterns cross a stone bridge. A child waves a sparkler with their parents while a bear watches the fireworks beside a steaming cup of coffee.'
    )
  );
  const scene = createWindow(canvas, images, zh);
  const play = button('pause', ''),
    curtain = button('curtain', t('合上窗帘', 'Close curtains'));
  const send = button('spark', t('放一朵烟花', 'Light a firework'), true);
  const start = button('spark', t('迎接新年', 'Welcome the New Year'), true);
  const tools = document.createElement('div');
  tools.className = 'ny-tools';
  tools.append(curtain, play);
  send.className = 'ny-launch';
  start.className = 'ny-invitation';
  stage.replaceChildren(canvas, tools, send, start);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = quiet || reduce.matches,
    closed = startClosed;
  let time = paused ? stillTime : 0,
    closing = 0,
    stamp = 0,
    frame = 0;
  const on = (node, type, callback) => node.addEventListener(type, callback, { signal });
  function controls() {
    const label = paused ? t('播放烟花', 'Play fireworks') : t('暂停烟花', 'Pause fireworks');
    play.title = label;
    play.setAttribute('aria-label', label);
    play.querySelector('path').setAttribute('d', paused ? icons.play : icons.pause);
    tools.hidden = closed;
    send.hidden = closed;
    start.hidden = !closed;
    stage.dataset.curtains = closed ? 'closed' : 'open';
  }
  function paint() {
    scene.render(closed && !closing ? 0 : time, closed ? closing : time);
  }
  function request() {
    if (!signal.aborted && !document.hidden && !frame && (closing || (!closed && !paused)))
      frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    const dt = stamp ? (now - stamp) / 1000 : 0;
    stamp = now;
    if (closed) {
      closing = Math.max(0, closing - dt * 1.85);
      if (!closing) scene.reset();
    } else time += dt;
    paint();
    request();
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = stamp = 0;
    controls();
    paint();
    request();
  }
  function size() {
    if (scene.resize(stage.clientWidth, stage.clientHeight, devicePixelRatio)) paint();
  }
  on(start, 'click', () => {
    if (!closed) return;
    scene.reset();
    time = paused ? stillTime : closing;
    closing = 0;
    closed = false;
    sync();
    send.focus({ preventScroll: true });
  });
  on(curtain, 'click', () => {
    closing = paused || reduce.matches ? 0 : Math.min(time, 2.6);
    closed = true;
    if (!closing) scene.reset();
    sync();
    start.focus({ preventScroll: true });
  });
  on(play, 'click', () => {
    paused = !paused;
    if (!paused) scene.resume();
    sync();
  });
  function launch(x, y) {
    if (closed) return;
    // A tap while the cloth is moving should still be visible.
    if (time < 2) time = 2;
    scene.launch(time, x, y, paused);
    paint();
  }
  on(send, 'click', () => launch(0.5, 0.235));
  on(canvas, 'click', (e) => {
    if (closed) {
      start.click();
      return;
    }
    const r = canvas.getBoundingClientRect();
    launch((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  });
  on(reduce, 'change', () => {
    if (!reduce.matches) return;
    scene.reset();
    paused = true;
    closing = 0;
    time = stillTime;
    sync();
  });
  on(document, 'visibilitychange', () => {
    cancelAnimationFrame(frame);
    frame = stamp = 0;
    request();
  });
  const observer = new ResizeObserver(size);
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.width = canvas.height = 1;
      stage.replaceChildren();
    },
    { once: true }
  );
  controls();
  size();
  observer.observe(stage);
  request();
}
