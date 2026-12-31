// Civil minutes decide who is out. Only the short actions use animation time.
// Going backwards on the dial therefore needs no event replay.
import { ease } from './new-year/score.mjs';

// Dragging can leave fractional seconds. Subtracting a wrapped value from
// that sample can turn 09:08:00 into 09:07:59.999999999985.
export const roomMidnight = (day) => Math.floor(day.unwrapped / 86400) * 86400;

export function townRoutine(day) {
  const minute = day.hour * 60;
  const dusk = day.sunDown ?? 1080;
  const dawn = day.sunrise ?? 360;
  // The weather label switches immediately. Its visual intensity fades for
  // 900 ms and would briefly send the snow-day children to the market.
  const wet = day.weather === 'rain';
  const snow = day.season === 'winter' && day.weather === 'snow';
  const summer = day.season === 'summer';
  const home = minute >= Math.min(1030, dusk - 62) && minute < dusk + 86;
  let scene = 'rest';
  if (minute < Math.max(315, dawn - 38) || minute >= 1320) scene = 'sleep';
  else if (snow && minute >= 465 && minute < dusk - 26) scene = 'snow';
  else if (minute >= Math.max(325, dawn - 26) && minute < 595) scene = 'market';
  else if (summer && !wet && day.weather !== 'snow' && minute >= dusk + 12 && minute < 1320)
    scene = 'fireflies';
  else if (home) scene = 'home';
  else if (minute >= dusk + 86) scene = 'evening';
  return { scene, wet, snow, minute, dawn, dusk };
}

// Each reach of the bank has its own supper and bedtime. A few lamps
// beside the bridge remain on for late ferries.
const evenings = [-11, 23, -31, 5, -19, 29, -6, 16, -33, 3, 22, -16, 10, -24, 34, -2];
export function householdLights({ minute, dawn, dusk }, festival = false, out = new Float32Array(16)) {
  for (let i = 0; i < out.length; i++) {
    const start = dusk + evenings[i];
    const off = festival ? 1470 + ((i * 17) % 114) : 1307 + ((i * 41) % 164);
    const now = minute < 180 ? minute + 1440 : minute;
    const evening = ease(start - 2, start + 2, now) * (1 - ease(off - 4, off + 4, now));
    const early = dawn - 53 + ((i * 13) % 63);
    const morning = ease(early - 4, early + 4, minute) * (1 - ease(dawn + 6, dawn + 42, minute));
    out[i] = Math.max(evening, morning);
  }
  return out;
}

export const scenes = {
  market: ['赶早市', 'Morning market'],
  home: ['回家路上', 'Homeward'],
  fireflies: ['追萤火虫', 'Fireflies'],
  snow: ['玩雪', 'Snow day'],
  sleep: ['夜深', 'After hours'],
  rest: ['河边小憩', 'By the river'],
  evening: ['晚灯', 'Lamplight'],
};
