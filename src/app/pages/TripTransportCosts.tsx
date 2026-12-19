import { ExternalLink } from 'lucide-react';
import type { RouteChoice } from '@/shared/transport/routeBudget';
import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { estimateFuelCost, fetchFuelReference } from '@/shared/utils/fuelReference';

import { activeFare, findOrigin, journeyFare, planJourneys, type Label, type Mode } from '@/shared/transport/hubGraph';
import { transportGraph } from '@/shared/transport/hubSeed';
import { nationwideProvinces } from '@/shared/transport/nationwide';

const RAYONG_TO_KHAO_SOK_CAR_KM = 880;
const DEFAULT_KM_PER_LITRE = { car: 14, motorcycle: 35 } as const;
const choice = 'min-h-11 rounded-xl border px-3 py-2 aria-pressed:bg-teal-700 aria-pressed:text-white';
const input = 'mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-base';
const modeLabel: Record<Mode, Label> = {
  bus: { th: 'รถบัส', en: 'Bus' },
  van: { th: 'รถตู้/มินิบัส', en: 'Van / minibus' },
  flight: { th: 'เครื่องบิน', en: 'Flight' },
  transfer: { th: 'ต่อรถเอง', en: 'Arrange a transfer' },
  train: { th: 'รถไฟ', en: 'Train' },
  ferry: { th: 'เรือ', en: 'Ferry' },
};

