// A family on the near landing. Local origin is the child's front boot.
// The hand, sparkler and each emitted ember sample the same arm motion.
import { glow, oval, stroke } from '../jiangnan-street.mjs';
import { random, ease, cycle } from './score.mjs';

const sparks = random(81245);
const motes = Array.from({ length: 63 }, () => {
  const angle = sparks() * Math.PI * 2,
    speed = 64 + sparks() ** 2 * 188;
  return [Math.cos(angle) * speed, Math.sin(angle) * speed, 0.11 + sparks() * 0.36, sparks(), sparks()];
});
function gradient(c, x, y, endX, endY, ...stops) {
  const g = c.createLinearGradient(x, y, endX, endY);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  return g;
}
function shape(c, fill, path, edge, line = 1) {
  const p = new Path2D(path);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
    if (typeof fill !== 'string') {
      c.fillStyle = weave(c);
      c.fill(p);
    }
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = line;
    c.stroke(p);
  }
}
const leather = '#160f19';
const cloth = new WeakMap();
function weave(c) {
  if (!cloth.has(c)) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 88;
    const ctx = tile.getContext('2d'),
      rng = random(194);
    for (let i = 0; i < 5400; i++) {
      ctx.fillStyle = rng() < 0.6 ? '#1b0a1e' : '#ffe1b6';
      ctx.globalAlpha = 0.03 + rng() * 0.104;
      ctx.fillRect(rng() * 88, rng() * 88, 0.55 + rng(), 1.24);
    }
    cloth.set(c, c.createPattern(tile, 'repeat'));
  }
  return cloth.get(c);
}

