// Coordinates are measured on the two original panoramas. Keep the paving
// profile independent from the walkers, including when the camera pans.
import { clamp, ease } from './new-year/score.mjs';

export const study = {
  arch: [
    [403, 280],
    [435, 268],
    [469, 251],
    [495, 242],
    [521, 239],
    [549, 241],
    [574, 247],
    [614, 265],
    [647, 279],
  ],
  banks: [
    [166, 401, 281, 289],
    [652, 1057, 293, 282],
  ],
  lamps: [
    [220, 262],
    [294, 252],
    [356, 261],
    [435, 244],
    [618, 247],
    [677, 239],
    [746, 261],
    [778, 255],
    [845, 246],
    [925, 187],
    [1033, 238],
  ],
  // Street-side foliage and the top of the stone revetment hide lower legs.
  edge: [
    [
      [166, 270],
      [192, 268],
      [212, 281],
      [242, 282],
      [252, 264],
      [269, 277],
      [282, 284],
      [301, 282],
      [324, 273],
      [336, 287],
      [360, 284],
      [379, 274],
      [396, 282],
      [401, 283],
    ],
    [
      [652, 279],
      [669, 290],
      [691, 289],
      [704, 271],
      [716, 277],
      [731, 292],
      [747, 277],
      [764, 291],
      [789, 290],
      [805, 264],
      [821, 269],
      [836, 288],
      [879, 284],
      [908, 272],
      [929, 282],
      [950, 286],
      [973, 270],
      [998, 281],
      [1023, 280],
      [1057, 273],
    ],
  ],
  water: 316,
};
export const festival = {
  arch: [
    [335, 476],
    [365, 461],
    [398, 445],
    [421, 439],
    [440, 439],
    [462, 443],
    [491, 454],
    [541, 478],
  ],
  banks: [
    [88, 337, 475, 482],
    [544, 951, 482, 477],
  ],
  lamps: [
    [185, 446],
    [257, 460],
    [361, 446],
    [518, 453],
    [583, 448],
    [642, 458],
    [673, 455],
    [738, 448],
    [795, 442],
    [919, 434],
  ],
  edge: [
    [
      [88, 464],
      [125, 471],
      [145, 460],
      [165, 471],
      [209, 472],
      [220, 466],
      [236, 477],
      [268, 475],
      [285, 465],
      [297, 478],
      [337, 474],
    ],
    [
      [544, 476],
      [582, 479],
      [609, 466],
      [625, 474],
      [665, 479],
      [692, 473],
      [710, 460],
      [727, 478],
      [791, 474],
      [814, 453],
      [825, 456],
      [837, 477],
      [880, 475],
      [895, 464],
      [922, 474],
      [951, 467],
    ],
  ],
  water: 501,
};

export function paving(arch, x) {
  for (let i = 1; i < arch.length; i++) {
    const [a, y] = arch[i - 1],
      [b, z] = arch[i];
    if (x <= b) return y + (z - y) * clamp((x - a) / (b - a));
  }
  return arch.at(-1)[1];
}

