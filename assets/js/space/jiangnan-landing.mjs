import { oval, stroke, glow } from './jiangnan-street.mjs';
import { person, fill, wash, basket, lamp, chaseLights, playSnow } from './jiangnan-people.mjs';
import { townRoutine } from './jiangnan-routine.mjs';
import { ease, random } from './new-year/score.mjs';

function quay(c, t, snow, night) {
  const stone = snow ? '#d1dfeb' : '#958a7a';
  const rng = random(325);
  // Broken reflected light under the stone coping.
  for (let i = 0; i < 84; i++) {
    const x = 26 + rng() * 469 + Math.sin(t * 2.68 + i) * 7;
    const y = 66 + rng() * 29;
    stroke(c, i % 5 ? '#16172b47' : '#ffda9e4d', rng() * 2.9 + 0.6, x, y, x + rng() * 56, y);
  }
  fill(c, wash(c, 0, 15, 0, 67, '#635349', '#383038', '#232635'), 'M10 10H566V64L66 71L10 39Z');
  for (let i = 0; i < 3; i++) {
    for (let x = 60 - (i % 2) * 25; x < 560; x += 48) {
      if (x < 60) continue;
      const y = 23 + i * 15;
      c.fillStyle = ['#97837238', '#a48b691f', '#120f2337'][Math.floor(rng() * 3)];
      c.fillRect(x, y, 46, 14);
      stroke(c, '#1412259e', 1.36, x, y, x + 1, y + 15, x + 48, y + 15);
    }
  }
  fill(
    c,
    wash(c, 0, -34, 0, 20, stone, snow ? '#f2f6ff' : '#b7a995', snow ? '#c2cfdd' : '#867763'),
    'M10 10L36 -30H564V22H59Z'
  );
  for (let i = -21; i < 20; i += 12) {
    stroke(c, '#30232937', 1.1, 59, i, 560, i);
    for (let x = 78 + (Math.abs(i * 7) % 45); x <= 539; x += 68)
      stroke(c, '#27162846', 1.14, x, i, x - 5, i + 12);
  }
  for (let i = 0; i < 126; i++) {
    const x = 65 + rng() * 478,
      y = -26 + rng() * 44;
    stroke(c, snow ? '#93aac743' : '#48343540', 0.6 + rng(), x, y, x + rng() * 20, y);
  }
  stroke(c, stone, 6, 13, 11, 61, 21, 564, 21);
  stroke(c, '#312327', 2, 12, 16, 59, 27, 564, 27);
  if (snow) stroke(c, '#fbfeff', 5, 14, 8, 62, 19, 564, 19);
  // A low railing keeps small figures separate from the distant street.
  for (const y of [-58, -43]) stroke(c, '#442c25', 5, 68, y, 561, y);
  stroke(c, snow ? '#f3f7ff' : '#ae8153', 2, 68, -61, 561, -61);
  for (const x of [69, 143, 218, 293, 368, 443, 518, 561]) {
    c.fillStyle = wash(c, x - 6, 0, x + 6, 0, '#271e20', '#693e2e', '#a36c41');
    c.fillRect(x - 5, -69, 10, 44);
    oval(c, x, -69, 5.9, 2.4, snow ? '#fff' : '#bd8c61');
  }
  if (night > 0.08) glow(c, 55, 0, 59, 17, '#ff9c36', 0.31 * night);
}
function reeds(c, t, x, y, scale, snow) {
  const rng = random(432);
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  for (let i = 0; i < 39; i++) {
    const xx = rng() * 58 - 29,
      a = xx + rng() * 35 - 19 + Math.sin(t * 1.4 + i) * 3,
      h = 8 + rng() * 41;
    fill(
      c,
      snow ? '#6d776b' : ['#435630', '#667b44', '#748d4a', '#234435'][i % 4],
      `M${xx} 0Q${xx} ${-h * 0.9} ${a} ${-h}Q${xx + 5} ${-h * 0.7} ${xx + 4} 0`
    );
    if (i % 6 === 0) oval(c, a, -h, 2, 4.8, snow ? '#e3f2ff' : '#dcb774');
  }
  c.restore();
}
function market(c, t, day) {
  const spring = day.season === 'spring',
    rng = random(634);
  c.save();
  c.translate(172, -8);
  const roof = wash(c, 0, -174, 0, -111, '#812826', '#ca4935', '#f6994f');
  for (const x of [11, 151]) stroke(c, '#51302c', 6, x, 2, x, -163);
  person(c, t, 89, -3, {
    color: 3,
    adult: true,
    scale: 0.77,
    lean: Math.sin(t * 1.75) * 4,
    arm: [29, -76 + 6 * Math.sin(2.36 * t)],
    dir: -1,
    cold: day.season === 'winter',
  });
  c.save();
  c.translate(0, -24);
  fill(c, roof, 'M-9 -125L24 -156H146L170 -124L165 -117H-8Z', '#732f23', 1.5);
  for (let i = 0; i < 8; i++) {
    const x = i * 22 - 8;
    fill(c, i % 2 ? '#ab362c' : '#d45030', `M${x} -124h22v13q-11 9 -22 0Z`, '#fcae6b', 1);
  }
  stroke(c, '#ffbf72', 2, -10, -125, 170, -125);
  for (const x of [7, 153]) lamp(c, x, -111, t + x, 0.55);
  c.restore();
  // A kettle, a stack of bamboo steamers and the warm draught above them.
  for (let i = 0; i < 3; i++) {
    const y = -55 - 7 * i;
    c.fillStyle = wash(c, 18, 0, 54, 0, '#84502c', '#e0ac60', '#9d6338');
    c.fillRect(17, y, 37, 8);
    oval(c, 35, y, 18.6, 4, '#edc085');
    stroke(c, '#8c502a', 1, 17, y + 4, 54, y + 4);
  }
  for (let i = 0; i < 19; i++) {
    const u = (i / 19 + t * 0.47) % 1;
    oval(
      c,
      34 + 8 * Math.sin(u * 6 + t * 2),
      -71 - u * 43,
      2 + u * 8,
      3 + u * 6,
      'rgba(255,255,245,' + 0.13 * (1 - u) + ')'
    );
  }
  c.fillStyle = wash(c, 0, -48, 0, 1, '#714637', '#45232b');
  c.fillRect(-1, -47, 169, 45);
  for (let x = 2; x < 161; x += 19) stroke(c, '#996345', 1, x, -46, x, -3);
  stroke(c, '#e6aa69', 5, -3, -47, 167, -47);
  for (let i = 0; i < 4; i++) basket(c, 73 + i * 24, -60, i === 3 && spring);
  for (let i = 0; i < 18; i++) {
    const x = 74 + rng() * 63;
    oval(c, x, -58 + rng() * 7, 4, 3.9, i % 3 ? '#e77f2e' : '#a7b13b');
  }
  c.restore();
  person(c, t, 148, 1, {
    color: 2,
    adult: true,
    scale: 0.94,
    hat: true,
    arm: [27, -54 + 6 * Math.sin(2.36 * t)],
    item: 'basket',
    lean: 4 + 4 * Math.cos(t * 2.36),
  });
  const walk = 90 + ((t * 30 + 174) % 399);
  c.save();
  c.globalAlpha = ease(90, 135, walk) * (1 - ease(416, 489, walk));
  person(c, t, walk, 10, {
    color: 4,
    dir: 1,
    scale: 0.84,
    stride: 0.85,
    phase: walk / 4.92,
    arm: [19, -33],
    item: spring ? 'flowers' : 'basket',
    cold: day.season === 'winter',
  });
  c.restore();
}
function home(c, t, wet, cold) {
  const x = 100 + ((t * 26 + 48) % 342);
  c.save();
  c.globalAlpha = ease(100, 135, x) * (1 - ease(396, 442, x));
  const item = wet ? 'umbrella' : 'lamp';
  person(c, t, x, -5, {
    color: 3,
    stride: 0.75,
    phase: x / 6.2,
    adult: true,
    arm: wet ? [19, -74] : [22, -57],
    back: [-26, -47],
    item,
    cold,
  });
  person(c, t, x - 47, -3, { color: 0, stride: 0.8, phase: x / 4.23, arm: [21, -50], cold, scale: 0.98 });
  c.restore();
  if (x > 264 || x < 188) {
    const at = x > 264 ? x - 172 : x + 170;
    c.save();
    c.globalAlpha = ease(92, 127, at) * (1 - ease(307, 358, at));
    person(c, t, at, 7, {
      color: 2,
      stride: 0.78,
      phase: at / 6.5,
      adult: true,
      arm: [17, -49],
      item: 'basket',
      scale: 0.89,
      hat: true,
    });
    c.restore();
  }
}
function angler(c, t, night, wet, cold) {
  const lift = Math.pow(Math.max(0, Math.cos(t * 0.68)), 5);
  const tip = -56,
    top = -99 - lift * 27;
  stroke(c, '#533527', 2.38, 79, -55, 26, -90 - lift * 8, tip, top);
  stroke(c, '#cbbd9d', 0.89, tip, top, tip + 6, 63 + Math.sin(t * 3) - lift * 18);
  oval(c, tip + 6, 62 + Math.sin(t * 3) - lift * 18, 2.4, 4, '#f15b38');
  person(c, t, 94, 3, {
    color: 2,
    adult: true,
    dir: -1,
    hat: true,
    cold,
    scale: 0.89,
    lean: 3,
    arm: [23, -67 - lift * 6],
    item: wet ? 'umbrella' : null,
  });
  if (night > 0.3) lamp(c, 118, -41, t, 0.85);
  // The same little ginger cat waits for a catch.
  oval(c, 157, -10, 15, 10, '#cd7939');
  oval(c, 146, -19, 9, 9, '#ed9950');
  fill(c, '#ce7334', 'M137 -19L137 -31L144 -26L151 -31L155 -17Z');
  oval(c, 141, -20, 1.13, 1.4, '#342130');
  stroke(c, '#dd8541', 5, 168, -9, 180, -13, 182 + Math.sin(t * 2) * 4, -22);
}
function streetLamp(c, t, night, snow) {
  stroke(c, '#402a2a', 7, 48, 4, 48, -141);
  stroke(c, '#916244', 2, 46, 4, 46, -141);
  stroke(c, '#392225', 5, 19, -129, 66, -129);
  stroke(c, snow ? '#f9feff' : '#b97f53', 2.25, 19, -132, 66, -132);
  lamp(c, 29, -129, t, 0.85);
  if (night > 0.05) glow(c, 29, -109, 65, 74, '#ff8126', night * 0.55);
}

