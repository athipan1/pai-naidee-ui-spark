import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { estimateFuelCost, fetchFuelReference, FUEL_SOURCE_PAGE, type FuelKind } from '@/shared/utils/fuelReference';

const fuelNames: Record<FuelKind, [string, string]> = {
  gasohol95: ['แก๊สโซฮอล์ 95', 'Gasohol 95'],
  gasohol91: ['แก๊สโซฮอล์ 91', 'Gasohol 91'],
  e20: ['E20', 'E20'],
  dieselB7: ['ดีเซล B7', 'Diesel B7'],
  gasoline95: ['เบนซิน 95', 'Gasoline 95'],
};
const choice = 'min-h-11 rounded-xl border px-3 py-2 aria-pressed:bg-teal-700 aria-pressed:text-white';
const input = 'mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-base';
const rayongToEkkamai = 'https://booking.thairoute.com/bus/' + encodeURIComponent('ระยอง2') + '/' + encodeURIComponent('เอกมัย') + '/35113';
const bangkokToKhaoSok = 'https://12go.asia/en/travel/bangkok/khao-sok';

export default function TripTransportCosts({ th }: { th: boolean }) {
  const id = useId();
  const [mode, setMode] = useState<'transit' | 'self'>();
  const [vehicle, setVehicle] = useState<'car' | 'motorcycle'>();
  const [origin, setOrigin] = useState('');
  const [fuel, setFuel] = useState<FuelKind>('gasohol95');
  const [distance, setDistance] = useState('');
  const [efficiency, setEfficiency] = useState('');
  const [manual, setManual] = useState('');
  const quote = useQuery({
    queryKey: ['eppo', 'retail-fuel', 'ptt'],
    queryFn: ({ signal }) => fetchFuelReference(signal),
    enabled: mode === 'self' && !!vehicle,
    staleTime: 30 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const referencePrice = quote.isError ? undefined : quote.data?.prices[fuel];
  const usingManual = manual.trim() !== '';
  const price = usingManual ? Number(manual) : referencePrice;
  const total = estimateFuelCost(Number(distance), Number(efficiency), price ?? 0);
  const n = (value: number) => new Intl.NumberFormat(th ? 'th-TH' : 'en-TH', { maximumFractionDigits: 2 }).format(value);
  const l = (thai: string, en: string) => th ? thai : en;
  const pick = (next: 'car' | 'motorcycle') => {
    if (next === vehicle) return;
    setVehicle(next); setDistance(''); setEfficiency(next === 'car' ? '14' : '35');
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
      {/^(?:จังหวัด\s*)?ระยอง$|^rayong$/i.test(origin.trim()) ? <ol className="list-decimal space-y-2 pl-5">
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
        <div className="grid gap-3 sm:grid-cols-2">
          <label>{l('ระยะทางขาไป (กม.)', 'Outbound distance (km)')}<input className={input} type="number" inputMode="decimal" min="0.1" max="5000" value={distance} onChange={e => setDistance(e.target.value)} /></label>
          <label>{l('อัตราสิ้นเปลือง (กม./ลิตร)', 'Fuel efficiency (km/L)')}<input className={input} type="number" inputMode="decimal" min="0.1" max="150" value={efficiency} onChange={e => setEfficiency(e.target.value)} /></label>
          <label>{l('ชนิดน้ำมัน', 'Fuel type')}<select className={input} value={fuel} onChange={e => { setFuel(e.target.value as FuelKind); setManual(''); }}>{Object.entries(fuelNames).map(([key, names]) => <option key={key} value={key}>{names[th ? 0 : 1]}</option>)}</select></label>
          <label>{l('ราคาที่ปั๊ม (กรอกเองได้)', 'Pump price (optional override)')}<input className={input} type="number" inputMode="decimal" min="0.1" max="200" value={manual} onChange={e => setManual(e.target.value)} placeholder={referencePrice?.toFixed(2)} /></label>
        </div>
        <p role="status">
          {quote.isPending && quote.isFetching ? l('กำลังโหลดราคาอ้างอิง…', 'Loading reference prices…') : referencePrice === undefined
            ? l('ไม่มีราคาอ้างอิงสำหรับชนิดนี้ กรุณากรอกราคาที่ปั๊มเอง', 'Reference price unavailable. Enter a pump price yourself.')
            : <><a className="underline" href={FUEL_SOURCE_PAGE} target="_blank" rel="noopener noreferrer">{l('ราคาอ้างอิง PTT จาก สนพ.', 'EPPO reference for PTT')}</a>
              {' · '}{n(referencePrice)} {l('บาท/ลิตร · กทม. และปริมณฑล · มีผล', 'THB/L · Bangkok and vicinity · effective')} {quote.data?.effectiveDate} {quote.data?.effectiveTime}</>}
        </p>
        {quote.isError && <button type="button" className={choice} onClick={() => void quote.refetch()}>{l('ลองโหลดใหม่', 'Retry')}</button>}
        {vehicle === 'motorcycle' && <p>{l('กรอกระยะทางจากเส้นทางที่มอเตอร์ไซค์วิ่งได้เท่านั้น', 'Enter the distance using motorcycle-legal roads.')}</p>}
        {total !== null && <p aria-live="polite" className="font-semibold">{l('ค่าน้ำมันขาไปประมาณ', 'Estimated outbound fuel cost')} {n(Math.round(total))} {l('บาท', 'THB')} {usingManual && l('(ราคาที่กรอกเอง)', '(your pump price)')}</p>}
        <p className="text-xs text-muted-foreground">{l('ปรับอัตราสิ้นเปลืองตามรถจริง ไม่รวมค่าทางด่วนและขากลับ ราคาอ้างอิงอาจต่างจากหน้าปั๊ม', 'Adjust efficiency to match your vehicle. Tolls and return trip are excluded. Reference prices may differ at the pump.')}</p>
      </div>}
    </>}
  </section>;
}
