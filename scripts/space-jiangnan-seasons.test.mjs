import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import { HANGZHOU } from '../assets/js/space/hangzhou-climate.mjs';
import { createJiangnanTime } from '../assets/js/space/jiangnan-time.mjs';
import {
  weatherAt,
  seasonAt,
  withJiangnanSeasons,
  createSeasonLight,
} from '../assets/js/space/jiangnan-seasons.mjs';
import { buildRiverDrift } from '../assets/js/space/jiangnan-drift.mjs';

const sample = (month, hour, weather = 'clear') =>
  seasonAt(createJiangnanTime({ now: 0, startHour: hour }).at(0), month, weather);

test('Hangzhou profile is complete. Winters are cold, and the June plum rains peak in the afternoon', () => {
  assert.equal(HANGZHOU.length, 12);
  for (const month of HANGZHOU) {
    assert.ok(month.sunrise > 240 && month.sunrise < 450);
    assert.ok(month.sunset > 960 && month.sunset < 1200);
    assert.equal(month.slots.length, 4);
    for (const slot of month.slots) {
      assert.ok(slot.every((n) => Number.isInteger(n) && n >= 0));
      assert.ok(slot.reduce((n, x) => n + x) < 10000);
    }
  }
  assert.equal(HANGZHOU[5].slots[2][1], 3580);
  assert.equal(HANGZHOU[9].slots[2][1], 1068);
  assert.ok(HANGZHOU[0].temp < 6 && HANGZHOU[6].temp > 29);
});

test('solar arc follows the local month and weather changes lighting independently of the dial', () => {
  assert.ok(sample(6, 18.5).daylight > sample(12, 18.5).daylight + 0.6);
  assert.ok(sample(7, 5.5).daylight > sample(1, 5.5).daylight);
  for (const hour of [0, 8, 12, 22]) {
    const clear = sample(4, hour),
      snow = sample(1, hour, 'snow'),
      cloud = sample(4, hour, 'cloud'),
      rain = sample(6, hour, 'rain');
    assert.equal(snow.rain, 0);
    assert.equal(snow.snow, 1);
    assert.equal(rain.rain, 1);
    for (const sky of [snow, cloud, rain]) {
      assert.equal(sky.sunStrength, 0);
      assert.equal(sky.stars, 0);
      assert.equal(sky.reflectionStrength, 0);
    }
    assert.equal(clear.stars, hour < 6 || hour > 20 ? 1 : 0);
    assert.equal(clear.sunStrength, hour < 6 || hour > 20 ? 0 : 1);
  }
});

test('automatic weather is reversible, follows the measured frequencies, and only snows when observed', () => {
  const count = (m, slot, kind) =>
    Array.from({ length: 5000 }, (_, i) => weatherAt(m, i * 4 + slot)).filter((w) => w === kind).length;
  assert.ok(count(6, 2, 'rain') > count(10, 2, 'rain') * 2.5);
  assert.equal(count(6, 2, 'snow'), 0);
  assert.ok(count(1, 0, 'snow') > 50 && count(1, 2, 'snow') > 50);
  const clock = withJiangnanSeasons(createJiangnanTime({ now: 0 }));
  assert.equal(clock.at(0).rain, 1);
  assert.equal(clock.at(3600000).rain, 0);
  clock.changeSeason({ month: 1 });
  for (const time of [-114000, -3600, 0, 21600, 86400, 293481]) {
    clock.travelTo(time, { stamp: 0 });
    const a = clock.at(0);
    clock.travelTo(300000, { stamp: 0 });
    clock.travelTo(time, { stamp: 0 });
    assert.deepEqual(clock.at(0), a);
    clock.travelTo(time - 0.001, { stamp: 0 });
    assert.ok(Math.abs(clock.at(0).overcast - a.overcast) < 0.001);
  }
});

