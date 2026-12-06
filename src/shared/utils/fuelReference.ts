export const FUEL_SOURCE = 'https://www.eppo.go.th/wp-json/oil-api/v1/oil-prices';
export const FUEL_SOURCE_PAGE = 'https://www.eppo.go.th/';
export const FUEL_FIELDS = {
  gasohol95: 'gh95', gasohol91: 'gh91', e20: 'e20', dieselB7: 'ds', gasoline95: 'gl95',
} as const;
export type FuelKind = keyof typeof FUEL_FIELDS;
type Obj = Record<string, unknown>;
export type FuelReference = { effectiveDate: string; effectiveTime?: string; prices: Partial<Record<FuelKind, number>> };
const asRecord = (value: unknown): Obj | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Obj : undefined;

export function parseFuelReference(value: unknown, nowMs = Date.now()): FuelReference {
  const payload = asRecord(value);
  const ptt = asRecord(asRecord(payload?.data)?.ptt);
  const date = ptt?.oil_ptt_date;
  if (payload?.status !== 'success' || !ptt || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Invalid EPPO price data');
  }
  const day = Date.parse(date + 'T00:00:00Z');
  const nowInThailand = new Date(nowMs + 7 * 3600000).toISOString().slice(0, 10);
  const today = Date.parse(nowInThailand + 'T00:00:00Z');
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date || day > today || today - day > 7 * 86400000) {
    throw new Error('EPPO effective date is not current');
  }
  const rawTime = ptt.oil_ptt_time;
  const effectiveTime = typeof rawTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime) ? rawTime : undefined;
  if (effectiveTime && Date.parse(date + 'T' + effectiveTime + ':00+07:00') > nowMs) {
    throw new Error('EPPO effective time is in the future');
  }
  const prices: FuelReference['prices'] = {};
  for (const [kind, field] of Object.entries(FUEL_FIELDS) as [FuelKind, string][]) {
    const raw = ptt['oil_ptt_' + field];
    if (typeof raw !== 'string' && typeof raw !== 'number') continue;
    if (typeof raw === 'string' && !/^\d{1,3}(\.\d{1,2})?$/.test(raw.trim())) continue;
    const price = Number(raw);
    if (Number.isFinite(price) && price > 0 && price <= 200) prices[kind] = price;
  }
  if (!Object.keys(prices).length) throw new Error('No supported fuel prices');
  return { effectiveDate: date, effectiveTime, prices };
}

export async function fetchFuelReference(signal: AbortSignal) {
  const response = await fetch(FUEL_SOURCE, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error('EPPO request failed');
  return parseFuelReference(await response.json());
}

export function estimateFuelCost(distanceKm: number, kmPerLitre: number, pricePerLitre: number) {
  if (![distanceKm, kmPerLitre, pricePerLitre].every(n => Number.isFinite(n) && n > 0)) return null;
  if (distanceKm > 5000 || kmPerLitre > 150 || pricePerLitre > 200) return null;
  return distanceKm / kmPerLitre * pricePerLitre;
}
