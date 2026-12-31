// Local coordinates start at the feet, +x is the direction of travel.
// The same two coats follow the children through the year.
import { oval, stroke, glow } from './jiangnan-street.mjs';
import { ease } from './new-year/score.mjs';

export function fill(c, color, d, edge, width = 1) {
  const path = new Path2D(d);
  c.fillStyle = color;
  c.fill(path);
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke(path);
  }
}
export function wash(c, x, y, x2, y2, ...colors) {
  const g = c.createLinearGradient(x, y, x2, y2);
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
  return g;
}
export function lamp(c, x, y, t, r) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.rotate(0.07 * Math.sin(t * 2.4));
  stroke(c, '#6d432f', 1.5, 0, 0, 0, 43);
  oval(c, 0, 22, 12.6, 13.8, wash(c, -12, 0, 12, 0, '#981b18', '#fe7224', '#ffdf76', '#fd7820', '#be2114'));
  for (const dx of [-8, -4, 4, 8]) fill(c, 'transparent', `M0 9Q${dx * 2} 22 0 35`, '#b3441f91', 0.86);
  for (const h of [8, 36]) stroke(c, '#7c3824', 3, -5, h, 5, h);
  stroke(c, '#d7331e', 3, 0, 40, 0, 48);
  glow(c, 0, 21, 44, 44, '#ff7e1d', 0.54);
  c.restore();
}

const coats = [
  ['#661833', '#db4330', '#ff9854', '#ffd386'],
  ['#192b48', '#32678b', '#6bb3bc', '#f0a331'],
  ['#633329', '#bd6b38', '#e9af63', '#634138'],
  ['#15363b', '#2d746e', '#71aaa0', '#eed18e'],
  ['#5d3936', '#a14746', '#dc7862', '#ffc77d'],
];
export function basket(c, x, y, flowers = false) {
  c.save();
  c.translate(x, y);
  fill(c, 'transparent', 'M-10 0Q0 -25 10 0', '#6b3d24', 2);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      dx = Math.sin(a) * 11;
    if (flowers) {
      stroke(c, '#54643d', 1, 0, 6, dx, -13 + i * 0.9);
      oval(c, dx, -13 + i * 0.9, 3.8, 3.3, i % 2 ? '#ffc4ba' : '#e76a62');
    } else oval(c, dx, Math.cos(a) * 3, 3.9, 4.6, i % 2 ? '#7c983a' : '#f8942b');
  }
  fill(
    c,
    wash(c, -13, 0, 12, 0, '#89532d', '#e2aa60', '#95532b'),
    'M-14 0 Q0 3 14 0 L10 12 Q0 15 -10 12Z',
    '#6b3b23',
    1.3
  );
  for (let i = 3; i < 13; i += 3) stroke(c, '#854c28', 0.9, -11, i, 11, i);
  c.restore();
}

function parasol(c, y, dye) {
  stroke(c, '#493128', 1.8, 19, y + 35, 4, y - 45);
  fill(
    c,
    wash(c, -38, y, 44, y, dye[0], dye[1], dye[2]),
    `M-44 ${y - 20}Q0 ${y - 63} 51 ${y - 26}L32 ${y - 22}L7 ${y - 20}L-20 ${y - 18}Z`,
    '#f1be7e',
    1
  );
  for (let i = -2; i <= 2; i++) stroke(c, '#ffd7a880', 1, 4, y - 41, 20 * i + 4, y - 21 - i * 1.6);
}

