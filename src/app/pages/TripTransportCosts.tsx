import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { estimateFuelCost, fetchFuelReference } from '@/shared/utils/fuelReference';

const isRayong = (value: string) => /^(?:จังหวัด\s*)?ระยอง$|^rayong$/i.test(value.trim());
const RAYONG_TO_KHAO_SOK_CAR_KM = 880;
const DEFAULT_KM_PER_LITRE = { car: 14, motorcycle: 35 } as const;
const choice = 'min-h-11 rounded-xl border px-3 py-2 aria-pressed:bg-teal-700 aria-pressed:text-white';
const input = 'mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-base';
const rayongToEkkamai = 'https://booking.thairoute.com/bus/' + encodeURIComponent('ระยอง2') + '/' + encodeURIComponent('เอกมัย') + '/35113';
const bangkokToKhaoSok = 'https://12go.asia/en/travel/bangkok/khao-sok';

export default function TripTransportCosts({ th, pilotOrigin = '' }: { th: boolean; pilotOrigin?: string }) {
  const id = useId();
  const [mode, setMode] = useState<'transit' | 'self'>();
  const [vehicle, setVehicle] = useState<'car' | 'motorcycle'>();
  const [originOverride, setOrigin] = useState<string>();
  const origin = originOverride ?? pilotOrigin;
  const [distance, setDistance] = useState('');
  const quote = useQuery({
    queryKey: ['eppo', 'retail-fuel', 'ptt'],
    queryFn: ({ signal }) => fetchFuelReference(signal),
    enabled: mode === 'self' && !!vehicle,
    staleTime: 30 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const pilotKm = vehicle === 'car' && isRayong(origin) ? RAYONG_TO_KHAO_SOK_CAR_KM : null;
  const km = pilotKm ?? Number(distance);
  const validDistance = Number.isFinite(km) && km >= 0.1 && km <= 5000;
  // Use the standard reference internally; do not substitute an unrelated fuel price.
  const price = quote.isError ? undefined : quote.data?.prices.gasohol95;
  const total = vehicle && validDistance && price !== undefined
    ? estimateFuelCost(km, DEFAULT_KM_PER_LITRE[vehicle], price)
    : null;
  const n = (value: number) => new Intl.NumberFormat(th ? 'th-TH' : 'en-TH', { maximumFractionDigits: 2 }).format(value);
  const l = (thai: string, en: string) => th ? thai : en;
  const pick = (next: 'car' | 'motorcycle') => {
    if (next === vehicle) return;
    setVehicle(next); setDistance('');
  };

  return <section aria-labelledby={id} className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
    <div><p className="text-xs text-muted-foreground">{l('เส้นทางทดลอง: ไปเขาสก', 'Pilot destination: Khao Sok')}</p>
      <h2 id={id} className="text-base font-semibold">{l('เดินทางไปเขาสกยังไง?', 'How will you travel to Khao Sok?')}</h2></div>
    <div className="flex flex-wrap gap-2" role="group" aria-label={l('วิธีเดินทาง', 'Travel mode')}>
      <button type="button" className={choice} aria-pressed={mode === 'transit'} onClick={() => setMode('transit')}>{l('รถสาธารณะ', 'Public transport')}</button>
      <button type="button" className={choice} aria-pressed={mode === 'self'} onClick={() => setMode('self')}>{l('เดินทางเอง', 'Drive yourself')}</button>
    </div>
    {mode === 'transit' && <div className="space-y-2">
      <label className="block">{l('จุดเริ่มต้น', 'Origin')}
        <input className={input} value={origin} maxLength={80} placeholder={l('เช่น ระยอง', 'e.g. Rayong')} onChange={e => setOrigin(e.target.value)} />
      </label>
      <p>{l('ยังไม่มีราคาตั๋วสดในไปไหนดี กรุณาเช็กราคาและที่นั่งบนเว็บผู้ขาย', 'Live fares are not available here yet. Check prices and seats on the seller’s website.')}</p>
      {isRayong(origin) ? <ol className="list-decimal space-y-2 pl-5">
        <li><a className="underline" href={rayongToEkkamai} target="_blank" rel="noopener noreferrer">{l('ระยอง → เอกมัย: เช็กกับ ThaiRoute', 'Rayong → Ekkamai: check ThaiRoute')}</a></li>
        <li>{l('ข้ามไปจุดขึ้นรถเที่ยวถัดไปตามตั๋ว เวลาต่อรถและค่าเดินทางส่วนนี้ยังไม่ยืนยัน', 'Transfer to the boarding point on your next ticket. Transfer time and cost are not confirmed.')}</li>
        <li><a className="underline" href={bangkokToKhaoSok} target="_blank" rel="noopener noreferrer">{l('กรุงเทพฯ → เขาสก: เช็กกับ 12Go', 'Bangkok → Khao Sok: check 12Go')}</a></li>
      </ol> : origin.trim() && <p>{l('เส้นทางทดลองรองรับต้นทางระยองเท่านั้น', 'This pilot only covers Rayong as the origin.')}</p>}
    </div>}
    {mode === 'self' && <>
      <div className="flex flex-wrap gap-2" role="group" aria-label={l('ยานพาหนะ', 'Vehicle')}>
        <button type="button" className={choice} aria-pressed={vehicle === 'car'} onClick={() => pick('car')}>{l('รถยนต์', 'Car')}</button>
        <button type="button" className={choice} aria-pressed={vehicle === 'motorcycle'} onClick={() => pick('motorcycle')}>{l('รถมอเตอร์ไซค์', 'Motorcycle')}</button>
      </div>
      {vehicle && <div className="space-y-3">
        {pilotKm === null && <label className="block">{l('ระยะทางขาไป (กม.)', 'Outbound distance (km)')}
          <input className={input} type="number" inputMode="decimal" min="0.1" max="5000" step="any"
            value={distance} onChange={e => setDistance(e.target.value)} />
        </label>}
        {pilotKm === null && vehicle === 'motorcycle' && <p className="text-xs text-muted-foreground">
          {l('ใช้ระยะทางของเส้นทางที่มอเตอร์ไซค์วิ่งได้', 'Use the distance for a motorcycle-legal route.')}
        </p>}
        {validDistance && <div className="space-y-1 rounded-xl bg-muted p-3" role="status">
          <p>{l('ระยะทางขาไป', 'Outbound distance')} {pilotKm !== null && l('ประมาณ', 'about')} {n(km)} {l('กม.', 'km')}</p>
          <p className="font-semibold">{total !== null
            ? `${l('ค่าน้ำมันขาไปประมาณ', 'Estimated outbound fuel cost')} ${n(Math.round(total))} ${l('บาท', 'THB')}`
            : quote.isFetching
              ? l('กำลังประเมินค่าน้ำมัน…', 'Estimating fuel cost…')
              : l('ยังประเมินค่าน้ำมันไม่ได้', 'Fuel estimate unavailable')}</p>
          {quote.isError && <button type="button" className={choice} onClick={() => void quote.refetch()}>{l('ลองใหม่', 'Retry')}</button>}
        </div>}
      </div>}
    </>}
  </section>;
}
