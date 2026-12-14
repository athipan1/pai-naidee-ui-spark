// Approval and supplier credentials belong on the server. No supplier is enabled by default.
const PILOT = Object.freeze({
  id: 'surat-town-seatran',
  from: 'suratTown',
  to: 'donsakSeatran',
  mode: 'bus',
  seller: '12Go',
  directUrl: 'https://12go.asia/en/bus/phantip-travel-surat-thani/seatran-donsak-pier',
});
const DAY = 86400000;
const TTL = 10 * 60_000;

function thaiDate(now) {
  return new Date(now + 7 * 60 * 60_000).toISOString().slice(0, 10);
}

function validateSearch(value, now) {
  if (!value || value.routeId !== PILOT.id || typeof value.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
      !Number.isInteger(value.travelers) || value.travelers < 1 || value.travelers > 8) return null;
  const parsed = new Date(value.date + 'T00:00:00Z');
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value.date ||
      value.date < thaiDate(now) || value.date > thaiDate(now + 180 * DAY)) return null;
  return { date: value.date, travelers: value.travelers };
}

function handoff(approved) {
  const candidate = approved?.affiliateUrl;
  if (typeof candidate === 'string' && candidate.length <= 600) {
    try {
      const url = new URL(candidate);
      const route = new URL(PILOT.directUrl);
      if (url.origin === route.origin && url.pathname === route.pathname && !url.hash &&
          !url.username && !url.password && url.search) return { url: url.href, affiliate: true };
    } catch { /* fail back to an ordinary seller link */ }
  }
  return { url: PILOT.directUrl, affiliate: false };
}

function eligible(quote, input, now) {
  const checked = Date.parse(quote?.checkedAt);
  const expires = Date.parse(quote?.expiresAt);
  return quote?.from === PILOT.from && quote.to === PILOT.to && quote.mode === PILOT.mode &&
    quote.date === input.date && quote.travelers === input.travelers && quote.currency === 'THB' &&
    Number.isSafeInteger(quote.totalSatang) && quote.totalSatang > 0 &&
    quote.includesAllMandatoryFees === true && Number.isFinite(checked) && checked <= now &&
    checked > now - TTL && Number.isFinite(expires) && expires > now;
}

function createTripFareHandler({ approved, now = Date.now } = {}) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store, max-age=0');
    const input = validateSearch(req.body, now());
    if (!input) return res.status(400).json({ status: 'invalid_request' });
    const booking = handoff(approved);
    const fallback = (reason) => res.json({ status: 'unavailable', reason, seller: PILOT.seller, booking });
    if (typeof approved?.quote !== 'function') return fallback('not_connected');

    const signal = AbortSignal.timeout(4500);
    try {
      // The dated search sends only the station pair, mode, date and passenger count.
      const quote = await new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        Promise.resolve(approved.quote({ from: PILOT.from, to: PILOT.to, mode: PILOT.mode, ...input }, signal))
          .then(resolve, reject);
      });
      const time = now();
      if (!eligible(quote, input, time)) return fallback('not_verified');
      const expiresAt = new Date(Math.min(Date.parse(quote.expiresAt), Date.parse(quote.checkedAt) + TTL)).toISOString();
      return res.json({
        status: 'quoted', seller: PILOT.seller, routeId: PILOT.id, ...input,
        totalSatang: quote.totalSatang, currency: 'THB',
        checkedAt: new Date(Date.parse(quote.checkedAt)).toISOString(), expiresAt, booking,
      });
    } catch {
      return fallback('not_verified');
    }
  };
}

function registerTripFareRoute(app, { rateLimit, approved }) {
  app.post('/api/travel/fare-check', rateLimit, createTripFareHandler({ approved }));
}

module.exports = { createTripFareHandler, registerTripFareRoute };
