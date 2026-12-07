import { parseMoney, type RouteChoice } from './routeBudget';

export type AdmissionLine = { id:string; name:string; amount:number|null; sourceUrl?:string; checkedAt?:string };
export type FreeAlternative = { id:string; name:string; sourceUrl:string; checkedAt:string };
export type AdmissionBudget = {
  method:'itemized'; admissions:AdmissionLine[]; freeAlternatives?:FreeAlternative[];
};

export const expenseKeys=['outbound','returnTransport','localTransport','accommodation','meals','admissions'] as const;
export type ExpenseKey=typeof expenseKeys[number];
export type ExpenseInputs=Partial<Record<ExpenseKey,string>>;
export const expenseLabels:Record<ExpenseKey,{th:string;en:string}>={
  outbound:{th:'ค่าเดินทางขาไปที่เช็กเอง',en:'Outbound transport you checked'},
  returnTransport:{th:'ค่าเดินทางขากลับ',en:'Return transport'},
  localTransport:{th:'ค่าเดินทางในพื้นที่',en:'Local transport'},
  accommodation:{th:'ค่าที่พักทุกคืน',en:'Accommodation for all nights'},
  meals:{th:'ค่าอาหารทั้งทริป',en:'Meals for the whole trip'},
  admissions:{th:'ค่าเข้าที่เช็กเอง',en:'Admission you checked'},
};

const satang=(n:number)=>Math.round(n*100);
export const moneySum=(values:readonly (number|null)[])=>values.reduce<number>((sum,n)=>sum+(n===null?0:satang(n)),0)/100;

export function tripExpenseLedger(total:number,outbound:number|null,inputs:ExpenseInputs,admissions:AdmissionLine[],hasPlan:boolean) {
 const extras=Object.fromEntries(expenseKeys.map(key=>[key,parseMoney(inputs[key]??'')])) as Record<ExpenseKey,number|null>;
 const items=admissions.filter((line,index)=>admissions.findIndex(p=>p.id===line.id)===index);
 const admissionUnknown=extras.admissions===null&&(!hasPlan||!items.length||items.some(line=>line.amount===null));
 const admissionSubtotal=extras.admissions??moneySum(items.map(line=>line.amount));
 const outboundCost=outbound??extras.outbound;
 const fixed=moneySum([outboundCost,...expenseKeys.filter(key=>key!=='admissions'&&key!=='outbound').map(key=>extras[key])]);
 const known=moneySum([fixed,admissionSubtotal]);
 const balance=(satang(total)-satang(known))/100;
 const missing=expenseKeys.filter(key=>key==='admissions'?admissionUnknown:key==='outbound'?outboundCost===null:extras[key]===null);
 return {extras,outboundCost,admissionSubtotal,fixed,known,balance,missing,overBudget:balance<0,
   fixedOver:fixed>total,hasManualAdmission:extras.admissions!==null};
}

export function cheaperRoute(current:RouteChoice,options:RouteChoice[],people:number,currentOutbound:number|null) {
 if(currentOutbound===null||!Number.isInteger(people)||people<1)return null;
 const comparable=options.flatMap(choice=>choice.id===current.id||choice.estimatePerPerson===null?[]
  : [{choice,total:moneySum(Array.from({length:people},()=>choice.estimatePerPerson))}])
  .filter(option=>option.total<currentOutbound).sort((a,b)=>a.total-b.total)[0];
 return comparable?{...comparable,saving:(satang(currentOutbound)-satang(comparable.total))/100}:null;
}

export function readAdmissionLines(
 days:readonly {stops?:readonly ({id:string;name?:string;nameLocal?:string}|null)[]}[],
 quote?:Partial<AdmissionBudget>,
):AdmissionLine[]{
 const reported=quote?.method==='itemized'&&Array.isArray(quote.admissions)?quote.admissions:[];
 const seen=new Set<string>();
 return days.flatMap(day=>(day.stops??[]).flatMap(stop=>{
  if(!stop||!stop.id||seen.has(stop.id))return [];
  seen.add(stop.id);
  const line=reported.find(item=>item?.id===stop.id);
  const sourceUrl=line?.sourceUrl;
  let sourceOkay=false;
  try{const u=new URL(sourceUrl??'');sourceOkay=u.protocol==='https:'&&!u.username&&!u.password;}catch{/* unpriced */}
  const valid=sourceOkay&&typeof line?.amount==='number'&&Number.isFinite(line.amount)&&line.amount>=0&&line.amount<=5000000;
  return [{id:stop.id,name:stop.nameLocal||stop.name||stop.id,amount:valid?line!.amount:null,
   ...(valid?{sourceUrl,checkedAt:line!.checkedAt}: {})}];
 }));
}
