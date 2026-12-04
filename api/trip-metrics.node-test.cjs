const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { parseTripMetric, registerTripMetrics } = require('./trip-metrics.cjs');
const origin = 'https://pai-naidee-ui-spark.vercel.app';

test('trip metric accepts only event and source from bounded allowlists', () => {
  assert.deepEqual(parseTripMetric('place:facebook'), { event: 'place', source: 'facebook' });
  for (const payload of ['view:google.com', 'place:line:identifier', { event: 'view' }, 'share:direct', 'view:' + 'x'.repeat(32)]) {
    assert.equal(parseTripMetric(payload), null);
  }
});

test('writes only allowed origin and anonymous data; report requires admin', async t => {
  const app = express();
  const sqlParams = [];
  registerTripMetrics(app, {
    getSql: () => async (_sql, ...values) => { sqlParams.push(values); return []; },
    requireAdmin: (req, res, next) => req.get('authorization') === 'test-session' ? next() : res.status(401).end(),
    enabled: true,
    parseText: express.text({ type: 'text/plain', limit: '64b' }),
    rateLimit: (_req, _res, next) => next(),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const path = '/api/trip-metrics/kanchanaburi';
  const post = (headers, body = 'view:direct') => fetch(base + path, { method: 'POST', headers, body });
  assert.equal((await post({ origin: 'https://other.example' })).status, 403);
  assert.equal((await post({ origin, 'sec-gpc': '1' })).status, 204);
  assert.equal((await post({ origin }, 'view:direct:identifier')).status, 400);
  assert.deepEqual(sqlParams, []);
  assert.equal((await post({ origin }, 'directions:line')).status, 204);
  assert.deepEqual(sqlParams, [['directions', 'line']]);
  const report = base + '/api/admin/trip-metrics/kanchanaburi';
  assert.equal((await fetch(report)).status, 401);
  assert.deepEqual(await (await fetch(report, { headers: { authorization: 'test-session' } })).json(), {
    enabled: true, days: 30, counts: [],
  });
});
