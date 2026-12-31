import { ease, random } from './score.mjs';

// Silk seen along the warp. Each pleat has a steep shaded face, a wider
// warm face and a fine thread highlight under the window's grazing light.
function silk(side) {
  const atlas = document.createElement('canvas');
  atlas.width = 1250;
  atlas.height = 1500;
  const c = atlas.getContext('2d'),
    r = random(side === 1 ? 6381 : 3321);
  const g = c.createLinearGradient(0, 0, atlas.width, 0);
  const pleats = [0, 0.145, 0.235, 0.36, 0.455, 0.605, 0.714, 0.78, 0.881, 0.956, 1];
  const palette = [
    [0, '#27080c'],
    [0.09, '#41080e'],
    [0.27, '#86181d'],
    [0.42, '#a32522'],
    [0.52, '#af3026'],
    [0.58, '#a32622'],
    [0.75, '#6a1016'],
    [0.91, '#33090f'],
    [1, '#27080c'],
  ];
  for (let i = 1; i < pleats.length; i++) {
    const x = pleats[i - 1],
      length = pleats[i] - x;
    for (const [u, color] of palette) g.addColorStop(x + length * u, color);
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 1250, 1500);
  c.globalCompositeOperation = 'screen';
  c.strokeStyle = c.fillStyle = '#ffb859';
  // Stitched five-petal plum buds and sprays, denser near the lower border.
  function bloom(x, y, s, a) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(s, s);
    for (let i = 0; i < 5; i++) {
      c.rotate(Math.PI * 0.4);
      c.beginPath();
      c.ellipse(0, -10, 7.6, 9.1, 0.05, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -14);
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, 3.5, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  for (let i = 0; i < 550; i++) {
    const x = r() * 1204,
      y = r() * 1500;
    c.globalAlpha = 0.09 + r() * 0.43;
    if (i % 6 === 0) bloom(x, y, 0.15 + 0.37 * r(), r() * 4);
    else {
      c.beginPath();
      c.arc(x, y, 0.4 + 1.8 * r(), 0, Math.PI * 2);
      c.fill();
    }
  }
  function sprig(x, y, angle, length, depth) {
    const x1 = x + length * Math.cos(angle),
      y1 = y + length * Math.sin(angle);
    c.globalAlpha = 0.32;
    c.lineWidth = depth * 1.6 + 0.75;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo((x + x1) / 2 + 5, (y + y1) / 2 - 6, x1, y1);
    c.stroke();
    if (!depth) {
      c.globalAlpha = 0.36 + r() * 0.32;
      bloom(x1, y1, 0.27 + r() * 0.84, r() * 2);
      return;
    }
    sprig(x1, y1, angle + (r() - 0.57) * 0.85, length * 0.72, depth - 1);
    sprig(x1, y1, angle - 0.25 + (r() - 0.42) * 2.1, length * 0.68, depth - 1);
  }
  sprig(1220, 1390, -2.39, 199, 6);
  sprig(1210, 1430, -1.76, 236, 5);
  sprig(1175, 67, 2.43, 146, 5);
  // Metallic binding with two rows of lozenges, stitched directly to the selvedge.
  c.globalAlpha = 0.82;
  for (const [x, b] of [
    [1197, 1],
    [1200, 3],
    [1229, 2],
    [1236, 1.8],
    [1241, 7],
  ])
    c.fillRect(x, 0, b, 1500);
  c.lineWidth = 1.35;
  for (let y = -10; y < 1510; y += 28) {
    c.beginPath();
    c.moveTo(1205, y);
    c.lineTo(1216, y + 14);
    c.lineTo(1227, y);
    c.lineTo(1216, y - 14);
    c.closePath();
    c.stroke();
    c.fillRect(1214, y - 2, 4, 4);
  }
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 5000; i++) {
    c.fillStyle = i % 2 ? '#ffd087' : '#1d030e';
    c.globalAlpha = r() * 0.045;
    if (i % 4) c.fillRect(r() * 1250, 0, 0.45 + r(), 1500);
    else c.fillRect(0, r() * 1500, 1250, 0.72);
  }
  const shadow = c.createRadialGradient(1110, 815, 60, 1010, 941, 1150);
  shadow.addColorStop(0, '#21010b17');
  shadow.addColorStop(1, '#160009bf');
  c.globalAlpha = 1;
  c.fillStyle = shadow;
  c.fillRect(0, 0, 1250, 1500);
  return atlas;
}

