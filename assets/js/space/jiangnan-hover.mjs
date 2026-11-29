const limit = value => Math.max(-1, Math.min(1, value));
const settle = (value, target, blend) => {
  const next = value + (target - value) * blend;
  return Math.abs(target - next) < .002 ? target : next;
};

export function createJiangnanHover() {
  let x = 0, y = 0, targetX = 0, targetY = 0;
  return {
    aim(nextX, nextY) {
      targetX = limit(nextX);
      targetY = limit(nextY);
    },
    hold() { targetX = x; targetY = y; },
    reset() { x = y = targetX = targetY = 0; },
    advance(seconds) {
      const blend = 1 - Math.exp(-seconds / .10);
      x = settle(x, targetX, blend);
      y = settle(y, targetY, blend);
    },
    view(pose) {
      if (!x && !y) return pose;
      // Translate in camera space for real near/far parallax, then turn the
      // gaze slightly. Walking and stored destinations keep their base pose.
      const side = x * .085;
      return {
        ...pose,
        x: pose.x + Math.cos(pose.yaw) * side,
        z: pose.z - Math.sin(pose.yaw) * side,
        y: pose.y + y * .035,
        yaw: pose.yaw - x * .048,
        pitch: Math.max(-.9, Math.min(.85, pose.pitch + y * .024)),
      };
    },
    get active() { return x !== 0 || y !== 0; },
    get pending() { return x !== targetX || y !== targetY; },
  };
}
