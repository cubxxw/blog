import { paintStreet, festival } from '../jiangnan-street.mjs';
import { paintQuay } from './quay.mjs';
import { createSparks } from './sparks.mjs';
import { createCurtains } from './curtains.mjs';
import { fitStage, cycle, ease, random } from './score.mjs';

export async function loadWindow({ river, bear, wood }) {
  return Promise.all(
    [river, bear, wood].map(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    })
  );
}

export function createWindow(canvas, [river, bear, wood], zh) {
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Canvas unavailable');
  const sparks = createSparks(c),
    curtains = createCurtains(c);
  const { halo } = sparks,
    rand = random(352);
  const flakes = Array.from({ length: 135 }, () => [rand(), rand(), rand(), rand() * 7]);
  let stage,
    manualOnly = false,
    hideGreetingUntil = 0;
  function resize(width, height, dpr) {
    if (!width || !height) return false;
    const scale = Math.min(dpr || 1, 2.5, 2560 / width, 1920 / height);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    stage = fitStage(canvas.width, canvas.height);
    c.setTransform(canvas.height / 1000, 0, 0, canvas.height / 1000, 0, 0);
    sparks.resize(stage);
    return true;
  }
  function landscape(t, approach) {
    const { w, span, narrow } = stage;
    const h = Math.max(912, span / 1.776) * (1 + 0.022 * approach);
    const width = (h * river.width) / river.height;
    const x = (w - width) / 2 + narrow * (width * 0.11 - span * 0.16);
    const y = 910 - h;
    c.drawImage(river, x, y, width, h);
    const waterY = y + 0.815 * h;
    // Small broken glints drift on the current. Leave the bridge and eaves still.
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 180; i++) {
      const [u, v, s, p] = flakes[i % 135];
      c.globalAlpha = (0.085 + 0.085 * Math.sin(t * 2.7 + p)) * (1 - v * 0.7);
      c.fillStyle = i % 3 ? '#6fa8ed' : '#ffbe73';
      c.fillRect(
        x + width * u + Math.sin(t + p) * 7,
        waterY + v * 142 + 2 * Math.sin(p + 2 * t),
        s * 19 + 1,
        1.05
      );
    }
    c.restore();
    c.save();
    c.translate(x, y);
    c.scale(width / 1100, h / 619);
    paintStreet(c, t, festival);
    c.restore();
    return { waterY, x, y, width, h };
  }
  function snow(time, near) {
    c.save();
    for (const [u, v, s, p] of flakes) {
      if (near !== s > 0.85) continue;
      const y = ((v * 1290 + time * (18 + 46 * s)) % 1290) - 145;
      const x = stage.w / 2 + (u - 0.5) * stage.span + 12 * Math.sin(time * 0.57 + p + y * 0.009) + y * 0.034;
      c.globalAlpha = (near ? 0.25 : 0.5) * (0.74 + 0.26 * Math.cos(time * 1.7 + p));
      c.fillStyle = '#dceaff';
      c.beginPath();
      c.arc(x, y, near ? 2.9 * s : 0.42 + s * 1.26, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  function ledge(top, light) {
    const { w } = stage;
    c.save();
    c.translate(0, top);
    c.fillStyle = '#270e09';
    c.fillRect(0, 0, w, 144);
    c.save();
    c.rotate(-Math.PI / 2);
    c.drawImage(wood, 0, 0, wood.width * 0.37, wood.height, -82, 0, 82, w);
    c.drawImage(wood, wood.width * 0.5, 0, wood.width * 0.32, wood.height, -145, 0, 63, w);
    c.restore();
    const glaze = c.createLinearGradient(0, 0, 0, 127);
    for (const [u, col] of [
      [0, '#ffe3a9'],
      [0.02, '#ecad6a55'],
      [0.09, '#c983483d'],
      [0.54, '#24040919'],
      [0.6, '#68230666'],
      [0.645, '#ebb26f66'],
      [0.66, '#140407a2'],
      [1, '#09020ad1'],
    ])
      glaze.addColorStop(u, col);
    c.fillStyle = glaze;
    c.fillRect(0, 0, w, 151);
    c.globalCompositeOperation = 'screen';
    halo(w * 0.57, 27, w * 0.53, 84, '#f58528', 0.69);
    halo(w * 0.45, 9, w * 0.4, 50, light.color, light.brightness * 0.56);
    c.restore();
  }
  function coffee(top, t, approach, light) {
    const { w, span, narrow } = stage;
    const width = stage.bearWidth * (0.87 + 0.13 * approach);
    const height = (width * bear.height) / bear.width;
    const x = w / 2 + span * (0.201 - 0.095 * narrow) - width * 0.54 + span * (1 - approach) * 0.032;
    const y = top + 56 - height;
    const cup = x + width * 0.229,
      lip = y + height * 0.714;
    c.save();
    halo(x + width * 0.61, top + 42, width * 0.38, height * 0.105, '#0e0104', 0.98);
    halo(cup, top + 41, width * 0.147, height * 0.065, '#140301', 1);
    c.globalAlpha = 1;
    c.drawImage(bear, x, y, width, height);
    c.globalCompositeOperation = 'screen';
    halo(
      x + width * 0.475,
      y + height * 0.127,
      width * 0.24,
      height * 0.21,
      light.color,
      light.brightness * 0.31
    );
    halo(cup, lip, width * 0.09, height * 0.047, light.color, light.brightness * 0.48);
    // Several parcels of steam curl in a cross-draught, expanding and dissipating.
    for (let i = 0; i < 3; i++) {
      const offset = (i - 1) * width * 0.026;
      for (let j = 0; j < 37; j++) {
        const a = (j / 37 + t * 0.31 + i * 0.23) % 1;
        const wind = Math.sin(7 * a - t * 1.42 + i) * a * 0.038 + Math.sin(a * 12 + t + i) * a * 0.012;
        const r = width * (0.012 + 0.043 * a);
        halo(
          cup + offset + width * wind,
          lip - height * (0.013 + 0.43 * a),
          r,
          r * 1.44,
          '#fff1d2',
          Math.sin(Math.PI * a) ** 0.8 * 0.052
        );
      }
    }
    c.restore();
  }
  function blessing(seconds) {
    const u = seconds % cycle,
      alpha = ease(18.7, 19.88, u) * (1 - ease(22.09, 23.54, u));
    if (alpha <= 0 || seconds < hideGreetingUntil) return;
    const { w, span } = stage;
    const size = Math.min(93, span * (zh ? 0.131 : 0.083));
    c.save();
    c.translate(w / 2, 228 + (1 - alpha) * 12);
    c.globalAlpha = alpha;
    c.fillStyle = '#ffdfa2';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = '#ff932a9e';
    c.shadowBlur = 18;
    c.font = '500 ' + size + 'px "STKaiti","Kaiti SC","KaiTi","Songti SC",Georgia,serif';
    const text = zh ? '新年快乐' : 'Happy New Year';
    const spacing = size * (zh ? 1.33 : 0.017);
    if (zh) Array.from(text).forEach((letter, i) => c.fillText(letter, (i - 1.5) * spacing, 0));
    else c.fillText(text, 0, 0, span * 0.65);
    c.restore();
  }
  function render(seconds, opennessTime = seconds) {
    if (!stage) return;
    const { w } = stage;
    const approach = ease(0.14, 4.9, opennessTime);
    const top = 873 + 16 * approach;
    c.fillStyle = '#100811';
    c.fillRect(0, 0, w, 1000);
    const view = landscape(seconds, approach);
    const light = sparks.paint(stage, seconds, view.waterY, top, manualOnly, view);
    snow(seconds, false);
    paintQuay(c, stage, wood, seconds, light, top);
    ledge(top, light);
    coffee(top, seconds, approach, light);
    snow(seconds, true);
    const shade = c.createLinearGradient(0, 0, 0, 1000);
    shade.addColorStop(0, '#02051d61');
    shade.addColorStop(0.26, '#00020b00');
    shade.addColorStop(0.89, '#06040b00');
    shade.addColorStop(1, '#08010b91');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, 1000);
    blessing(seconds);
    curtains(stage, opennessTime, seconds, light);
  }
  return {
    resize,
    render,
    reset() {
      manualOnly = false;
      hideGreetingUntil = 0;
      sparks.reset();
    },
    launch(seconds, x = 0.5, y = 0.23, still = false) {
      if (!stage) return;
      manualOnly = still;
      hideGreetingUntil = seconds + 3;
      sparks.launch(stage, seconds, 0.5 + ((x - 0.5) * stage.w) / stage.span, y * 1000, still);
    },
    resume() {
      manualOnly = false;
    },
  };
}
