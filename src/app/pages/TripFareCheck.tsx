import { useEffect, useId, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { thaiToday } from '@/shared/transport/fareDates';

type Search = { date: string; travelers: number };
type Booking = { url: string; affiliate: boolean };
type Result = { booking?: Booking; quote?: { totalSatang: number; checkedAt: number; expiresAt: number } };
const routeId = 'surat-town-seatran';
const endpoint = '/api/travel/fare-check';

function readResult(raw: unknown, search: Search, directUrl: string): Result {
  if (!raw || typeof raw !== 'object') return {};
  const value = raw as Record<string, unknown>;
  if (value.seller !== '12Go' || (value.status !== 'quoted' && value.status !== 'unavailable')) return {};
  const data = value.booking as Partial<Booking> | undefined;
  let booking: Booking | undefined;
  if (typeof data?.url === 'string' && typeof data.affiliate === 'boolean') {
    try {
      const url = new URL(data.url);
      const direct = new URL(directUrl);
      if (url.origin === direct.origin && url.pathname === direct.pathname &&
          !url.username && !url.password && !url.hash &&
          (data.affiliate ? !!url.search : url.href === direct.href)) booking = { url: url.href, affiliate: data.affiliate };
    } catch { /* Preserve only the direct seller URL */ }
  }
  const checkedAt = typeof value.checkedAt === 'string' ? Date.parse(value.checkedAt) : NaN;
  const expiresAt = typeof value.expiresAt === 'string' ? Date.parse(value.expiresAt) : NaN;
  const totalSatang = value.totalSatang;
  if (value.status !== 'quoted' || value.routeId !== routeId || value.date !== search.date ||
      value.travelers !== search.travelers || value.currency !== 'THB' ||
      typeof totalSatang !== 'number' || !Number.isSafeInteger(totalSatang) || totalSatang <= 0 ||
      !(checkedAt <= Date.now() && expiresAt > Date.now() && expiresAt <= checkedAt + 600_000)) return { booking };
  return { booking, quote: { totalSatang, checkedAt, expiresAt } };
}

export default function TripFareCheck({ th, directUrl, tripTravelers }: { th: boolean; directUrl: string; tripTravelers?: number }) {
  const id = useId();
  const today = thaiToday();
  const [date, setDate] = useState('');
  const [travelers, setTravelers] = useState(tripTravelers && tripTravelers >= 1 && tripTravelers <= 8 ? tripTravelers : 1);
  const [search, setSearch] = useState<Search>();
  const [expired, setExpired] = useState(false);
  const l = (thai: string, en: string) => th ? thai : en;
  const query = useQuery({
    queryKey: ['partner-fare', routeId, search?.date, search?.travelers],
    queryFn: async ({ signal }) => {
      if (!search) return {};
      const response = await fetch(endpoint, {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routeId, ...search }),
      });
      if (!response.ok) throw new Error('Fare unavailable');
      return readResult(await response.json(), search, directUrl);
    },
    enabled: !!search,
    retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, gcTime: 0,
  });
  const quote = query.data?.quote;
  useEffect(() => {
    if (!quote) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, quote.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [quote]);
  const hasQuote = !!quote && !expired && quote.expiresAt > Date.now();
  const booking = query.data?.booking;
  const failed = search && !query.isFetching && !hasQuote;
  const valid = !!date && date >= today && date <= thaiToday(Date.now() + 180 * 86_400_000);
  const price = (satang: number) => new Intl.NumberFormat(th ? 'th-TH' : 'en-TH', { maximumFractionDigits: 2 }).format(satang / 100);
  const time = (value: number) => new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', {
    timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short',
  }).format(value);

  return <div className="space-y-2 rounded-lg border px-2.5 py-2 text-xs">
    <p className="font-semibold">{l('เช็กราคาตามวันเดินทาง', 'Check by travel date')}</p>
    <form className="space-y-2" onSubmit={e => {
      e.preventDefault();
      if (!valid || query.isFetching) return;
      setExpired(false);
      if (search?.date === date && search.travelers === travelers) void query.refetch();
      else setSearch({ date, travelers });
    }}>
      <div className="flex flex-wrap gap-2">
        <label htmlFor={id + '-date'} className="flex min-w-0 flex-1 flex-col gap-1">
          {l('วันเดินทาง', 'Travel date')}
          <input id={id + '-date'} type="date" min={today} max={thaiToday(Date.now() + 180 * 86_400_000)} required
            className="min-h-11 min-w-0 rounded-md border bg-background px-2 text-base"
            value={date} onChange={e => { setSearch(undefined); setDate(e.target.value); }} />
        </label>
        <label htmlFor={id + '-party'} className="flex flex-col gap-1">
          {l('ผู้โดยสาร', 'Travelers')}
          <select id={id + '-party'} value={travelers} className="min-h-11 rounded-md border bg-background px-2 text-base"
            onChange={e => { setSearch(undefined); setTravelers(Number(e.target.value)); }}>
            {Array.from({ length: 8 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
      </div>
      <button type="submit" disabled={!valid || query.isFetching}
        className="min-h-11 rounded-md border px-3 font-semibold text-teal-700 disabled:opacity-50 dark:text-teal-300">
        {l('เช็กราคา', 'Check fare')}
      </button>
    </form>
    <div role="status">
      {query.isFetching && l('กำลังตรวจสอบ…', 'Checking…')}
      {!query.isFetching && hasQuote && <div>
        <p className="font-semibold">{l(`ราคา ณ ตอนตรวจ ฿${price(quote.totalSatang)} รวม ${search?.travelers} คน`, `Checked fare: ฿${price(quote.totalSatang)} for ${search?.travelers} travelers`)}</p>
        <p>{l(`12Go · ตรวจเมื่อ ${time(quote.checkedAt)} (เวลาไทย) · ราคาสุดท้ายอยู่ที่ผู้ขาย`, `12Go · Checked ${time(quote.checkedAt)} (Thailand time) · Seller confirms the final fare`)}</p>
      </div>}
      {failed && <p>{l('ยังยืนยันราคาไม่ได้สำหรับวันและจำนวนคนที่เลือก เปิดเว็บผู้ขายเพื่อเช็กรอบและราคาจริง', 'No verified fare for the selected date and party size. Check availability and price on the seller site.')}</p>}
    </div>
    <a href={booking?.url ?? directUrl} target="_blank"
      rel={booking?.affiliate ? 'noopener noreferrer sponsored' : 'noopener noreferrer'}
      className="inline-flex min-h-11 items-center gap-1 underline">
      {l('ไปเว็บจองของ 12Go', 'Continue to 12Go')} <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
    </a>
    {booking?.affiliate && <p>{l('ไปไหนดีอาจได้รับค่าคอมมิชชันจากลิงก์นี้', 'PaiNaiDee may earn a commission from this link.')}</p>}
    <p className="text-muted-foreground">{l('เลือกวันและจำนวนคนอีกครั้งบนเว็บผู้ขายก่อนจอง ราคานี้ไม่เปลี่ยนงบทริปอัตโนมัติ', 'Select your date and party size again on the seller site. This check does not change your trip budget automatically.')}</p>
  </div>;
}
