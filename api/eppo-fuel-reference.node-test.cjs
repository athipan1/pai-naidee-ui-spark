const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createFuelReferenceHandler } = require('./eppo-fuel-reference.cjs');
const recorder = () => ({
  code: 200, headers: {}, set(key, value) { this.headers[key] = value; return this; },
  status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; },
});
test('fetches only EPPO and exposes only needed reference fields', async () => {
  const res = recorder();
  await createFuelReferenceHandler(async (url, options) => {
    assert.equal(url, 'https://www.eppo.go.th/wp-json/oil-api/v1/oil-prices');
    assert.equal(options.redirect, 'error');
    return Response.json({ status: 'success', data: { ptt: { oil_ptt_date: '2026-12-03', oil_ptt_gh95: '38.19', extra: 'hidden' } } });
  })({}, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.data.ptt.oil_ptt_gh95, '38.19');
  assert.equal(res.body.data.ptt.extra, undefined);
  assert.match(res.headers['Cache-Control'], /s-maxage/);
});
test('upstream errors, oversized responses and missing dates are not cached', async () => {
  for (const response of [new Response('error', { status: 502 }), new Response('x'.repeat(33 * 1024)), Response.json({status:'success',data:{ptt:{}}})]) {
    const res = recorder();
    await createFuelReferenceHandler(async () => response)({}, res);
    assert.equal(res.code, 503);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
});
