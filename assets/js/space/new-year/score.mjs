// The firework score is shared by the interactive window and the film renderer.
// Each cue is [burst second, horizontal fraction, height from top, radius, dye, shape].
// Screen geometry uses a 1000-unit high stage, with the bridge always below 600.
export const cycle = 24;
export const stillTime = 4.83;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function ease(start, end, t) {
  const u = clamp((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}
export const random = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

export const score = [
  [3.52, 0.4, 223, 211, 0, 'willow'],
  [4.06, 0.656, 282, 137, 7],
  [4.44, 0.218, 318, 79, 2],
  [7.55, 0.27, 287, 117, 2],
  [7.73, 0.713, 281, 121, 2],
  [8.16, 0.494, 215, 165, 7, 'heart'],
  [11.53, 0.375, 260, 151, 4],
  [11.82, 0.615, 213, 179, 0, 'willow'],
  [12.2, 0.335, 249, 87, 6],
  [14.67, 0.193, 316, 101, 7],
  [14.89, 0.789, 321, 95, 7],
  [15.12, 0.312, 249, 142, 0, 'willow'],
  [15.33, 0.69, 256, 154, 0, 'willow'],
  [15.89, 0.504, 214, 228, 3, 'willow'],
  [16.11, 0.49, 224, 145, 1],
  [16.48, 0.224, 340, 75, 2],
  [16.54, 0.765, 344, 81, 2],
  [19.86, 0.19, 205, 85, 3],
  [20.17, 0.81, 214, 91, 2],
];

export function fitStage(width, height) {
  const w = (1000 * width) / height;
  const span = Math.min(1820, w);
  const narrow = clamp((1160 - w) / 680);
  // In portrait, keep the bridge left of the mug. No separate phone timeline.
  const bearWidth = Math.min(554, span * (0.33 + narrow * 0.5));
  return { w, span, narrow, bearWidth };
}

export function placeCue([at, u, y, r, hue, kind], { w, span, narrow }) {
  const radius = Math.min(r * (1 - (kind === 'heart' ? 0.2 : 0.4) * narrow), span * 0.285);
  const x = w / 2 + (u - 0.5) * span;
  const height = at > 19 ? y + 139 * narrow : y + (u < 0.39 || u > 0.6 ? (y < 250 ? 78 : 22) : -21) * narrow;
  return [at, x, height, radius, hue, kind];
}
