import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CloudSun } from 'lucide-react';
import type { TripContext } from '@/shared/utils/tripContext';

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const PARKS = {
  'khao-sok': { th: 'เขาสก (ที่ทำการอุทยานฝั่งคลองศก)', en: 'Khao Sok (park headquarters)' },
  erawan: { th: 'น้ำตกเอราวัณ', en: 'Erawan Falls' },
};
type Place = keyof typeof PARKS;
type Notice = { source: string; checkedAt: string; areaTh: string; areaEn: string; through: string };
type Conditions = {
  place: Place;
  date: string;
  park: { status: 'open' | 'closed' | 'partial' | 'unverified'; notices: Notice[] };
  forecast: { updatedAt: string; lowC: number; highC: number; rain: 'forecast' | 'none_in_samples' | 'unverified' } | null;
};
const thDate = (now = Date.now()) => new Date(now + 7 * HOUR).toISOString().slice(0, 10);
const warningLink = 'https://www.tmd.go.th/warning-and-events/warning-storm';

export function conditionPlaces(trip: Pick<TripContext, 'destinations' | 'waypoints'>, stops: string[] = []): Place[] {
  const names = [...trip.destinations, ...trip.waypoints.map(p => p.name), ...stops].join(' ').toLocaleLowerCase();
  const exact: Place[] = [];
  if (/เขาสก|khao\s*sok/.test(names)) exact.push('khao-sok');
  if (/เอราวัณ|erawan/.test(names)) exact.push('erawan');
  // Province suggestions are explicitly labeled as pilot sites, not trip-wide conditions.
  if (trip.destinations.some(p => /สุราษฎร์ธานี|surat\s*thani/i.test(p)) && !exact.includes('khao-sok')) exact.push('khao-sok');
  if (trip.destinations.some(p => /กาญจนบุรี|kanchanaburi/i.test(p)) && !exact.includes('erawan')) exact.push('erawan');
  return exact;
}

async function getConditions(place: Place, date: string, signal: AbortSignal): Promise<Conditions> {
  const response = await fetch('/api/travel/conditions?' + new URLSearchParams({ place, date }), { signal });
  if (!response.ok) throw new Error('Conditions unavailable');
  const value = await response.json() as Conditions;
  if (value.place !== place || value.date !== date || !value.park || !Array.isArray(value.park.notices)) {
    throw new Error('Unexpected conditions response');
  }
  return value;
}

