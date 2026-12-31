// Offline, explicit refresh only. Never contacts a weather service at site build or in the room.
// node scripts/space-hangzhou-climate.mjs [daily.json hourly.json] > assets/js/space/hangzhou-climate.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const url =
  'https://archive-api.open-meteo.com/v1/archive?latitude=30.23&longitude=120.17&start_date=1991-01-01&end_date=2020-12-31&timezone=Asia%2FShanghai&models=era5';
async function source(key, fields, path) {
  const response = path
    ? JSON.parse(readFileSync(path, 'utf8'))
    : await (await fetch(url + '&' + key + '=' + fields)).json();
  assert.equal(response.timezone, 'Asia/Shanghai');
  assert.equal(response.latitude, 30.25);
  assert.equal(response.longitude, 120.25);
  const rows = response[key],
    count = 10958 * (key === 'daily' ? 1 : 24);
  for (const field of ['time', ...fields.split(',')]) {
    assert.equal(rows[field].length, count);
    assert.ok(
      rows[field].every((n) =>
        ['sunrise', 'sunset', 'time'].includes(field) ? typeof n === 'string' : Number.isFinite(n)
      )
    );
  }
  return rows;
}
const days = await source(
  'daily',
  'temperature_2m_mean,precipitation_sum,snowfall_sum,cloud_cover_mean,sunrise,sunset',
  process.argv[2]
);
const hours = await source('hourly', 'precipitation,snowfall,cloud_cover', process.argv[3]);
const average = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;
const minutes = (s) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
const months = Array.from({ length: 12 }, (_, n) => {
  const indices = days.time.flatMap((date, i) => (+date.slice(5, 7) === n + 1 ? [i] : []));
  const avg = (key) => Math.round(average(indices.map((i) => minutes(days[key][i]))));
  const slots = Array.from({ length: 4 }, (_, slot) => {
    const count = [0, 0, 0, 0];
    for (const i of indices) {
      for (let j = 0; j < 6; j++) {
        const h = i * 24 + slot * 6 + j;
        assert.equal(hours.time[h].slice(0, 10), days.time[i]);
        count[
          hours.snowfall[h] >= 0.1 ? 0 : hours.precipitation[h] >= 0.1 ? 1 : hours.cloud_cover[h] < 40 ? 2 : 3
        ]++;
      }
    }
    return count.slice(0, 3).map((total) => Math.round((total * 10000) / (indices.length * 6)));
  });
  return {
    temp: +average(indices.map((i) => days.temperature_2m_mean[i])).toFixed(1),
    sunrise: avg('sunrise'),
    sunset: avg('sunset'),
    slots,
  };
});
console.log(
  '// Open-Meteo ERA5, Hangzhou grid (1991–2020) · scripts/space-hangzhou-climate.mjs\nexport const HANGZHOU = [\n  ' +
    months.map((m) => JSON.stringify(m)).join(',\n  ') +
    '\n];'
);
