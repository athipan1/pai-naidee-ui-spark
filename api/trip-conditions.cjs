const { createRateLimiter } = require('./security.cjs');
const reviewedNotices = require('./trip-condition-notices.json');

const HOUR = 3600000;
const DAY = 24 * HOUR;
const LOCATIONS = Object.freeze({
  'khao-sok': { lat: 8.9149, lon: 98.5301 }, // Park HQ, not Cheow Lan pier.
  erawan: { lat: 14.3688, lon: 99.1447 }, // Erawan waterfall.
});
const SOURCE = 'https://api.met.no/weatherapi/locationforecast/2.0/documentation';
const TMD = 'https://www.tmd.go.th/warning-and-events/warning-storm';
const LICENSE = 'https://creativecommons.org/licenses/by/4.0/';
const UA = 'PaiNaiDee/1.0 github.com/athipan1/pai-naidee-ui-spark';

function thaiDate(ms) {
  return new Date(ms + 7 * HOUR).toISOString().slice(0, 10);
}
function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
}
function safeOfficialUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      (url.hostname === 'dnp.go.th' || url.hostname.endsWith('.dnp.go.th')) ? url.href : null;
  } catch { return null; }
}
function parkConditions(place, date, now, records = reviewedNotices) {
  const current = new Map();
  for (const n of records) {
    const source = safeOfficialUrl(n.sourceUrl);
    const checked = Date.parse(n.reviewedAt);
    const published = Date.parse(n.publishedAt);
    if (n.place !== place || !source || !Number.isFinite(checked) || checked > now || now - checked > 48 * HOUR ||
        !Number.isFinite(published) || published > checked || !calendarDate(n.from) || !calendarDate(n.through) ||
        n.from > date || n.through < date || !['open','closed'].includes(n.status) ||
        !['site','area'].includes(n.scope) || typeof n.areaTh !== 'string' || typeof n.areaEn !== 'string' ||
        !n.areaTh.trim() || !n.areaEn.trim() || n.areaTh.length > 100 || n.areaEn.length > 100) continue;
    const key = n.scope === 'site' ? 'site' : 'area:' + n.areaTh.trim();
    const former = current.get(key);
    // A later announcement wins; at the same time prefer the cautious interpretation.
    if (former && (former.published > published || (former.published === published && former.status === 'closed'))) continue;
    current.set(key, {
      status: n.status, scope: n.scope, areaTh: n.areaTh.trim(), areaEn: n.areaEn.trim(), source,
      checkedAt: new Date(checked).toISOString(), published, from: n.from, through: n.through,
    });
  }
  const site = current.get('site');
  if (site?.status === 'closed') return { status: 'closed', notices: [site] };
  const areas = [...current.values()].filter(n => n.scope === 'area' && n.status === 'closed');
  if (areas.length) return { status: 'partial', notices: areas.slice(0, 8) };
  return site ? { status: 'open', notices: [site] } : { status: 'unverified', notices: [] };
}

function summarize(data, date, now) {
  const updated = Date.parse(data?.properties?.meta?.updated_at);
  if (!Number.isFinite(updated) || updated > now + 5 * 60_000 || now - updated > 18 * HOUR) return null;
  const rows = Array.isArray(data?.properties?.timeseries) ? data.properties.timeseries : [];
  const samples = rows.slice(0, 450).filter(row => {
    const t = Date.parse(row?.time);
    if (!Number.isFinite(t) || t < now || thaiDate(t) !== date) return false;
    const hour = new Date(t + 7 * HOUR).getUTCHours();
    return hour >= 6 && hour < 18;
  });
  const temp = samples.map(row => row.data?.instant?.details?.air_temperature)
    .filter(v => typeof v === 'number' && v >= -50 && v <= 60);
  if (!temp.length) return null;
  const rain = [];
  for (const row of samples) {
    const start = Date.parse(row?.time);
    for (const [key, hours] of [['next_1_hours', 1], ['next_6_hours', 6]]) {
      if (new Date(start + (7 + hours) * HOUR).getUTCHours() > 18 || thaiDate(start + hours * HOUR) !== date) continue;
      const amount = row.data?.[key]?.details?.precipitation_amount;
      if (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) { rain.push(amount); break; }
    }
  }
  return {
    updatedAt: new Date(updated).toISOString(), lowC: Math.round(Math.min(...temp)),
    highC: Math.round(Math.max(...temp)), rain: rain.length ? (rain.some(v => v > 0) ? 'forecast' : 'none_in_samples') : 'unverified',
  };
}

function createWeatherReader(fetchFn = fetch, now = Date.now) {
  const cache = new Map();
  const pending = new Map();
  return async (place) => {
    const entry = cache.get(place);
    if (entry && entry.until > now()) return entry.data;
    if (pending.has(place)) return pending.get(place);
    const job = (async () => {
      try {
        const { lat, lon } = LOCATIONS[place];
        const url = new URL('https://api.met.no/weatherapi/locationforecast/2.0/compact');
        url.search = new URLSearchParams({ lat: String(lat), lon: String(lon) }).toString();
        const headers = { 'User-Agent': UA, Accept: 'application/json' };
        if (entry?.modified) headers['If-Modified-Since'] = entry.modified;
        const response = await fetchFn(url, { headers, signal: AbortSignal.timeout(10_000), redirect: 'error' });
        const expires = Date.parse(response.headers.get('expires'));
        const t = now();
        const until = Math.max(t + 20 * 60_000, Number.isFinite(expires) ? expires : 0);
        if (response.status === 304 && entry?.data) {
          cache.set(place, { ...entry, until });
          return entry.data;
        }
        if (!response.ok) {
          const retry = response.headers.get('retry-after');
          const retryAt = /^\d+$/.test(retry ?? '') ? t + Number(retry) * 1000 : Date.parse(retry);
          cache.set(place, { data: null, until: Math.max(until, Number.isFinite(retryAt) ? retryAt : 0) });
          return null;
        }
        const data = await response.json();
        cache.set(place, { data, until, modified: response.headers.get('last-modified') });
        return data;
      } catch {
        cache.set(place, { data: null, until: now() + 5 * 60_000 });
        return null;
      }
    })();
    pending.set(place, job);
    try { return await job; } finally { pending.delete(place); }
  };
}

function createConditionsHandler({ now = Date.now, readWeather = createWeatherReader(), notices = reviewedNotices } = {}) {
  return async (req, res) => {
    const { place, date } = req.query;
    const time = now();
    if (typeof place !== 'string' || !Object.hasOwn(LOCATIONS, place) || !calendarDate(date) ||
        date < thaiDate(time) || date > thaiDate(time + 6 * DAY)) {
      return res.status(400).json({ code: 'INVALID_PILOT_PLACE_OR_DATE' });
    }
    const park = parkConditions(place, date, time, notices);
    const data = await readWeather(place).catch(() => null);
    const forecast = summarize(data, date, now());
    res.set('Cache-Control', 'no-store');
    return res.json({ place, date, park, forecast, source: SOURCE, license: LICENSE, warningUrl: TMD });
  };
}

function registerTripConditions(app) {
  app.get('/api/travel/conditions', createRateLimiter({ windowMs: 60_000, max: 10, keyPrefix: 'trip-conditions' }), createConditionsHandler());
}

module.exports = { registerTripConditions, createConditionsHandler, createWeatherReader, parkConditions, summarize };
