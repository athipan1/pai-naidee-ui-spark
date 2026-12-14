import { useId } from 'react';
import { Link } from 'react-router-dom';
import { expenseKeys, expenseLabels, tripExpenseLedger, type AdmissionLine, type ExpenseInputs, type FreeAlternative } from '@/shared/transport/tripExpenses';

type Props={
 th:boolean; total:number; outbound:number|null; outboundEstimated:boolean; allowManualOutbound:boolean; inputs:ExpenseInputs;
 admissions:AdmissionLine[]; freeAlternatives:FreeAlternative[]; hasPlan:boolean; pending:boolean;
 onChange:(inputs:ExpenseInputs)=>void; onFreePlan:()=>void; onShorterTrip:()=>void; days:number|null;
};
function https(value?:string){
 if(!value)return undefined;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}
}

export default function TripExpenseBudget({th,total,outbound,outboundEstimated,allowManualOutbound,inputs,admissions,freeAlternatives,hasPlan,pending,onChange,onFreePlan,onShorterTrip,days}:Props){
 const id=useId(),language=th?'th':'en';
 const l=(thai:string,en:string)=>th?thai:en;
 const label=(value:number)=>new Intl.NumberFormat(th?'th-TH':'en-TH',{maximumFractionDigits:2}).format(value)+(th?' บาท':' THB');
 const usableInputs=allowManualOutbound?inputs:{...inputs,outbound:undefined};
 const ledger=tripExpenseLedger(total,outbound,usableInputs,admissions,hasPlan);
 // Do not imply that a free admission can offset costs already above the cap.
 const tryFree=ledger.overBudget&&!ledger.fixedOver&&hasPlan&&ledger.admissionSubtotal>0;
 const isUnknown=ledger.missing.length>0;
 const status=ledger.overBudget?l('เกินงบจากยอดที่ทราบ','Known charges exceed the budget'):
   isUnknown?l('ยังสรุปงบทั้งทริปไม่ได้','Trip total is not complete'):l('อยู่ในงบตามยอดที่กรอกและข้อมูลอ้างอิง','Within budget using entered costs and sources');
 return <section aria-labelledby={id} className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
  <div>
   <h2 id={id} className="font-semibold">{l('งบทริปตามรายการ','Itemized trip budget')}</h2>
   <p className="text-xs text-muted-foreground">{l('ยอดสำหรับทุกคนทั้งทริป ไม่ใช่ราคาจอง','Group totals for the whole trip, not booking quotes.')}</p>
  </div>
  <div aria-live="polite" className="space-y-1 rounded-xl bg-muted p-3">
   <p>{l('งบที่ตั้งไว้','Budget limit')}: {label(total)}</p>
   <p>{l('ยอดที่ทราบแล้ว','Known subtotal')}: {label(ledger.known)}</p>
   <p className="font-semibold">{status}</p>
   {ledger.overBudget?<p>{l('ต้องลดอย่างน้อย','Minimum reduction')}: {label(-ledger.balance)}</p>:
    <p>{isUnknown?l('ส่วนต่างก่อนรายการที่ยังไม่ทราบ','Remaining before unknown charges'):l('งบคงเหลือ','Budget remaining')}: {label(ledger.balance)}</p>}
  </div>
  <dl className="space-y-1 break-words">
   <div className="flex justify-between gap-2"><dt>{l('ค่าเดินทางขาไป','Outbound transport')}</dt>
    <dd>{ledger.outboundCost===null?l('ยังไม่ทราบ','Unknown'):label(ledger.outboundCost)+(outboundEstimated?l(' (ประมาณ)',' (estimate)'):l(' (คุณกรอก)',' (entered)'))}</dd></div>
   {expenseKeys.filter(key=>key!=='admissions'&&key!=='outbound').map(key=><div className="flex justify-between gap-2" key={key}><dt>{expenseLabels[key][language]}</dt>
    <dd>{ledger.extras[key]===null?l('ยังไม่ทราบ','Unknown'):label(ledger.extras[key]!)+l(' (คุณกรอก)',' (entered)')}</dd></div>)}
   <div className="flex justify-between gap-2"><dt>{l('ค่าเข้าชม','Admission')}</dt>
    <dd>{ledger.missing.includes('admissions')&&!admissions.some(item=>item.amount!==null)?l('ยังไม่ทราบ','Unknown'):
     label(ledger.admissionSubtotal)+(ledger.hasManualAdmission?l(' (คุณกรอก)',' (entered)'):ledger.missing.includes('admissions')?l(' (รวมเฉพาะที่ทราบ)',' (known only)'):l(' (ตามแหล่งอ้างอิง)',' (sourced)'))}</dd></div>
  </dl>
  {!ledger.hasManualAdmission&&admissions.length>0&&<details className="rounded-lg border px-3 py-2">
   <summary className="cursor-pointer font-medium">{l('ดูค่าเข้าแต่ละสถานที่','View admission by place')}</summary>
   <ul className="mt-2 divide-y">
    {admissions.map(line=><li className="py-2" key={line.id}>
     <p>{line.name}: {line.amount===null?l('ยังไม่ทราบ','Unknown'):line.amount===0?l('เข้าฟรี','Free admission'):label(line.amount)}</p>
     {https(line.sourceUrl)&&<a className="text-xs underline" target="_blank" rel="noreferrer" href={https(line.sourceUrl)}>{l('แหล่งอ้างอิง','Source')}{line.checkedAt?' · '+line.checkedAt.slice(0,10):''}</a>}
    </li>)}
   </ul>
  </details>}
  <details className="rounded-lg border px-3 py-2">
   <summary className="cursor-pointer font-medium">{l('กรอกค่าใช้จ่ายที่เช็กมาเอง','Enter costs you checked')}</summary>
   <p className="my-2 text-xs text-muted-foreground">{l('กรอกยอดรวมหรือประมาณการที่เช็กเอง เว้นว่างถ้ายังไม่ทราบ ใส่ 0 เฉพาะรายการที่ไม่มีค่าใช้จ่าย','Enter checked totals or your own estimates. Leave unknowns blank. Use 0 only for costs you won’t have.')}</p>
   <fieldset disabled={pending} className="grid gap-2 sm:grid-cols-2">
    {expenseKeys.filter(key=>key!=='outbound'||allowManualOutbound).map(key=><label key={key} className="block">{expenseLabels[key][language]}
     <input inputMode="decimal" maxLength={16} value={inputs[key]??''} placeholder={l('ยังไม่ทราบ','Unknown')}
      aria-invalid={Boolean(inputs[key]&&ledger.extras[key]===null)}
      onChange={ev=>onChange({...inputs,[key]:ev.target.value})}
      className="mt-1 min-h-11 w-full rounded-lg border bg-background px-3 text-base"/>
    </label>)}
   </fieldset>
   {Object.entries(usableInputs).some(([k,v])=>v&&ledger.extras[k as keyof ExpenseInputs]===null)&&<p role="status" className="text-xs">{l('กรอกจำนวนเงินไม่เกิน 500,000 บาท รายการที่ยังไม่ถูกต้องจะไม่ถูกนำไปรวม','Enter no more than 500,000 THB. Invalid amounts are not included.')}</p>}
  </details>
  {ledger.overBudget&&<div aria-label={l('ทางเลือกเมื่องบไม่พอ','Options when over budget')} className="space-y-2">
   <p>{ledger.fixedOver?l('ค่าใช้จ่ายที่ทราบนอกเหนือจากค่าเข้าก็เกินงบแล้ว ลองเปลี่ยนเส้นทาง ปรับค่าที่พัก หรือระยะทริปก่อน','Known non-admission costs already exceed the budget. Change the route, accommodation or trip length first.'):
    l('ลองใช้แผนที่ไม่เสียค่าเข้าชมเพื่อลดยอดที่ทราบ แต่ยังต้องเช็กค่าใช้จ่ายที่เหลือ','Try a plan with no admission charges, then check the remaining costs.')}</p>
   {tryFree&&<button className="min-h-11 rounded-lg border px-3 font-semibold" type="button" disabled={pending} onClick={onFreePlan}>{l('จัดแผนใหม่โดยเน้นที่เข้าฟรี','Replan with free admission')}</button>}
   {tryFree&&freeAlternatives.length>0&&<ul className="list-disc pl-5">{freeAlternatives.map(place=><li key={place.id}>
    <Link className="underline" to={'/attraction/'+encodeURIComponent(place.id)}>{place.name}</Link>
    {https(place.sourceUrl)&&<> · <a className="text-xs underline" href={https(place.sourceUrl)} target="_blank" rel="noreferrer">{l('แหล่งอ้างอิง','Source')}</a></>}
   </li>)}</ul>}
   {(days??0)>1&&<button type="button" disabled={pending} onClick={onShorterTrip} className="min-h-11 rounded-lg border px-3">{l('ลองลดทริปลง 1 วัน','Try one fewer day')}</button>}
  </div>}
 </section>;
}