export function gesture(t) {
  const beat = t % cycle;
  // Pause with the tip high for the first willow, the heart and the finale.
  let lift = 0;
  for (const at of [3.52, 8.16, 11.82, 15.89, 20.17])
    lift += ease(at - 0.61, at + 0.33, beat) * (1 - ease(at + 0.55, at + 1.91, beat));
  const sway = Math.sin(t * 2.24) * 0.64 + Math.sin(t * 3.7) * 0.36;
  const bounce = -2.4 * lift - 0.96 * Math.cos(t * 3.11);
  const a = 0.16 + 0.42 * lift + 0.22 * sway,
    b = 0.45 + 0.57 * lift + 0.21 * Math.sin(3.27 * t);
  const elbow = [11 + 15 * Math.cos(a), -60 - 15 * Math.sin(a) + bounce];
  const hand = [elbow[0] + 17 * Math.cos(b), elbow[1] - 17 * Math.sin(b)];
  const tilt = b + 0.16 * Math.sin(5.2 * t);
  return { bounce, lift, elbow, hand, tip: [hand[0] + 39 * Math.cos(tilt), hand[1] - 39 * Math.sin(tilt)] };
}
function sparkle(c, t, tip) {
  const [x, y] = tip;
  for (let i = 0; i < 11; i++) {
    const a = gesture(t - 0.014 * i).tip;
    glow(c, ...a, 3.8, 3.8, '#ffa349', 0.48 * (1 - i / 11));
  }
  glow(c, x, y, 54, 51, '#ff8136', 0.35 + 0.11 * Math.sin(t * 33));
  glow(c, x, y, 21, 21, '#ffb745', 0.88);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [vx, vy, life, phase, hue] of motes) {
    const u = (t / life + phase) % 1,
      age = u * life;
    const [ox, oy] = gesture(t - age).tip;
    const distance = (1 - Math.exp(-age * 3.26)) * 0.404;
    const dx = ox + distance * vx,
      dy = oy + distance * vy + age * age * 158;
    const tail = Math.min(0.055, age) * Math.exp(-age * 3.26);
    c.globalAlpha = (1 - u) ** 0.84;
    stroke(
      c,
      hue < 0.32 ? '#fffad6' : '#ffac39',
      0.59 + hue * 0.86,
      dx,
      dy,
      dx - vx * tail,
      dy - (vy + age * 320) * tail
    );
    if (hue > 0.69) oval(c, dx, dy, 1.13, 1.13, '#fff9c2');
  }
  c.globalAlpha = 0.9;
  for (let i = 0; i < 7; i++) {
    const a = t * 0.55 + i * 2.4,
      length = 7 + 7 * Math.cos(i * 73 + t * 34);
    stroke(c, '#fffdd2', 1.08, x, y, x + Math.cos(a) * length, y + Math.sin(a) * length);
  }
  oval(c, x, y, 3.1, 3.1, '#fffef0');
  c.restore();
}
function landing(c, t, wood, light) {
  // Broken reflections of the timber and lamp below the edge.
  for (let i = 0; i < 18; i++) {
    const x = 4 * Math.sin(2.5 * t + i * 134),
      y = 27 + i * 3;
    stroke(c, '#130c1d77', 2.1, -500, y, 51 + x - i * 3, y);
    stroke(c, '#ff864877', 1.6, 21 + x - i * 0.67, y, 38 + 3 * x - i * 0.67, y);
  }
  for (const x of [-260, -155, -8, 59]) {
    c.fillStyle = gradient(c, x - 6, 0, x + 6, 0, '#160e1a', '#34232c', '#614237');
    c.fillRect(x - 6, 0, 12, x > 50 ? 31 : 48);
    oval(c, x, x > 50 ? 32 : 48, 14, 2, '#100b19a8');
  }
  for (let i = 0; i < 14; i++) {
    const dx = 9 * Math.sin(i * 34 + 2.7 * t),
      y = 43 + i * 3;
    stroke(c, '#1412267a', 2.4, -541, y, 34 + dx - i * 3, y);
    stroke(c, '#ff8c486e', 1.1, -209 + dx, y, -189 - dx, y);
  }
  c.fillStyle = '#190f15';
  c.fillRect(-600, 1, 652, 28);
  const deck = new Path2D('M-600 -22 H86 L48 12 H-600Z');
  c.save();
  c.clip(deck);
  c.drawImage(wood, -600, -28, 710, 49);
  c.fillStyle = gradient(c, 0, -24, 0, 12, '#192337af', '#3321299a', '#e19a6466');
  c.fillRect(-600, -26, 710, 48);
  for (let i = -18; i <= 10; i += 6) stroke(c, '#29181c', 1.2, -600, i, 90, i);
  glow(c, -148, -5, 110, 20, '#ff9539', 0.38);
  glow(c, 21, -2, 88, 19, light.color, 0.19 + light.brightness * 0.37);
  c.restore();
  stroke(c, '#e6a36f', 2, -600, 12, 48, 12, 86, -22);
  stroke(c, '#5a3731', 2, -600, 25, 48, 25);
  shape(c, '#251d29', 'M48 13L86 -21V-7L48 28Z');
  stroke(c, '#312328', 6, -600, -68, 78, -68);
  stroke(c, '#b4becd', 2, -600, -71, 78, -71);
  stroke(c, '#271c21', 4, -600, -45, 78, -45);
  for (const x of [-291, -180, -43, 74, 32]) {
    const front = x === 32,
      y = front ? 43 : -20,
      top = front ? -35 : x === -180 ? -139 : -77;
    const color = gradient(c, x - 6, 0, x + 6, 0, '#110e17', '#483132', '#865134');
    c.fillStyle = color;
    c.fillRect(x - 6, top, 12, y - top);
    oval(c, x, top, 6.79, 2.38, '#c9ced5');
    for (let i = 0; i < 3; i++) stroke(c, '#bb8660', 1.57, x - 6, top + 5 + i * 2.6, x + 6, top + 7 + i * 2.6);
  }
  oval(c, -70, 0, 98, 6, '#0c0815c9');
  for (let i = 0; i < 5; i++) stroke(c, '#271115', 1, -212 + i * 56, 12, -212 + i * 56, 25);
  for (let i = 0; i < 4; i++) stroke(c, '#51342d', 1.8, 32, -20 + i * 3, 46, -14 + i * 3);
  stroke(c, '#351b1a', 5, -202, -132, -163, -132);
  stroke(c, '#e4c194', 1.48, -202, -135, -163, -135);
  c.save();
  c.translate(-196, -131);
  c.rotate(0.05 * Math.sin(1.98 * t));
  stroke(c, '#c85a1d', 1.9, 0, 0, 0, 56);
  oval(c, 0, 28, 16, 19, '#ba281a');
  oval(c, 0, 28, 13, 17, '#fa4c17');
  oval(c, 0, 28, 8, 16, '#ffac36');
  for (const x of [-11, -5, 5, 11]) shape(c, null, 'M0 10Q' + x * 2 + ' 28 0 46', '#87162299', 1);
  for (const y of [10, 46]) stroke(c, '#753122', 3, -7, y, 7, y);
  stroke(c, '#cf3020', 4, 0, 54, 0, 64);
  glow(c, 0, 27, 61, 69, '#ff5320', 0.49);
  c.restore();
}
function mother(c, t, lift) {
  c.save();
  c.translate(-122, -2);
  for (const x of [-10, 10]) {
    stroke(c, '#191521', 13, x, -73, x, -9);
    shape(c, '#170e14', `M${x - 7} -14h14l9 7q3 5 -1 6h-22Z`, '#634038');
  }
  c.translate(0, Math.sin(t * 1.87) * 0.81);
  const skirt = gradient(c, -29, -80, 29, -80, '#ac5642', '#622432', '#47182b', '#832838', '#db6842');
  shape(
    c,
    skirt,
    'M-17 -147 Q-10 -156 13 -145 Q24 -131 17 -103 L31 -39 Q12 -30 -32 -40 L-22 -96Z',
    '#e48447',
    1.12
  );
  shape(c, '#2c142360', 'M-16 -44 L-9 -101 L-7 -44 M17 -40 L9 -107 L25 -42');
  shape(c, null, 'M-28 -48Q0 -42 29 -48', '#d18656', 1.4);
  for (let i = 0; i < 9; i++) oval(c, -24 + i * 6, -43 + Math.sin(i * 0.41) * 3, 1, 1.16, '#ffc179');
  shape(c, skirt, 'M11 -143Q23 -143 23 -122L33 -104L23 -98Q4 -114 6 -128Z', '#f89755', 1.24);
  stroke(c, '#e39a57', 10, 29, -104, 34, -100);
  oval(c, 37, -99, 5.3, 5.21, '#ffbf72');
  c.save();
  c.translate(0, -157);
  c.rotate(0.18 * Math.sin(t * 1.38) - 0.22 * lift);
  shape(c, '#f7ad69', 'M3 -24 Q16 -22 15 -11L19 -6L16 -4Q16 4 8 4L8 10H-9L-12 -10Z');
  oval(c, -4, -15, 17, 20, leather);
  oval(c, -15, -31, 11.24, 10.87, leather);
  shape(c, null, 'M-26 -32 Q-25 -45 -10 -40M-7 -34Q11 -39 15 -17 Q12 -19 9 -22', '#fbb16b', 1.68);
  oval(c, 13, -9, 1.17, 1.46, '#401924');
  for (let i = 0; i < 4; i++) shape(c, null, `M-18 ${-21 + i * 2}Q-4 -30 9 -18`, '#82453869', 0.74);
  stroke(c, '#de8847', 1.89, -23, -26, -5, -31);
  oval(c, -23, -26, 3.51, 3.51, '#df3421');
  oval(c, 7, -6, 2.32, 3.58, '#d37c4e');
  stroke(c, '#ffc579', 1.1, 8, -4, 8, 1);
  oval(c, 8, 2, 1.56, 1.56, '#ffdc99');
  c.restore();
  const tail = 6 * Math.sin(t * 1.89);
  shape(
    c,
    gradient(c, -39, 0, -21, 0, '#915134', '#c27538', '#fcad56'),
    `M-12 -150 Q-30 -133 -43 ${-101 + tail}L-31 ${-96 + tail} Q-22 -117 -5 -141Z`
  );
  for (let i = 0; i < 5; i++)
    stroke(c, '#d68b44', 1.22, -42 + i * 2.45, -101 + tail + i, -46 + i * 2.45, -94 + tail + i);
  shape(
    c,
    gradient(c, -22, 0, 20, 0, '#d88a45', '#ffdca0', '#edab59'),
    'M-20 -157Q-8 -151 15 -155Q23 -151 16 -140 Q-14 -137 -21 -148Z'
  );
  shape(c, null, 'M-17 -151Q-5 -144 14 -149', '#ac5739', 1.78);
  c.restore();
}
function father(c, t, lift) {
  c.save();
  c.translate(-58, 0);
  const jacket = gradient(c, -36, 0, 20, 0, '#684036', '#242330', '#151a2d', '#26364a', '#846048');
  const lean = lift * 4 + Math.cos(t * 1.61);
  shape(
    c,
    '#181528',
    'M-28 -49 L17 -53 Q37 -56 31 -38L25 -13L35 -6Q39 0 14 0L14 -30 L-12 -9 L-50 -3Q-57 -3 -52 -12L-25 -22Z',
    '#754236',
    1.19
  );
  stroke(c, '#48404a', 2, 13, -5, 37, -5);
  stroke(c, '#664946', 3, -28, -25, -7, -36, 23, -42);
  c.save();
  c.translate(-lean * 0.57, lean);
  shape(
    c,
    jacket,
    'M-32 -40 Q-39 -78 -13 -101Q-5 -110 15 -100Q29 -91 13 -60L20 -47Q-1 -35 -32 -40Z',
    '#c87843',
    1.61
  );
  for (let i = 0; i < 3; i++) shape(c, null, `M-31 ${-51 - i * 10}q20 4 42 -1`, '#080e1c65', 2.39);
  c.save();
  c.translate(6, -109);
  c.rotate(0.32 * Math.sin(t * 1.23) - 0.4 * lift);
  shape(c, '#de894b', 'M-13 -25H13L15 -15L19 -9L16 -8Q16 2 7 2L7 12 H-14Z');
  shape(c, leather, 'M-18 -2Q-27 -33 -5 -34 Q16 -36 19 -21L11 -23L6 -13L5 -6L-1 -1Z');
  shape(c, null, 'M-20 -20 Q-16 -41 8 -32L5 -35Q14 -33 19 -21L12 -24', '#eea460', 1.83);
  oval(c, 12, -13, 1.23, 1.29, '#281024');
  stroke(c, '#ac432b', 1.05, 11, -5, 14, -4);
  for (let i = 0; i < 4; i++) shape(c, null, `M-18 ${-15 - i * 2}Q-6 -36 7 -27`, '#8845346b', 0.86);
  oval(c, 4, -10, 2.96, 4.59, '#bb633d');
  c.restore();
  shape(c, '#962827', 'M-16 -111Q-4 -102 20 -107L20 -96Q-12 -91 -19 -104Z', '#f66431', 1.32);
  shape(c, null, 'M-12 -104Q-7 -97 19 -101', '#ee7833', 1.45);
  shape(c, jacket, 'M3 -90 Q17 -91 23 -70Q28 -63 41 -64L42 -53 Q14 -45 5 -64 Q-5 -76 3 -90Z', '#ab7047', 1.51);
  stroke(c, '#e79850', 2.23, 35, -64, 34, -53);
  oval(c, 43, -59, 6.37, 5.64, '#f7ac5e');
  c.restore();
  c.restore();
}
function child(c, t, pose) {
  const { bounce, lift, elbow, hand, tip } = pose;
  for (const x of [-10, 9]) {
    stroke(c, '#241827', 11, x, -39, x * 1.28, -7, x * 1.28 + 5, -5);
    stroke(c, '#cea16f', 1.15, x * 1.28 - 5, -1, x * 1.28 + 11, -1);
    stroke(c, '#b83222', 3, x * 1.28 - 5, -11, x * 1.28 + 5, -11);
  }
  const coat = gradient(c, -22, 0, 22, 0, '#922128', '#be2123', '#871627', '#ef4c24', '#ffae4a');
  c.save();
  c.translate(0, bounce);
  shape(c, coat, 'M-16 -62Q-8 -73 12 -67Q20 -62 20 -29Q3 -21 -22 -28L-17 -56Z', '#ffa842', 1.33);
  shape(c, null, 'M-21 -32Q-2 -27 19 -33', '#f68f4c', 2.41);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 5; i++)
      oval(
        c,
        j * 9 - 10 + 2.49 * Math.cos(1.256 * i),
        -40 - Math.sin(j) * 8 + 2.49 * Math.sin(1.256 * i),
        1.04,
        1.04,
        '#f89942'
      );
  }
  shape(c, coat, 'M-12 -63Q-24 -55 -23 -39L-14 -37L-6 -57Z', '#eb6836', 1.61);
  oval(c, -18, -37, 5.61, 5.19, '#ffc168');
  c.save();
  c.translate(0, -79);
  c.rotate(0.08 * Math.cos(t * 3.7) - 0.39 * lift);
  oval(c, 5, -3, 15.3, 15.8, '#ee954b');
  oval(c, 18, -2, 3.22, 2.46, '#ffca6f');
  oval(c, 15, -6, 1.44, 1.91, '#281525');
  oval(c, 14, 1, 3.16, 2.25, '#e2693f');
  oval(c, -4, -5, 16.48, 16.8, '#231526');
  oval(c, 9, -2, 3.86, 4.97, '#ec8c50');
  const cap = gradient(c, -19, 0, 20, 0, '#be7944', '#ffd397', '#ffebb9');
  shape(c, cap, 'M-21 -11Q-20 -30 -5 -31 Q17 -35 20 -14L22 -8Q-1 -9 -22 -5Z', '#ffda8e', 1.7);
  for (let i = -16; i <= 18; i += 4) stroke(c, '#c77b45', 1.14, i, -13 - i * 0.08, i + 1, -7 - i * 0.08);
  oval(c, -16, -29, 6.74, 6.9, '#ffdeb3');
  oval(c, 8, -31, 6.13, 6.51, '#ffe5bc');
  for (let i = 0; i < 9; i++)
    stroke(c, '#ce713b', 0.67, -16 + i * 3.68, -15, -15 + i * 3.68, -21 - 5 * Math.sin(i * 0.36));
  c.restore();
  shape(c, '#ffa33c', 'M-17 -74Q0 -67 14 -72L15 -64Q-5 -59 -18 -67Z', '#ffda74', 1.52);
  c.restore();
  stroke(c, '#9e551d', 2.7, ...hand, ...tip);
  stroke(c, '#ffe18f', 1.12, ...hand, ...tip);
  stroke(c, '#ffb948', 14, 10, -59 + bounce, ...elbow, ...hand);
  stroke(c, '#c6271a', 11.76, 10, -58 + bounce, elbow[0], elbow[1] + 1, ...hand);
  oval(c, ...hand, 5.21, 5.96, '#ffcc69');
  glow(c, 24, -73, 36, 54, '#ff913b', 0.2);
  sparkle(c, t, tip);
}
export function paintQuay(c, stage, wood, t, light, top) {
  const { w, span, narrow } = stage;
  const scale = Math.min(1.11, span / 536, 0.69 + 0.00039 * span - 0.3 * narrow);
  const x = (w - span) * 0.5 + span * (0.214 + 0.055 * narrow);
  c.save();
  c.translate(x, top - scale * 86);
  c.scale(scale, scale);
  c.lineJoin = c.lineCap = 'round';
  const shade = c.createRadialGradient(-65, -82, 22, -65, -82, 202);
  shade.addColorStop(0, '#11112884');
  shade.addColorStop(1, '#140a1d00');
  c.fillStyle = shade;
  c.fillRect(-277, -284, 416, 412);
  landing(c, t, wood, light);
  const pose = gesture(t);
  mother(c, t, pose.lift);
  father(c, t, pose.lift);
  child(c, t, pose);
  glow(c, -36, -126, 136, 116, light.color, light.brightness * 0.26);
  c.restore();
}
