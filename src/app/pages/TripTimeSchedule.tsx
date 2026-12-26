import { useId, useMemo, useState } from 'react';
import { Clock3, CalendarDays, MapPin, Coffee, Route, Hourglass } from 'lucide-react';
import { optimizeItineraryDay, type ScheduleDay, type ScheduleStop } from '@/shared/utils/itinerarySchedule';

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const name = (p: ScheduleStop, th: boolean) => (th ? p.nameLocal || p.name : p.name || p.nameLocal) || p.id;
const httpsLink = (value?: string) => {
  try {
    const url = new URL(value ?? '');
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};

export default function TripTimeSchedule({ days, th }: { days: ScheduleDay[]; th: boolean }) {
  const label = useId();
  const [date, setDate] = useState('');
  const schedule = useMemo(() => days.map(day => optimizeItineraryDay(day, date)), [days, date]);
  const friendlyDate = (value: string) => new Intl.DateTimeFormat(th ? 'th-TH' : 'en', {
    weekday:'short', day:'numeric', month:'short', timeZone:'Asia/Bangkok',
  }).format(new Date(value + 'T00:00:00Z'));
  const reasons = {
    closed: th ? 'ปิดตามข้อมูลของวันที่เลือก' : 'Closed according to the sourced hours',
    no_time: th ? 'ช่วงเปิดหรือเวลาที่เหลือไม่พอ' : 'No suitable slot within the day or opening hours',
    travel_unknown: th ? 'ยังไม่ทราบเวลาเดินทาง' : 'Travel time not available',
    not_selected: th ? 'อยู่นอกจำนวนจุดแวะที่จัดเวลา' : 'Beyond the time-planning stop limit',
  };
  return <section aria-labelledby={label} className="space-y-3 rounded-2xl border border-border bg-muted/40 p-3 sm:p-4 whitespace-normal">
    <div>
      <h3 id={label} className="flex items-center gap-1.5 font-semibold"><Clock3 className="h-4 w-4 shrink-0" aria-hidden />{th?'ตารางเวลาเที่ยว':'Trip schedule'}</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{th
        ?'เวลาไทยโดยประมาณ เริ่มที่จุดเที่ยวแรก ไม่รวมเดินทางข้ามจังหวัดหรือจากที่พักไป–กลับ เช็กวันหยุดและรอบพิเศษกับสถานที่อีกครั้ง'
        :'Approximate Thailand time from the first attraction. Excludes interprovince and hotel transfers. Check holiday and special hours with each place.'}</p>
    </div>
    <label className="flex flex-wrap items-center gap-1.5 text-[13px]"><CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
      {th?'วันเริ่มเที่ยว (ไม่บังคับ)':'First travel date (optional)'}
      <input type="date" min="2000-01-01" max="2099-12-31" value={date} onChange={e=>setDate(e.target.value)}
        className="min-h-[44px] min-w-0 max-w-full rounded-lg border bg-background px-2 py-1.5 text-[16px]" />
    </label>
    {!date && <p className="text-[13px] text-muted-foreground">{th?'เลือกวันเริ่มเที่ยวเพื่อเช็กช่วงเปิดตามวันในสัปดาห์':'Pick a date to check weekday-specific hours.'}</p>}
    {schedule.map((day, index) => <details key={day.day} open={index === 0} className="rounded-xl border bg-card px-3 py-1">
      <summary className="min-h-[44px] cursor-pointer break-words py-2.5 font-semibold marker:text-primary">
        {th?'วันที่':'Day'} {day.day}{day.date? ` · ${friendlyDate(day.date)}` : ''}
        {day.deferred.length>0 && <span className="ml-1.5 rounded-full bg-amber-400/15 px-2 py-0.5 text-[13px] text-foreground">
          {th?`ยังไม่ลงเวลา ${day.deferred.length} จุด`:`${day.deferred.length} unscheduled`}
        </span>}
      </summary>
      {!day.blocks.length && <p className="mt-2 text-[13px] text-muted-foreground">{th?'ยังจัดช่วงเวลาสำหรับวันนี้ไม่ได้':'No time slots could be scheduled for this day.'}</p>}
      {!!day.blocks.length && <ol className="mb-2 ml-3 border-l-2 border-primary/25">
        {day.blocks.map((block, i) => {
          const source = block.kind === 'visit' && block.hoursKnown ? httpsLink(block.stop.openingHours?.sourceUrl) : null;
          const Icon = { visit: MapPin, travel: Route, rest: Coffee, wait: Hourglass }[block.kind];
          return <li key={i} className="relative min-w-0 py-2 pl-6 text-[13px] leading-5">
            <span className={`absolute -left-[15px] top-1 flex size-7 items-center justify-center rounded-full ring-4 ring-card ${block.kind==='visit'?'bg-primary text-primary-foreground':'bg-muted text-muted-foreground'}`}>
              <Icon size={15} aria-hidden />
            </span>
            <span className="block font-semibold tabular-nums text-primary">{clock(block.start)}–{clock(block.end)}</span>
            <span className={block.kind==='visit'?'block break-words text-[15px] font-semibold':'block break-words text-muted-foreground'}>
              {block.kind==='visit' ? name(block.stop,th) : block.kind==='rest' ? (th?'พักกลางวัน':'Lunch break')
                : block.kind==='wait' ? (th?'เวลาว่างก่อนเข้าชม':'Free time before next visit')
                : th?`เดินทางไป ${name(block.to,th)} · ${block.routeMinutes} นาที + เผื่อ 10 นาที`
                  : `To ${name(block.to,th)} · ${block.routeMinutes} min + 10 min buffer`}
              {block.kind==='visit' && !block.hoursKnown && <span className="block text-[13px] font-normal text-muted-foreground">
                {th?'(ยังยืนยันเวลาเปิดไม่ได้)':'(hours unconfirmed)'}
              </span>}
              {source && <a className="ml-1.5 underline" href={source} target="_blank" rel="noreferrer">{th?'แหล่งเวลาเปิด':'Hours source'}</a>}
            </span>
          </li>;
        })}
      </ol>}
      {!!day.deferred.length && <ul className="mt-2 space-y-1 text-[13px] leading-relaxed text-muted-foreground">
        {day.deferred.map(({ stop, reason }) => <li className="break-words" key={stop.id}>{name(stop,th)}: {reasons[reason]}</li>)}
      </ul>}
    </details>)}
  </section>;
}
