const test = require('node:test');
const assert = require('node:assert/strict');
const { createTripFareHandler } = require('./trip-fare.cjs');

const now = Date.parse('2026-12-14T17:30:00Z'); // Already Dec 15 in Thailand.
const input = { routeId: 'surat-town-seatran', date: '2026-12-16', travelers: 2 };
const seller = 'https://12go.asia/en/bus/phantip-travel-surat-thani/seatran-donsak-pier';
const offer = {
  from: 'suratTown', to: 'donsakSeatran', mode: 'bus', date: input.date, travelers: input.travelers,
  totalSatang: 60000, currency: 'THB', includesAllMandatoryFees: true,
  checkedAt: '2026-12-14T17:29:00Z', expiresAt: '2026-12-14T18:30:00Z',
};

async function invoke(body = input, approved) {
  const output = { http: 200 };
  const res = {
    set(name, value) { output[name] = value; },
    status(http) { output.http = http; return this; },
    json(value) { output.body = value; },
  };
  await createTripFareHandler({ approved, now: () => now })({ body }, res);
  return output;
}

test('without supplier permission, date search returns the direct seller only and no amount', async () => {
  const result = await invoke();
  assert.equal(result['Cache-Control'], 'no-store, max-age=0');
  assert.deepEqual(result.body, {
    status: 'unavailable', reason: 'not_connected', seller: '12Go', booking: { url: seller, affiliate: false },
  });
});

test('rejects unknown routes, rollover dates, past Thai dates, excessive party size and non-integers', async () => {
  for (const patch of [{ routeId: 'urt-seatran' }, { date: '2027-02-30' }, { date: '2026-12-14' },
    { date: '2027-12-16' }, { travelers: 9 }, { travelers: 1.5 }, { travelers: '2' }]) {
    assert.equal((await invoke({ ...input, ...patch })).http, 400);
  }
});

test('normalizes exact dated party total and limits its display lifetime; no personal data forwarded', async () => {
  const result = await invoke({ ...input, passengerName: 'not used', budget: 5000, url: 'not used' }, {
    quote(search) {
      assert.deepEqual(search, {
        from: 'suratTown', to: 'donsakSeatran', mode: 'bus', date: input.date, travelers: input.travelers,
      });
      return offer;
    },
  });
  assert.equal(result.body.status, 'quoted');
  assert.equal(result.body.totalSatang, 60000);
  assert.equal(result.body.currency, 'THB');
  assert.equal(result.body.expiresAt, '2026-12-14T17:39:00.000Z');
  assert.deepEqual(result.body.booking, { url: seller, affiliate: false });
});

test('unverified pier, date, mode, party, fee coverage, currency, expiry or upstream failure never yield a quote', async () => {
  for (const patch of [{ to: 'rajaPier' }, { from: 'urt' }, { mode: 'van' }, { date: '2026-12-17' },
    { travelers: 1 }, { includesAllMandatoryFees: false }, { currency: 'USD' }, { totalSatang: 0 },
    { checkedAt: '2026-12-14T17:31:00Z' }, { checkedAt: '2026-12-14T17:20:00Z' },
    { expiresAt: '2026-12-14T17:30:00Z' }]) {
    assert.equal((await invoke(input, { quote: () => ({ ...offer, ...patch }) })).body.reason, 'not_verified');
  }
  assert.equal((await invoke(input, { quote() { throw new Error('seller offline'); } })).body.reason, 'not_verified');
});

test('affiliate link can be explicitly approved separately; other paths and lookalike origins fall back', async () => {
  const tracked = seller + '?fixture-only=route-pilot';
  assert.deepEqual((await invoke(input, { affiliateUrl: tracked })).body.booking, { url: tracked, affiliate: true });
  for (const affiliateUrl of [seller, seller.replace('/seatran-', '/raja-') + '?fixture-only=1',
    tracked.replace('12go.asia', '12go.asia.example.org'), tracked + '#ignore']) {
    assert.deepEqual((await invoke(input, { affiliateUrl })).body.booking, { url: seller, affiliate: false });
  }
});

test('Vercel preview fare requests accept only the current same-origin host and POST path', () => {
  const { vercelCorsOptions } = require('./security.cjs');
  const env = { VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'branch.vercel.app', VERCEL_URL: 'build.vercel.app' };
  const req = { path: '/api/travel/fare-check', method: 'POST', headers: { host: env.VERCEL_BRANCH_URL, origin: 'https://branch.vercel.app' } };
  for (const host of [env.VERCEL_BRANCH_URL, env.VERCEL_URL]) {
    const opts = vercelCorsOptions({ ...req, headers: { host, origin: 'https://' + host } }, env);
    assert.equal(opts.origin, 'https://' + host);
    assert.deepEqual(opts.methods, ['POST']);
  }
  for (const [change, config] of [
    [{ path: '/api/admin' }, env], [{ method: 'DELETE' }, env],
    [{ headers: { ...req.headers, host: env.VERCEL_URL } }, env],
    [{ headers: { host: 'other.vercel.app', origin: 'https://other.vercel.app' } }, env],
    [{}, { ...env, VERCEL_ENV: 'production' }], [{}, {}],
  ]) {
    const input = { ...req, ...change };
    vercelCorsOptions(input, config).origin(input.headers.origin, error => assert.ok(error));
  }
  assert.equal(vercelCorsOptions(req, env).credentials, false);
});
