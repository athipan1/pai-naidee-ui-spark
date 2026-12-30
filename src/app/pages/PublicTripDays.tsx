import { BusFront, Ship, TrainFront, ExternalLink } from 'lucide-react';
import { links, connects } from '../../../api/public-network.mjs';
import type { ScheduleDay } from '@/shared/utils/itinerarySchedule';

export type PublicTransfer = {from:string; to:string; status:string; line?:string};
type PublicDay = ScheduleDay & {transfers?: PublicTransfer[]};

export function PublicTripDays({days, th, maxRoadMinutes}: {maxRoadMinutes: number; days: PublicDay[]; th: boolean}) {
  // Resolve in travel order, including the boundary between days. Do not
  // assume that two lines at the same attraction have a valid interchange.
  let last: (typeof links)[number] | undefined;
  const legs = days.map((day,i) => day.stops?.map((stop,j) => {
    const prev = j ? day.stops?.[j-1] : days[i-1]?.stops?.at(-1);
    const chosen = day.transfers?.find(t => t.from===prev?.id && t.to===stop?.id);
    const link = links.find(l => (!day.transfers || (chosen?.status==='suggested' && (!chosen.line || chosen.line===l.line))) &&
      l.from===prev?.id && l.to===stop?.id &&
      (l.flexibleDay || l.nextDay===(j===0)) && (l.roadMinutesUpper??0)<=maxRoadMinutes && connects(last,l));
    const change = last && link && last.line !== link.line;
    const sameLine = last && link && last.line === link.line;
    last = link;
    return {link,change,sameLine};
  }));
  return <section aria-label={th?'การเดินทางรายวัน':'Daily transfers'} className="space-y-3 rounded-2xl border bg-card p-4 whitespace-normal">
    <h3 className="font-semibold">{th?'การเดินทางรายวัน':'Daily transfers'}</h3>
    <p className="text-sm text-muted-foreground">{th
      ? 'เส้นทางแนะนำเท่านั้น ยังไม่ได้ยืนยันรอบ ที่นั่ง หรือราคา ค่าเดินทางต่อจะหักเมื่อกรอกยอดในงบทริป'
      : 'Suggestions only. Confirm departures, seats and fares. Transfers count only when entered in the trip budget.'}</p>
    {days.map((day,i) => <div key={day.day} className="space-y-2 border-t pt-3">
      <h4 className="font-semibold">{th?'วันที่':'Day'} {day.day}</h4>
      {!day.stops?.some(Boolean) && <p className="text-sm">{th?'ยังไม่มีจุดเที่ยวที่ยืนยันการเดินทางต่อได้':'No onward destination with supporting transport information yet.'}</p>}
      {day.stops?.map((stop,j) => {
        if (!stop) return null;
        const {link,change,sameLine} = legs[i]?.[j] ?? {};
        const Icon = link?.mode==='boat' ? Ship : link?.mode==='train' ? TrainFront : BusFront;
        return <div key={stop.id} className="min-w-0 break-words">
          {link ? <div className="rounded-xl bg-muted/60 px-3 pt-3 text-sm">
            {change && <p className="mb-2 text-sm font-semibold text-primary">{th?'เปลี่ยนพาหนะที่จุดนี้ · ตรวจเวลาต่อเที่ยว':'Change service here · Check the connection'}</p>}
            {sameLine && <p className="mb-2 text-sm font-semibold text-primary">{th?'ใช้สายเดิม · ตรวจรอบถัดไปเมื่อแวะเที่ยว':'Same line · Check the next departure after your visit'}</p>}
            <div className="flex items-start gap-2 font-medium"><Icon aria-hidden className="size-5 shrink-0"/>{th?link.th:link.en}</div>
            <p className="mt-1 leading-relaxed">{th?link.noteTh:link.noteEn}</p>
            <a className="inline-flex min-h-11 items-center gap-1 font-medium text-primary underline" href={link.url} target="_blank" rel="noopener noreferrer">
              {th?'ดูข้อมูลจาก':'Check'} {link.source}<ExternalLink aria-hidden className="size-4"/>
            </a>
          </div> : (i>0 || j>0) && <p className="text-sm">{th?'ยังไม่ยืนยันการเดินทางมายังจุดนี้':'Transfer to this stop is unconfirmed.'}</p>}
          <p className="py-1 font-medium">{th?stop.nameLocal || stop.name:stop.name || stop.nameLocal}</p>
        </div>;
      })}
    </div>)}
  </section>;
}