export function glow(c, x, y, rx, ry, color, brightness) {
  if (brightness <= 0.005) return;
  c.save();
  c.globalAlpha *= clamp(brightness);
  c.globalCompositeOperation = 'lighter';
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(0.34, color + '75');
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

export function oval(c, x, y, a, b, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
  c.fill();
}

export function stroke(c, color, width, ...points) {
  c.beginPath();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

function lantern(c, x, y, size, light) {
  stroke(c, '#b73516', size * 0.22, x, y, x, y + size * 1.78);
  oval(c, x, y, size, size * 1.09, '#be2619');
  oval(c, x, y, size * 0.78, size * 0.93, '#ff5b18');
  oval(c, x, y, size * 0.49, size * 0.73, '#ffd584');
  glow(c, x, y, size * 4.2, size * 4.3, '#ff5514', light * 0.68);
}

const dyes = [
  ['#652025', '#cd3631', '#ffab57'],
  ['#182835', '#305365', '#82b8c8'],
  ['#784832', '#c9955e', '#ffdf9c'],
  ['#201a2a', '#403046', '#bea6ba'],
  ['#404653', '#8b8987', '#f7dcb8'],
  ['#282236', '#842234', '#ef6f4b'],
];

// Two contact phases per stride. Smaller legs take faster steps at the
// same ground speed. Both ends of a joined arm share a single hand target.
function walker(c, t, x, y, h, dir, dye, pace, { child, hand, umbrella, lamp, night, wintry }) {
  c.save();
  c.translate(x, y);
  c.scale((dir * h) / 24, h / 24);
  const a = (t * pace * 2 * Math.PI) / (h * (child ? 0.67 : 0.78)) + dye * 1.79;
  const swing = Math.sin(a),
    lift = Math.cos(a) ** 2 * (child ? 1.35 : 0.74);
  const [shade, coat, rim] = dyes[dye];
  oval(c, 0, 0, 5.8, 0.89, '#170f297f');
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const toe = s * 4.2 * swing,
      up = Math.max(0, s * Math.cos(a));
    stroke(
      c,
      s === 1 ? '#22212e' : '#111727',
      2.56,
      0,
      -10 - lift,
      toe * 0.5 + up * 2,
      -5.6 - up,
      toe,
      -1 - up * 2.3,
      toe + 1.18,
      -0.82 - up * 2.3
    );
  }
  const shoulder = -16 - lift;
  const sleeve = (color, xx, yy) => {
    stroke(c, color, 2.8, 0, shoulder, xx * 0.46, shoulder + (yy - shoulder) * 0.65 + 0.91, xx, yy);
    oval(c, xx, yy, 0.91, 0.92, '#d79763');
  };
  if (hand) sleeve(shade, (dir * (hand[0] - x) * 24) / h, ((hand[1] - y) * 24) / h);
  else sleeve(shade, 1 + 4 * swing, -10 - lift);
  const hem = wintry ? (child ? -7 : -5) : -8;
  c.fillStyle = shade;
  c.beginPath();
  c.moveTo(-4.3, hem);
  c.quadraticCurveTo(-2.8, shoulder - 5, 0.4, shoulder - 2);
  c.quadraticCurveTo(3.5, shoulder - 3, 3.5, hem - 1);
  c.fill();
  stroke(c, coat, 4, 0.8, shoulder, 1.2, hem - 2.31);
  stroke(c, rim, 0.86, 1.68, shoulder - 0.5, 2.74, shoulder + 2, 3.13, hem - 1.45);
  const head = shoulder - 4.6;
  oval(c, 0.86, head, child ? 3.51 : 2.74, 3.33, '#201c2a');
  oval(c, 2.48, head + 0.61, 1.38, 2.14, '#df9968');
  if (child && wintry) {
    oval(c, 0.78, head - 1.52, 3.91, 2.36, '#d23326');
    oval(c, 0.28, head - 4, 1.55, 1.55, '#f2d3a1');
  } else if (dye === 0 || dye === 3) oval(c, -1.79, head - 1.97, 1.58, 1.73, '#211629');
  if (wintry)
    stroke(
      c,
      dye % 2 ? '#c83723' : '#eba855',
      1.68,
      2.37,
      shoulder - 1,
      -2.4,
      shoulder - 2,
      -5.67,
      shoulder + 1.78 + swing
    );
  const reach = umbrella || lamp ? 5 : 1 - 4 * swing,
    grip = shoulder + (umbrella ? 1 : lamp ? 3 : 6);
  sleeve(coat, reach, grip);
  if (umbrella) {
    const tip = head - 8;
    stroke(c, '#523726', 0.69, reach, grip + 2, 1, tip - 1.52);
    c.fillStyle = dye % 2 ? '#243b4a' : '#a8342c';
    c.beginPath();
    c.moveTo(-11, tip + 5);
    c.quadraticCurveTo(0, tip - 6, 13, tip + 5);
    c.closePath();
    c.fill();
    stroke(c, '#ffc989', 0.63, -11, tip + 5, 13, tip + 5);
  } else if (lamp) {
    const tip = reach + 2 + Math.sin(a) * 1.45;
    stroke(c, '#b78154', 0.65, reach, grip, tip, grip + 3);
    lantern(c, tip, grip + 5.47, 2.52, night);
  }
  c.restore();
}

// A crossing party is a unit. Give parents and children the same progress
// and wait until the last member has left the street before wrapping.
export function crossing(t, left, right, [offset, speed, dye, companion, height]) {
  const dir = Math.sign(speed),
    length = right - left + 64;
  const distance = ((t * Math.abs(speed) + offset * length) % length) - 32;
  const x = dir === 1 ? left + distance : right - distance;
  const separation = height * (companion === 'child' ? 0.52 : 0.59);
  return { dir, x, other: x + dir * separation, dye, companion, height, pace: Math.abs(speed) };
}

// One continuous route across the whole panorama. The short ramps join
// the measured bank heights to the arch instead of spawning at its ends.
export function streetHeight({ arch, banks }, x) {
  const [[left, , start], [, right, , end]] = banks;
  const [a, y] = arch[0],
    [b, z] = arch.at(-1);
  if (x < a) return start + (y - start) * clamp((x - left) / (a - left));
  if (x > b) return end + (z - end) * clamp((right - x) / (right - b));
  return paving(arch, x);
}

// Speed, coat, companion, height, quiet seconds before the next visit.
// A change of weather or bedtime won't erase an ongoing crossing.
const visitors = [
  [15, 1, null, 20, 13],
  [-13, 3, 'child', 21, 24],
  [-17, 2, null, 19, 16],
  [14, 4, 1, 20, 21],
  [-16, 5, null, 20, 19],
];
export function streetVisit(t, plate) {
  const left = plate.banks[0][0],
    right = plate.banks[1][1];
  const distance = right - left + 64;
  const period = visitors.reduce((sum, [speed, , , , gap]) => sum + distance / Math.abs(speed) + gap, 0);
  // Start with one traveller on the approach to the crest.
  let age = (t + (plate.arch[2][0] - left + 32) / visitors[0][0]) % period;
  for (const [speed, dye, companion, height, gap] of visitors) {
    const duration = distance / Math.abs(speed);
    if (age < duration) {
      const party = crossing(age, left, right, [0, speed, dye, companion, height]);
      return { ...party, age };
    }
    if (age < duration + gap) return null;
    age -= duration + gap;
  }
  return null;
}

export function paintStreet(
  c,
  t,
  plate,
  { daylight = 0, rain = 0, winter = 1, celebrate = true, lights, party = streetVisit(t, plate) } = {}
) {
  const night = 1 - ease(0.05, 0.73, daylight);
  const { arch, banks, water, lamps } = plate;
  c.save();
  if (lights) {
    lamps.forEach(([x, y], i) => {
      const lit = lights[Math.floor(x / 80)];
      if (!lit) return;
      const strength = lit * (0.86 - 0.19 * daylight);
      glow(c, x, y, 18, 20, '#ff8426', strength * 0.58);
      if (i !== 3 && i !== 4) {
        c.fillStyle = '#ffdf89';
        c.globalAlpha = strength;
        c.fillRect(x - 1.6, y - 3, 3.2, 6);
        c.globalAlpha = 1;
      }
      for (let j = 0; j < 13; j++) {
        const k = Math.sin(j * 17 + x + t * 2.1);
        c.fillStyle = '#ffbc61';
        c.globalAlpha = strength * (0.34 + 0.23 * k);
        c.fillRect(x - 3 + k * 4, water + 6 + j * 3.34, 3 + Math.abs(k) * 6, 0.91);
      }
      c.globalAlpha = 1;
    });
  }
  if (celebrate && night > 0) {
    lamps.forEach(([x, y], i) => {
      const f =
        night *
        (lights ? lights[Math.floor(x / 80)] : 1) *
        (0.74 + 0.11 * Math.sin(0.94 * t + i * 14) + 0.15 * Math.sin(0.43 * t + i * 5));
      glow(c, x, y, 18, 23, '#ff721c', 0.38 * f);
      if (plate === study && f > 0.08) lantern(c, x, y + 3, 3.62, f * 0.65);
      if (i % 2) {
        for (let j = 0; j < 11; j++) {
          const k = Math.sin(j * 23 + i + t * 2.21);
          c.fillStyle = '#ff953b';
          c.globalAlpha = f * (0.23 + k * 0.18);
          c.fillRect(x + k * 6 - 3, water + 6 + j * 4.8 + k, 3 + Math.abs(k) * 5, 0.97);
          c.globalAlpha = 1;
        }
      }
    });
  }
  const a = arch[0][0],
    b = arch.at(-1)[0];
  if (party) {
    const { x, other, dir, dye, companion, height, pace, age } = party;
    const child = companion === 'child';
    const y = streetHeight(plate, x),
      otherY = streetHeight(plate, other);
    const hand = child ? [(x + other) / 2, (y + otherY) / 2 - height * 0.4] : null;
    // A shared bank mask lets a hand-held pair straddle either end of
    // the bridge without clipping an arm or drawing a second copy.
    const left = banks[0][0],
      right = banks[1][1];
    c.save();
    c.beginPath();
    c.moveTo(left, water - 165);
    c.lineTo(right, water - 165);
    for (const [px, py] of plate.edge[1].slice().reverse()) if (px > b) c.lineTo(px, py);
    for (const [px, py] of arch.slice().reverse()) c.lineTo(px, py + 2);
    for (const [px, py] of plate.edge[0].slice().reverse()) if (px < a) c.lineTo(px, py);
    c.closePath();
    c.clip();
    c.globalAlpha = 0.87 - 0.1 * night;
    const draw = (at, foot, h, color, kid, lamp) =>
      walker(c, age, at, foot, h, dir, color, pace, {
        child: kid,
        hand,
        umbrella: !kid && rain > 0.5,
        lamp: lamp && night > 0.24,
        night,
        wintry: winter > 0.46,
      });
    draw(x, y, height, dye, false, companion === null);
    if (companion !== null)
      draw(other, otherY, height * (child ? 0.65 : 0.91), child ? 0 : companion, child, child);
    c.restore();
  }
  // Foreground rail occludes the hems on both sides of the crest.
  const rail = arch.flatMap(([x, y]) => [x, y - 6.6]);
  c.lineJoin = 'round';
  stroke(c, '#2c2733', 1.94, ...rail);
  stroke(c, plate === festival ? '#bec6d2' : '#867572', 0.55, ...rail.map((v, i) => (i % 2 ? v - 1 : v)));
  for (let i = 0; i < 13; i++) {
    const x = a + ((b - a) * i) / 12,
      y = paving(arch, x);
    stroke(c, '#292433', 1.88, x, y - 8.3, x, y);
    if (celebrate && i % 3 === 0) lantern(c, x, y - 5.3, 2.38, night);
  }
  c.restore();
}