test('natural Shanghai month rolls at UTC+8. Borrowing a season persists independently, then resets with time', () => {
  const data = new Map();
  const storage = {
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
  const now = Date.parse('2026-12-31T15:59:59.000Z');
  const make = () => withJiangnanSeasons(createJiangnanTime({ now, storage }), storage);
  const clock = make();
  assert.equal(clock.at(now).month, 12);
  assert.equal(clock.at(now + 1000).month, 1);
  clock.changeSeason({ month: 7, weather: 'clear' });
  clock.travelTo(22 * 3600, { stamp: now });
  const copy = make();
  assert.equal(copy.at(now).season, 'summer');
  assert.equal(copy.at(now).stars, 1);
  assert.equal(copy.at(now).label, '22:00');
  assert.equal(copy.presentAt(now + 1500).month, 1);
  assert.equal(copy.at(now + 1500).borrowed, true);
  copy.changeSeason({ month: -1, weather: 'constructor' });
  assert.equal(copy.at(now).weather, 'clear');
  assert.equal(copy.at(now).month, 7);
  copy.returnNow();
  assert.deepEqual(make().at(now + 1500), clock.presentAt(now + 1500));
});

test('blocked storage, fast clicks and reduced motion never leave stale snow or a half-lit sky', () => {
  const clock = withJiangnanSeasons(createJiangnanTime({ now: 0 }), {
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  });
  clock.changeSeason({ month: 1, weather: 'snow' });
  assert.equal(clock.at(0).snow, 1);
  clock.returnNow();
  const blend = createSeasonLight(),
    night = sample(7, 23),
    winter = sample(1, 12, 'snow'),
    day = sample(4, 9);
  blend(night, 0);
  blend(winter, 1);
  const halfway = blend(winter, 1.45);
  assert.ok(Math.abs(halfway.daylight - 0.5) < 0.001);
  assert.equal(blend(day, 1.7).snow, halfway.snow);
  assert.equal(blend(day, 1.8, true), day);
  assert.equal(blend(day, 2).snow, 0);
});

test('one reusable 3D drift layer switches between petals, fireflies, leaves and snow, outside the glass', () => {
  const group = new THREE.Group(),
    resources = new Set();
  const update = buildRiverDrift(THREE, group, resources, false);
  const layer = group.children[0];
  for (const [m, h, w, type] of [
    [4, 8, 'clear', 1],
    [7, 23, 'clear', 2],
    [11, 17, 'clear', 3],
    [1, 8, 'snow', 0],
    [1, 22, 'snow', 0],
  ]) {
    update(19, sample(m, h, w));
    assert.ok(layer.visible);
    assert.equal(layer.material.uniforms.kind.value, type);
    assert.ok(layer.geometry.drawRange.count > 0);
  }
  update(22, sample(7, 22, 'rain'));
  assert.equal(layer.visible, false);
  assert.equal(resources.size, 2);
  const positions = layer.geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) assert.ok(positions.getZ(i) < -3);
  for (const item of resources) item.dispose();
});

test('a portrait turn to the west keeps the evening sun in the window in every month', async () => {
  const { jiangnanWindowView, clampJiangnanWindowLook } = await import('../assets/js/space/jiangnan-window-view.mjs');
  const aspect = 375 / 812;
  const start = jiangnanWindowView(aspect);
  const eye = clampJiangnanWindowLook({ ...start, yaw: start.yaw - 130 * 0.0026 }, aspect);
  const camera = new THREE.PerspectiveCamera(eye.fov, aspect, 0.04, 160);
  camera.position.set(eye.x, eye.y, eye.z);
  camera.rotation.set(eye.pitch, eye.yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  for (let month = 1; month <= 12; month++) {
    const direction = sample(month, 17.2).sunDirection;
    const p = new THREE.Vector3(...direction).multiplyScalar(120).add(new THREE.Vector3(0, 1.3, 0)).project(camera);
    assert.ok(Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.94 && p.z < 1, 'month ' + month + ' ' + p.toArray());
  }
});
