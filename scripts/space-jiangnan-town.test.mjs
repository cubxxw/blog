import { jiangnanWindowView } from '../assets/js/space/jiangnan-window-view.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import { buildTown } from '../assets/js/space/jiangnan-town.mjs';
import {
  crossing,
  study,
  festival,
  paving,
  streetVisit,
  streetHeight,
} from '../assets/js/space/jiangnan-street.mjs';
import { gesture } from '../assets/js/space/new-year/quay.mjs';
import { launchSite } from '../assets/js/space/new-year/sparks.mjs';
import { fitStage, score, placeCue } from '../assets/js/space/new-year/score.mjs';
import { decorateRiver } from '../assets/js/space/new-year/exterior.mjs';

test('both bridges rise to the crest and both directions keep the family together across the loop', () => {
  for (const { arch } of [study, festival]) {
    for (const [x, y] of arch) assert.equal(paving(arch, x), y);
    const start = arch[0][0],
      end = arch.at(-1)[0];
    assert.ok(paving(arch, (start + end) * 0.5) < paving(arch, start) - 30);
    assert.ok(paving(arch, (start + end) * 0.5) < paving(arch, end) - 30);
    for (const dir of [-1, 1]) {
      const party = (t) => crossing(t, start, end, [0.25, dir * 11, 1, 'child', 25]);
      assert.equal(party(1).x - party(0).x, dir * 11);
      let previous = party(0);
      for (let i = 1; i <= 600; i++) {
        const now = party(i / 10);
        assert.ok(Math.abs((now.other - now.x) * dir - 13) < 0.001);
        if (Math.abs(now.x - previous.x) > 2) {
          for (const x of [now.x, now.other, previous.x, previous.other]) assert.ok(x < start || x > end);
        }
        previous = now;
      }
    }
  }
});

test('the 2D winter show launches from both banks within the cropped scene on phones and wide screens', () => {
  for (const [width, height] of [
    [320, 690],
    [390, 844],
    [820, 980],
    [1280, 720],
    [2560, 1080],
  ]) {
    const stage = fitStage(width, height),
      { w, span, narrow } = stage;
    for (const approach of [0, 1]) {
      const h = Math.max(912, span / 1.776) * (1 + 0.022 * approach),
        full = (h * 16) / 9;
      const view = { h, width: full, y: 910 - h, x: (w - full) / 2 + narrow * (full * 0.11 - span * 0.16) };
      const banks = new Set(),
        starts = new Set();
      score.forEach((cue, i) => {
        const [, target, y] = placeCue(cue, stage);
        const [x, base] = launchSite(stage, view, target, 731 + i * 977);
        assert.ok(x > 0 && x < w && base > y && base < view.y + h * 0.815);
        const u = (x - view.x) / full;
        assert.ok(u < 0.33 || u > 0.48);
        banks.add(u < 0.33 ? 'left' : 'right');
        starts.add(x);
      });
      assert.equal(banks.size, 2);
      if (width >= 1280) assert.ok(starts.size >= 5);
    }
  }
});

test('the child lifts the sparkler for the heart and finale without stretching the arm or wand', () => {
  for (const t of [3.9, 8.52, 12.2, 16.29]) assert.ok(gesture(t).lift > 0.98);
  for (let i = 0; i < 24 * 30; i++) {
    const { hand, elbow, tip, bounce } = gesture(i / 30);
    assert.ok(Math.abs(Math.hypot(elbow[0] - 11, elbow[1] + 60 - bounce) - 15) < 1e-6);
    assert.ok(Math.abs(Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]) - 17) < 1e-6);
    assert.ok(Math.abs(Math.hypot(hand[0] - tip[0], hand[1] - tip[1]) - 39) < 1e-6);
    assert.ok(tip[0] > hand[0] && tip[1] < hand[1]);
  }
});

