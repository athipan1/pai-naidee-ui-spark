const SOURCE = 'https://www.eppo.go.th/wp-json/oil-api/v1/oil-prices';
const MAX_BYTES = 32 * 1024;
const FIELDS = ['date', 'time', 'gh95', 'gh91', 'e20', 'ds', 'gl95'];

function createFuelReferenceHandler(fetchImpl = fetch) {
  return async (_req, res) => {
    try {
      const upstream = await fetchImpl(SOURCE, {
        redirect: 'error',
        signal: AbortSignal.timeout(6500),
        headers: { Accept: 'application/json' },
      });
      if (!upstream.ok || !upstream.body) throw new Error('EPPO response unavailable');
      const chunks = [];
      let size = 0;
      for await (const chunk of upstream.body) {
        size += chunk.byteLength;
        if (size > MAX_BYTES) throw new Error('EPPO response too large');
        chunks.push(Buffer.from(chunk));
      }
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const ptt = payload?.data?.ptt;
      if (payload?.status !== 'success' || !ptt || !/^\d{4}-\d{2}-\d{2}$/.test(ptt.oil_ptt_date)) {
        throw new Error('Unexpected EPPO format');
      }
      const fields = Object.fromEntries(FIELDS.map(field => {
        const key = 'oil_ptt_' + field;
        const value = ptt[key];
        return [key, typeof value === 'string' && value.length <= 20 ? value : null];
      }));
      return res.set('Cache-Control', 'public, max-age=300, s-maxage=900')
        .json({ status: 'success', data: { ptt: fields } });
    } catch {
      return res.set('Cache-Control', 'no-store').status(503).json({ error: 'Fuel reference temporarily unavailable.' });
    }
  };
}
module.exports = { createFuelReferenceHandler };
