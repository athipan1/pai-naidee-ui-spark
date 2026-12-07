import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useAttractionDetail } from '@/shared/hooks/useAttractionQueries';
import { ArrowLeft, Send, Sparkles, LoaderCircle, Plus, Bot, UserRound } from 'lucide-react';
import { getRailwayPlaceFacets } from '@/services/railway-api.service';
import { parseTripIntent, type TripIntent } from '@/shared/utils/tripIntent';
import TripTimelineMap from './TripTimelineMap';
import TripKnowledgePanel, { TripCatalogueReferences } from './TripKnowledgePanel';
import { transportGraph } from '@/shared/transport/hubSeed';
import { transportContext } from '@/shared/transport/transportIntent';
import TripTransportCosts from './TripTransportCosts';
import TripRouteBudget from './TripRouteBudget';
import { makeRouteLedger, type RouteChoice, type RouteLedger } from '@/shared/transport/routeBudget';
import type { TripStop } from '@/shared/utils/tripPlanner';
import type { AttractionDetail } from '@/shared/types/attraction';

import { getPlannerDraft, type PlannerStatus } from '@/components/mascot/mascotState';

interface Props { currentLanguage: 'th' | 'en'; onMascotStatus?: (status: PlannerStatus) => void }
type TripPlanPlace = Pick<AttractionDetail, 'id' | 'coordinates' | 'description'> & Partial<AttractionDetail>;
type TripPlanResponse = {
  province: string;
  days?: Array<{ day: number; stops?: Array<TripPlanPlace | null> }>;
  completeness?: { status: string; requestedDays: number; plannedDays: number };
  provider?: string;
  catalogueEvidence?: Array<{id:string;name:string;nameLocal:string;province:string;sourceUrl?:string|null;verifiedAt?:string|null}>;
  recovery?: { googlePlacesUsed?: boolean; sources?: Record<string, string> };
  budget?: { estimatedTotal: number };
};
type BasicTripPlanResponse = {
  status: string;
  stops?: Array<{ day: number; place: TripPlanPlace }>;
};
type SelectedRoute = { choice: RouteChoice; initialBudget: number | null; initialOutbound: number | null; ledger: RouteLedger | null };
type Message = { id: number; role: 'user' | 'assistant'; text: string; plan?: TripPlanResponse };
const API='https://painaidee-api-production.up.railway.app';
const money=(n:number)=>'฿'+n.toLocaleString('th-TH');
const missingPrompt=(intent:TripIntent,th:boolean)=>{
  if(!intent.province)return th?'อยากไปเที่ยวจังหวัดไหนครับ?':'Which province would you like to visit?';
  if(!intent.days||intent.days>5)return th?'อยากเที่ยวกี่วันครับ? (1–5 วัน)':'How many days? (1–5)';
  if(intent.totalBudget===null)return th?'ตั้งงบประมาณรวมไว้กี่บาทครับ?':'What is your total budget in baht?';
  if(intent.issues.length)return intent.issues.join(' · ');
  return '';
};
function planStops(plan: TripPlanResponse): TripStop[] {
 return (plan?.days??[]).flatMap(day=>(day.stops??[]).flatMap((stop,index)=>{
  if(!stop?.coordinates||!stop?.id)return [];
  const place={...stop,name:stop.name||stop.nameLocal||'สถานที่ท่องเที่ยว',nameLocal:stop.nameLocal||stop.name||'สถานที่ท่องเที่ยว',province:stop.province||plan.province,category:stop.category||'Place',rating:stop.rating||0,reviewCount:stop.reviewCount||0,images:stop.images||[],tags:stop.tags||[]};
  return [{place,day:day.day,order:index+1}];
 }));
}
export default function TripPlanner({currentLanguage,onMascotStatus}:Props){
 const th=currentLanguage==='th';
 const [searchParams]=useSearchParams();
 const location=useLocation();
 const referenceId=searchParams.get('place') || undefined;
 const reference=useAttractionDetail(referenceId,{refetchInterval:false});
 const referenceApplied=useRef(false);
 const composer=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{
  if(location.state && typeof location.state==='object' &&
     Object.prototype.hasOwnProperty.call(location.state,'mascotTripDraft')) {
   composer.current?.focus({preventScroll:true});
  }
 },[location.key,location.state]);
 const [draft,setDraft]=useState(()=>getPlannerDraft(location.state));
 const [messages,setMessages]=useState<Message[]>([]);
 const [pending,setPending]=useState(false);
 const request=useRef<AbortController | null>(null);
 useEffect(()=>()=>{
  const active=request.current;
  request.current=null;
  active?.abort();
 },[]);
 const [mascotStatus,setMascotStatus]=useState<PlannerStatus>('idle');
 const appliedHandoff=useRef(location.key);
 useEffect(()=>{
  if(appliedHandoff.current===location.key)return;
  appliedHandoff.current=location.key;
  const text=getPlannerDraft(location.state);
  if(text)setDraft(text);
 },[location.key,location.state]);
 useEffect(()=>{onMascotStatus?.(mascotStatus);},[mascotStatus,onMascotStatus]);
 useEffect(()=>()=>onMascotStatus?.('idle'),[onMascotStatus]);
 const [context,setContext]=useState('');
 const [selectedRoute,setSelectedRoute]=useState<SelectedRoute | null>(null);
 const bottom=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!reference.data || referenceApplied.current)return;
  referenceApplied.current=true;
  const place=reference.data;
  const text=th?`อยากเที่ยว${place.province} โดยสนใจ ${place.nameLocal || place.name}`:`Plan a trip in ${place.provinceEn || place.province}, interested in ${place.name}`;
  setDraft(previous=>previous || text);
 },[reference.data,th]);
 const facets=useQuery({queryKey:['places','facets'],queryFn:({signal})=>getRailwayPlaceFacets(signal),staleTime:300000});
 useEffect(()=>{
  // Effects must return only a cleanup function or undefined. Some browser
  // implementations return a non-function value from scrollIntoView; returning
  // it implicitly makes React try to call that value on the next chat update.
  try{
   bottom.current?.scrollIntoView({behavior:'smooth',block:'end'});
  }catch{
   // Scrolling is optional; a browser quirk must never crash the chat.
  }
 },[messages,pending,selectedRoute]);
 const add=(role:Message['role'],text:string,plan?:TripPlanResponse)=>setMessages(m=>[...m,{id:Date.now()+Math.random(),role,text,plan}]);
 const userMessages=messages.filter(message => message.role === 'user').map(message => message.text);
 const transport=transportContext(userMessages);
 const parseRequest=(text:string, destinationHint?:string)=>{
   const provinces=facets.data?.provinces??[];
   const dest=destinationHint ?? transportContext([text]).destination;
   const target=dest ? transportGraph.destinations[dest]?.province : undefined;
   // The verified POI's province takes priority over a province named as where the trip starts.
   return target && provinces.includes(target)
     ? parseTripIntent(`${text} ${target}`,[target])
     : parseTripIntent(text,provinces);
 };
 const selectRoute=(choice:RouteChoice)=>{
   if (selectedRoute?.choice.id===choice.id) {
     bottom.current?.scrollIntoView({behavior:'smooth',block:'end'});
     return;
   }
   // Stop a pre-selection plan from rendering later with the old unallocated budget.
   const active=request.current;
   request.current=null;
   active?.abort();
   setPending(false);
   setMascotStatus('idle');
   const details=parseRequest(context,choice.destinationId);
   const initialBudget=selectedRoute?.ledger?.total ?? details.totalBudget;
   const initialOutbound=choice.estimatePerPerson!==null && details.people>=1 && details.people<=10
     ? choice.estimatePerPerson * details.people : null;
   setSelectedRoute({
     choice,initialBudget,initialOutbound,
     ledger: initialBudget!==null && initialOutbound!==null ? makeRouteLedger(initialBudget,initialOutbound,true) : null,
   });
 };
 const submit=async(textOverride?:string)=>{
  const value=(textOverride??draft).trim();
  if(!value||request.current||facets.isLoading)return;
  const nextTransport=transportContext([...userMessages,value]);
  const sameTrip=nextTransport.destination===transport.destination && nextTransport.origin===transport.origin;
  const ride=sameTrip ? selectedRoute : null;
  if (!sameTrip && selectedRoute) setSelectedRoute(null);
  if (ride && !ride.ledger) {
   add('assistant',th?'บันทึกงบและค่าเดินทางขาไปในการ์ดก่อนนะครับ แล้วค่อยจัดแผนจากงบที่เหลือ':'Save the outbound fare and budget in the card before planning with the balance.');
   return;
  }
  setDraft('');add('user',value);setMascotStatus('idle');
  // Follow-up answers fill missing slots; a new full request starts a new plan.
  const incoming=parseRequest(value);
  const full=!ride && incoming.province && incoming.days?value:[context,value].filter(Boolean).join(' ');
  const parsed=ride ? parseRequest(full,ride.choice.destinationId) : full===value?incoming:parseRequest(full,nextTransport.destination);
  const balance=ride?.ledger?.balance;
  if (balance!==undefined) {
   if (balance < 500*Math.max(parsed.days,1)*parsed.people) {
    add('assistant',th?'งบที่เหลือหลังหักขาไปยังไม่พอกับจำนวนวันและคนที่ระบุ ลองลดวัน แก้งบ หรือเลือกเส้นทางอื่นครับ':'The balance after outbound transport is too low for the trip length and party. Adjust it before continuing.');
    return;
   }
   parsed.totalBudget=balance;
   parsed.issues=parsed.issues.filter(issue=>!issue.includes('งบรวม'));
   // Intercity transit does not imply hiring a car after arrival.
   parsed.transport=/(?:เช่ารถ|ขับรถเที่ยว|rent a car|self-drive)/i.test(full) ? 'car' : 'public';
  }
  setContext(full);
  const question=missingPrompt(parsed,th);
  if(question){add('assistant',question);return;}
  const message=balance===undefined ? full : (
    `Remaining trip budget: ${balance} THB (outbound journey already deducted; ignore previous budget amounts). ` +
    full.slice(-390)
  ).slice(0,500);
  const controller=new AbortController();
  request.current=controller;
  setPending(true);setMascotStatus('thinking');
  try{
   const timeout=setTimeout(()=>controller.abort(),65000);
   let result: TripPlanResponse | null = null;let usedFallback=false;
   try{
    const response=await fetch(API+'/api/ai/trip-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,province:parsed.province,days:parsed.days,people:parsed.people,budget:parsed.totalBudget,transport:parsed.transport}),signal:controller.signal});
    if(response.ok)result=await response.json();
    else{
     const body=await response.json().catch(()=>({}));
     if(response.status===429)throw Error(th?'มีคำขอมากเกินไป กรุณารอสักครู่':'Too many requests. Please wait.');
     if(response.status>=500||response.status===422){usedFallback=true;}else throw Error(body.error||'Unable to plan this trip');
    }
    if(usedFallback){
     const fallback=await fetch(API+'/api/trips/basic-road-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({province:parsed.province,days:parsed.days,transport:parsed.transport,maxRoadMinutes:parsed.avoidLongDrives?45:90}),signal:controller.signal});
     if(!fallback.ok)throw Error(th?`ยังไม่มีสถานที่หรือเส้นทางที่ตรวจสอบได้ครบสำหรับ ${parsed.province} ลองเปลี่ยนจังหวัดหรือปรับเงื่อนไขการเดินทาง`:`There are not enough verified places or roads for ${parsed.province}. Try another province or adjust your constraints.`);
     const basic: BasicTripPlanResponse = await fallback.json();
     result={province:parsed.province,days:Array.from({length:parsed.days},(_,i)=>({day:i+1,stops:(basic.stops||[]).filter(s=>s.day===i+1).map(s=>s.place)})),completeness:{status:basic.status,requestedDays:parsed.days,plannedDays:new Set((basic.stops||[]).map(s=>s.day)).size},provider:'smart_fallback',budget:{estimatedTotal:parsed.totalBudget}};
    }
   }finally{clearTimeout(timeout);}
   if(request.current!==controller)return;
   setMascotStatus(result?.days?.some(day=>day.stops?.some(Boolean))?'success':'idle');
   const complete=result?.completeness?.status==='complete';
   const source=usedFallback||result?.provider==='smart_fallback'?(th?'Smart Planner สร้างแผนจากสถานที่และเส้นทางที่ตรวจสอบได้':'Smart Planner used checked destinations and roads'):result?.recovery?.googlePlacesUsed?(th?'AI + Smart Planner เสริมสถานที่จาก Google Maps':'AI + Smart Planner supplemented by Google Maps'):result?.recovery?(th?'AI + Smart Planner เติมเฉพาะส่วนที่ขาด':'AI + Smart Planner filled missing parts'):(th?'AI จัดแผนและตรวจเงื่อนไขแล้ว':'AI planned and checked the trip');
   add('assistant',`${source}\n${complete?(th?'จัดแผนครบตามจำนวนวันที่ขอ':'All requested days planned'):(th?'แผนบางส่วน: ยังมีวันที่หรือเส้นทางที่ตรวจสอบไม่ครบ':'Partial plan: some days or roads remain unverified')}\n${parsed.province} · ${parsed.days} ${th?'วัน':'days'} · ${money(parsed.totalBudget!)} ${balance===undefined?(th?'งบที่ระบุ':'requested budget'):(th?'งบหลังหักค่าเดินทางขาไป':'budget after outbound travel')}`,result);
  }catch(error){if(request.current!==controller)return;setMascotStatus('error');setDraft(previous=>previous||value);setContext(context);add('assistant',error instanceof Error&&error.name==='AbortError'?(th?'การสร้างแผนใช้เวลานานเกินไป กรุณาลองใหม่':'Request timed out. Please retry.'):(error instanceof Error?error.message:(th?'เกิดข้อผิดพลาด กรุณาลองใหม่':'Something went wrong.')));}
  finally{
   if(request.current===controller){request.current=null;setPending(false);}
  }
 };
 const resetChat=()=>{
  const active=request.current;
  request.current=null;
  active?.abort();
  setPending(false);
  setMessages([]);
  setContext('');
  setSelectedRoute(null);
  setDraft('');
  setMascotStatus('idle');
 };
 return <div className="relative flex h-[100dvh] min-h-0 w-full max-w-full min-w-0 flex-col overflow-hidden bg-background">
  <header className="z-20 flex w-full min-w-0 shrink-0 items-center gap-2 border-b bg-background/95 px-3 py-3 backdrop-blur sm:gap-3 sm:px-4">
   <Link to="/" aria-label={th?'กลับหน้าแรก':'Home'} className="shrink-0 rounded-full p-2 hover:bg-muted"><ArrowLeft className="h-5 w-5"/></Link>
   <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-500/15 text-teal-500"><Sparkles className="h-5 w-5"/></span>
   <div className="min-w-0 flex-1"><h1 className="font-semibold">PaiNaiDee AI</h1><p className="text-xs text-muted-foreground">{th?'ผู้ช่วยวางแผนเที่ยวส่วนตัว':'Your personal trip planner'}</p></div>
   <button type="button" onClick={resetChat} aria-label={th?'เริ่มแชตใหม่':'New chat'} className="shrink-0 rounded-full border p-2"><Plus className="h-5 w-5"/></button>
  </header>
  <main className="min-h-0 min-w-0 w-full flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-4 sm:px-6" aria-label={th?'บทสนทนาวางแผนเที่ยว':'Trip planning conversation'}>
   <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
    <TripKnowledgePanel th={th}/>
    {referenceId&&<div className="rounded-2xl border bg-card p-4 text-sm">{reference.isLoading?(th?'กำลังโหลดสถานที่อ้างอิง...':'Loading destination context...'):reference.data?<><p className="font-semibold">{th?'สถานที่ที่สนใจ':'Destination context'}</p><Link className="mt-1 inline-block underline" to={`/attraction/${encodeURIComponent(reference.data.id)}`}>{th?reference.data.nameLocal||reference.data.name:reference.data.name}</Link><p className="mt-2 text-xs text-muted-foreground">{th?'ใช้เป็นบริบทในการถาม ยังไม่รับประกันว่าสถานที่จะถูกเพิ่มลงแผน':'Used as planning context. Inclusion in the generated itinerary is not guaranteed.'}</p></>:(th?'โหลดสถานที่อ้างอิงไม่ได้ คุณยังเริ่มวางแผนได้ตามปกติ':'Destination context unavailable. You can still plan a trip.')}</div>}
    {!messages.length&&<div className="space-y-4 py-10 text-center"><span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-teal-500/10 text-teal-500"><Sparkles className="h-8 w-8"/></span><h2 className="text-2xl font-bold">{th?'อยากไปเที่ยวที่ไหน?':'Where would you like to go?'}</h2><p className="text-sm text-muted-foreground">{th?'บอกจังหวัด จำนวนวัน งบรวม และสไตล์ที่ชอบได้เลย':'Tell me your destination, days, budget and travel style'}</p><button type="button" onClick={()=>submit(th?'อยากเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท เน้นธรรมชาติ ไม่อยากขับรถไกล':'Chiang Mai 3 days budget 6000 baht nature short drives')} className="rounded-2xl border px-4 py-3 text-left text-sm hover:bg-muted">{th?'ลอง: เชียงใหม่ 3 วัน งบ 6,000 บาท เน้นธรรมชาติ':'Try: Chiang Mai, 3 days, ฿6,000, nature'}</button></div>}
    {messages.map(message=><div key={message.id} className={message.role==='user'?'flex min-w-0 justify-end':'flex min-w-0 items-start gap-1.5 sm:gap-2'}>
     {message.role==='assistant'&&<span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500/15 text-teal-500"><Bot className="h-4 w-4"/></span>}
     <div className={`min-w-0 max-w-[calc(100%-2.5rem)] break-words rounded-2xl px-3 py-3 text-sm leading-6 whitespace-pre-line sm:max-w-[88%] sm:px-4 ${message.role==='user'?'rounded-br-sm bg-teal-500/15':'rounded-bl-sm border bg-card'}`}>
      {message.text}
      {message.plan&&<div className="mt-4 w-full min-w-0 max-w-full space-y-3 overflow-hidden border-t pt-3"><p className="font-semibold">{th?'แผนเที่ยวรายวัน':'Day-by-day itinerary'}</p><TripTimelineMap key={message.id} th={th} days={message.plan.completeness?.requestedDays??message.plan.days?.length??1} stops={planStops(message.plan)} available={[]} verifiedRoad={message.plan.completeness?.status==='complete'}/><TripCatalogueReferences th={th} places={message.plan.catalogueEvidence}/>{message.plan.recovery?.sources&&<p className="text-xs text-muted-foreground">{Object.entries(message.plan.recovery.sources).map(([d,s])=>`${th?'วันที่':'Day'} ${d}: ${s==='ai'?'AI':s==='smart'?'Smart Planner':s==='hybrid'?'AI + Smart Planner':s==='google'?'Google Maps':'Partial'}`).join(' · ')}</p>}</div>}
     </div>
     {message.role==='user'&&<span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted"><UserRound className="h-4 w-4"/></span>}
    </div>)}
    {transport.destination && <TripTransportCosts key={`${transport.destination}:${transport.origin}`} th={th}
      destinationId={transport.destination} suggestedOrigin={transport.origin}
      selectedRouteId={selectedRoute?.choice.id} onSelectRoute={selectRoute} onOriginChange={() => setSelectedRoute(null)} />}
    {selectedRoute && transport.destination && <TripRouteBudget key={selectedRoute.choice.id}
      th={th} choice={selectedRoute.choice} ledger={selectedRoute.ledger}
      initialBudget={selectedRoute.initialBudget} initialOutbound={selectedRoute.initialOutbound}
      arrival={transportGraph.destinations[transport.destination].province==='สุราษฎร์ธานี'
        ? (th?'สุราษฎร์ฯ':'Surat Thani') : transportGraph.destinations[transport.destination].name[th?'th':'en']}
      onSave={ledger=>setSelectedRoute(current=>current?{...current,ledger}:null)}
      onEdit={()=>setSelectedRoute(current=>current?{...current,ledger:null}:null)}
      onContinue={()=>void submit(th?'ช่วยจัดแผนเที่ยวต่อ':'Plan the rest of my trip')}
      pending={pending} />}
    {pending&&<div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin"/>{th?'กำลังจัดทริปและตรวจเส้นทางถนน...':'Planning and verifying road routes...'}</div>}
    <div ref={bottom}/>
   </div>
  </main>
  <form onSubmit={e=>{e.preventDefault();void submit();}} className="z-30 w-full min-w-0 shrink-0 border-t bg-background px-2 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:px-3">
   <div className="mx-auto flex w-full min-w-0 max-w-3xl items-end gap-2 rounded-3xl border bg-card p-2 shadow-sm">
    <textarea ref={composer} aria-label={th?'ข้อความถึง PaiNaiDee AI':'Message PaiNaiDee AI'} rows={1} maxLength={500} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void submit();}}} placeholder={th?'ถามเรื่องทริปหรือบอกสถานที่ที่อยากไป...':'Ask about your next trip...'} className="max-h-32 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base outline-none"/>
    <button type="submit" disabled={pending||!draft.trim()||facets.isLoading} aria-label={th?'ส่งข้อความ':'Send'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-500 text-slate-950 disabled:opacity-40"><Send className="h-5 w-5"/></button>
   </div>
   {facets.isError&&<p className="mx-auto mt-1 max-w-3xl text-xs text-red-500">{th?'ไม่สามารถโหลดรายชื่อจังหวัดได้ กรุณาลองใหม่':'Unable to load provinces. Please retry.'}</p>}
   <div className="mx-auto mt-1 flex max-w-3xl items-center justify-center gap-4 text-[11px] text-muted-foreground"><Link to="/privacy" className="hover:underline">Privacy Policy</Link><Link to="/terms" className="hover:underline">Terms of Use</Link></div>
  </form>
 </div>;
}
