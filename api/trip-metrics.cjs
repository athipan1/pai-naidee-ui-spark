const EVENTS = new Set(['view', 'directions', 'place']);
const SOURCES = new Set(['internal', 'direct', 'search', 'facebook', 'instagram', 'tiktok', 'line', 'other']);
const ORIGIN = 'https://pai-naidee-ui-spark.vercel.app';

function parseTripMetric(payload) {
  if (typeof payload !== 'string' || payload.length > 32) return null;
  const [event, source, extra] = payload.split(':');
  return EVENTS.has(event) && SOURCES.has(source) && extra === undefined ? { event, source } : null;
}

async function ensureTripMetrics(getSql) {
  await getSql()`
    CREATE TABLE IF NOT EXISTS kanchanaburi_trip_daily (
      day DATE NOT NULL,
      event TEXT NOT NULL CHECK (event IN ('view', 'directions', 'place')),
      source TEXT NOT NULL CHECK (source IN ('internal', 'direct', 'search', 'facebook', 'instagram', 'tiktok', 'line', 'other')),
      total BIGINT NOT NULL DEFAULT 0,
      PRIMARY KEY (day, event, source)
    )
  `;
}
function registerTripMetrics(app, { getSql, requireAdmin, parseText, rateLimit, enabled }) {
  app.post('/api/trip-metrics/kanchanaburi', rateLimit, parseText, async (req, res) => {
    if (req.get('origin') !== ORIGIN) return res.status(403).end();
    if (!enabled || req.get('sec-gpc') === '1' || req.get('dnt') === '1') return res.status(204).end();
    const metric = parseTripMetric(req.body);
    if (!metric) return res.status(400).end();
    try {
      const sql = getSql();
      await sql`
        INSERT INTO kanchanaburi_trip_daily (day, event, source, total)
        VALUES ((NOW() AT TIME ZONE 'Asia/Bangkok')::date, ${metric.event}, ${metric.source}, 1)
        ON CONFLICT (day, event, source) DO UPDATE
        SET total = kanchanaburi_trip_daily.total + 1
      `;
      return res.status(204).end();
    } catch {
      return res.status(503).end();
    }
  });
  app.get('/api/admin/trip-metrics/kanchanaburi', requireAdmin, async (_req, res) => {
    if (!enabled) return res.json({ enabled: false, days: 30, counts: [] });
    try {
      const sql = getSql();
      const counts = await sql`
        SELECT day::text, event, source, total::int FROM kanchanaburi_trip_daily
        WHERE day >= (NOW() AT TIME ZONE 'Asia/Bangkok')::date - 29
        ORDER BY day DESC, source, event
      `;
      return res.json({ enabled: true, days: 30, counts });
    } catch {
      return res.status(503).json({ error: 'Trip metrics unavailable.' });
    }
  });
}

module.exports = { parseTripMetric, ensureTripMetrics, registerTripMetrics };
