import { useId, useState, type FormEvent } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { AttractionDetail } from '@/shared/types/attraction';
import type { PlaceRef, TripContext } from '@/shared/utils/tripContext';
import { tripProvinceLabel } from '@/shared/utils/tripIntent';

export type TripSetupFields = Pick<TripContext, 'destinations' | 'days' | 'people' | 'budget' | 'budgetUnit' | 'transport'>;
export type TripSetupSubmission = TripSetupFields & { omitStops?: boolean; days: number; people: number; budget: number };

const control = 'min-h-[44px] w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

type SetupProps = {
  th: boolean;
  trip: TripSetupFields;
  provinces: string[];
  loaded: boolean;
  editing?: boolean;
  stops?: string[];
  pending: boolean;
  onSubmit: (fields: TripSetupSubmission) => void;
};

export function TripSetup({ th, trip, provinces, loaded, pending, editing, stops, onSubmit }: SetupProps) {
  const heading = useId();
  const [error, setError] = useState('');
  const selected = trip.destinations[0] ?? '';
  const options = [...new Set([...provinces, ...(selected ? [selected] : [])])]
    .sort((a, b) => tripProvinceLabel(a, th).localeCompare(tripProvinceLabel(b, th), th ? 'th' : 'en'));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !loaded) return;
    const fields = new FormData(event.currentTarget);
    const province = String(fields.get('province') ?? '');
    const days = Number(fields.get('days'));
    const people = Number(fields.get('people'));
    const budgetText = String(fields.get('budget') ?? '');
    const budget = Number(budgetText);
    const budgetUnit = fields.get('budgetUnit') === 'person_day' ? 'person_day' : 'total';
    const transport = fields.get('transport') === 'public' ? 'public' : 'car';
    const destinations = [province, ...trip.destinations.slice(1).filter(p => p !== province)];
    if (!options.includes(province) || !Number.isInteger(days) || days < 1 || days > 5 ||
      !Number.isInteger(people) || people < 1 || people > 10 || !budgetText.trim() ||
      !Number.isInteger(budget) || budget < 0) {
      setError(th ? 'กรุณาตรวจจังหวัด จำนวนวัน จำนวนคน และงบประมาณ' : 'Check the province, days, travelers, and budget.');
      return;
    }
    if (budget * (budgetUnit === 'person_day' ? days * people : 1) > 500000) {
      setError(th ? 'งบรวมทั้งกลุ่มต้องไม่เกิน 500,000 บาท' : 'The total group budget must be at most ฿500,000.');
      return;
    }
    if (days < destinations.length) {
      setError(th ? 'เลือกอย่างน้อย 1 วันต่อจังหวัด' : 'Allow at least one day per province.');
      return;
    }
    setError('');
    onSubmit({ ...(fields.has('omitStops') ? { omitStops: true } : {}), destinations, days, people, budget, budgetUnit, transport });
  }

  return (
    <form aria-labelledby={heading} onSubmit={submit} className="trip-setup-theme grid gap-3 rounded-2xl border bg-card p-4 sm:p-5">
      <h2 id={heading} className="flex items-center gap-2 text-lg font-semibold">
        <CalendarDays aria-hidden className="size-5 shrink-0 text-primary" />
        {th ? 'ตั้งเงื่อนไขทริป' : 'Set up your trip'}
      </h2>
      <fieldset disabled={!loaded || pending} className="grid min-w-0 grid-cols-2 gap-3 text-sm disabled:opacity-70">
        <label className="col-span-2 grid min-w-0 gap-1 font-medium">
          {th ? 'จังหวัดปลายทาง' : 'Destination province'}
          <select name="province" defaultValue={selected} required className={control}>
            <option value="" disabled>{th ? 'เลือกจังหวัด' : 'Select a province'}</option>
            {options.map(p => <option key={p} value={p}>{tripProvinceLabel(p, th)}</option>)}
          </select>
          {trip.destinations.length > 1 && (
            <span className="text-muted-foreground">
              {th ? 'จุดหมายถัดไป' : 'Following destinations'} · {trip.destinations.slice(1).map(p => tripProvinceLabel(p, th)).join(' → ')}
            </span>
          )}
        </label>
        <label className="grid min-w-0 gap-1 font-medium">
          {th ? 'จำนวนวัน' : 'Days'}
          <input name="days" type="number" inputMode="numeric" defaultValue={trip.days ?? ''} min={1} max={5} required className={control}/>
        </label>
        <label className="grid min-w-0 gap-1 font-medium">
          {th ? 'จำนวนคน' : 'Travelers'}
          <input name="people" type="number" inputMode="numeric" defaultValue={trip.people ?? 1} min={1} max={10} required className={control}/>
        </label>
        <label className="grid min-w-0 gap-1 font-medium">
          {th ? 'งบประมาณ (บาท)' : 'Budget (THB)'}
          <input name="budget" type="number" inputMode="numeric" defaultValue={trip.budget ?? ''} min={0} max={500000} required className={control}/>
        </label>
        <label className="grid min-w-0 gap-1 font-medium">
          {th ? 'หน่วยงบ' : 'Budget unit'}
          <select name="budgetUnit" defaultValue={trip.budgetUnit} className={control}>
            <option value="total">{th ? 'รวมทั้งกลุ่ม' : 'Group total'}</option>
            <option value="person_day">{th ? 'ต่อคนต่อวัน' : 'Per person per day'}</option>
          </select>
        </label>
        <label className="col-span-2 grid min-w-0 gap-1 font-medium">
          {th ? 'วิธีเดินทาง' : 'Travel mode'}
          <select name="transport" defaultValue={trip.transport} className={control}>
            <option value="car">{th ? 'ขับรถเอง' : 'Self-drive'}</option>
            <option value="public">{th ? 'รถสาธารณะ' : 'Public transport'}</option>
          </select>
        </label>
        {!!stops?.length && <label className="col-span-2 flex min-h-[44px] items-center gap-3 rounded-xl border p-3">
          <input type="checkbox" name="omitStops" className="size-5 shrink-0"/>
          <span>{th ? 'ยอมรับแผนอื่นโดยไม่บังคับจุดแวะเหล่านี้' : 'Allow an alternative without these stops'} · {stops.join(', ')}</span>
        </label>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={!loaded || pending} className="min-h-[44px] w-full sm:w-auto sm:justify-self-start">
        {pending ? (th ? 'กำลังจัดแผน…' : 'Planning…') : editing ? (th ? 'ตรวจเงื่อนไขก่อนสร้างใหม่' : 'Review changes') : (th ? 'จัดแผนเที่ยว' : 'Create trip plan')}
      </Button>
    </form>
  );
}

