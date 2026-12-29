import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { parseMoney } from '@/shared/transport/routeBudget';
import type { ExpenseInputs } from '@/shared/transport/tripExpenses';
import type { TripContext } from '@/shared/utils/tripContext';
import { tripProvinceLabel } from '@/shared/utils/tripIntent';
import { prepareRevision, type SelectedRoute } from './tripRevision';
import type { TripSetupSubmission } from './TripSetup';

type Props = {
  th: boolean;
  trip: TripContext;
  fields: TripSetupSubmission;
  route: SelectedRoute | null;
  expenses: ExpenseInputs;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (revision: ReturnType<typeof prepareRevision>) => void;
};

export function TripRevisionDialog({ th, trip, fields, route, expenses, pending, error, onCancel, onConfirm }: Props) {
  const [fare, setFare] = useState('');
  const review = prepareRevision(trip, fields, route, expenses, parseMoney(fare));
  const { ride, total, available, needsFare } = review;
  const money = (amount: number) => '฿' + amount.toLocaleString(th ? 'th-TH' : 'en-US');
  const destination = fields.destinations.map(p => tripProvinceLabel(p, th)).join(' → ');
  const mode = fields.transport === 'public' ? (th ? 'รถสาธารณะ' : 'Public transport') : (th ? 'ขับรถเอง' : 'Self-drive');
  const missing = needsFare && parseMoney(fare) === null;
  return (
    <Dialog open onOpenChange={open => { if (!open) onCancel(); }}>
      <DialogContent className="trip-setup-theme max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md gap-3 overflow-y-auto rounded-2xl p-5 [overflow-wrap:anywhere]">
        <DialogTitle className="pr-6">{th ? 'ตรวจแผนก่อนสร้างใหม่' : 'Review your new plan'}</DialogTitle>
        <DialogDescription>{th ? 'แผนเดิมจะยังอยู่ในแชต แผนที่บันทึกไว้จะไม่เปลี่ยนจนกว่าคุณจะกดอัปเดต' :
          'The previous plan stays in chat. Saved trips change only when you update them.'}</DialogDescription>
        <section className="grid gap-1 rounded-xl bg-primary/10 p-3 text-sm">
          <strong className="text-base">{destination}</strong>
          <p>{fields.days} {th ? 'วัน' : 'days'} · {fields.people} {th ? 'คน' : 'travelers'} · {mode}</p>
          {fields.budgetUnit === 'person_day' && <p>{money(fields.budget)} {th ? 'ต่อคนต่อวัน' : 'per person per day'}</p>}
          <p>{th ? 'งบรวมทั้งกลุ่ม' : 'Group budget'} · {money(total)}</p>
          {ride && <p>{th ? 'ใช้เส้นทางเดิม' : 'Keeping route'} · {ride.choice.title}</p>}
          {ride?.ledger && <p>{th ? 'ค่าเดินทางขาไป' : 'Outbound fare'} {ride.ledger.estimated && (th ? '(ประมาณ)' : '(estimated)')} · {money(ride.ledger.outbound)}</p>}
          {!missing && <strong className="mt-1 border-t pt-2">{th ? 'งบก่อนหักค่าเข้า' : 'Before admission'} · {money(available)}</strong>}
        </section>
        {needsFare && <label className="grid gap-1 text-sm">{th ? 'ยืนยันค่าเดินทางขาไปรวมทุกคน (บาท)' : 'Confirm outbound fare for the group (THB)'}
          <input autoComplete="off" inputMode="decimal" className="min-h-[44px] w-full rounded-lg border bg-background px-3 text-base"
            disabled={pending} placeholder={th ? 'เช่น 1,250' : 'e.g. 1,250'} value={fare} onChange={event => setFare(event.target.value)}/>
        </label>}
        {missing && fare && <p role="alert" className="text-sm text-destructive">{th ? 'ระบุค่าโดยสาร 0–500,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง' : 'Enter ฿0–500,000 with up to two decimal places.'}</p>}
        {route && !ride && <p className="text-sm">{th ? 'เส้นทางเดิมไม่ตรงกับเงื่อนไขใหม่ จึงไม่หักค่าโดยสารเดิม' : 'Your previous route no longer applies. Its fare will be removed.'}</p>}
        {review.resetExpenses && Object.values(expenses).some(Boolean) && <p className="text-sm">{th ? 'กรอกค่าใช้จ่ายที่เคยระบุใหม่หลังเปลี่ยนเงื่อนไข' : 'Re-enter manual expenses after changing the trip details.'}</p>}
        {fields.omitStops && <p className="text-sm">{th ? 'ยืนยันการจัดแผนโดยไม่บังคับจุดแวะเดิม' : 'Plan without requiring the previous stops'} · {trip.waypoints.map(p => p.name).join(', ')}</p>}
        {!fields.omitStops && review.next.waypoints.length < trip.waypoints.length && <p className="text-sm">{th ? 'จุดแวะนอกจังหวัดที่เลือกจะถูกนำออก' : 'Stops outside the selected provinces will be removed.'}</p>}
        {(!review.valid && !missing || error) && <p role="alert" className="text-sm text-destructive">{error || (th ? 'กรุณาปรับงบให้เพียงพอกับค่าใช้จ่าย' : 'Adjust the budget to cover your costs.')}</p>}
        <Button disabled={!review.valid || pending} className="min-h-[44px] whitespace-normal" onClick={() => onConfirm(review)}>
          {pending ? (th ? 'กำลังสร้างแผน…' : 'Planning…') : (th ? 'ยืนยันและสร้างแผนใหม่' : 'Confirm and replan')}
        </Button>
        <Button variant="outline" className="min-h-[44px]" onClick={onCancel}>
          {pending ? (th ? 'ยกเลิกการสร้างแผน' : 'Cancel planning') : (th ? 'กลับไปแก้ไข' : 'Back to editing')}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
