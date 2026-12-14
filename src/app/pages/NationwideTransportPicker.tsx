import { useState } from 'react';
import { nationwideProvinces } from '@/shared/transport/nationwide';
import type { RouteChoice } from '@/shared/transport/routeBudget';
import TripTransportCosts from './TripTransportCosts';

export default function NationwideTransportPicker({th,onPlan,onChoose,selectedRouteId}:{th:boolean;onPlan?:(prompt:string)=>void;
 onChoose?:(choice:RouteChoice,options:RouteChoice[],origin:string,destination:string)=>void;selectedRouteId?:string}) {
 const [destination,setDestination]=useState('');
 const [origin,setOrigin]=useState('');
 const [open,setOpen]=useState(false);
 const language=th?'th':'en';
 const choices=nationwideProvinces.map(p=><option key={p.id} value={p.id}>{p.name[language]}</option>);
 const originName=nationwideProvinces.find(p=>p.id===origin)?.name[language]??'';
 const destinationName=nationwideProvinces.find(p=>p.id===destination)?.name[language]??'';
 const same=Boolean(origin&&destination===origin);
 return <details className="rounded-2xl border bg-card px-3 py-2 text-sm" onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary className="cursor-pointer py-1 font-semibold">{th?'ค้นเส้นทางทั่วไทย':'Find routes across Thailand'}</summary>
  {open&&<section aria-label={th?'ค้นเส้นทางระหว่างจังหวัด':'Find interprovince routes'} className="space-y-3 pt-2">
   <p className="text-xs text-muted-foreground">{th?'เลือกได้ครบ 77 จังหวัด ระบบแสดงเฉพาะช่วงที่มีข้อมูล และแยกลิงก์ให้เช็กรอบจริง':'Select from all 77 provinces. Only supported legs appear; use the links to check departures.'}</p>
   <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
    <label className="min-w-0">{th?'เลือกจังหวัดต้นทาง':'Select origin province'}<select className="mt-1 min-h-11 w-full rounded-lg border bg-background px-2 text-base" value={origin} onChange={e=>setOrigin(e.target.value)}>
     <option value="">{th?'เลือกต้นทาง':'Choose an origin'}</option>{choices}
    </select></label>
    <label className="min-w-0">{th?'เลือกจังหวัดปลายทาง':'Select destination province'}<select className="mt-1 min-h-11 w-full rounded-lg border bg-background px-2 text-base" value={destination} onChange={e=>setDestination(e.target.value)}>
     <option value="">{th?'เลือกปลายทาง':'Choose a destination'}</option>{choices}
    </select></label>
   </div>
   {same?<p role="status">{th?'เลือกคนละจังหวัดเพื่อค้นหาการเดินทางระหว่างจังหวัด':'Choose different provinces for an interprovince journey.'}</p>:
   origin&&destination&&<>
    <TripTransportCosts key={origin+':'+destination} th={th} destinationId={destination} suggestedOrigin={originName} defaultTransit fixedOrigin selectedRouteId={selectedRouteId}
     onSelectRoute={onChoose?(choice,options)=>onChoose(choice,options,origin.slice('province:'.length),destination.slice('province:'.length)):undefined}/>
    {onPlan&&<button type="button" className="min-h-11 rounded-lg border px-3 py-2"
     onClick={()=>onPlan(th?`จาก${originName} ไปเที่ยว${destinationName}`:`From ${originName} to ${destinationName}`)}>
     {th?'ใช้ต้นทางและปลายทางนี้ในแชต':'Use these places in chat'}
    </button>}
   </>}
  </section>}
 </details>;
}
