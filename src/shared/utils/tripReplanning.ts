import { openingWindows, type ScheduleBlock, type ScheduleDay, type optimizeItineraryDay } from './itinerarySchedule';

export type DaySchedule = ReturnType<typeof optimizeItineraryDay>;
export type ReplanEvent = { kind: 'closure' | 'rain' | 'budget' | 'preference' | 'delay'; stopId: string; minutes?: number };
export type ReplanResult = { ok: true; blocks: ScheduleBlock[]; removed: string[]; changed: string[] } |
  { ok: false; reason: 'date' | 'missing' | 'protected' | 'route' | 'hours' | 'time' | 'event' };
const REST_START=750, REST_END=795, END=1080;
const overlap=(a:ScheduleBlock,b:ScheduleBlock)=>a.start<b.end&&b.start<a.end;
const visits=(blocks:ScheduleBlock[])=>blocks.filter((b):b is Extract<ScheduleBlock,{kind:'visit'}>=>b.kind==='visit');
function localClock(now:number){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now));
 const part=(key:string)=>parts.find(p=>p.type===key)?.value??'';
 return {date:part('year')+'-'+part('month')+'-'+part('day'),minute:Number(part('hour'))*60+Number(part('minute'))};
}
export function proposeReplan(schedule:DaySchedule,day:ScheduleDay,event:ReplanEvent,protectedIds:readonly string[],now=Date.now()):ReplanResult{
 const fail=(reason:Extract<ReplanResult,{ok:false}>['reason']):ReplanResult=>({ok:false,reason});
 const clock=localClock(now);
 if(!schedule.date||schedule.day!==day.day||schedule.date<clock.date)return fail('date');
 const cutoff=schedule.date===clock.date?clock.minute:-1;
 const old=schedule.blocks;
 const ordered=visits(old);
 const target=ordered.find(v=>v.stop.id===event.stopId);
 if(!target)return fail('missing');
 const protectedVisit=(v:typeof target)=>protectedIds.includes(v.stop.id)||v.start<=cutoff;
 if(protectedVisit(target))return fail('protected');
 if(!['closure','rain','budget','preference','delay'].includes(event.kind))return fail('event');
 let blocks:ScheduleBlock[],removed:string[]=[],changed:string[]=[];
 if(event.kind==='delay'){
  const minutes=event.minutes;
  if(typeof minutes!=='number'||!Number.isInteger(minutes)||minutes<1||minutes>180)return fail('event');
  const affected=ordered.filter(v=>v.start>=target.start);
  if(affected.some(protectedVisit))return fail('protected');
  blocks=old.map(b=>b.kind!=='rest'&&b.start>=target.start?{...b,start:b.start+minutes,end:b.end+minutes}:b);
  changed=affected.map(v=>v.stop.id);
 }else{
  const idx=ordered.indexOf(target),previous=ordered[idx-1],next=ordered[idx+1];
  // The first attraction is not a verified origin for a different first stop.
  if(!previous&&next)return fail('route');
  const connected=old.filter(b=>(b.kind==='travel'&&(b.from.id===target.stop.id||b.to.id===target.stop.id))||(b.kind==='wait'&&(b.stop.id===target.stop.id||b.stop.id===next?.stop.id)));
  if(connected.some(b=>b.start<=cutoff))return fail('protected');
  blocks=old.filter(b=>b!==target&&!connected.includes(b));
  if(previous&&next){
   const leg=[...(day.legs??[]),...(day.scheduleLegs??[])].find(l=>l.from===previous.stop.id&&l.to===next.stop.id&&l.road?.status==='verified_route'&&typeof l.road.durationMinutes==='number'&&Number.isFinite(l.road.durationMinutes)&&l.road.durationMinutes>=0&&l.road.durationMinutes<=1440);
   if(!leg?.road||typeof leg.road.durationMinutes!=='number')return fail('route');
   const routeMinutes=Math.ceil(leg.road.durationMinutes),length=routeMinutes+10;
   let start=Math.max(previous.end,cutoff+1);
   if(start<REST_END&&start+length>REST_START)start=REST_END;
   if(start+length>next.start)return fail('time');
   blocks.push({kind:'travel',from:previous.stop,to:next.stop,routeMinutes,start,end:start+length});
  }
  removed=[target.stop.id];
 }
 blocks.sort((a,b)=>a.start-b.start||a.end-b.end);
 if(blocks.some((b,i)=>b.start<0||b.end>END||b.end<=b.start||blocks.slice(i+1).some(other=>overlap(b,other))))return fail('time');
 for(const v of visits(blocks)){
  if(!changed.includes(v.stop.id))continue;
  const hours=openingWindows(v.stop.openingHours,schedule.date,now);
  if(!hours?.some(([open,close])=>v.start>=open&&v.end<=close))return fail('hours');
 }
 return {ok:true,blocks,removed,changed};
}

export type AppliedRevision=Extract<ReplanResult,{ok:true}> & {day:number;kind:ReplanEvent['kind'];eventKey:string};
export function eventKey(day:number,date:string,event:ReplanEvent){
 return JSON.stringify([day,date,event.kind,event.stopId,event.kind==='delay'?event.minutes:null]);
}
export function revisedSchedules(original:DaySchedule[],history:readonly AppliedRevision[]):DaySchedule[]{
 return original.map(day=>{
  const latest=history.filter(r=>r.day===day.day).at(-1);
  return latest?{...day,blocks:latest.blocks}:day;
 });
}
// Retain untimed suggestions, remove only explicitly skipped stops, and order
// timed stops as shown in the revised schedule. Preserve full catalogue objects.
export function revisedItinerary<T extends ScheduleDay>(days:T[],history:readonly AppliedRevision[]):T[]{
 return days.map(day=>{
  const relevant=history.filter(r=>r.day===day.day);
  const latest=relevant.at(-1);
  if(!latest)return day;
  const removed=new Set(relevant.flatMap(r=>r.removed));
  const existing=(day.stops??[]).filter((s):s is NonNullable<typeof s>=>!!s&&!removed.has(s.id));
  const order=visits(latest.blocks).map(v=>v.stop.id);
  const sorted=[...order.flatMap(id=>existing.filter(s=>s.id===id)),...existing.filter(s=>!order.includes(s.id))];
  return {...day,stops:sorted};
 });
}