export function person(c, t, x, y, options = {}) {
  const {
    color = 0,
    dir = 1,
    scale = 1,
    adult = false,
    cold = false,
    phase = 0,
    stride = 0,
    arm,
    back,
    lean = 0,
    look = 0,
    item,
    hat = false,
  } = options;
  const dye = coats[color],
    skin = '#efaa76';
  const bob = -3 * stride * Math.cos(phase) ** 2;
  const hip = (adult ? -52 : -34) + bob,
    neck = (adult ? -107 : -69) + bob;
  const shoulder = neck + 7,
    face = neck - 14,
    rx = lean;
  const cloth = wash(c, rx - 16, 0, rx + 17, 0, dye[0], dye[1], dye[1], dye[2]);
  const legWidth = adult ? 12 : 10;
  const palm = arm ?? [rx + 6 - 11 * stride * Math.sin(phase), shoulder + (adult ? 36 : 24)];
  c.save();
  c.translate(x, y);
  c.scale(dir * scale, scale);
  c.lineCap = c.lineJoin = 'round';
  oval(c, 0, 1, 21 + stride * 6, 3.3, '#100d2554');
  for (const side of [-1, 1]) {
    const dx = side * ((1 - stride) * 7 + stride * Math.sin(phase) * (adult ? 21 : 16));
    const up = stride * Math.max(0, side * Math.cos(phase));
    const toe = -4 - up * 9;
    stroke(
      c,
      side > 0 ? '#262133' : '#393647',
      legWidth,
      side * 4,
      hip,
      dx * 0.47 + up * 10,
      hip * 0.53 - up * 4,
      dx,
      toe - 2
    );
    stroke(c, '#1c1927', 7.6, dx - 2, toe, dx + 6, toe);
    stroke(c, '#bd8861', 1.3, dx - 5, toe + 3.2, dx + 9, toe + 3.2);
    if (cold) stroke(c, dye[3], 2.7, dx - 4, toe - 8, dx + 4, toe - 8);
  }
  function sleeve(end, far = false) {
    const elbow = [(rx + end[0]) * 0.5 - 3, (shoulder + end[1]) * 0.5 + 6];
    stroke(c, dye[0], adult ? 15 : 13, rx, shoulder, ...elbow, ...end);
    stroke(c, far ? dye[0] : cloth, adult ? 12 : 10, rx, shoulder, ...elbow, ...end);
    oval(c, ...end, 4.7, 5, cold ? dye[3] : skin);
  }
  sleeve(back ?? [rx - 10 + stride * 13 * Math.sin(phase), shoulder + (adult ? 35 : 24)], true);
  const hem = hip + (cold ? 14 : 7);
  fill(
    c,
    cloth,
    `M${rx - 10} ${neck - 2}Q${rx - 18} ${neck + 5} -17 ${hem} Q0 ${hem + 6} 17 ${hem} Q${rx + 17} ${neck - 2} ${rx + 10} ${neck - 2}Z`,
    dye[0],
    1.35
  );
  stroke(c, dye[2], 2, -16, hem - 4, 0, hem - 2, 16, hem - 4);
  if (cold)
    for (let i = 0; i < 3; i++) stroke(c, '#281b302b', 1.6, -13, hem - 10 - i * 7, 12, hem - 10 - i * 7);
  for (let i = 0; i < 3; i++) oval(c, rx + 9 - i * rx * 0.14, neck + 12 + i * 7, 1.5, 1.4, '#ffd597');
  c.save();
  c.translate(rx, face);
  c.rotate(look);
  const hair = wash(c, -16, -13, 5, 8, '#674034', '#30212a', '#190f20');
  oval(c, 4, -1, 13.4, 15.9, skin);
  oval(c, 16, -0.5, 2.4, 2.5, '#f7b67e');
  oval(c, 12, -2, 1.54, 2.17, '#282031');
  oval(c, 10, 4, 3.3, 2.2, '#e98266');
  stroke(c, '#ab4b41', 1.18, 13, 7, 15, 6);
  fill(c, hair, 'M-12 13Q-21 -10 -9 -17Q11 -27 19 -8L9 -9L7 -5L4 -7L2 5Q-1 12 -12 13');
  oval(c, 2, 2, 3.2, 4.5, skin);
  if (cold) {
    const cap = wash(c, -18, 0, 14, 0, dye[1], dye[3], '#ffdc94');
    fill(c, cap, 'M-18 -5Q-18 -26 -2 -26Q14 -26 18 -9L18 -5Z');
    stroke(c, dye[3], 7, -17, -6, 17, -8);
    for (let dx = -14; dx < 16; dx += 4) stroke(c, '#783b323d', 1.33, dx, -10, dx + 1, -4);
    oval(c, -5, -26, 6.5, 6.7, '#ffeab9');
  } else if (hat) {
    fill(c, '#c7964f', 'M-28 -10L-3 -28L30 -10Q4 -4 -28 -10Z', '#ffda8a', 1.5);
    for (let i = -3; i < 4; i++) stroke(c, '#7342296e', 0.9, -3, -27, 8 * i, -10);
  } else if (color === 0 || color === 3 || color === 4) {
    oval(c, -12, -15, 8.96, 9, hair);
    stroke(c, dye[3], 2.8, -16, -8, -7, -14);
    if (!adult) oval(c, -18, -10, 3, 3, '#ff6e39');
  }
  c.restore();
  if (cold || adult) {
    const tail = 8 * Math.cos(t * 2.8 + x * 0.02);
    fill(
      c,
      dye[3],
      `M${rx - 11} ${neck} L${rx - 29} ${neck + 17 + tail} L${rx - 22} ${neck + 22 + tail} L${rx - 5} ${neck + 2}Z`
    );
    stroke(c, dye[3], 7.5, rx - 13, neck - 3, rx, neck, rx + 12, neck - 2);
  }
  if (item === 'basket' || item === 'flowers') basket(c, palm[0], palm[1] + 8, item === 'flowers');
  if (item === 'umbrella') parasol(c, neck, dye);
  sleeve(palm);
  if (item === 'lamp') lamp(c, ...palm, t, 0.77);
  c.restore();
}

