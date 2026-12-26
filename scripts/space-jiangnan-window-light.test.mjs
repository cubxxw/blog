import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import { createJiangnanRoomLights } from '../assets/js/space/jiangnan-lighting.mjs';
import { jiangnanTimeAt } from '../assets/js/space/jiangnan-time.mjs';

const at = hour => jiangnanTimeAt(hour * 3600);

test('the window key follows the clock and reuses its depth map between sun movements', () => {
  const scene = new THREE.Scene(), resources = new Set();
  const lights = createJiangnanRoomLights({ THREE, scene, resources });
  const key = lights.moon;
  assert.equal(key.castShadow, true);
  assert.equal(key.shadow.autoUpdate, false);
  assert.equal(lights.update(at(21)), true);
  assert.equal(lights.update(at(23)), false);
  const night = key.intensity;
  assert.equal(lights.update(at(17.3)), true);
  assert.ok(key.intensity > night);
  assert.ok(key.position.clone().sub(key.target.position).normalize()
    .distanceTo(new THREE.Vector3(...at(17.3).sunDirection)) < 1e-5);
  key.shadow.needsUpdate = false;
  assert.equal(lights.update(at(17.3 + .1 / 3600)), false);
  assert.equal(key.shadow.needsUpdate, false);
  assert.equal(lights.update(at(7)), true);
  assert.equal(key.shadow.needsUpdate, true);
  assert.ok(key.position.x < key.target.position.x);
  const map = new THREE.WebGLRenderTarget(16, 16);
  let released = 0;
  map.addEventListener('dispose', () => released++);
  key.shadow.map = map;
  for (const resource of resources) resource.dispose();
  assert.equal(released, 1);
});

test('software rendering uses the diffuse approximation without a second shadow map', () => {
  const scene = new THREE.Scene(), resources = new Set();
  const lights = createJiangnanRoomLights({ THREE, scene, resources, software: true });
  for (const hour of [0, 6, 12, 17, 19, 23]) {
    assert.equal(lights.update(at(hour)), false);
    assert.equal(lights.moon.castShadow, false);
    assert.ok(lights.moon.intensity > 0);
  }
});
