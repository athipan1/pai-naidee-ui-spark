import { useQuery } from '@tanstack/react-query';
import { conditionSignal,pilotPlace } from '@/shared/utils/tripConditionEvent';
import type { ScheduleStop } from '@/shared/utils/itinerarySchedule';

export default function TripConditionHint({stop,date,th,onClosure}:{stop:ScheduleStop;date:string;th:boolean;onClosure:()=>void}){
 const place=pilotPlace(stop),l=(a:string,b:string)=>th?a:b;
 const query=useQuery({queryKey:['replan-condition',place,date],enabled:false,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{
  if(!place)throw Error('unsupported');
  const response=await fetch('/api/travel/conditions?'+new URLSearchParams({place,date}),{signal});
  if(!response.ok)throw Error('unavailable');
  return await response.json() as unknown;
 }});
 if(!place||!date)return null;
 const value=conditionSignal(query.data,place,date);
 return <div className="space-y-2 rounded-lg border p-2 text-xs">
  <p>{l('ตรวจข้อมูลจุดนำร่องจาก Phase 8 เฉพาะสถานที่และวันที่นี้','Check Phase 8 pilot evidence for this exact site and date.')}</p>
  <button type="button" disabled={query.isFetching} onClick={()=>void query.refetch()} className="min-h-11 rounded-lg border px-3">{l('ตรวจสถานการณ์','Check conditions')}</button>
  {query.isFetching&&<p role="status">{l('กำลังตรวจข้อมูล','Checking')}</p>}
  {query.isError&&<p role="status">{l('ยังตรวจข้อมูลไม่ได้ ใช้เหตุการณ์ที่คุณแจ้งแทนได้','Conditions unavailable. You can still report an event.')}</p>}
  {query.isSuccess&&!query.isFetching&&<div aria-live="polite" className="space-y-2">
   {value.kind==='closure'?<>
    <p>{l('พบประกาศปิดทั้งจุดที่ตรงกับวันเดินทาง','A verified site closure matches this date.')}</p>
    <a href={value.source} className="underline" target="_blank" rel="noopener noreferrer">{l('ประกาศทางการ','Official notice')}</a>
    <p>{l('ตรวจเมื่อ','Reviewed')} {value.checkedAt}</p>
    <button type="button" className="min-h-11 rounded-lg border px-3" onClick={()=>{if(conditionSignal(query.data,place,date).kind==='closure')onClosure();else void query.refetch();}}>{l('สร้างข้อเสนอจากประกาศปิด','Propose a change from closure')}</button>
   </>:value.kind==='rain'?<>
    <p>{l('มีฝนในบางช่วงที่พยากรณ์ ไม่ได้ยืนยันว่าพื้นที่ปิดหรือไม่ปลอดภัย','Rain is forecast in some periods; this does not confirm closure or unsafe conditions.')}</p>
    <a className="underline" href="https://api.met.no/weatherapi/locationforecast/2.0/documentation" target="_blank" rel="noopener noreferrer">MET Norway</a>{' · '}<a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
   </>:<p>{l('ยังไม่พบเหตุที่ยืนยันได้สำหรับปรับแผน ไม่ใช่การรับรองว่าเปิดหรือปลอดภัย','No confirmed disruption for replanning; this does not establish opening or safety.')}</p>}
  </div>}
 </div>;
}
