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

const bridgeTraffic = [
  [0.285, 10.9, 1, 'child', 24],
  [0.553, -12.2, 0, null, 22],
  [0.863, 13.1, 3, 2, 23],
  [0.964, -10, 4, 'child', 23],
  [0.47, 8.31, 5, 1, 25],
  [0.234, -13.5, 2, null, 21],
];
const leftTraffic = [
  [0.3, 9, 3, 0, 24],
  [0.29, -12, 1, 'child', 25],
  [0.68, 10, 2, null, 21],
];
const rightTraffic = [
  [0.88, -10, 5, 'child', 25],
  [0.41, 13.8, 1, null, 25],
  [0.37, -15, 3, 2, 23],
  [0.15, 11, 4, 0, 21],
  [0.72, 11, 0, 'child', 26],
];

export function paintStreet(
  c,
  t,
  plate,
  { daylight = 0, hour = 20, rain = 0, winter = 1, celebrate = true, routine, lights } = {}
) {
  const night = 1 - ease(0.05, 0.73, daylight);
  const rush = routine?.scene === 'market' || routine?.scene === 'home';
  const busy = celebrate || (routine ? routine.scene !== 'sleep' : hour > 6 && hour < 23);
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
  function street(plan, left, right, ground, count) {
    for (let i = 0; i < count; i++) {
      const { x, other, dir, dye, companion, height, pace } = crossing(t, left, right, plan[i]);
      const child = companion === 'child',
        y = ground(x),
        otherY = ground(other);
      const hand = child ? [(x + other) / 2, (y + otherY) * 0.5 - height * 0.4] : null;
      function draw(at, foot, h, color, kid, lamp) {
        const fade = ease(left, left + 13, at) * (1 - ease(right - 13, right, at));
        if (!fade) return;
        c.save();
        c.globalAlpha = fade * (0.94 - 0.1 * night);
        walker(c, t, at, foot, h, dir, color, pace, {
          child: kid,
          hand,
          umbrella: !kid && rain > 0.5,
          lamp: lamp && night > 0.24,
          night,
          wintry: winter > 0.46,
        });
        c.restore();
      }
      draw(x, y, height, dye, false, companion === null && i % 2 === 1);
      if (companion !== null)
        draw(other, otherY, height * (child ? 0.65 : 0.91), child ? 0 : companion, child, child);
    }
  }
  const a = arch[0][0],
    b = arch.at(-1)[0];
  street(bridgeTraffic, a, b, (x) => paving(arch, x), busy ? (celebrate || rush ? 6 : 3) : 1);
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
  banks.forEach(([left, right, y0, y1], i) => {
    const plan = i ? rightTraffic : leftTraffic;
    c.save();
    c.beginPath();
    c.moveTo(left, y0 - 60);
    c.lineTo(right, y1 - 60);
    for (let j = plate.edge[i].length - 1; j >= 0; j--) c.lineTo(...plate.edge[i][j]);
    c.closePath();
    c.clip();
    street(
      plan,
      left,
      right,
      (x) => y0 + ((x - left) * (y1 - y0)) / (right - left),
      busy ? (celebrate || rush ? plan.length : 2) : 0
    );
    c.restore();
  });
  c.restore();
}