type ReferenceProps = {
  th: boolean;
  detail?: AttractionDetail;
  loading: boolean;
  waypoint?: PlaceRef;
  added: boolean;
  limitReached: boolean;
  pending: boolean;
  onToggle: () => void;
};

export function TripReference({ th, detail, loading, waypoint, added, limitReached, pending, onToggle }: ReferenceProps) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} data-mascot-avoid="" className="trip-setup-theme rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm sm:p-5">
      <h2 id={heading} className="flex items-center gap-2 font-semibold">
        <MapPin aria-hidden className="size-4 shrink-0 text-primary" />
        {th ? 'สถานที่ที่สนใจ' : 'Destination context'}
      </h2>
      {loading ? (
        <p role="status" className="mt-2 text-muted-foreground">{th ? 'กำลังโหลดสถานที่อ้างอิง…' : 'Loading destination context…'}</p>
      ) : detail ? (
        <>
          <Link className="mt-1 inline-flex min-h-[44px] items-center break-words text-base font-semibold underline-offset-4 hover:underline focus-visible:underline" to={`/attraction/${encodeURIComponent(detail.id)}`}>
            {th ? detail.nameLocal || detail.name : detail.name}
          </Link>
          <p className="break-words text-muted-foreground">{th ? detail.province : detail.provinceEn || tripProvinceLabel(detail.province, false)}</p>
          {waypoint && <Button type="button" variant="outline" aria-pressed={added} disabled={pending || (!added && limitReached)}
            onClick={onToggle} className="mt-3 min-h-[44px] max-w-full whitespace-normal text-left aria-pressed:border-primary aria-pressed:bg-primary/10">
            {added ? (th ? 'เพิ่มแล้ว · นำจุดแวะออก' : 'Added · Remove stop') : (th ? 'เพิ่มเป็นจุดแวะที่สนใจ' : 'Request this stop')}
          </Button>}
          <p aria-live="polite" className="mt-2 text-muted-foreground">
            {!waypoint
              ? (th ? 'ยังเพิ่มจุดแวะไม่ได้เพราะจังหวัดนี้ไม่มีในรายการวางแผน' : 'This province is unavailable for planning.')
              : added
                ? (th ? 'เลือกเป็นจุดแวะที่อยากไปแล้ว ระบบจะแจ้งผลเมื่อจัดแผน' : 'Stop requested. Its status will appear with the plan.')
                : limitReached
                  ? (th ? 'รายการจุดแวะเต็มแล้ว นำจุดแวะอื่นออกก่อนเพิ่ม' : 'The stop list is full. Remove a stop before adding this one.')
                  : (th ? 'ระบบจะลองจัดจุดแวะนี้ตามเงื่อนไขทริป' : 'The planner will try to include this stop within your trip constraints.')}
          </p>
        </>
      ) : (
        <p role="status" className="mt-2 text-muted-foreground">{th ? 'โหลดสถานที่อ้างอิงไม่ได้ คุณยังเริ่มวางแผนได้ตามปกติ' : 'Destination context unavailable. You can still plan a trip.'}</p>
      )}
    </section>
  );
}
