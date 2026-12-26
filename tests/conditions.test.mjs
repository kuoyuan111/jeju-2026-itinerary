import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastTools } from '../travel/conditions.mjs';
const api = forecastTools();
const trip = { zone: 'Asia/Seoul', weather: { lat: 33.51, lng: 126.49 }, days: [{}, {}], start: '2026-07-04' };
test('Only request overlapping local forecast days and skip incomplete values', () => {
  assert.equal(api.request(trip, '2026-06-27'), null);
  assert.equal(api.request(trip, '2026-07-06'), null);
  const range = api.request(trip, '2026-07-02');
  const url = new URL(range.url);
  assert.equal(url.searchParams.get('timezone'), 'Asia/Seoul');
  assert.equal(url.searchParams.get('forecast_days'), '4');
  assert.equal(api.request({ ...trip, weather: undefined }, '2026-07-04'), null);
  const data = {
    time: ['2026-07-03', '2026-07-04', '2026-07-05', '2026-07-06'],
    temperature_2m_min: [10, 11, null, 13],
    temperature_2m_max: [20, 21, 22, 23],
    weather_code: [65, 82, 99, 1],
    precipitation_probability_max: [90, 75, 5, 0],
  };
  assert.deepEqual(api.rows(data, range), [
    { day: '2026-07-04', hi: 21, lo: 11, chance: 75, rain: true, label: '下雨' },
  ]);
  assert.deepEqual(api.rows({ time: ['2026-07-04'] }, range), []);
  const recent = api.request({ ...trip, weather: { ...trip.weather, recent: true } }, '2027-04-06');
  assert.equal(new URL(recent.url).searchParams.get('forecast_days'), '5');
});