test('the panorama owns a single bounded texture and a frozen time skips uploads until the weather changes', () => {
  const textures = new Set();
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    { createRadialGradient: () => gradient },
    { get: (obj, key) => obj[key] ?? (() => {}) }
  );
  const canvas = { getContext: () => ctx };
  const { texture, update } = buildTown(THREE, textures, true, canvas);
  assert.equal(textures.size, 1);
  assert.equal(texture.image.width, 960);
  assert.equal(texture.image.height, 208);
  const day = { hour: 21, daylight: 0, rain: 0, winter: 1 };
  update(1, day, true);
  const version = texture.version;
  update(1, day, true);
  update(1.025, day, true);
  assert.equal(texture.version, version);
  update(1, { ...day, rain: 1 }, true);
  assert.equal(texture.version, version + 1);
  update(1, { ...day, rain: 1 }, false);
  assert.equal(texture.version, version + 2);
  texture.dispose();
  assert.equal(buildTown(THREE, textures, false, { getContext: () => null }), null);
});

test('the seven outdoor comets rise from distinct courtyards and never launch outside a festival evening', () => {
  const group = new THREE.Group(),
    resources = new Set();
  const update = decorateRiver(THREE, group, resources);
  const sky = group.getObjectByName('New Year over the far bank');
  const { position, cue } = sky.geometry.attributes,
    sites = new Set();
  for (let i = 0; i < cue.count; i++) {
    if (cue.getW(i) !== 20 || position.getZ(i) !== 0) continue;
    sites.add(position.getX(i));
    assert.ok(position.getY(i) < cue.getY(i));
  }
  assert.equal(sites.size, 7);
  for (const [daylight, celebrate, active] of [
    [1, true, false],
    [0, false, false],
    [0, true, true],
  ]) {
    update(1, { daylight, celebrate });
    assert.equal(sky.visible, active);
  }
  for (const r of resources) r.dispose();
});

test('the crest sits in the middle half of a portrait window without changing the desktop composition', () => {
  for (const aspect of [0.42, 390 / 844, 0.55, 0.75]) {
    const eye = jiangnanWindowView(aspect);
    const theta = (521 / 1280 - 0.5) * 1.95 + 0.03;
    const yaw = Math.atan2(120 * Math.sin(theta) - eye.x, 120 * Math.cos(theta) + eye.z);
    const x = 0.5 + (0.5 * Math.tan(yaw + eye.yaw)) / (Math.tan((eye.fov * Math.PI) / 360) * aspect);
    assert.ok(x > 0.25 && x < 0.75, x);
  }
  assert.equal(jiangnanWindowView(1.6).yaw, -0.055);
});

test('the banks and arch share one route with no mid-street spawn, overlap or gap in footing', () => {
  for (const plate of [study, festival]) {
    const left = plate.banks[0][0],
      right = plate.banks[1][1];
    for (const [x, y] of plate.arch) assert.equal(streetHeight(plate, x), y);
    let prev = streetVisit(0, plate),
      gap = 0,
      singles = 0,
      pairs = 0;
    for (let i = 1; i <= 600 * 24; i++) {
      const now = streetVisit(i / 24, plate);
      if (now && !prev) {
        assert.ok(gap >= 12 * 24);
        assert.ok(now.x < left - 25 || now.x > right + 25);
        if (now.companion === null) singles++;
        else pairs++;
        gap = 0;
      }
      if (now && prev) {
        assert.equal(prev.companion, now.companion);
        for (const key of ['x', 'other']) {
          assert.ok(Math.abs(now[key] - prev[key]) < 0.72);
          assert.ok(Math.abs(streetHeight(plate, now[key]) - streetHeight(plate, prev[key])) < 0.5);
        }
      }
      if (!now) {
        if (prev) assert.ok(prev.x < left - 25 || prev.x > right + 25);
        gap++;
      }
      prev = now;
    }
    assert.ok(singles >= 3 && pairs >= 2);
  }
});
