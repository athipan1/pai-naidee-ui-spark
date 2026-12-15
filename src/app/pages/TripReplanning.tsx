import { useId,useState } from 'react';
import TripConditionHint from './TripConditionHint';
import { proposeReplan,eventKey,type DaySchedule,type ReplanEvent,type AppliedRevision } from '@/shared/utils/tripReplanning';
import type { ScheduleDay } from '@/shared/utils/itinerarySchedule';

const clock=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
export default function TripReplanning({days,schedule,th,history,onApply,onUndo}:{days:ScheduleDay[];schedule:DaySchedule[];th:boolean;history:readonly AppliedRevision[];onApply:(value:AppliedRevision)=>void;onUndo:()=>void}){
 const id=useId(),l=(a:string,b:string)=>th?a:b;
 const [dayNumber,setDay]=useState(0),[stopId,setStop]=useState(''),[kind,setKind]=useState<ReplanEvent['kind']>('closure'),[minutes,setMinutes]=useState('15'),[locked,setLocked]=useState<string[]>([]);
 const day=schedule.find(d=>d.day===dayNumber),original=days.find(d=>d.day===dayNumber);
 const visits=day?.blocks.flatMap(b=>b.kind==='visit'?[b]:[])??[];
 const selectedStop=visits.find(v=>v.stop.id===stopId)?.stop;
 const event:ReplanEvent={kind,stopId,minutes:Number(minutes)};
 const key=day?eventKey(day.day,day.date,event):'';
 const repeated=history.some(r=>r.eventKey===key);
 const proposal=day&&original&&stopId&&!repeated?proposeReplan(day,original,event,locked):null;
 const name=(p:{id:string;name?:string;nameLocal?:string})=>(th?p.nameLocal||p.name:p.name||p.nameLocal)||p.id;
 const reasons={date:l('เลือกวันเริ่มเที่ยวปัจจุบันหรืออนาคต','Choose a current or future trip date'),missing:l('ไม่พบกิจกรรม','Activity not found'),protected:l('กิจกรรมเริ่มแล้วหรือถูกล็อก','Activity has started or is locked'),route:l('ยังไม่มีเส้นทางเชื่อมที่ตรวจสอบได้ จึงไม่เปลี่ยนแผน','No verified connecting route; plan unchanged'),hours:l('ยังยืนยันเวลาเปิดสำหรับช่วงใหม่ไม่ได้','Opening hours for the new slot are unconfirmed'),time:l('เวลาใหม่ทับกิจกรรมอื่นหรือเกินเวลาที่กำหนด','New times overlap or exceed the day limit'),event:l('ระบุความล่าช้า 1–180 นาที','Enter a delay of 1–180 minutes')};
 return <section aria-labelledby={id} className="space-y-3 rounded-xl border bg-card p-3 text-sm">
  <h3 id={id} className="font-semibold">{l('ปรับแผนตามสถานการณ์ (ทดลอง)','Dynamic replanning (pilot)')}</h3>
  <p className="text-xs text-muted-foreground">{l('ใช้เหตุการณ์ที่คุณแจ้ง ไม่ใช่การตรวจอากาศหรือรถติดสด ปรับตารางและรายการสถานที่ ไม่ยืนยันเงินคืน ค่าเดินทาง หรือตั๋วใหม่','Uses your reported event, not live weather or traffic. Changes the schedule and stop list; no refunds, new costs or tickets are confirmed.')}</p>
  {history.length>0&&<div className="space-y-2">
   <p role="status">{l('จำนวนครั้งที่ปรับแผน','Applied revisions')}: {history.length}</p>
   <p className="text-xs">{l('ย้อนกลับการแก้ไขล่าสุดเพื่อดูอ้างอิงเท่านั้น ไม่ได้หมายความว่าเหตุการณ์หมดไป','Undo restores the previous schedule for reference only; it does not clear the reported disruption.')}</p>
   <button type="button" onClick={onUndo} className="min-h-11 rounded-lg border px-3">{l('ย้อนกลับครั้งล่าสุด','Undo last change')}</button>
  </div>}
  <>
   <label className="block">{l('วันที่ได้รับผลกระทบ','Affected day')}<select value={dayNumber||''} onChange={e=>{setDay(Number(e.target.value));setStop('');}} className="mt-1 min-h-11 w-full rounded-lg border bg-background px-2">
    <option value="">{l('เลือกวัน','Select day')}</option>{schedule.filter(d=>d.date&&d.blocks.some(b=>b.kind==='visit')).map(d=><option key={d.day} value={d.day}>{l('วันที่','Day')} {d.day} · {d.date}</option>)}
   </select></label>
   {day&&<>
    <label className="block">{l('กิจกรรมที่ได้รับผลกระทบ','Affected activity')}<select value={stopId} onChange={e=>setStop(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-background px-2"><option value="">{l('เลือกกิจกรรม','Select activity')}</option>{visits.map(v=><option key={v.stop.id} value={v.stop.id}>{clock(v.start)} · {name(v.stop)}</option>)}</select></label>
    <label className="block">{l('เหตุการณ์','Event')}<select value={kind} onChange={e=>setKind(e.target.value as ReplanEvent['kind'])} className="mt-1 min-h-11 w-full rounded-lg border bg-background px-2">
     <option value="closure">{l('สถานที่ปิด — ข้ามกิจกรรม','Closure — skip visit')}</option><option value="rain">{l('ฝนตก — ข้ามกิจกรรม','Rain — skip visit')}</option><option value="budget">{l('งบไม่พอ — ข้ามกิจกรรม','Budget — skip visit')}</option><option value="preference">{l('เปลี่ยนใจ — ข้ามกิจกรรม','Preference — skip visit')}</option><option value="delay">{l('ล่าช้า — เลื่อนกิจกรรม','Delay — shift visits')}</option>
    </select></label>
    {kind==='delay'&&<label className="block">{l('ล่าช้า (นาที)','Delay (minutes)')}<input type="number" min="1" max="180" value={minutes} onChange={e=>setMinutes(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-background px-2"/></label>}
    <fieldset className="space-y-1"><legend>{l('ล็อกกิจกรรมที่จองแล้ว / เสร็จแล้ว','Protect booked / completed activities')}</legend>{visits.map(v=><label key={v.stop.id} className="flex items-center gap-2 min-h-10"><input type="checkbox" checked={locked.includes(v.stop.id)} onChange={e=>setLocked(old=>e.target.checked?[...old,v.stop.id]:old.filter(x=>x!==v.stop.id))}/>{name(v.stop)}</label>)}</fieldset>
   </>}
   {selectedStop&&day&&<TripConditionHint key={day.date+':'+selectedStop.id} stop={selectedStop} date={day.date} th={th} onClosure={()=>setKind('closure')}/>}
   {repeated&&<p role="status">{l('เหตุการณ์นี้ถูกใช้ปรับแผนแล้ว','This event has already been applied.')}</p>}
   {proposal&&<div aria-live="polite" className="space-y-2 rounded-lg border p-2">
    {proposal.ok===false?<p>{reasons[proposal.reason]}</p>:<>
     <p className="font-medium">{l('ข้อเสนอปรับตาราง','Proposed schedule')}</p>
     {visits.filter(v=>proposal.removed.includes(v.stop.id)).map(v=><p key={v.stop.id}>{l('ข้าม','Skip')}: {name(v.stop)} · {clock(v.start)}</p>)}
     {proposal.blocks.flatMap(b=>b.kind==='visit'&&proposal.changed.includes(b.stop.id)?[<p key={b.stop.id}>{name(b.stop)}: {clock(visits.find(v=>v.stop.id===b.stop.id)!.start)} → {clock(b.start)}</p>]:[])}
     <p className="text-xs">{l('วันอื่นคงเดิม งบเดิมยังถูกกันไว้จนกว่าจะตรวจค่าใช้จ่ายและเงินคืน','Other days stay unchanged. Original costs remain reserved until charges and refunds are checked.')}</p>
     <button type="button" onClick={()=>{if(!day||!original||repeated)return;const current=proposeReplan(day,original,event,locked);if(current.ok){onApply({...current,day:day.day,kind,eventKey:key});setStop('');}}} className="min-h-11 w-full rounded-lg bg-teal-700 text-white font-semibold px-2">{l('ยืนยันใช้ตารางใหม่','Apply revised schedule')}</button>
    </>}
   </div>}
  </>
 </section>;
}
