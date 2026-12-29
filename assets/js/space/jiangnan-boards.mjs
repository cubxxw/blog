import {createTimberSampler} from './jiangnan-timber-sampling.mjs';

export const BOARD_WIDTH = 1024, BOARD_HEIGHT = 512;
// The worker sends a prefix in this order. The most expensive, worn board
// goes first. The room fills in anything still missing when it opens.
export const JIANGNAN_BOARDS = [
  {base: '#514737', seed: 8.4, worn: true},
  {base: '#775438', seed: 6.3, worn: false},
  {base: '#4c3d2e', seed: 9.4, worn: false},
  {base: '#c4aa80', seed: 13.2, worn: false},
  {base: '#302a20', seed: 4.7, worn: false},
];

// Match the vendored Three Color(hex).convertLinearToSRGB() round trip.
// Using the hex bytes directly would change pixels near rounding boundaries.
function pigment(byte) {
  const srgb = byte / 255;
  const linear = srgb < .04045 ? .0773993808 * srgb : Math.pow(.9478672986 * srgb + .0521327014, 2.4);
  return (linear < .0031308 ? 12.92 * linear : 1.055 * Math.pow(linear, .41666) - .055) * 255;
}

export function sampleBoard({base, seed, worn}) {
  const sample = createTimberSampler(BOARD_WIDTH, BOARD_HEIGHT, seed, worn);
  const channel = value => Math.round(Math.max(0, Math.min(255, value)));
  const hex = parseInt(base.slice(1), 16);
  const red = pigment(hex >> 16), green = pigment((hex >> 8) & 255), blue = pigment(hex & 255);
  const bytes = new Uint8Array(BOARD_WIDTH * BOARD_HEIGHT * 4);
  for (let y = 0; y < BOARD_HEIGHT; y++) for (let x = 0; x < BOARD_WIDTH; x++) {
    const {tone, oil} = sample(x, y), p = (y * BOARD_WIDTH + x) * 4;
    bytes[p] = channel(red + tone);
    bytes[p + 1] = channel(green + tone * .83);
    bytes[p + 2] = channel(blue + tone * .62);
    bytes[p + 3] = channel(oil * 255);
  }
  return bytes;
}

export function sampleBoards(prefix = []) {
  return JIANGNAN_BOARDS.map((board, index) => prefix[index] ?? sampleBoard(board));
}