// The bright insect leads. Children follow different delayed samples of its
// path, braking at the turn before reaching up to it.
export function chase(t) {
  const position = (s) => 170 + 65 * Math.sin(0.93 * s);
  return {
    bug: [position(t), -117 + 11 * Math.cos(1.86 * t) - 7 * Math.sin(t * 3.9)],
    red: position(t - 0.39) - 44,
    blue: position(t - 1.04) + 48,
  };
}
export function chaseLights(c, t) {
  const { bug, red, blue } = chase(t);
  for (const [x, index] of [
    [blue, 1],
    [red, 0],
  ]) {
    const dir = bug[0] > x ? 1 : -1;
    const angle = 0.93 * (t - (index ? 1.04 : 0.39));
    const run = Math.abs(Math.cos(angle));
    person(c, t, x, index ? -11 : 5, {
      color: index,
      dir,
      scale: index ? 0.86 : 0.95,
      stride: run,
      phase: x / 4.3,
      look: -0.33,
      lean: 6 + 3 * run,
      arm: [27, -72 + 8 * Math.sin(angle)],
      back: [-18, -46],
    });
  }
  for (let i = 0; i < 30; i++) {
    const x = i ? 157 + 148 * Math.cos(i * 1.78 + 0.28 * t) + 16 * Math.sin(i + t * 1.2) : bug[0];
    const y = i ? -91 + 58 * Math.sin(i * 2.67 + t * 0.62) + 10 * Math.cos(i + 2 * t) : bug[1];
    const pulse = i ? 0.12 + 0.88 * (0.5 + 0.5 * Math.cos(t * 3 + i * 8)) ** 2 : 1;
    glow(c, x, y, i ? 13 : 30, i ? 13 : 30, '#cdff48', pulse * (i ? 0.44 : 0.74));
    oval(c, x, y, i ? 1.47 : 2.56, i ? 1.47 : 2.56, 'rgba(255,255,153,' + pulse + ')');
  }
}

export function snowGame(t) {
  const n = Math.floor(t / 2.72),
    side = n % 2 === 0 ? 1 : -1;
  const age = t - 2.72 * n,
    u = (age - 0.82) / 0.74;
  const x = side > 0 ? 164 : 304;
  const flight = u >= 0 && u <= 1 ? [x + side * (32 + 93 * u), -71 + 18 * u - 161 * u * (1 - u)] : null;
  return { side, age, x, flight };
}

