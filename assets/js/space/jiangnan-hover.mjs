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

// A tremor is not a camera pan. Keep the first pixel of an intentional drag,
// independently of how many pointermove events the browser coalesced.
export function beginRoomPointer({pointerId:id, pointerType, clientX, clientY}) {
  const radius = pointerType === 'touch' ? 10 : 5;
  let x = clientX, y = clientY, dragged = false;
  return {
    id, clientX, clientY,
    move(event) {
      if (event.pointerId !== id) return null;
      const dx = event.clientX - x, dy = event.clientY - y;
      if (!dragged && Math.hypot(dx, dy) < radius) return null;
      dragged = true;
      x = event.clientX; y = event.clientY;
      return {dx, dy};
    },
    isTap(event) {
      return event.pointerId === id && !dragged &&
        Math.hypot(event.clientX - clientX, event.clientY - clientY) < radius;
    },
  };
}

// Raycasting the whole room on each pointer event competes with rendering.
// Sample at most once per interval, including the final pointer or camera pose.
export function createRoomPicker(pick, {now = () => performance.now(), schedule = setTimeout, cancel = clearTimeout} = {}) {
  let point = null, timer = null, last = -Infinity;
  function sample() {
    timer = null;
    last = now();
    if (point) pick(point);
  }
  function refresh() {
    if (!point || timer !== null) return;
    const delay = 50 - (now() - last);
    if (delay <= 0) sample();
    else timer = schedule(sample, delay);
  }
  return {
    move({clientX, clientY}, {defer = false} = {}) {
      point = {clientX, clientY};
      if (defer) last = now(); // A tap just performed its own raycast.
      refresh();
    },
    refresh,
    clear() {
      if (timer !== null) cancel(timer);
      point = timer = null;
      last = -Infinity;
    },
  };
}

// Ignore a trackpad's horizontal drift, zoom gesture and low-amplitude tail.
// Small vertical steps still accumulate into a single deliberate scroll.
export function createRoomRetreatWheel() {
  let previous = -Infinity, distance = 0;
  return event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.deltaY <= 0 || Math.abs(event.deltaX) >= event.deltaY) {
      distance = 0;
      return false;
    }
    if (event.timeStamp - previous > 140) distance = 0;
    previous = event.timeStamp;
    distance += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
    if (distance < 16) return false;
    distance = 0;
    return true;
  };
}
