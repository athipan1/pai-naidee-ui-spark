import TripFareCheck,{outboundLegs} from './TripFareCheck';
import { useId, useState, type FormEvent } from 'react';
import { makeRouteLedger, parseMoney, type RouteChoice, type RouteLedger } from '@/shared/transport/routeBudget';

const field = 'mt-1 w-full min-h-11 rounded-lg border bg-background px-3 text-base';
const primary = 'min-h-11 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50';

export default function TripRouteBudget({ people, th, choice, initialBudget, initialOutbound, ledger, arrival,
  onSave, onEdit, onContinue, pending, knownOutbound, cheaper, onChooseCheaper }: {
  people:number;
  th: boolean;
  choice: RouteChoice;
  initialBudget: number | null;
  initialOutbound: number | null;
  ledger: RouteLedger | null;
  arrival: string;
  onSave: (ledger: RouteLedger) => void;
  onEdit: () => void;
  onContinue: () => void;
  pending: boolean;
  knownOutbound?: number;
  cheaper?: {choice:RouteChoice;saving:number};
  onChooseCheaper?: () => void;
}) {
  const id = useId();
  const l = (thai: string, en: string) => th ? thai : en;
  const [budget, setBudget] = useState(initialBudget?.toString() ?? '');
  const [outbound, setOutbound] = useState(initialOutbound?.toString() ?? '');
  const [error, setError] = useState('');
  const money = (amount: number) => new Intl.NumberFormat(th ? 'th-TH' : 'en-TH', { maximumFractionDigits: 2 }).format(amount);
  const amountLabel = (amount: number) => l(`${money(amount)} บาท`, `${money(amount)} THB`);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const total = parseMoney(budget), fare = parseMoney(outbound);
    const updated = total === null || fare === null ? null : makeRouteLedger(total, fare);
    if (!updated || (choice.sellerFare && fare === 0)) {
      setError(choice.sellerFare && fare === 0
        ? l('กรอกยอดค่าเดินทางขาไปจริงที่มากกว่า 0 บาท', 'Enter the checked outbound fare greater than 0 THB.')
        : l('กรอกงบรวมมากกว่า 0 และค่าเดินทางที่เป็นตัวเลขไม่เกิน 500,000 บาท',
        'Enter a positive trip budget and a valid fare of up to 500,000 THB.'));
      return;
    }
    setError('');
    onSave(updated);
  }

  return <section aria-labelledby={id} className="min-w-0 space-y-3 rounded-2xl border border-teal-700/40 bg-card p-4 text-sm">
    <div>
      <h2 id={id} className="text-base font-semibold">{l('งบหลังเลือกเส้นทาง', 'Budget for the selected route')}</h2>
      <p className="text-muted-foreground">{choice.title}</p>
    </div>
    {!ledger&&choice.journey&&<TripFareCheck th={th} people={people} items={outboundLegs(choice.journey.legs,th)}
      pending={pending} onApply={amount=>{
       setOutbound(String(amount));
       const updated=makeRouteLedger(parseMoney(budget)??0,amount);
       if(updated){setError('');onSave(updated)}
       else setError(l('กรอกงบรวมแล้วกดบันทึก','Enter your trip budget and save.'));
      }}/>}
    {!ledger && <form onSubmit={save} className="space-y-3">
      <p className="text-muted-foreground">{l(
        'กรอกค่าเดินทางขาไปรวมทุกคนและทุกช่วงตามที่เช็กมา ระบบจะยังไม่หักงบจนกว่าจะได้ยอดครบ',
        'Enter the checked outbound fare for everyone and all legs. Nothing is deducted until the amounts are entered.',
      )}</p>
      {choice.sellerFare && <p className="text-xs text-muted-foreground">{l(
        'ใช้ยอดรวมขาไปหลังรวมค่าธรรมเนียม และนับเฉพาะผู้เดินทางในทริปนี้ ไม่ต้องรวมขากลับ',
        'Use the outbound total including fees for your group. Exclude return tickets.',
      )} <a href={choice.sellerFare.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">
        {l('กลับไปดูรอบและราคา', 'Return to departures and prices')} · {choice.sellerFare.name}
      </a></p>}
      {!!knownOutbound&&!choice.sellerFare&&<p>{l('ขาไปเฉพาะช่วงที่ทราบราคา','Known outbound legs only')}: {amountLabel(knownOutbound)} {l('(ประมาณ ยังไม่ได้หักจากงบ)','(estimate, not deducted yet)')}</p>}
      <label className="block">{l('งบรวมของทริป (บาท)', 'Total trip budget (THB)')}
        <input className={field} inputMode="decimal" value={budget} onChange={e => setBudget(e.target.value)} maxLength={16} required />
      </label>
      <label className="block">{l('ค่าเดินทางขาไปรวมทุกคน (บาท)', 'Outbound transport for everyone (THB)')}
        <input className={field} inputMode="decimal" value={outbound} onChange={e => setOutbound(e.target.value)} maxLength={16} required />
      </label>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <button type="submit" className={primary}>{l('บันทึกแล้วคำนวณงบ', 'Save and calculate budget')}</button>
    </form>}
    {ledger && <>
      <div aria-live="polite" className="space-y-1">
        <p>{l('งบรวม', 'Trip budget')}: {amountLabel(ledger.total)}</p>
        <p>{l('หักค่าเดินทางขาไป', 'Outbound transport deducted')}: {amountLabel(ledger.outbound)}{ledger.estimated ? l(' (ประมาณ)', ' (estimate)') : choice.sellerFare ? l(' (ยอดที่คุณกรอก)', ' (entered by you)') : null}</p>
        <p className="font-semibold">{ledger.balance < 0 ? l('เกินงบ', 'Over budget') : l('งบคงเหลือ', 'Budget left')}: {amountLabel(Math.abs(ledger.balance))}</p>
        <p className="text-xs text-muted-foreground">{l('ยอดที่หักเป็นเฉพาะขาไป ยังไม่รวมขากลับ', 'Only the outbound journey has been deducted, not the return.')}</p>
      </div>
      {cheaper&&onChooseCheaper&&<button type="button" className="min-h-11 rounded-lg border px-3 font-semibold" onClick={onChooseCheaper}>
       {l(`ลอง ${cheaper.choice.title} · ประหยัดประมาณ ${amountLabel(cheaper.saving)}`, `Try ${cheaper.choice.title} · save about ${amountLabel(cheaper.saving)}`)}
      </button>}
      {ledger.balance >= 0 ? <>
        <p className="font-medium">{l(`พอถึง${arrival}แล้วจะเที่ยวต่อยังไง?`, `How would you like to explore ${arrival} after arriving?`)}</p>
        <button type="button" className={primary} disabled={pending} onClick={onContinue}>
          {l('จัดแผนต่อด้วยงบที่เหลือ', 'Plan the rest with the remaining budget')}
        </button>
      </> : <p>{l('ปรับงบหรือเลือกเส้นทางอื่นก่อนจัดแผนต่อ', 'Adjust your budget or choose another route before continuing.')}</p>}
      <button type="button" className="block min-h-11 text-sm font-medium underline" onClick={onEdit}>
        {l('แก้งบหรือค่าเดินทาง', 'Edit budget or fares')}
      </button>
    </>}
    {!choice.sellerFare&&((!ledger&&knownOutbound)||ledger?.estimated)&&!!choice.fareSources?.length&&<ul className="space-y-1 text-xs">
     {choice.fareSources.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer" className="underline">{l('อ้างอิงราคา','Fare source')} · {source.name}</a></li>)}
    </ul>}
  </section>;
}
