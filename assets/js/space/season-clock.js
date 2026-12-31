import { roomMidnight, townRoutine, scenes } from './jiangnan-routine.mjs';
const TAU = Math.PI * 2,
  DAY = 86400;
const angle = (x, y, cx, cy) => Math.atan2(x - cx, cy - y);
const difference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// The dial owns its pointer and keyboard gestures. Its outside belongs to the
// room, so the ordinary outside-click retreat needs no second Back button.
export function mountSeasonClock({
  root,
  zh = true,
  getTime,
  onGrab,
  onTravel,
  onCommit,
  onSeason,
  onPresent,
  onClose,
}) {
  const abort = new AbortController(),
    t = (cn, en) => (zh ? cn : en);
  const host = document.createElement('section');
  host.className = 'season-clock';
  host.dataset.magicClock = '';
  host.hidden = true;
  host.setAttribute('aria-label', t('江南四季 · 模拟时钟', 'Jiangnan seasons · Simulated clock'));
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * TAU,
      r = i % 2 ? 92 : 87;
    return `<line x1="${120 + Math.sin(a) * r}" y1="${120 - Math.cos(a) * r}" x2="${120 + Math.sin(a) * 98}" y2="${120 - Math.cos(a) * 98}" class="${i % 2 ? '' : 'hour'}"/>`;
  }).join('');
  const labels = [
    ['00', 0],
    ['06', Math.PI / 2],
    ['12', Math.PI],
    ['18', Math.PI * 1.5],
  ]
    .map(([label, a]) => `<text x="${120 + Math.sin(a) * 77}" y="${124 - Math.cos(a) * 77}">${label}</text>`)
    .join('');
  const presets = [
    ['spring', t('春晓', 'Spring'), 4, 7 * 60 + 12, 'clear'],
    ['summer', t('夏夜', 'Summer'), 7, 21 * 60 + 16, 'clear'],
    ['autumn', t('秋暮', 'Autumn'), 11, 16 * 60 + 26, 'clear'],
    ['winter', t('冬雪', 'Winter'), 1, 9 * 60 + 8, 'snow'],
  ];
  const names = {
    auto: t('自动', 'Auto'),
    clear: t('晴', 'Clear'),
    cloud: t('多云', 'Cloudy'),
    rain: t('雨', 'Rain'),
    snow: t('雪', 'Snow'),
  };
  const moon = t('星夜', 'Stars');
  const icons = {
    auto: '<path d="M20 10a8.3 8.3 0 0 0-14-4L3.5 9m0-5v5h5M4 14a8.3 8.3 0 0 0 14 4l2.5-3m0 5v-5h-5"/>',
    clear:
      '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2.2 2.2m9.6 9.6L19 19M5 19l2.2-2.2m9.6-9.6L19 5"/>',
    night: '<path d="M20.5 14.6A9 9 0 0 1 9.4 3.5a9 9 0 1 0 11.1 11.1ZM17 2l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>',
    cloud: '<path d="M7 18h10a4.5 4.5 0 1 0-.6-9A6.6 6.6 0 0 0 4 11a3.8 3.8 0 0 0 3 7Z"/>',
    rain: '<path d="M6 15a4 4 0 0 1-1-7 6 6 0 0 1 11-.7 4 4 0 0 1 2 7.7M9 14l-2 6m6-6-2 6m6-6-2 6"/>',
    snow: '<path d="M12 2v20M4 7l16 10M4 17 20 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1"/>',
  };
  const icon = (id) =>
    `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55" aria-hidden="true">${icons[id]}</svg>`;
  const digits = (n) => String(n).padStart(2, '0');
  const format = (minutes) => digits(Math.floor(minutes / 60)) + ':' + digits(minutes % 60);
  const options = (n) =>
    Array.from({ length: n }, (_, i) => `<option value="${i}">${digits(i)}</option>`).join('');
  const months = zh
    ? '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ').map((n) => n + '月')
    : 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  host.innerHTML = `
 <div class="season-clock__dial">
  <div class="season-clock__track" role="slider" tabindex="0" aria-label="${t('小屋时间', 'Room time')}" aria-valuemin="0" aria-valuemax="1439" data-clock-dial>
   <svg viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="108" class="season-clock__rim"/><circle cx="120" cy="120" r="101" class="season-clock__inner"/>${ticks}${labels}<g class="season-clock__hand" data-clock-hand><path d="M120 18 L124 25 L120 34 L116 25Z"/></g></svg>
  </div>
  <div class="season-clock__center">
   <span data-clock-phase></span>
   <div data-clock-readout><select data-clock-hour aria-label="${t('小时', 'Hour')}">${options(24)}</select><span>:</span><select data-clock-minute aria-label="${t('分钟', 'Minute')}">${options(60)}</select></div>
   <button type="button" data-clock-present>${t('回到此刻', 'Reset')}</button>
  </div>
 </div>
 <div class="season-clock__calendar">
   <div class="season-clock__date">
    <label><select data-clock-month aria-label="${t('月份', 'Month')}">${months.map((label, i) => `<option value="${i + 1}">${label}</option>`).join('')}</select><svg viewBox="0 0 14 8" width="11" height="7" aria-hidden="true"><path d="m1 1 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></label>
    <span data-clock-climate title="${t('杭州附近 1991–2020 年平均值 · ERA5 / Open-Meteo', '1991–2020 averages near Hangzhou · ERA5 / Open-Meteo')}"></span>
   </div>
   <div class="season-clock__presets" role="group" aria-label="${t('一键换季', 'Season presets')}">${presets.map(([id, label, m, minutes, w]) => `<button type="button" data-clock-season="${id}" title="${months[m - 1]} · ${format(minutes)} · ${id === 'summer' ? moon : names[w]}">${label}</button>`).join('')}</div>
 </div>
 <div class="season-clock__weather" role="group" aria-label="${t('模拟天气', 'Simulated weather')}">${Object.entries(
   names
 )
   .map(
     ([key, label]) =>
       `<button type="button" data-clock-weather="${key}">${icon(key)}<span>${label}</span></button>`
   )
   .join('')}</div>
 <button class="season-clock__fold" type="button" data-clock-fold aria-expanded="true" aria-label="${t('收起时钟，欣赏窗景', 'Hide the dial and enjoy the view')}">
  <span data-clock-summary></span><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
 </button>
 <button class="season-clock__exit" type="button" data-clock-exit aria-label="${t('回到书房', 'Back to the study')}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.7" aria-hidden="true"><path d="m5 5 14 14M5 19 19 5"/></svg></button>`;
  root.append(host);
  const get = (key) => host.querySelector(`[data-clock-${key}]`);
  const dial = get('dial'),
    hand = get('hand'),
    phase = get('phase'),
    hour = get('hour'),
    minute = get('minute'),
    month = get('month'),
    climate = get('climate');
  const fold = get('fold'),
    summary = get('summary');
  const weatherControls = [...host.querySelectorAll('[data-clock-weather]')];
  let drag = null,
    disposed = false,
    lastKey = '';
  const phases = {
    night: t('夜', 'Night'),
    dawn: t('晨', 'Dawn'),
    day: t('昼', 'Day'),
    sunset: t('夕', 'Dusk'),
    twilight: t('暮', 'Dusk'),
  };
  function update(state = getTime()) {
    if (disposed || host.hidden) return;
    hand.style.transform = `rotate(${(state.seconds / DAY) * 360}deg)`;
    const { label, weather, weatherMode, season, borrowed } = state;
    const key = [label, weather, weatherMode, state.month, borrowed, state.phase].join('/');
    if (lastKey === key) return;
    lastKey = key;
    const isNight = state.phase === 'night';
    if (document.activeElement !== hour) hour.value = String(Math.floor(state.hour));
    if (document.activeElement !== minute) minute.value = String(Math.floor(state.seconds / 60) % 60);
    month.value = String(state.month);
    const { scene } = townRoutine(state);
    const activity = t(...scenes[scene]);
    host.dataset.townScene = scene;
    summary.textContent = months[state.month - 1] + ' · ' + label + ' · ' + activity;
    summary.parentElement.title = activity;
    const sky = isNight && weather === 'clear' ? moon : names[weather];
    phase.textContent = isNight && weather === 'clear' ? moon : phases[state.phase] + ' · ' + sky;
    dial.setAttribute('aria-valuenow', String(Math.floor(state.seconds / 60)));
    dial.setAttribute('aria-valuetext', label + ' · ' + activity);
    const avg = t('杭州月均', 'Hangzhou avg') + ' ' + state.meanTemp.toFixed(1) + '°C';
    const times =
      t('日出 ', 'Rise ') + format(state.sunrise) + '   ' + t('日落 ', 'Set ') + format(state.sunDown);
    climate.textContent = avg + '\n' + times;
    for (const button of weatherControls) {
      const id = button.dataset.clockWeather;
      button.setAttribute('aria-pressed', String(id === weatherMode));
      if (id === 'clear' && button.dataset.night !== String(isNight)) {
        button.dataset.night = String(isNight);
        button.innerHTML =
          icon(isNight ? 'night' : 'clear') + '<span>' + (isNight ? moon : names.clear) + '</span>';
      }
    }
    host.dataset.phase = state.phase;
    host.dataset.season = season;
    host.dataset.borrowed = String(borrowed);
  }
  const listen = (node, event, fn) => node.addEventListener(event, fn, { signal: abort.signal });
  function choose(change) {
    finish();
    onSeason(change);
    lastKey = '';
    update();
  }
  function collapse(value) {
    finish();
    host.classList.toggle('season-clock--folded', value);
    fold.setAttribute('aria-expanded', String(!value));
    fold.setAttribute(
      'aria-label',
      value ? t('展开四季时钟', 'Show the clock') : t('收起时钟，欣赏窗景', 'Hide the dial and enjoy the view')
    );
  }
  listen(fold, 'click', () => collapse(fold.getAttribute('aria-expanded') === 'true'));
  listen(get('exit'), 'click', () => onClose?.());
  listen(month, 'change', () => choose({ month: Number(month.value) }));
  for (const select of [hour, minute]) {
    listen(select, 'change', () => {
      const current = getTime();
      const hours = select === hour ? Number(hour.value) : Math.floor(current.hour);
      const minutes = select === minute ? Number(minute.value) : Math.floor(current.seconds / 60) % 60;
      onTravel(roomMidnight(current) + hours * 3600 + minutes * 60);
      onCommit?.();
      update();
    });
    listen(select, 'blur', () => {
      lastKey = '';
      update();
    });
  }
  for (const [id, , month, minutes, weather] of presets) {
    listen(host.querySelector(`[data-clock-season="${id}"]`), 'click', () =>
      choose({ month, minutes, weather })
    );
  }
  for (const button of weatherControls)
    listen(button, 'click', () => choose({ weather: button.dataset.clockWeather }));
  function finish() {
    if (!drag) return;
    const id = drag.id;
    drag = null;
    host.removeAttribute('data-dragging');
    if (dial.hasPointerCapture(id)) dial.releasePointerCapture(id);
    onCommit?.();
  }
  dial.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || event.target.closest('button')) return;
      const b = dial.getBoundingClientRect(),
        cx = b.x + b.width / 2,
        cy = b.y + b.height / 2;
      if (Math.hypot(event.clientX - cx, event.clientY - cy) < b.width * 0.26) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
      onGrab?.();
      drag = {
        id: event.pointerId,
        cx,
        cy,
        last: angle(event.clientX, event.clientY, cx, cy),
        seconds: getTime().unwrapped,
      };
      host.dataset.dragging = 'true';
      dial.setPointerCapture(event.pointerId);
      dial.focus({ preventScroll: true });
    },
    { signal: abort.signal }
  );
  dial.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      event.preventDefault();
      const a = angle(event.clientX, event.clientY, drag.cx, drag.cy);
      drag.seconds += (difference(a, drag.last) / TAU) * DAY;
      drag.last = a;
      onTravel(drag.seconds);
      update();
    },
    { signal: abort.signal }
  );
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'])
    dial.addEventListener(kind, finish, { signal: abort.signal });
  dial.addEventListener(
    'keydown',
    (event) => {
      if (event.target.closest('button') || event.metaKey || event.ctrlKey || event.altKey) return;
      const state = getTime(),
        step = event.shiftKey ? 3600 : 300;
      const shifts = {
        ArrowRight: step,
        ArrowUp: step,
        ArrowLeft: -step,
        ArrowDown: -step,
        PageUp: 3600,
        PageDown: -3600,
      };
      let target;
      if (event.key in shifts) target = state.unwrapped + shifts[event.key];
      else if (event.key === 'Home') target = roomMidnight(state);
      else if (event.key === 'End') target = roomMidnight(state) + DAY - 60;
      else return;
      event.preventDefault();
      event.stopPropagation();
      onTravel(target);
      onCommit?.();
      update();
    },
    { signal: abort.signal }
  );
  dial.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || Math.abs(event.deltaY) < 1) return;
      event.preventDefault();
      event.stopPropagation();
      onTravel(getTime().unwrapped + Math.sign(event.deltaY) * 300);
      onCommit?.();
      update();
    },
    { signal: abort.signal, passive: false }
  );
  host.querySelector('[data-clock-present]').addEventListener(
    'click',
    (event) => {
      event.stopPropagation();
      finish();
      onPresent?.();
      update();
    },
    { signal: abort.signal }
  );
  host.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }
    },
    { signal: abort.signal }
  );
  window.addEventListener('blur', finish, { signal: abort.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) finish();
    },
    { signal: abort.signal }
  );
  return {
    element: host,
    contains: (node) => host.contains(node),
    update,
    show() {
      collapse(false);
      lastKey = '';
      host.hidden = false;
      update();
      dial.focus({ preventScroll: true });
    },
    hide() {
      finish();
      host.hidden = true;
    },
    settle: finish,
    dispose() {
      if (disposed) return;
      finish();
      disposed = true;
      abort.abort();
      host.remove();
    },
  };
}
