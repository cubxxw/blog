import { householdLights, townRoutine } from './jiangnan-routine.mjs';
import { paintStreet, study, streetVisit } from './jiangnan-street.mjs';

// One small strip inside the existing panorama shader. Using its actual UV
// also puts walkers behind the glass, boat and snow in a moving camera.
export function buildTown(THREE, textures, software, canvas = document.createElement('canvas')) {
  const c = canvas.getContext('2d');
  if (!c) return null;
  const scale = software ? 1 : 2;
  canvas.width = 960 * scale;
  canvas.height = 208 * scale;
  c.setTransform(scale, 0, 0, scale, -144 * scale, -168 * scale);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  textures.add(texture);
  const lights = new Float32Array(16);
  let lastFrame = -1,
    lastLight = '';
  let lastTime,
    elapsed = 0,
    admitted = false,
    lastAge = Infinity;
  function update(time, day, celebrate) {
    const routine = townRoutine(day);
    householdLights(routine, celebrate, lights);
    const frame = Math.floor(time * (software ? 12 : 24));
    const light = [
      Math.round(day.daylight * 25),
      routine.scene,
      Math.floor(routine.minute),
      day.rain > 0.5,
      day.winter > 0.46,
      celebrate,
    ].join('/');
    if (lastFrame === frame && lastLight === light) return;
    lastFrame = frame;
    lastLight = light;
    c.clearRect(144, 168, 960, 208);
    elapsed += Math.max(0, Math.min(time - (lastTime ?? time), 0.2));
    lastTime = time;
    const party = streetVisit(elapsed, study);
    if (party && party.age < lastAge) admitted = routine.scene !== 'sleep' || celebrate;
    lastAge = party?.age ?? Infinity;
    paintStreet(c, time, study, { ...day, celebrate, lights, party: admitted ? party : null });
    texture.needsUpdate = true;
  }
  return { texture, lights, update };
}
