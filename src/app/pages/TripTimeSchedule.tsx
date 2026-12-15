import { useId, useMemo, useState } from 'react';
import { Clock3, CalendarDays } from 'lucide-react';
import TripReplanning from './TripReplanning';
import { revisedSchedules, type AppliedRevision } from '@/shared/utils/tripReplanning';
import { optimizeItineraryDay, type ScheduleDay, type ScheduleStop } from '@/shared/utils/itinerarySchedule';

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const name = (p: ScheduleStop, th: boolean) => (th ? p.nameLocal || p.name : p.name || p.nameLocal) || p.id;
const httpsLink = (value?: string) => {
  try {
    const url = new URL(value ?? '');
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};

export default function TripTimeSchedule({ days, th, active = false, onRevision }: { days: ScheduleDay[]; th: boolean; active?: boolean; onRevision?: (history: AppliedRevision[])=>void }) {
  const label = useId();
  const [date, setDate] = useState('');
  const schedule = useMemo(() => days.map(day => optimizeItineraryDay(day, date)), [days, date]);
  const [history,setHistory]=useState<AppliedRevision[]>([]);
  const displayed=revisedSchedules(schedule,history);
  const changeHistory=(next:AppliedRevision[])=>{setHistory(next);onRevision?.(next);};
  const friendlyDate = (value: string) => new Intl.DateTimeFormat(th ? 'th-TH' : 'en', {
    weekday:'short', day:'numeric', month:'short', timeZone:'Asia/Bangkok',
  }).format(new Date(value + 'T00:00:00Z'));
  const reasons = {
    closed: th ? 'ปิดตามข้อมูลของวันที่เลือก' : 'Closed according to the sourced hours',
    no_time: th ? 'ช่วงเปิดหรือเวลาที่เหลือไม่พอ' : 'No suitable slot within the day or opening hours',
    travel_unknown: th ? 'ยังไม่ทราบเวลาเดินทาง' : 'Travel time not available',
    not_selected: th ? 'อยู่นอกจำนวนจุดแวะที่จัดเวลา' : 'Beyond the time-planning stop limit',
  };
  return <section aria-labelledby={label} className="space-y-3 rounded-2xl border border-teal-500/25 bg-teal-500/5 p-3 whitespace-normal">
    <div>
      <h3 id={label} className="flex items-center gap-1.5 font-semibold"><Clock3 className="h-4 w-4 shrink-0" aria-hidden />{th?'ตารางเวลาเที่ยว':'Trip schedule'}</h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{th
        ?'เวลาไทยโดยประมาณ เริ่มที่จุดเที่ยวแรก ไม่รวมเดินทางข้ามจังหวัดหรือจากที่พักไป–กลับ เช็กวันหยุดและรอบพิเศษกับสถานที่อีกครั้ง'
        :'Approximate Thailand time from the first attraction. Excludes interprovince and hotel transfers. Check holiday and special hours with each place.'}</p>
    </div>
    <label className="flex flex-wrap items-center gap-1.5 text-xs"><CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
      {th?'วันเริ่มเที่ยว (ไม่บังคับ)':'First travel date (optional)'}
      <input type="date" min="2000-01-01" max="2099-12-31" value={date} disabled={history.length>0} onChange={e=>setDate(e.target.value)}
        className="min-w-0 max-w-full rounded-lg border bg-background px-2 py-1.5 text-sm" />
    </label>
    {!date && <p className="text-xs text-muted-foreground">{th?'เลือกวันเริ่มเที่ยวเพื่อเช็กช่วงเปิดตามวันในสัปดาห์':'Pick a date to check weekday-specific hours.'}</p>}
    {history.length>0 && <p role="status" className="rounded-lg border p-2 text-xs">{th?'ปรับตารางและรายการจุดเที่ยวแล้ว งบเดิมยังกันไว้จนกว่าจะยืนยันค่าใช้จ่ายหรือเงินคืน เวลาและประวัติการแก้ไขยังไม่บันทึกข้ามเซสชัน':'Schedule and stop list revised. Original costs remain reserved until charges or refunds are confirmed. Times and revision history are session-only.'}</p>}
    {displayed.map((day, index) => <details key={day.day} open={index === 0} className="rounded-xl border bg-card px-2.5 py-2">
      <summary className="cursor-pointer break-words font-medium">
        {th?'วันที่':'Day'} {day.day}{day.date? ` · ${friendlyDate(day.date)}` : ''}
        {day.deferred.length>0 && <span className="ml-1.5 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs text-foreground">
          {th?`ยังไม่ลงเวลา ${day.deferred.length} จุด`:`${day.deferred.length} unscheduled`}
        </span>}
      </summary>
      {!day.blocks.length && <p className="mt-2 text-xs text-muted-foreground">{th?'ยังจัดช่วงเวลาสำหรับวันนี้ไม่ได้':'No time slots could be scheduled for this day.'}</p>}
      {!!day.blocks.length && <ol className="mt-2 divide-y">
        {day.blocks.map((block, i) => {
          const source = block.kind === 'visit' && block.hoursKnown ? httpsLink(block.stop.openingHours?.sourceUrl) : null;
          return <li key={i} className="flex min-w-0 flex-wrap items-baseline gap-x-2 py-1.5 text-xs">
            <span className="shrink-0 font-medium tabular-nums text-teal-800 dark:text-teal-300">{clock(block.start)}–{clock(block.end)}</span>
            <span className="min-w-0 break-words">
              {block.kind==='visit' ? name(block.stop,th) : block.kind==='rest' ? (th?'พักกลางวัน':'Lunch break')
                : block.kind==='wait' ? (th?'เวลาว่างก่อนเข้าชม':'Free time before next visit')
                : th?`เดินทางไป ${name(block.to,th)} · ${block.routeMinutes} นาที + เผื่อ 10 นาที`
                  : `To ${name(block.to,th)} · ${block.routeMinutes} min + 10 min buffer`}
              {block.kind==='visit' && !block.hoursKnown && <span className="ml-1.5 text-muted-foreground">
                {th?'(ยังยืนยันเวลาเปิดไม่ได้)':'(hours unconfirmed)'}
              </span>}
              {source && <a className="ml-1.5 underline" href={source} target="_blank" rel="noreferrer">{th?'แหล่งเวลาเปิด':'Hours source'}</a>}
            </span>
          </li>;
        })}
      </ol>}
      {history.some(r=>r.day===day.day&&r.removed.length>0)&&<p className="mt-2 text-xs text-muted-foreground">{th?'ข้ามกิจกรรม: ':'Skipped: '}{schedule.find(d=>d.day===day.day)?.blocks.flatMap(b=>b.kind==='visit'&&history.some(r=>r.day===day.day&&r.removed.includes(b.stop.id))?[name(b.stop,th)]:[]).join(', ')}</p>}
      {!!day.deferred.length && <ul className="mt-2 space-y-1 text-xs leading-relaxed text-muted-foreground">
        {day.deferred.map(({ stop, reason }) => <li className="break-words" key={stop.id}>{name(stop,th)}: {reasons[reason]}</li>)}
      </ul>}
    </details>)}
    {active&&date&&<TripReplanning key={date} days={days} schedule={displayed} th={th} history={history} onApply={revision=>changeHistory([...history,revision])} onUndo={()=>changeHistory(history.slice(0,-1))}/>}
  </section>;
}