export default function TripConditions({ places, th }: { places: Place[]; th: boolean }) {
  const id = useId();
  const [place, setPlace] = useState(places[0]);
  const [date, setDate] = useState(thDate);
  const [check, setCheck] = useState<{ place: Place; date: string }>();
  const livePlace = places.includes(place) ? place : places[0];
  const min = thDate(), max = thDate(Date.now() + 6 * DAY);
  const valid = date >= min && date <= max;
  const query = useQuery({
    queryKey: ['trip-conditions', check?.place, check?.date],
    queryFn: ({ signal }) => {
      if (!check) throw new Error('No date selected');
      return getConditions(check.place, check.date, signal);
    },
    enabled: Boolean(check && check.place === livePlace && check.date === date && valid),
    retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 60_000,
  });
  const l = (a: string, b: string) => th ? a : b;
  const name = (p: Place) => PARKS[p][th ? 'th' : 'en'];
  const time = (ts: string) => new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', {
    timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(ts));
  const data = check?.place === livePlace && check?.date === date && valid ? query.data : undefined;
  const statusLabel: Record<Conditions['park']['status'], string> = {
    open: l('เปิดตามประกาศ', 'Open according to notice'),
    closed: l('ปิดตามประกาศ', 'Closed according to notice'),
    partial: l('บางจุดปิดตามประกาศ', 'Some areas closed according to notice'),
    unverified: l('ยังไม่ยืนยันสถานะ', 'Opening status unverified'),
  };

  return <section aria-labelledby={id} className="space-y-3 rounded-2xl border bg-card p-3 text-sm sm:p-4">
    <h2 id={id} className="flex items-center gap-2 font-semibold">
      <CloudSun className="size-5 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden="true" />
      {l('เช็กก่อนออกเดินทาง', 'Check before you go')}
    </h2>
    <p className="text-xs text-muted-foreground">{l('ข้อมูลจุดนำร่อง ไม่ใช่สภาพรวมของทั้งจังหวัด', 'Pilot locations only, not province-wide conditions.')}</p>
    <form className="flex flex-wrap items-end gap-2" onSubmit={e => {
      e.preventDefault();
      if (!valid || query.isFetching) return;
      if (check?.date === date && check.place === livePlace) void query.refetch();
      else setCheck({ place: livePlace, date });
    }}>
      <label className="min-w-0 grow text-xs">{l('จุดที่จะเช็ก', 'Pilot location')}
        <select value={livePlace} className="mt-1 block min-h-11 w-full rounded-lg border bg-background px-2 text-base"
          onChange={e => { setCheck(undefined); setPlace(e.target.value as Place); }}>
          {places.map(p => <option key={p} value={p}>{name(p)}</option>)}
        </select>
      </label>
      <label className="min-w-0 grow text-xs">{l('วันที่จะไป', 'Visit date')}
        <input type="date" required min={min} max={max} value={date}
          className="mt-1 block min-h-11 w-full rounded-lg border bg-background px-2 text-base"
          onChange={e => { setCheck(undefined); setDate(e.target.value); }} />
      </label>
      <button type="submit" disabled={!valid || query.isFetching} className="min-h-11 rounded-lg border px-3 font-semibold text-teal-700 disabled:opacity-50 dark:text-teal-300">
        {l('เช็กอากาศและสถานะ', 'Check weather and status')}
      </button>
    </form>
    <div aria-live="polite" className="space-y-2 text-xs">
      {query.isFetching && <p>{l('กำลังเช็กข้อมูล…', 'Checking…')}</p>}
      {check && query.isError && !query.isFetching &&
        <p>{l('ยังเช็กไม่ได้ตอนนี้ แผนเที่ยวเดิมไม่เปลี่ยน', 'Cannot check right now. Your itinerary has not changed.')}</p>}
      {data && !query.isFetching && !query.isError && <>
        <div className="rounded-lg border p-2">
          <h3 className="font-semibold">{l('พยากรณ์ช่วง 06:00–18:00 น. (เวลาไทย)', 'Forecast samples, 06:00–18:00 Thailand time')}</h3>
          {data.forecast ? <>
            <p>{l('จากช่วงเวลาที่มีข้อมูล:', 'Available forecast samples:')} {data.forecast.lowC}–{data.forecast.highC} °C · {
              data.forecast.rain === 'forecast' ? l('มีฝนในบางช่วงที่พยากรณ์', 'Rain forecast in some periods') :
              data.forecast.rain === 'none_in_samples' ? l('ไม่พบฝนในช่วงที่มีข้อมูล', 'No rain in available forecast periods') :
              l('ยังไม่มีข้อมูลฝน', 'Rain forecast unavailable')
            }</p>
            <p className="text-muted-foreground">{l('พยากรณ์อัปเดต', 'Forecast updated')} {time(data.forecast.updatedAt)}</p>
          </> : <p>{l('ยังไม่มีพยากรณ์สำหรับช่วงที่เลือก', 'Forecast unavailable for the selected period')}</p>}
          {data.forecast && <p className="text-muted-foreground">
            <a className="underline" href="https://api.met.no/weatherapi/locationforecast/2.0/documentation" target="_blank" rel="noopener noreferrer">MET Norway</a>
            {' · '}<a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
            {' · '}{l('สรุปจากข้อมูลพยากรณ์', 'Summarized from forecast data')}
          </p>}
        </div>
        <div className="rounded-lg border p-2">
          <h3 className="font-semibold">{statusLabel[data.park.status] ?? statusLabel.unverified}</h3>
          {data.park.notices.map((n, i) => <p key={i}>
            {th ? n.areaTh : n.areaEn} · {l('ตรวจเมื่อ', 'Reviewed')} {time(n.checkedAt)} ·{' '}
            <a className="underline" href={n.source} target="_blank" rel="noopener noreferrer">{l('ดูประกาศ', 'View notice')}</a>
          </p>)}
          {data.park.status === 'unverified' && <p>{l('โปรดเช็กกับผู้ดูแลพื้นที่ก่อนออกเดินทาง', 'Check with the park before travelling.')}</p>}
        </div>
      </>}
    </div>
    <a className="inline-flex min-h-9 items-center text-xs underline" href={warningLink} target="_blank" rel="noopener noreferrer">
      {l('ดูประกาศเตือนภัยกรมอุตุฯ', 'Read official TMD weather warnings')}
    </a>
  </section>;
}
