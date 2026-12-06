import { describe, expect, it, vi } from 'vitest';
import { estimateFuelCost, fetchFuelReference, FUEL_SOURCE, parseFuelReference } from '@/shared/utils/fuelReference';

const now = Date.parse('2026-12-06T08:00:00Z');
const data = (date = '2026-12-03', time = '05:00') => ({
  status: 'success',
  last_updated: '4 December 2026',
  data: { ptt: { oil_ptt_date: date, oil_ptt_time: time, oil_ptt_gh95: '38.19', oil_ptt_gh91: '-', oil_ptt_ds: '39.34', oil_ptt_e20: '0', oil_ptt_gl95: 'Infinity' } },
});

describe('EPPO reference prices', () => {
  it('uses brand effective date rather than the page update time and skips missing prices', () => {
    expect(parseFuelReference(data(), now)).toEqual({
      effectiveDate: '2026-12-03', effectiveTime: '05:00', prices: { gasohol95: 38.19, dieselB7: 39.34 },
    });
  });
  it.each(['2026-11-28', '2026-12-07', '2026-11-31'])('rejects stale, future and invalid dates: %s', date => {
    expect(() => parseFuelReference(data(date), now)).toThrow();
  });
  it('rejects a not-yet-effective price even on the same Thai date', () => {
    expect(() => parseFuelReference(data('2026-12-06', '18:00'), now)).toThrow();
  });
  it('fails closed on a failed request without supplying prices', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 503 }));
    try {
      await expect(fetchFuelReference(new AbortController().signal)).rejects.toThrow();
      expect(spy).toHaveBeenCalledWith(FUEL_SOURCE, expect.objectContaining({ credentials: 'omit', referrerPolicy: 'no-referrer' }));
    } finally {
      spy.mockRestore();
    }
  });
  it('computes from distance and rejects missing or invalid operands', () => {
    expect(estimateFuelCost(880, 14, 38.19)).toBeCloseTo(2400.51, 2);
    expect(estimateFuelCost(880, 0, 38.19)).toBeNull();
    expect(estimateFuelCost(0, 35, 38.19)).toBeNull();
    expect(estimateFuelCost(880, 14, Infinity)).toBeNull();
  });
});
