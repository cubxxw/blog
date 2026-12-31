// The only way onto the landing is behind the lane wall on the right.
// Position, speed and the carried object survive weather and dial changes.
export const lane = 390;
const indoors = lane + 64;
const visits = {
  market: [139, 13],
  rest: [107, 26],
  home: [126, 8],
  evening: [135, 15],
  fireflies: [158, 24],
  snow: [135, 28],
};
export function landingVisit() {
  let x = indoors,
    speed = 0,
    dir = -1,
    distance = 0,
    previous;
  let lastScene, lastWet;
  let mode = 'away',
    age = 0,
    scene,
    gear,
    trip = 0;
  function change(next) {
    mode = next;
    age = 0;
  }
  function arrive(routine, cold) {
    scene = routine.scene;
    gear = {
      cold,
      item: routine.wet
        ? 'umbrella'
        : scene === 'market'
          ? 'basket'
          : scene === 'home' || scene === 'evening'
            ? 'lamp'
            : null,
    };
    dir = -1;
    change('in');
  }
  return function sample(t, routine, cold, still = false) {
    const wanted = routine.scene;
    const first = previous === undefined;
    const dt = first ? 0 : Math.max(0, Math.min(t - previous, 0.16));
    previous = t;
    // A still illustration must be meaningful without running the simulation.
    const resample = still && (lastScene !== wanted || lastWet !== routine.wet);
    lastScene = wanted;
    lastWet = routine.wet;
    if (first || resample) {
      if (wanted === 'sleep') {
        x = indoors;
        change('away');
      } else {
        arrive(routine, cold);
        x = visits[scene][0];
        change('pause');
        age = 3;
      }
      speed = 0;
    } else if (!still) {
      age += dt;
      if (mode === 'away') {
        if (wanted !== 'sleep' && (wanted !== scene || age >= 13 + ((trip * 7) % 16))) arrive(routine, cold);
        else return null;
      }
      // Finish a trip in the same coat. A shower or closing time sends
      // the visitor back to shelter, even halfway through a walk.
      if (
        mode !== 'out' &&
        mode !== 'turn' &&
        (wanted !== scene ||
          routine.wet !== (gear.item === 'umbrella') ||
          (mode === 'pause' && age >= visits[scene][1]))
      )
        change('turn');
      if (mode === 'turn' && age >= 0.68) {
        dir = 1;
        change('out');
      }
      const target = mode === 'out' ? indoors : visits[scene][0];
      const dx = target - x;
      const maxSpeed = gear.item === 'umbrella' ? 43 : 53;
      const goal =
        mode === 'turn' ? 0 : Math.sign(dx) * Math.min(maxSpeed, Math.sqrt(2 * 120 * Math.abs(dx)));
      speed += Math.max(-150 * dt, Math.min(150 * dt, goal - speed));
      const step =
        Math.sign(speed) === Math.sign(dx) && Math.abs(speed * dt) >= Math.abs(dx) ? dx : speed * dt;
      x += step;
      distance += Math.abs(step);
      if (mode === 'turn' && age >= 0.44) dir = 1;
      if (Math.abs(x - target) < 0.001) {
        speed = 0;
        if (mode === 'out') {
          trip++;
          change('away');
        } else if (mode === 'in') change('pause');
      }
    }
    if (mode === 'away') return null;
    const profile = mode === 'turn' ? Math.min(1, Math.abs(age - 0.44) / 0.24) : 1;
    return {
      x,
      dir,
      mode,
      scene,
      age,
      profile,
      ...gear,
      stride: Math.min(1, Math.abs(speed) / 53),
      phase: (distance * Math.PI) / 30,
    };
  };
}
