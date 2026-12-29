import { BusFront, Ship, TrainFront, ExternalLink } from 'lucide-react';
import links from '../../../api/public-trip-links.json';
import type { ScheduleDay } from '@/shared/utils/itinerarySchedule';

export function PublicTripDays({days, th, maxRoadMinutes}: {maxRoadMinutes: number; days: ScheduleDay[]; th: boolean}) {
  return <section aria-label={th?'การเดินทางรายวัน':'Daily transfers'} className="space-y-3 rounded-2xl border bg-card p-4 whitespace-normal">
    <h3 className="font-semibold">{th?'การเดินทางรายวัน':'Daily transfers'}</h3>
    <p className="text-sm text-muted-foreground">{th
      ? 'เส้นทางแนะนำเท่านั้น ยังไม่ได้ยืนยันรอบ ที่นั่ง หรือราคา ค่าเดินทางต่อยังไม่หักจากงบ'
      : 'Suggestions only. Confirm departures, seats and fares. These transfers have not been deducted from your budget.'}</p>
    {days.map((day,i) => <div key={day.day} className="space-y-2 border-t pt-3">
      <h4 className="font-semibold">{th?'วันที่':'Day'} {day.day}</h4>
      {!day.stops?.some(Boolean) && <p className="text-sm">{th?'ยังไม่มีจุดเที่ยวที่ยืนยันการเดินทางต่อได้':'No onward destination with supporting transport information yet.'}</p>}
      {day.stops?.map((stop,j) => {
        if (!stop) return null;
        const prev = j ? day.stops?.[j-1] : days[i-1]?.stops?.at(-1);
        const link = links.find(l => l.from===prev?.id && l.to===stop.id && (l.flexibleDay || l.nextDay===(j===0)) && (l.roadMinutesUpper??0)<=maxRoadMinutes);
        const Icon = link?.mode==='boat' ? Ship : link?.mode==='train' ? TrainFront : BusFront;
        return <div key={stop.id} className="min-w-0 break-words">
          {link ? <div className="rounded-xl bg-muted/60 px-3 pt-3 text-sm">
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
