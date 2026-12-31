// The work lamp is the only local shadow caster. The window has a separate
// cached depth map, so dimming a lamp never repaints the whole building.
export const JIANGNAN_TABLE_LIGHT = Object.freeze({ diffuse: 1.28, pool: 2.18 });

// One atlas for both sides of the rug hem. UV1 is in room metres so board
// seams, rug bevels and the original woven texture keep their own UVs.
export function groundFurnishings({ THREE, canvasTexture, floor, rug, bed, chair }) {
  const map = canvasTexture(1024, 768, (ctx, w, h) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(w / 6.6, h / 4.9);
    ctx.translate(0, .3);
    function contact(x, z, rx, rz, strength) {
      ctx.save();
      ctx.translate(x, z);
      ctx.scale(rx, rz);
      const falloff = ctx.createRadialGradient(0, 0, .12, 0, 0, 1);
      falloff.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
      falloff.addColorStop(.55, 'rgba(0,0,0,' + strength * .52 + ')');
      falloff.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = falloff;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    contact(.82, -1.95, 1.77, 1.37, .71);
    contact(-2.79, -1.2, .90, 2.10, .89);
    contact(0, -2.64, 6.3, .54, .69);
    contact(1.54, -1.89, .51, .66, .87);
    contact(.16, -2.09, .35, .35, .94);
    contact(bed.x, bed.z, bed.width * .94, bed.depth, .84);
    contact(bed.x, bed.z, bed.width * .66, bed.depth * .65, .96);
    contact(chair.x, chair.z, .62, .58, .52);
    for (const sign of [-1, 1]) {
      contact(chair.x + sign * .253, chair.z - .232, .13, .13, .92);
      contact(chair.x + sign * .26, chair.z + .234, .14, .14, .92);
    }
    for (const z of [-2.20, -1.56]) contact(-.125, z, .14, .14, .97);
    for (const x of [1.33, 1.74]) for (const z of [-2.20, -1.64]) contact(x, z, .12, .12, .97);
  });
  map.colorSpace = THREE.NoColorSpace;
  map.channel = 1;
  for (const surface of [floor, rug]) {
    surface.updateMatrix();
    const positions = surface.geometry.attributes.position;
    const uv = new Float32Array(positions.count * 2), point = new THREE.Vector3();
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(surface.matrix);
      uv[2*i] = .5 + point.x / 6.6;
      uv[2*i+1] = .5 - (point.z + .3) / 4.9;
    }
    surface.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
    surface.material.aoMap = map;
  }
}

export function createJiangnanRoomLights({ THREE, scene, resources, software = false }) {
  const diffuse = new THREE.HemisphereLight('#a8bbc7', '#60412b', .50);
  diffuse.name = 'room-diffuse-fill';
  const moon = new THREE.DirectionalLight('#a4c6dd', .75);
  moon.name = 'cool-window-direction';
  moon.target.position.set(0, 1.25, -.3);
  if (!software) {
    moon.castShadow = true;
    const shadow = moon.shadow;
    shadow.autoUpdate = false;
    shadow.mapSize.set(1536, 1280);
    Object.assign(shadow.camera, { near: 3, far: 13, left: -4.2, right: 4.2, bottom: -3.5, top: 3.5 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -.00018;
    shadow.normalBias = .007;
    resources.add(shadow);
  }
  const windowFill = new THREE.DirectionalLight('#93b6ca', .20);
  windowFill.name = 'window-return-fill'; windowFill.position.set(6, 9, 6);
  const bounce = new THREE.SpotLight('#ffcc8b', 6.5, 9, 1.12, .88, 2);
  bounce.name = 'weak-high-room-fill';
  bounce.position.set(-.5, 2.68, .35); bounce.target.position.set(.45, .65, -1.4);
  scene.add(diffuse, moon, moon.target, windowFill, bounce, bounce.target);
  const dayFill = new THREE.Color('#d3e6f0'), daySun = new THREE.Color('#fff1d1'), lowSun = new THREE.Color('#ffa253');
  const nightDirection = new THREE.Vector3(-.32, .48, -1).normalize();
  const direction = new THREE.Vector3(), previous = new THREE.Vector3();
  return { diffuse, moon, windowFill, bounce, update({ daylight = 0, golden = 0, sunStrength = 0, sunDirection, overcast = 0, snow = 0 }){
    diffuse.intensity = .66 + daylight * (1.25 - overcast * .35) + snow * .20;
    diffuse.color.set('#94baca').lerp(dayFill, daylight);
    moon.color.set('#8bc4e4').lerp(daySun, daylight).lerp(lowSun, golden * .93);
    moon.intensity = software ? .72 + daylight * (1.75 - overcast) : 1.55 - overcast * .45 + sunStrength * (4.7 + 2.2 * golden);
    windowFill.intensity = .42 + daylight * .38;
    bounce.intensity = 4.6 - daylight * 2.45;

    if (sunDirection) direction.fromArray(sunDirection).lerp(nightDirection, 1 - Math.max(daylight, sunStrength)).normalize();
    else direction.copy(nightDirection);
    // Below half a texel of displacement at the desk, keep the light and
    // its projection together. Clock scrubs invalidate the cache immediately.
    if (direction.distanceToSquared(previous) < .000001) return false;
    previous.copy(direction);
    moon.position.copy(moon.target.position).addScaledVector(direction, 8);
    moon.shadow.needsUpdate = !software;
    return !software;
  }};
}

export function createTablePool({ THREE, lamp, resources, shadowSize = 1536 }) {
  const spot = new THREE.SpotLight('#ffd29a', JIANGNAN_TABLE_LIGHT.pool, 3.6, 1.27, 1, 2);
  spot.name = 'table-opal-downlight';
  // Below the open opal rim, just outside the solid central brass stem.
  spot.position.set(.034, .302, .026);
  spot.target.position.set(.41, -.002, .26);
  spot.castShadow = true; spot.shadow.mapSize.setScalar(shadowSize);
  spot.shadow.bias = -.00005; spot.shadow.normalBias = .003;
  spot.shadow.camera.near = .035; spot.shadow.camera.far = 3.6; spot.shadow.radius = 2;
  lamp.add(spot, spot.target);
  resources.add({ dispose() { spot.shadow.dispose(); } });
  return spot;
}