export function createCurtains(c) {
  const panels = [silk(1), silk(-1)];
  return function curtains({ w, span, narrow }, elapsed, t, { brightness, color }) {
    const depth = Math.max(0, (w - span) / 2);
    for (const [index, cloth] of panels.entries()) {
      const side = index === 0 ? 1 : -1;
      c.save();
      if (index) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      const travel = elapsed - index * 0.087;
      function edge(v) {
        // The pull travels down from the rail. The lower hem keeps its
        // momentum after the top has stopped and settles against the jamb.
        const delay = 0.53 * v * v,
          phase = travel - delay;
        const open = ease(0.07, 1.92, phase);
        const dt = Math.max(0, phase - 1.85);
        const sway = Math.exp(-2.1 * dt) * Math.sin(5.5 * dt) * open * (0.006 + 0.034 * v);
        const breeze = Math.sin(t * 1.56 + side * 0.5 + v * 5) * (0.002 + 0.006 * v);
        const gathered = 0.026 + 0.098 * (1 - v) ** 3 + 0.04 * v ** 6 - 0.011 * narrow;
        const drawn = 0.455 - 0.076 * Math.sin(v * Math.PI * 0.9) + 0.024 * Math.sin(5 * v + 0.5) * side;
        return depth + span * (drawn + (gathered - drawn) * open - sway + breeze);
      }
      // Project the rows onto the folds. Each strip shares a pixel boundary
      // with its neighbour even at fractional device scale factors.
      const pixels = c.canvas.height,
        step = Math.max(1, Math.round(pixels / 640));
      const dx = 1000 / pixels;
      const edgePath = new Path2D();
      c.fillStyle = '#20030c';
      c.fillRect(0, 0, depth, 1000);
      for (let i = 0; i < pixels; i += step) {
        const v = i / pixels,
          x = edge(v);
        const left = depth - Math.max(0, span * 0.087 - (x - depth) * 0.28);
        c.drawImage(cloth, 0, v * 1500, 1250, (step * 1500) / pixels, left, i * dx, x - left, step * dx + 0.12);
        if (!i) edgePath.moveTo(x, 0);
        else edgePath.lineTo(x, i * dx);
      }
      edgePath.lineTo(edge(1), 1000);
      c.strokeStyle = '#f9bb6c';
      c.lineWidth = 1.1;
      c.shadowColor = '#ff932a';
      c.shadowBlur = 5;
      c.stroke(edgePath);
      c.shadowBlur = 0;
      edgePath.lineTo(-2, 1001);
      edgePath.lineTo(-2, -2);
      edgePath.closePath();
      c.clip(edgePath);
      const gold = c.createLinearGradient(0, 0, 0, 1000);
      gold.addColorStop(0, '#10000e8a');
      gold.addColorStop(0.46, '#ff601207');
      gold.addColorStop(0.86, '#e656130c');
      gold.addColorStop(1, '#21030c6a');
      c.fillStyle = gold;
      c.fillRect(0, 0, w / 2, 1000);
      if (brightness > 0.01) {
        c.globalCompositeOperation = 'screen';
        c.globalAlpha = 0.36 * brightness;
        const light = c.createRadialGradient(edge(0.3), 280, 0, edge(0.3), 280, 440);
        light.addColorStop(0, color);
        light.addColorStop(1, color + '00');
        c.fillStyle = light;
        c.fillRect(0, 0, w / 2, 730);
      }
      c.restore();
    }
  };
}