export default function TripTransportCosts({ th, destinationId, suggestedOrigin = '', selectedRouteId, onSelectRoute, onOriginChange, defaultTransit=false, fixedOrigin=false }: {
  th: boolean; destinationId: string; suggestedOrigin?: string;
  defaultTransit?: boolean; fixedOrigin?: boolean; selectedRouteId?: string; onSelectRoute?: (choice: RouteChoice, options: RouteChoice[]) => void; onOriginChange?: () => void;
}) {
  const id = useId();
  const [mode, setMode] = useState<'transit' | 'self'>(defaultTransit?'transit':undefined);
  const [vehicle, setVehicle] = useState<'car' | 'motorcycle'>();
  const [originOverride, setOrigin] = useState<string>();
  const origin = originOverride ?? suggestedOrigin;
  const originId = findOrigin(transportGraph, origin);
  const destination = Object.hasOwn(transportGraph.destinations, destinationId) ? transportGraph.destinations[destinationId] : undefined;
  const journeys=useMemo(()=>mode==='transit'&&originId?planJourneys(transportGraph,originId,destinationId):[],[mode,originId,destinationId]);
  const [distance, setDistance] = useState('');
  const quote = useQuery({
    queryKey: ['eppo', 'retail-fuel', 'ptt'],
    queryFn: ({ signal }) => fetchFuelReference(signal),
    enabled: mode === 'self' && !!vehicle,
    staleTime: 30 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const pilotKm = vehicle === 'car' && originId === 'rayong' && destinationId === 'khao-sok' ? RAYONG_TO_KHAO_SOK_CAR_KM : null;
  const km = pilotKm ?? Number(distance);
  const validDistance = Number.isFinite(km) && km >= 0.1 && km <= 5000;
  // Use the standard reference internally; do not substitute an unrelated fuel price.
  const price = quote.isError ? undefined : quote.data?.prices.gasohol95;
  const total = vehicle && validDistance && price !== undefined
    ? estimateFuelCost(km, DEFAULT_KM_PER_LITRE[vehicle], price)
    : null;
  const n = (value: number) => new Intl.NumberFormat(th ? 'th-TH' : 'en-TH', { maximumFractionDigits: 2 }).format(value);
  const l = (thai: string, en: string) => th ? thai : en;
  const locale = th ? 'th' : 'en';
  const now = Date.now();
  const routeOptions = destination ? journeys.map(journey=>{
    const ferry=journey.legs.some(leg=>leg.mode==='ferry');
    const routeTitle = journey.kind === 'coach-ticket' ? l(`รถทัวร์ตั๋วเดียวถึง${destination.name.th}`, `Through coach ticket to ${destination.name.en}`)
    : journey.kind === 'flight' ? ferry?l('เครื่องบิน + เรือ','Flight + ferry'):journey.legs.length>1?l('เครื่องบิน + รถต่อ', 'Flight + ground transfer'):l('เครื่องบิน','Flight')
    : journey.kind === 'train' ? ferry?l('รถไฟ + เรือ','Train + ferry'):journey.legs.some(leg=>leg.mode!=='train')?l('รถไฟ + รถต่อ','Rail + onward transport'):l('รถไฟ','Train')
    : journey.kind === 'ferry' ? l('เรือเฟอร์รี่','Ferry')
    : journey.legs.some(leg => leg.phase === 'trunk' && leg.mode === 'bus')
    ? journey.legs.length>1?l('รถทัวร์ + รถต่อ', 'Coach + onward transport'):l('รถทัวร์','Coach') : l('รถโดยสาร', 'Ground transport');
    const prices=journey.legs.map(leg=>({amount:activeFare(leg,now),source:leg.source}));
    const knownPerPerson=prices.reduce((sum,p)=>sum+(p.amount??0),0);
    const sources=prices.flatMap(p=>p.amount!==null&&p.source?[p.source]:[]);
    // Pilot only: the exact Bangkok through-ticket, never the Rayong feeder or a different Khao Sok stop.
    const sellerFare = destinationId === 'khao-sok' && originId === 'bangkok' &&
      journey.kind === 'coach-ticket' && journey.legs.length === 1 &&
      journey.legs[0].from === 'saiTai' && journey.legs[0].to === 'khaoSokPavilion' &&
      journey.legs[0].source?.name === 'BusX' ? journey.legs[0].source : undefined;
    return {sellerFare,id:`${destinationId}:${originId}:${journey.kind}`,title:routeTitle,destinationId,
     estimatePerPerson:sellerFare ? null : journeyFare(journey,now),knownPerPerson,missingFareCount:prices.filter(p=>p.amount===null).length,
     fareSources:Array.from(new Map(sources.map(src=>[src.url,src])).values())};
  }):[];
  const pick = (next: 'car' | 'motorcycle') => {
    if (next === vehicle) return;
    setVehicle(next); setDistance('');
  };

  if (!destination) return null;

  return <section aria-labelledby={id} className="space-y-3 rounded-2xl border bg-card p-3 text-sm sm:p-4">
    <div>
      <p className="text-xs text-muted-foreground">{l('เที่ยวขาไป', 'Outbound trip')}</p>
      <h2 id={id} className="text-base font-semibold">{l(
        `เดินทางไป${destination.name.th}ยังไง?`,
        `How will you travel to ${destination.name.en}?`,
      )}</h2>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label={l('วิธีเดินทาง', 'Travel mode')}>
      <button type="button" className={choice} aria-pressed={mode === 'transit'} onClick={() => setMode('transit')}>{l('รถสาธารณะ', 'Public transport')}</button>
      <button type="button" className={choice} aria-pressed={mode === 'self'} onClick={() => setMode('self')}>{l('เดินทางเอง', 'Drive yourself')}</button>
    </div>
    {mode === 'transit' && <div className="space-y-3">
      {!fixedOrigin&&<label className="block">{l('จังหวัดต้นทาง', 'Origin')}
        <input className={input} list={id+'-provinces'} value={origin} maxLength={80} placeholder={l('เช่น ระยอง', 'e.g. Rayong')} onChange={e => { setOrigin(e.target.value); onOriginChange?.(); }} />
        <datalist id={id+'-provinces'}>{nationwideProvinces.map(p=><option key={p.id} value={p.name[locale]}/>)}</datalist>
      </label>}
      {journeys.length > 0 ? <>
        <div className="grid min-w-0 items-start gap-3 md:grid-cols-2">
          {journeys.map((journey,index) => {
            const choice=routeOptions[index];
            const routeTitle=choice.title;
            const fareTotal = choice.sellerFare ? null : journeyFare(journey, now);
            const hasFeeder = journey.kind === 'coach-ticket' && journey.legs.length > 1;
            const separate = journey.legs.filter(leg => leg.phase === 'trunk').length>1;
            const ferry = journey.legs.some(leg=>leg.mode==='ferry');
            const shortRoute = journey.kind === 'coach-ticket'
              ? l('เปลี่ยนรถที่สถานีเดิมในตั๋วเดียว', 'Change coaches at the same terminal on one ticket')
              : journey.kind === 'flight' ? (ferry?l('ลงเครื่องแล้วต่อเรือ','Continue by ferry after landing'):journey.legs.length>1?l('ลงเครื่องแล้วต่อรถ', 'Continue by road after landing'):l('บินตรงถึงสนามบินปลายทาง','Direct flight to the destination airport'))
              : journey.legs.some(leg => leg.mode === 'transfer')
                ? l('ต้องเปลี่ยนจุดขึ้นรถ', 'Change boarding points')
                : journey.legs.length === 1 ? l('ไม่ต้องต่อรถ', 'No transfers') : l('ต่อรถตามเส้นทาง', 'Continue by connecting transport');
            const routeId = `${destinationId}:${originId}:${journey.kind}`;
            return <article key={routeId} aria-label={routeTitle} className="min-w-0 space-y-1 rounded-xl border px-3 pt-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <h3 className="text-base font-semibold">{routeTitle}</h3>
                {(fareTotal === null || hasFeeder || separate) && <div className="flex min-w-0 flex-wrap gap-1.5">
                  {fareTotal === null && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
                    {choice.sellerFare ? l('ดูราคาที่ผู้ขาย', 'See seller price') : l('เช็กราคาบางช่วง', 'Check some fares')}
                  </span>}
                  {(hasFeeder||separate) && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                    {l('จองแยก 2 ช่วง', '2 separate bookings')}
                  </span>}
                </div>}
              </div>
              <p className="text-sm text-muted-foreground">{shortRoute}</p>
              {choice.sellerFare && <div className="space-y-1 text-sm">
                <p className="font-medium">{transportGraph.hubs.saiTai.name[locale]} → {transportGraph.hubs.khaoSokPavilion.name[locale]}</p>
                <p className="text-xs text-muted-foreground">{l(
                  'ลงที่ศาลาริมทาง ไม่ใช่ที่ทำการอุทยานหรือท่าเรือเขื่อนเชี่ยวหลาน ราคาและที่นั่งขึ้นกับวันที่เดินทาง',
                  'The roadside pavilion is not the park headquarters or Cheow Lan Lake pier. Fares and seats depend on your date.',
                )}</p>
                <a className="inline-flex min-h-11 items-center gap-1 font-medium underline" href={choice.sellerFare.url} target="_blank" rel="noopener noreferrer">
                  {l('ดูรอบและราคาจริง', 'See departures and current prices')} · {choice.sellerFare.name}<ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                </a>
              </div>}
              {fareTotal !== null && <p className="text-xs font-medium">{
                l(`ขาไปรวมราว ${n(fareTotal)} บาท/คน`, `Estimated outbound total: ${n(fareTotal)} THB per person`)
              }</p>}
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-md text-sm font-semibold text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 dark:text-teal-300 [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">{l('ดูรายละเอียด', 'Show details')}</span>
                  <span className="hidden group-open:inline">{l('ซ่อนรายละเอียด', 'Hide details')}</span>
                  <span aria-hidden="true" className="group-open:rotate-180">⌄</span>
                </summary>
                <div className="space-y-2 border-t pb-3 pt-2">
                  {separate&&<p className="text-xs text-muted-foreground">{l('แต่ละช่วงอาจต้องจองแยกกัน เช็กเวลาถึงและเผื่อเวลาต่อรถเอง','Legs may require separate bookings. Check arrival times and allow time to connect.')}</p>}
                  {hasFeeder && <p className="text-xs text-muted-foreground">{l(
                    'รถช่วงแรกไปจุดขึ้นรถทัวร์ต้องจองแยกและเผื่อเวลาต่อรถเอง',
                    'Book the feeder to the coach terminal separately and allow time to connect.',
                  )}</p>}
                  {fareTotal === null && !choice.sellerFare && <p className="text-xs text-muted-foreground">{l(
                    'ยังรวมค่าเดินทางไม่ได้ ต้องเช็กราคาบางช่วง',
                    'Total unavailable. Check fares for the missing legs.',
                  )}</p>}
                  <ol className="divide-y">
                    {journey.legs.map(leg => {
                      const route = `${transportGraph.hubs[leg.from].name[locale]} → ${transportGraph.hubs[leg.to].name[locale]}`;
                      const fare = activeFare(leg, now);
                      const pierCheck = leg.from === 'urt' && leg.to === 'donsakSeatran' && leg.mode === 'van';
                      return <li key={`${leg.from}:${leg.to}:${leg.mode}`} className="space-y-1 py-2">
                        <span className="block text-xs text-muted-foreground">{leg.through ? l(`รถทัวร์ 2 ช่วงในตั๋วเดียว · ${leg.through.operator}`, `Two coach legs on one ticket · ${leg.through.operator}`) : modeLabel[leg.mode][locale]}</span>
                        <p className="break-words font-medium">{route}</p>
                        {leg.through && <p className="text-xs text-muted-foreground">{l(
                          `เปลี่ยนรถที่ ${transportGraph.hubs[leg.through.via].name.th} โดยไม่ต้องย้ายสถานี`,
                          `Change coaches at ${transportGraph.hubs[leg.through.via].name.en} without changing terminals`,
                        )}</p>}
                        {fare !== null && !choice.sellerFare && <p>{l(`ราว ${n(fare)} บาท/คน`, `About ${n(fare)} THB per person`)}</p>}
                        {!!leg.serviceIds?.length&&<p className="text-xs text-muted-foreground">{l('ตัวอย่างขบวนที่จอดทั้งสองสถานี:','Example trains stopping at both stations:')} {leg.serviceIds.join(', ')}</p>}
                        {leg.evidence&&<a href={leg.evidence} target="_blank" rel="noopener noreferrer" className="block text-xs underline">{l('ดูข้อมูลเส้นทางจากผู้ให้บริการ','View operator route information')}</a>}
                        {pierCheck && <p className="text-xs text-muted-foreground">{l(
                          'ลิงก์นี้รวมหลายท่าเรือ เลือกจุดลงท่าเรือซีทราน ดอนสักก่อนจอง',
                          'This link lists several piers. Confirm Seatran Donsak Pier as your drop-off before booking.',
                        )}</p>}
                        {leg.source && !choice.sellerFare && <a className="inline-flex min-h-11 items-center gap-1 text-xs text-muted-foreground underline hover:text-foreground" href={leg.source.url} target="_blank" rel="noopener noreferrer"
                          aria-label={`${pierCheck ? l('เช็กท่าเรือและราคา', 'Check pier and fare') : l('เช็กรอบและราคา', 'Check times and fares')} ${leg.source.name}: ${route}`}>
                          {(pierCheck ? l('เช็กท่าเรือและราคา', 'Check pier and fare') : l('เช็กรอบและราคา', 'Check times and fares'))} · {leg.source.name}<ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                        </a>}
                        {leg.mode === 'transfer' && <p className="text-xs text-muted-foreground">{l(
                          'ต้องเปลี่ยนจุดขึ้นรถและจัดรถต่อเอง ยังไม่รวมค่าเดินทางช่วงนี้',
                          'Change terminals and arrange local transport separately; cost not included.',
                        )}</p>}
                      </li>;
                    })}
                  </ol>
                  {journey.kind === 'flight' && journey.legs.length>1 && <p className="text-xs text-muted-foreground">{l(
                    'เผื่อเวลาเช็กอิน รับกระเป๋า และรอรถต่อ แต่ละช่วงจองแยกกัน',
                    'Allow time for check-in, baggage and onward transport. Book each leg separately.',
                  )}</p>}
                </div>
              </details>
              {onSelectRoute && <div className="pb-3">
                <button type="button" aria-pressed={selectedRouteId === routeId}
                  className="min-h-11 w-full rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 aria-pressed:bg-teal-900"
                  onClick={() => onSelectRoute(choice,routeOptions)}>
                  {selectedRouteId === routeId ? l('เลือกเส้นทางนี้แล้ว', 'Route selected') : l('เลือกเส้นทางนี้', 'Choose this route')}
                </button>
              </div>}
            </article>;
          })}
        </div>
        <p className="text-xs text-muted-foreground">{l(
          'แผนนี้ถึงจุดขึ้นลงที่แสดง ไม่รวมการเดินทางจากที่พักหรือไปถึงสถานที่จริง ให้เช็กรอบ จุดขึ้นลง และราคาตามวันกับผู้ให้บริการ',
          'These routes cover the listed hubs, not door-to-door travel. Check times, boarding points and fares for your date.',
        )}</p>
      </> : origin.trim() && <div className="space-y-2 rounded-xl border border-dashed p-3">
       <p role="status">{l('ยังไม่มีข้อมูลจุดต่อรถครบสำหรับต้นทางและปลายทางนี้','We don’t have a complete route for these places yet.')}</p>
       <p className="text-xs text-muted-foreground">{l('ลองเช็กรอบตรงกับผู้ให้บริการ ระบบยังไม่ยืนยันว่ามีรถในเส้นนี้','Check directly with the operators. A service on this route is not confirmed.')}</p>
       <div className="flex flex-wrap gap-3 text-xs">
        <a href="https://tstweb.transport.co.th/Home" target="_blank" rel="noopener noreferrer" className="underline">{l('ค้นรถทัวร์ บขส.','Search BKS coaches')}</a>
        <a href="https://dticket.railway.co.th/" target="_blank" rel="noopener noreferrer" className="underline">{l('ค้นรถไฟ รฟท.','Search SRT trains')}</a>
       </div>
      </div>}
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
