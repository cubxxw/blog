import { HANGZHOU } from './hangzhou-climate.mjs';
import { jiangnanSolarState } from './jiangnan-solar.mjs';

const KEY = 'cubxxw-jiangnan-seasons-v1';
const WEATHER = ['auto', 'clear', 'cloud', 'rain', 'snow'];
const validMonth = (n) => Number.isInteger(n) && n >= 1 && n <= 12;
const smooth = (n) => {
  n = Math.min(1, Math.max(0, n));
  return n * n * (3 - 2 * n);
};

// A stable roll per six room hours. Reversing the dial must find the same shower.
// Each slot contains per-10,000 hour frequencies for snow, rain, clear, in that order.
export function weatherAt(month, slot) {
  let seed = Math.imul(slot + 109, 0x9e3779b1) ^ Math.imul(month, 0x85ebca6b);
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
  const roll = (((seed ^ (seed >>> 16)) >>> 0) / 4294967296) * 10000;
  const [snow, rain, clear] = HANGZHOU[month - 1].slots[((slot % 4) + 4) % 4];
  return roll < snow ? 'snow' : roll < snow + rain ? 'rain' : roll < snow + rain + clear ? 'clear' : 'cloud';
}

const skies = {
  clear: [0, 0, 0],
  cloud: [0, 0, 0.76],
  rain: [1, 0, 1],
  snow: [0, 1, 0.94],
};

export function seasonAt(day, month, weatherMode = 'auto', opening = false) {
  const { sunrise, sunset: setting, temp } = HANGZHOU[month - 1];
  const season = ['winter', 'spring', 'summer', 'autumn'][Math.floor((month % 12) / 3)];
  const slot = Math.floor(day.unwrapped / 21600);
  // Preserve the original first evening and the clear morning after it.
  // Subsequent days, and any chosen month, follow the local distribution.
  function resolve(index) {
    if (weatherMode !== 'auto') return weatherMode;
    if (opening) {
      if (index === 3) return 'rain';
      if (index === 1 || index === 5) return 'clear';
    }
    return weatherAt(month, index);
  }
  const mix = smooth((day.unwrapped / 21600 - slot) * 20);
  const before = resolve(slot - 1),
    after = resolve(slot);
  const weather = mix < 0.5 ? before : after;
  const [rain, snow, overcast] = skies[after].map((target, i) => skies[before][i] * (1 - mix) + target * mix);
  // Fit the authored light curve between Hangzhou's monthly mean horizons.
  const minute = day.hour * 60;
  const solarHour =
    minute < sunrise
      ? (6 * minute) / sunrise
      : minute > setting
        ? 18 + (6 * (minute - setting)) / (1440 - setting)
        : 6 + (12 * (minute - sunrise)) / (setting - sunrise);
  const solar = jiangnanSolarState(solarHour);
  const progress = Math.min(1, Math.max(0, (solarHour - 6) / 12));
  // Compress the elevation into the sky above the measured ridge, inside the sash.
  const arc = Math.sin(progress * Math.PI),
    elevation = 0.354 + arc * (0.096 + (setting - sunrise - 600) * 0.000065);
  // The longer summer arc reaches farther west. Keep sunset in the
  // right-hand pane when a portrait visitor turns from the bridge.
  const breadth = 0.46 + 0.08 * smooth((setting - sunrise - 625) / 220);
  const azimuth = -0.24 + progress * breadth;
  solar.sunDirection = [
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    -Math.cos(azimuth) * Math.cos(elevation),
  ];
  solar.sunRadius = 0.016 + 0.005 * solar.golden;
  const sun = 1 - smooth(overcast / 0.76);
  solar.sunStrength *= sun;
  solar.reflectionStrength *= sun;
  solar.golden *= 1 - 0.86 * overcast;
  solar.dawn *= 1 - 0.76 * overcast;
  solar.sunset *= 1 - 0.76 * overcast;
  const stars = (1 - smooth(solar.daylight * 2.8)) * (1 - smooth(overcast / 0.76));
  const blossom = month === 4 ? 1 : month === 3 ? 0.74 : month === 5 ? 0.23 : 0;
  const russet = month === 11 ? 1 : month === 10 ? 0.84 : month === 9 ? 0.31 : 0;
  return {
    ...day,
    ...solar,
    month,
    season,
    blossom,
    russet,
    winter: season === 'winter' ? 1 : 0,
    weather,
    weatherMode,
    sunrise,
    sunDown: setting,
    meanTemp: temp,
    overcast,
    stars,
    snow,
    rain,
  };
}

// Time offsets belong to the original clock. Month/weather are independent
// preferences so a borrowed snow scene never stops the natural clock.
export function withJiangnanSeasons(clock, storage) {
  let month = null,
    weather = 'auto';
  try {
    const value = JSON.parse(storage?.getItem(KEY) || 'null');
    if (validMonth(value?.month)) month = value.month;
    if (WEATHER.includes(value?.weather)) weather = value.weather;
  } catch {}
  function sample(day, chosen, mode) {
    const current = new Date(day.sampledAt + 8 * 3600000).getUTCMonth() + 1;
    const result = seasonAt(day, chosen ?? current, mode, chosen === null);
    result.borrowed = day.borrowed || chosen !== null || mode !== 'auto';
    result.currentMonth = current;
    return result;
  }
  return {
    ...clock,
    at(stamp) {
      return sample(clock.at(stamp), month, weather);
    },
    presentAt(stamp) {
      return sample(clock.presentAt(stamp), null, 'auto');
    },
    changeSeason(change) {
      if (validMonth(change.month)) month = change.month;
      if (WEATHER.includes(change.weather)) weather = change.weather;
      try {
        storage?.setItem(KEY, JSON.stringify({ month, weather }));
      } catch {}
    },
    returnNow() {
      clock.returnNow();
      month = null;
      weather = 'auto';
      try {
        storage?.removeItem(KEY);
      } catch {}
    },
  };
}

// The dial and the saved time respond immediately. Only light and weather
// dissolve when a preset jumps between months or kinds of sky.
const lightKeys = [
  'sunStrength',
  'sunRadius',
  'golden',
  'dawn',
  'sunset',
  'reflectionStrength',
  'daylight',
  'stars',
  'rain',
  'snow',
  'overcast',
  'blossom',
  'russet',
  'winter',
];
export function createSeasonLight() {
  let previous, from, started;
  return (day, time, still) => {
    if (!previous || still) {
      from = null;
      return (previous = day);
    }
    if (day.month !== previous.month || day.weatherMode !== previous.weatherMode) {
      from = previous;
      started = time;
    }
    if (!from || time - started >= 0.9) {
      from = null;
      return (previous = day);
    }
    const weight = smooth((time - started) / 0.9);
    const point = { ...day };
    for (const key of lightKeys) point[key] = from[key] + (day[key] - from[key]) * weight;
    point.sunDirection = from.sunDirection.map((n, i) => n + (day.sunDirection[i] - n) * weight);
    return (previous = point);
  };
}
