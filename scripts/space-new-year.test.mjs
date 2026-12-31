import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import { festivalVisit } from '../assets/js/space/new-year/festival.mjs';
import { cycle, fitStage, placeCue, score, stillTime } from '../assets/js/space/new-year/score.mjs';
import { decorateRiver } from '../assets/js/space/new-year/exterior.mjs';
import { bindNewYear } from '../assets/js/space/new-year/entry.mjs';
import { JIANGNAN_WINDOW } from '../assets/js/space/jiangnan-layout.mjs';

test('the invitation follows Shanghai midnight, including the 2027 lunar boundary', () => {
  for (const stamp of [
    '2026-12-23T16:00Z',
    '2027-01-07T15:59Z',
    '2027-01-29T16:00Z',
    '2027-02-06T04:00Z',
    '2027-02-20T15:59Z',
    '2027-12-31T07:00Z',
  ]) {
    assert.ok(festivalVisit(new Date(stamp)), stamp);
  }
  for (const stamp of [
    '2026-12-23T15:59Z',
    '2027-01-07T16:00Z',
    '2027-01-29T15:59Z',
    '2027-02-20T16:00Z',
    '2027-03-01T15:59Z',
  ]) {
    assert.equal(festivalVisit(new Date(stamp)), false, stamp);
  }
});

test('the stage keeps the bear and the first still above the sill and clear of the centre on both orientations', () => {
  for (const [width, height] of [
    [320, 690],
    [390, 844],
    [768, 1024],
    [1280, 720],
    [2560, 1080],
  ]) {
    const stage = fitStage(width, height);
    for (const cue of score) {
      const [at, x, y, r] = placeCue(cue, stage);
      assert.ok(at > 0 && at < cycle && x > 0 && x < stage.w && y > 0 && y < 450 && r > 0);
      if (cue[5] === 'heart') assert.ok(x - r > 0 && x + r < stage.w);
    }
    const bearLeft = stage.w / 2 + stage.span * (0.201 - 0.095 * stage.narrow) - stage.bearWidth * 0.54;
    assert.ok(bearLeft > 0 && bearLeft + stage.bearWidth < stage.w);
  }
  assert.equal(score.filter(([at]) => at < stillTime && at > stillTime - 2).length, 3);
});

test('the outdoor particles use the room clock and release every owned resource', () => {
  const group = new THREE.Group(),
    resources = new Set();
  const update = decorateRiver(THREE, group, resources);
  const sky = group.getObjectByName('New Year over the far bank');
  const sill = group.getObjectByName('Bear on the outer sill');
  assert.ok(sill.position.z < JIANGNAN_WINDOW.glassZ);
  assert.equal(sky.material.depthTest, true);
  update(3, { daylight: 0, still: false });
  assert.ok(sky.visible);
  assert.equal(sky.material.uniforms.time.value, 3);
  update(9, { daylight: 0, still: true });
  const paused = sky.material.uniforms.time.value;
  update(12, { daylight: 0, still: true });
  assert.equal(sky.material.uniforms.time.value, paused);
  update(15, { daylight: 1, still: false });
  assert.equal(sky.visible, false);
  group.traverse((o) => {
    for (const asset of [o.geometry, o.material]) if (asset) assert.ok(resources.has(asset));
  });
  for (const resource of resources) resource.dispose();
});

test('immediate dismissal cancels a pending import and a subsequent visit still mounts once', async () => {
  const dom = new JSDOM(
    '<button data-ny-invite></button><dialog id="jiangnan-new-year"><button data-ny-back></button><p data-ny-status></p><div data-ny-stage></div></dialog>'
  );
  const { document, AbortController } = dom.window;
  const el = document.querySelector('dialog'),
    button = document.querySelector('[data-ny-invite]');
  const stage = el.querySelector('[data-ny-stage]'),
    controller = new AbortController();
  el.showModal = () => {
    el.open = true;
  };
  el.close = () => {
    el.open = false;
  };
  el.dataset.module =
    'data:text/javascript,' +
    encodeURIComponent(
      'export function mountShow(stage,urls,{signal,quiet}){stage.textContent+=quiet?"still":"playing";signal.addEventListener("abort",()=>stage.textContent="")}'
    );
  const entry = bindNewYear(document.body, { zh: true, quiet: () => true, signal: controller.signal });
  button.click();
  entry.end();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stage.textContent, '');
  assert.equal(document.activeElement, button);
  button.click();
  button.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stage.textContent, 'still');
  controller.abort();
  assert.equal(stage.textContent, '');
  assert.equal(el.open, false);
  button.click();
  assert.equal(el.open, false);
  dom.window.close();
});