// Foreground is an independent world-space layer. The near bank comes
// closer to the centre on small screens. It never tracks the camera's yaw.
export function landingLeft(aspect) {
  return -2.36 + 4.49 * Math.min(1, Math.max(0, (aspect - 0.46) / 1.14));
}
export function buildLanding(THREE, group, resources, textures, software) {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  if (!c) return null;
  const scale = software ? 1 : 2;
  canvas.width = 680 * scale;
  canvas.height = 300 * scale;
  c.setTransform(scale, 0, 0, scale, 84 * scale, 196 * scale);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  textures.add(texture);
  const unit = 0.0108;
  const geometry = new THREE.PlaneGeometry(680 * unit, 300 * unit);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const pier = new THREE.Mesh(geometry, material);
  pier.name = 'Life on the riverside steps';
  pier.renderOrder = 2.5;
  group.add(pier);
  resources.add(geometry);
  resources.add(material);
  let previous,
    entered = 0,
    current = '';
  const rng = random(784);
  const tile = document.createElement('canvas');
  tile.width = tile.height = 100;
  const tc = tile.getContext('2d');
  for (let i = 0; i < 8100; i++) {
    tc.fillStyle = i % 2 ? '#34132a' : '#fff1cf';
    tc.globalAlpha = 0.025 + 0.093 * rng();
    tc.fillRect(rng() * 100, rng() * 100, 0.84 + rng(), 1.1);
  }
  const grain = c.createPattern(tile, 'repeat');
  return function update(t, day, aspect, visible, still = false) {
    pier.visible = visible;
    if (!visible) return;
    const fit = Math.max(0.66, Math.min(1, aspect * 1.76));
    pier.scale.set(fit, fit, 1);
    pier.position.set(landingLeft(aspect) + (340 - 84) * unit * fit, 0.24 + (196 - 150) * unit * fit, -10.7);
    const { scene, minute, wet, snow } = townRoutine(day);
    if (scene !== current) {
      entered = t;
      current = scene;
    }
    // In the still frame the family is mid-pier and the snowman has his hat.
    const since = still ? 3 : t - entered;
    const night = 1 - day.daylight;
    const stamp = [
      Math.floor(t * (software ? 12 : 24)),
      scene,
      still,
      day.season,
      Math.floor(minute),
      wet,
      snow,
      Math.round(night * 30),
    ].join('/');
    if (stamp === previous) return;
    previous = stamp;
    c.clearRect(-84, -196, 680, 300);
    c.save();
    c.lineCap = c.lineJoin = 'round';
    quay(c, t, snow, night);
    c.save();
    if (snow) c.translate(-17, 0);
    streetLamp(c, t, night, snow);
    c.restore();
    if (scene === 'market') market(c, t, day);
    if (scene === 'rest' || scene === 'evening') angler(c, t, night, wet, snow || day.season === 'winter');
    if (scene === 'home') home(c, since, wet, day.season === 'winter');
    if (scene === 'snow') playSnow(c, t, minute, since);

    reeds(c, t, 364, 17, 1.52, snow);
    reeds(c, t, 37, 13, 0.52, snow);
    for (let i = 0; i < 18; i++) {
      const x = 82 + Math.sin(2.73 * i) * 42;
      oval(c, x, 24 + (i % 5), 3, 1.6, snow ? '#d4deeb' : '#5b6435');
      if (i % 3 === 0) stroke(c, snow ? '#ebfaff' : '#515535', 1.3, x, 26, x - 2, 35 + (i % 8));
    }
    reeds(c, t, 512, 18, 1.87, snow);
    // Shade the dye as the sun goes down. Re-light the lantern after glazing.
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(6,14,44,' + (0.06 + night * 0.39) + ')';
    c.fillRect(-84, -196, 680, 300);
    c.globalCompositeOperation = 'source-over';
    if (scene === 'fireflies') {
      chaseLights(c, t);
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(13,23,43,.12)';
      c.fillRect(60, -168, 286, 183);
      c.globalCompositeOperation = 'source-over';
    }
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = grain;
    c.fillRect(0, -188, 568, 261);
    c.globalCompositeOperation = 'source-over';
    glow(c, snow ? 12 : 29, -110, 54, 55, '#ff9736', night * 0.65);
    // Ripples break the reflected edge into short, moving bands.
    for (let i = 0; i < 14; i++) {
      c.globalAlpha = (1 - i / 14) * 0.61;
      const dx = Math.sin(t * 1.33 + i * 27) * 5;
      stroke(c, '#151825', 1.7, 61 + dx, 69 + i * 2.25, 551 + dx, 69 + i * 2.25);
      c.globalAlpha *= night;
      stroke(c, '#ffaf4b', 1.55, 23 + dx, 67 + i * 2.2, 39 + dx * 1.93, 67 + i * 2.2);
    }
    c.restore();
    texture.needsUpdate = true;
  };
}
