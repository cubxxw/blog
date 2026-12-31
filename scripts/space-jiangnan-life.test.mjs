import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import { createSeasonLight, seasonAt } from '../assets/js/space/jiangnan-seasons.mjs';
import { createJiangnanTime } from '../assets/js/space/jiangnan-time.mjs';
import { householdLights, roomMidnight, townRoutine } from '../assets/js/space/jiangnan-routine.mjs';
import { chase, snowGame, snowBuild } from '../assets/js/space/jiangnan-people.mjs';
import { buildLanding } from '../assets/js/space/jiangnan-landing.mjs';

const sample = (month, hour, weather = 'clear') =>
  seasonAt(createJiangnanTime({ now: 0, startHour: hour }).at(0), month, weather);
test('after a fractional autumn drag the winter preset lands at 09:08 even across midnight', () => {
  const clock = createJiangnanTime({ now: 0, startHour: 21 });
  for (const day of [0, -1, 1]) {
    clock.travelTo(day * 86400 + 64980.078167115906, { stamp: 0 });
    const midnight = roomMidnight(clock.at(0));
    assert.equal(midnight, day * 86400);
    clock.travelTo(midnight + 548 * 60, { stamp: 0 });
    assert.equal(clock.at(0).label, '09:08');
  }
});

const scene = (...args) => townRoutine(sample(...args)).scene;
test('the four dial presets reveal different activities, with a sleeping town after hours', () => {
  assert.equal(scene(4, 7.2), 'market');
  assert.equal(scene(7, 21 + 16 / 60), 'fireflies');
  assert.equal(scene(11, 16 + 26 / 60), 'home');
  assert.equal(scene(1, 9 + 8 / 60, 'snow'), 'snow');
  assert.equal(scene(11, 12), 'rest');
  assert.equal(scene(11, 20), 'evening');
  for (let m = 1; m <= 12; m++) {
    assert.equal(scene(m, 3), 'sleep');
    assert.equal(scene(m, 22.5), 'sleep');
    assert.equal(scene(m, 7.2), 'market');
  }
});
test('a seasonal sky can dissolve without accidentally opening the market on a snow day', () => {
  const blend = createSeasonLight();
  blend(sample(11, 18.05), 0);
  const next = sample(1, 9 + 8 / 60, 'snow');
  for (const t of [1, 1.2, 1.6, 2]) assert.equal(townRoutine(blend(next, t)).scene, 'snow');
  assert.equal(townRoutine(blend(sample(7, 21), 3)).scene, 'fireflies');
  assert.equal(townRoutine(blend(sample(7, 21, 'rain'), 4)).scene, 'evening');
});
test('a shower ends the chase, midsummer snow does not trigger winter play, and a return to the same hour restores the scene', () => {
  assert.equal(scene(7, 21), 'fireflies');
  assert.notEqual(scene(7, 21, 'rain'), 'fireflies');
  assert.notEqual(scene(7, 21, 'snow'), 'fireflies');
  assert.notEqual(scene(7, 9, 'snow'), 'snow');
  assert.notEqual(scene(1, 9, 'clear'), 'snow');
  assert.notEqual(scene(1, 22.5, 'snow'), 'snow');
  assert.equal(scene(7, 21), 'fireflies');
});
test('16 reaches light up independently around each month’s sunset. Scrubbing back is exact, festival bedtimes run late', () => {
  for (let month = 1; month <= 12; month++) {
    const r = townRoutine(sample(month, 14));
    const lights = (minute, festival = false) => householdLights({ ...r, minute }, festival);
    const dusk = r.dusk;
    const all = [];
    for (let i = -39; i <= 39; i++) {
      const lamps = lights(dusk + i);
      assert.ok(lamps.every((x) => x >= 0 && x <= 1));
      all.push(lamps.filter((x) => x >= 0.5).length);
    }
    assert.deepEqual(
      [...new Set(all)],
      Array.from({ length: 17 }, (_, i) => i)
    );
    assert.ok(all.every((n, i) => !i || all[i - 1] <= n));
    assert.equal(
      lights(180).reduce((a, b) => a + b),
      0
    );
    assert.equal(
      lights(1435, true).reduce((a, b) => a + b),
      16
    );
    assert.ok(lights(1435).reduce((a, b) => a + b) < 8);
    assert.deepEqual(lights(0, true), lights(1440, true));
    const a = lights(dusk);
    lights(900);
    assert.deepEqual(a, lights(dusk));
  }
});
test('children keep their distance while following the moving insect', () => {
  let left = Infinity,
    right = -Infinity;
  for (let i = 0; i < 360; i++) {
    const { red, blue, bug } = chase(i / 24);
    assert.ok(red > 50 && blue < 311 && blue - red > 40);
    left = Math.min(left, bug[0]);
    right = Math.max(right, bug[0]);
    assert.ok(bug[1] < -80);
  }
  assert.ok(right - left > 125);
});
test('the snowman is assembled once, both children throw, and the ball leaves the glove before it falls', () => {
  assert.equal(snowBuild(0).details, 0);
  assert.equal(snowBuild(1.4).hat, 0);
  assert.ok(snowBuild(0.9).y < snowBuild(0).y);
  assert.deepEqual(snowBuild(3), { x: 95, y: -58, details: 1, hat: 1 });
  assert.deepEqual(snowBuild(3), snowBuild(300));
  for (const i of [0, 1]) {
    const t = i * 2.72;
    const start = snowGame(t + 0.83),
      mid = snowGame(t + 1.19),
      end = snowGame(t + 1.55);
    assert.equal(start.side, i === 0 ? 1 : -1);
    assert.equal(snowGame(t + 0.75).flight, null);
    assert.equal(snowGame(t + 1.7).flight, null);
    assert.ok((end.flight[0] - start.flight[0]) * start.side > 88);
    assert.ok(mid.flight[1] < start.flight[1] - 24 && end.flight[1] > start.flight[1]);
  }
});
test('landing is world space, reuses one texture, freezes between frames and disappears with the fallback', () => {
  const resources = new Set(),
    textures = new Set(),
    group = new THREE.Group();
  const old = [globalThis.document, globalThis.Path2D];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    { createRadialGradient: () => gradient, createLinearGradient: () => gradient },
    { get: (o, k) => o[k] ?? (() => {}) }
  );
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  globalThis.Path2D = class {};
  try {
    const draw = buildLanding(THREE, group, resources, textures, true);
    const mesh = group.children[0],
      map = mesh.material.map;
    assert.equal(textures.size, 1);
    assert.ok(resources.has(mesh.geometry) && resources.has(mesh.material) && textures.has(map));
    const morning = sample(4, 7);
    draw(0, morning, 1.7, true, true);
    const version = map.version,
      wide = mesh.position.x;
    draw(0, morning, 0.46, true, true);
    assert.equal(map.version, version);
    assert.ok(mesh.position.x < wide && mesh.position.z < -3);
    draw(0, sample(1, 9, 'snow'), 0.46, true, true);
    assert.equal(map.version, version + 1);
    draw(2, sample(7, 21), 0.46, false);
    assert.equal(mesh.visible, false);
    assert.equal(map.version, version + 1);
  } finally {
    for (const r of [...textures, ...resources]) r.dispose();
    [globalThis.document, globalThis.Path2D] = old;
  }
});