function snowBall(c, x, y, r) {
  oval(c, x, y, r, r, wash(c, x - r, y - r, x + r * 0.5, y + r, '#fffffc', '#f4f8ff', '#9cbdd6'));
}
export function snowBuild(elapsed) {
  const lift = ease(0.43, 1.39, elapsed),
    settle = ease(1.39, 1.7, elapsed);
  return {
    x: 69 + 26 * lift,
    y: -17 - 48 * lift + 7 * settle,
    details: ease(1.54, 1.98, elapsed),
    hat: ease(1.98, 2.4, elapsed),
  };
}
export function playSnow(c, t, minute, elapsed) {
  const { age, side, flight } = snowGame(t);
  // A smaller child rolls a second ball up to the snowman and pats it down.
  const pack = 0.5 + 0.5 * Math.cos(t * 1.54);
  const head = snowBuild(elapsed);
  const size = 0.58 + 0.42 * ease(465, 545, minute);
  c.save();
  c.translate(95, 0);
  c.scale(size, size);
  oval(c, 0, 2, 34, 6, '#5b779778');
  snowBall(c, 0, -23, 25);
  for (const dx of [-1, 1]) {
    stroke(c, '#663e34', 3, dx * 17, -35, dx * 33, -46, dx * 37, -54);
    stroke(c, '#663e34', 2, dx * 31, -44, dx * 40, -47);
  }
  snowBall(c, head.x - 95, head.y, 18);
  c.save();
  c.globalAlpha *= head.details;
  stroke(c, '#c12e26', 8, -16, -43, 1, -41, 16, -43);
  stroke(c, '#d83a26', 8, 10, -42, 16, -24);
  for (const dx of [-6, 6]) oval(c, dx - 2, -61, 2, 2, '#201722');
  fill(c, '#e67026', 'M-2 -58L-18 -54L-1 -54Z');
  for (const py of [-32, -22, -12]) oval(c, 0, py, 2.6, 2.6, '#363143');
  c.globalAlpha *= head.hat;
  c.translate(0, -19 * (1 - head.hat));
  fill(c, '#92212c', 'M-15 -72L-10 -89L11 -89L15 -72Z');
  stroke(c, '#b13432', 4, -18, -72, 18, -72);
  c.restore();
  c.restore();
  const bx = 52 + pack * 8;
  const pat = 0.5 + 0.5 * Math.cos(t * 3.08);
  const packed = pat * pat;
  // Lift handfuls of snow from the ground and pack them onto the body.
  const hand = [31 + packed * 3, -26 - 26 * packed];
  const reach = 1 - ease(1.4, 2.1, elapsed);
  hand[0] = hand[0] * (1 - reach) + ((head.x - 10 - bx) / 0.76) * reach;
  hand[1] = hand[1] * (1 - reach) + (((head.y + 5) * size) / 0.76) * reach;
  person(c, t, bx, 4, { color: 3, cold: true, scale: 0.76, lean: 11, arm: hand, look: 0.4 - 0.51 * packed });
  if (elapsed >= 2.1 && pat < 0.97)
    snowBall(c, bx + hand[0] * 0.76, 4 + hand[1] * 0.76, 7 * (1 - packed * 0.7));
  for (const dir of [1, -1]) {
    const thrower = dir === side;
    const duck = thrower ? 1 - ease(0.19, 0.7, age) : ease(1.14, 1.5, age) * (1 - ease(1.6, 2, age));
    const swing = ease(0.55, 0.82, age),
      lower = ease(0.86, 1.44, age);
    const arm = thrower
      ? [(-15 + 47 * swing) * (1 - lower) + 9 * lower, -80 + switchHeight(duck, swing, lower)]
      : [17, -47];
    const x = dir === 1 ? 164 : 304;
    c.save();
    c.translate(x, 0);
    c.scale(dir, 1 - 0.27 * duck);
    person(c, t, 0, 0, { color: dir === 1 ? 0 : 1, cold: true, lean: duck * 8, look: 0.4 * duck, arm });
    if (thrower && age < 0.82) snowBall(c, ...arm, 5.92);
    c.restore();
  }
  if (flight) snowBall(c, ...flight, 5.78);
  const splash = age - 1.56;
  if (splash >= 0 && splash < 0.46) {
    const dest = side > 0 ? 289 : 179;
    for (let i = 0; i < 16; i++)
      snowBall(
        c,
        dest + Math.sin(i * 43) * splash * 63,
        -53 - 104 * splash * Math.cos(i * 6.35) + 282 * splash * splash,
        3.6 * (1 - splash / 0.46)
      );
  }
}

function switchHeight(duck, swing, lower) {
  return 62 * duck + 9 * swing + 28 * lower;
}
