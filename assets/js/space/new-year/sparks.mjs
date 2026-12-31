import { cycle, score, random as rand, clamp, placeCue } from './score.mjs';

// Alley openings and courtyards on the winter panorama, in plate pixels.
// Keep the takeoff on a visible bank even when portrait crops most houses.
const courtyards = [
  [125, 466],
  [201, 467],
  [274, 468],
  [324, 464],
  [356, 457],
  [537, 462],
  [556, 469],
  [610, 468],
  [699, 466],
  [768, 463],
  [849, 460],
  [934, 462],
];
export function launchSite(stage, view, target, seed) {
  let best = Infinity,
    site;
  const aim = target + ((seed % 7) - 3) * stage.span * 0.041;
  const left = target < stage.w * 0.5;
  for (const [u, v] of courtyards) {
    const x = view.x + (view.width * u) / 1100;
    const margin = Math.max(0, stage.span * 0.085 - Math.min(x, stage.w - x));
    const cost = Math.abs(x - aim) + margin * 9 + (u < 440 === left ? 0 : stage.span * 0.31);
    if (cost < best) {
      best = cost;
      site = [x, view.y + (view.h * v) / 619];
    }
  }
  return site;
}

// Sample each star's whole trajectory at the current time. Refresh rate,
// pausing, orientation changes and skipped frames never change the pattern.
export function createSparks(c) {
  const tau = 2 * Math.PI,
    ascent = 1.23;
  const hues = ['#ffb95e', '#ff7468', '#ffc6dd', '#fac580', '#a2ccff', '#eb98ff', '#fff2b0', '#ff4264'];
  const bulbs = hues.map((h) => {
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 64;
    const b = stamp.getContext('2d'),
      g = b.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [p, col] of [
      [0, '#ffffff'],
      [0.082, '#fffbe5'],
      [0.15, h + 'ed'],
      [0.26, h + '77'],
      [0.45, h + '35'],
      [0.72, h + '0f'],
      [1, h + '00'],
    ])
      g.addColorStop(p, col);
    b.fillStyle = g;
    b.fillRect(0, 0, 64, 64);
    return stamp;
  });
  const halo = (x, y, r, r2, color, alpha) => {
    if (alpha < 0.004) return;
    c.save();
    c.translate(x, y);
    c.scale(r, r2);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(0.36, color + 'a0');
    g.addColorStop(1, color + '00');
    c.globalAlpha = clamp(alpha);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  function point(x, y, r, h, a) {
    if (a < 0.025 || r < 0.2) return;
    c.globalAlpha = clamp(a);
    c.drawImage(bulbs[h], x - r, y - r, r * 2, r * 2);
  }
  function shell(at, x, y, r, hue, kind, seed) {
    const rng = rand(seed),
      stars = [],
      willow = kind === 'willow',
      heart = kind === 'heart';
    const count = heart ? 108 : Math.round(clamp(r * 0.8, 32, 132));
    const sourceX = x + (rng() - 0.5) * 95,
      sourceY = 450;
    const launch = ascent;
    const life = willow ? 3.52 : heart ? 2.32 : 2.28;
    const target = r * (willow ? 1.02 : 1),
      gravity = r * (willow ? 0.19 : heart ? 0.08 : 0.118);
    for (let i = 0; i < count; i++) {
      const theta = i * 2.39996322973 + (rng() - 0.5) * 0.19;
      const z = (2 * (i + 0.5)) / count - 1,
        rad = Math.sqrt(1 - z * z),
        speed = ((0.91 + 0.19 * rng()) * target) / (1 - z * 0.052);
      let dx = Math.cos(theta) * rad * speed,
        dy = Math.sin(theta) * rad * speed;
      if (heart) {
        const t = (tau * (i + rng() * 0.5)) / count;
        dx = target * Math.pow(Math.sin(t), 3) * (0.95 + rng() * 0.1);
        dy =
          ((-target * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5)) /
            16) *
          (0.95 + rng() * 0.1);
      }
      const end = life * (heart ? 0.8 + 0.24 * rng() : 0.52 + 0.55 * rng()) * (0.93 + 0.08 * z);
      const h = heart ? (rng() < 0.26 ? 2 : 7) : rng() < 0.17 ? 6 : hue;
      stars.push({
        dx,
        dy,
        sz: (0.76 + rng() * 0.47) * (0.46 + clamp(r / 166) * 0.51),
        h,
        end,
        lag: 0.055 * rng(),
        phase: rng() * tau,
        speed: willow ? 1.46 : heart ? 2.52 : 1.88 + rng() * 0.37,
        glitter: rng() < 0.46,
        drift: (rng() - 0.5) * 12,
      });
    }
    return { at, x, y, r, hue, kind, launch, sourceX, sourceY, life, gravity, stars, seed };
  }
  function comet(s, t) {
    const k = clamp((t + s.launch) / s.launch);
    if (k <= 0 || t > 0.31) return;
    const { sourceX, sourceY } = s;
    // Small ground fountains linger while a second courtyard answers.
    const ignition = 1 - clamp(k * 1.26) ** 2;
    if (ignition > 0) {
      halo(sourceX, sourceY, 64, 52, hues[s.hue], ignition * 0.21);
      point(sourceX, sourceY, 22, 0, ignition * 0.76);
      const rng = rand(s.seed);
      for (let i = 0; i < 36; i++) {
        const phase = rng() * 0.35,
          u = k - phase;
        const dx = (rng() - 0.5) * 93,
          dy = -60 - rng() * 161;
        if (u <= 0 || u > 0.42) continue;
        const x = sourceX + dx * u,
          y = sourceY + dy * u + u * u * 285;
        if (y > sourceY) continue;
        point(x, y, 3.6, 3, clamp(1 - u * 2.3));
        c.strokeStyle = '#ffae50';
        c.lineWidth = 0.93;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - dx * 0.025, y - (dy + 570 * u) * 0.025);
        c.stroke();
      }
    }
    let cx = 0,
      cy = 0;
    for (let i = 0; i < 51; i++) {
      const p = k - i * 0.0095;
      if (p <= 0) break;
      const x = s.sourceX + (s.x - s.sourceX) * p + 1.5 * Math.sin(p * 16) * (1 - p);
      const y = s.y + (s.sourceY - s.y) * (1 - p) * (1 - 0.57 * p);
      if (!i) {
        cx = x;
        cy = y;
      }
      const fade = (1 - i / 51) ** 2 * (1 - clamp(t / 0.31));
      point(x + Math.sin(i * 81 + s.seed) * i * 0.069, y, 1.7 + (1 - i / 51) * 2.3, 0, 0.76 * fade);
    }
    point(cx, cy, 13, 3, 0.97 * clamp(-t * 10));
    point(cx, cy, 27, 0, 0.45 * clamp(-t * 10));
  }
  function burst(s, t) {
    comet(s, t);
    if (t < 0) return;
    const { r, x, y, stars, kind, gravity } = s,
      willow = kind === 'willow',
      heart = kind === 'heart';
    halo(x, y, 80, 80, '#ffeecc', 0.62 * Math.exp(-t * 7));
    point(x, y, 42, s.hue, 0.95 * Math.exp(-t * 8));
    for (const p of stars) {
      const age = t - p.lag;
      if (age < 0 || age > p.end) continue;
      const a = age / p.end,
        decay = clamp((1 - a) * 3.4),
        flicker = 0.84 + 0.16 * Math.sin(age * 25 + p.phase);
      const power = decay * flicker * (1 - 0.2 * a) * (0.49 + 0.51 * clamp(age * 2.3));
      const gain = 1 - Math.exp(-p.speed * age);
      const dx = p.dx * gain + (p.drift + 4) * age * age * 0.23,
        dy = p.dy * gain + gravity * age * age * 0.57;
      const headX = x + dx,
        headY = y + dy;
      if (headY > 446) continue;
      const size = p.sz * (1 - a * 0.23) * clamp((448 - headY) / 51);
      const len = heart ? 0.26 : willow ? 0.82 : 0.47;
      let lastX = headX,
        lastY = headY;
      for (let i = 1; i <= 5; i++) {
        const b = age - (i / 5) * len;
        if (b < 0) break;
        const amt = 1 - Math.exp(-p.speed * b),
          nx = x + p.dx * amt + (p.drift + 4) * b * b * 0.23,
          ny = y + p.dy * amt + gravity * b * b * 0.57;
        c.globalAlpha = clamp(
          power * clamp(size * 1.45) * (1 - i / 7) ** 1.5 * (heart ? 0.59 : willow ? 0.97 : 0.75)
        );
        c.lineWidth = 1.64 * size * (1 - i * 0.078);
        c.strokeStyle = hues[p.h];
        c.beginPath();
        c.moveTo(lastX, lastY);
        c.lineTo(nx, ny);
        c.stroke();
        lastX = nx;
        lastY = ny;
      }
      if ((p.glitter || willow) && size > 0.13) {
        const period = willow ? 0.07 : 0.073;
        for (let i = 1; i <= (willow ? 12 : 6); i++) {
          const u = Math.floor((age + p.phase) / period) - i;
          const b = u * period - p.phase;
          if (b <= 0) break;
          const since = age - b,
            amt = 1 - Math.exp(-p.speed * b),
            f = Math.sin(u * 617 + p.phase * 36);
          const nx = x + p.dx * amt + (p.drift + 4) * b * b * 0.23 + since * 4 + f * since * 8;
          const ny = y + p.dy * amt + gravity * b * b * 0.57 + since * since * 13 + since * 3 * f;
          point(
            nx,
            ny,
            (2.8 + 2.4 * f * f) * size,
            willow ? 3 : p.h,
            clamp((1 - i / (willow ? 15 : 8)) * (0.67 + 0.35 * Math.sin(43 * since + p.phase)) * decay)
          );
        }
      }
      point(headX, headY, (heart ? 11 : 8.7) * size, p.h, power);
      point(headX, headY, 16.5 * size, p.h, power * 0.39);
    }
  }
  function reflect(s, t, now) {
    const p = clamp(t < 0 ? (s.launch + t) / s.launch : 1);
    const val = t < 0 ? 0.19 * p : clamp(1 - t / s.life) * clamp(s.r / 158);
    if (!val) return;
    const edge = 715,
      depth = 205,
      col = hues[s.hue];
    const width = t < 0 ? 13 : s.r * (0.24 + 0.76 * (1 - Math.exp(-t * 1.63)));
    halo(s.x, edge + depth * 0.6, width * 1.1, depth * 0.82, col, val * 0.3);
    let rnd = rand(s.seed);
    for (let i = 0; i < 202; i++) {
      const k = rnd(),
        u = (rnd() + rnd() - 1) * 0.78,
        phase = rnd() * tau,
        k2 = k * k;
      const x = s.x + width * u * (0.5 + k) + Math.sin(phase + now * 2.4) * (2 + 7 * k);
      const y = edge + k * depth + Math.sin(phase + now * 2.5) * 1.8;
      c.globalAlpha = clamp(
        val * (1 - Math.abs(u)) * (0.49 + 0.3 * Math.cos(phase + now * 5)) * (0.49 + k * 1.25)
      );
      c.fillStyle = i % 3 ? col : '#ffebca';
      c.fillRect(x, y, 1 + (4 + 16 * k2) * rnd(), 0.64 + 1.62 * rnd());
    }
  }
  let events = [],
    manual = [],
    serial = 0,
    reserve = null;
  function resize(stage) {
    events = score.map((cue, i) => shell(...placeCue(cue, stage), 731 + i * 977));
    for (const s of manual) s.event = makeManual(s, stage);
  }
  function makeManual(s, stage) {
    const event = shell(...placeCue(s.cue, stage), s.id * 977);
    event.launch = 0.72;
    return event;
  }
  function launch(stage, t, u, v, still) {
    const index = serial++ % 4;
    const kind = ['heart', 'willow', 'peony', 'willow'][index];
    const cue = [
      t + (still ? -0.98 : 0.72),
      clamp(u, 0.22, 0.78),
      clamp(v, 170, 305),
      167,
      [7, 0, 2, 3][index],
      kind,
    ];
    const s = { id: serial, cue };
    // Never remove a comet that has already left the bank.
    if (!index || still) reserve = [t + ascent, t + 2.68];
    if (still) manual.length = 0;
    s.event = makeManual(s, stage);
    manual.push(s);
    if (manual.length > 4) manual.shift();
  }
  function reset() {
    manual = [];
    serial = 0;
    reserve = null;
  }
  function paint(stage, time, waterY, sill, onlyManual = false, view) {
    const live = [];
    for (const s of events) {
      let t = (time - s.at + cycle) % cycle;
      if (t > cycle - s.launch) t -= cycle;
      if (
        !onlyManual &&
        t >= -s.launch &&
        t < s.life &&
        (!reserve || time - t < reserve[0] || time - t > reserve[1])
      )
        live.push([s, t]);
    }
    for (const { event: s } of manual)
      if (time - s.at >= -s.launch && time - s.at < s.life) live.push([s, time - s.at]);
    c.save();
    c.globalCompositeOperation = 'lighter';
    let brightness = 0;
    let strongest = 0,
      color = hues[0];
    for (const [s, t] of live) {
      if (view) [s.sourceX, s.sourceY] = launchSite(stage, view, s.x, s.seed);
      if (t <= 0) continue;
      const value = clamp((s.life - t) / 1.5) * clamp(t * 12) * Math.exp(-0.74 * t) * clamp(s.r / 165);
      brightness += value;
      if (value > strongest) {
        strongest = value;
        color = hues[s.hue];
      }
      halo(s.x, s.y, s.r * 2.1, s.r * 1.7, hues[s.hue], 0.235 * value);
      halo(s.x, 480, s.r * 2.8, 340, hues[s.hue], 0.135 * value);
    }
    c.save();
    c.beginPath();
    c.rect(0, 0, stage.w, waterY);
    c.clip();
    for (const [s, t] of live) burst(s, t);
    c.restore();
    c.beginPath();
    c.rect(0, waterY, stage.w, sill - waterY);
    c.clip();
    c.translate(0, waterY - 715);
    for (const [s, t] of live) reflect(s, t, time);
    c.restore();
    return { brightness: clamp(brightness), color };
  }
  return { paint, resize, launch, reset, halo, point };
}
