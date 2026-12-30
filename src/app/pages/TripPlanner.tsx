import TripReturn from './TripReturn';
import TripConnection from './TripConnection';
import publicStopNames from '../../../api/public-stop-names.json';
import { PublicTripDays, type PublicTransfer } from './PublicTripDays';
import { TripRevisionDialog } from './TripRevisionDialog';
import { withSetup, type prepareRevision, type SelectedRoute } from './tripRevision';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAttractionDetail } from '@/shared/hooks/useAttractionQueries';
import { ArrowLeft, Send, Sparkles, LoaderCircle, Plus, Bot, UserRound } from 'lucide-react';
import { getRailwayPlaceFacets } from '@/services/railway-api.service';
import { tripProvinceLabel, type TripIntent } from '@/shared/utils/tripIntent';
import {
 allocateProvinceDays, applyTripPatch, emptyTrip, extractLocalTurn, itineraryMessage, readSavedTrips, readTripPatch,
 savedItinerary, toTripIntent, transportFromTrip, writeSavedTrips, type SavedDay, type SavedTrip, type TripContext,
} from '@/shared/utils/tripContext';
import TripTimelineMap from './TripTimelineMap';
import { TripReference, TripSetup, type TripSetupFields, type TripSetupSubmission } from './TripSetup';
import { TripShortcuts } from './TripShortcuts';
import TripTimeSchedule from './TripTimeSchedule';
import TripPreferences, { PreferencePlaceActions } from './TripPreferences';
import { PROFILE_KEY, profilePlace, rankingHints, readProfile, toggleProfilePlace, writeProfile,
 type PreferenceProfile, type ProfileList, type ProfilePlace } from '@/shared/utils/tripPersonalization';
import type { ScheduleDay, ScheduleLeg, ScheduleStop } from '@/shared/utils/itinerarySchedule';
import TripKnowledgePanel, { TripCatalogueReferences } from './TripKnowledgePanel';
import { transportGraph } from '@/shared/transport/hubSeed';
import TripTransportCosts from './TripTransportCosts';
import NationwideTransportPicker from './NationwideTransportPicker';
import TripRouteBudget from './TripRouteBudget';
import TripExpenseBudget from './TripExpenseBudget';
import { cheaperRoute, readAdmissionLines, tripExpenseLedger, type AdmissionBudget, type AdmissionLine, type ExpenseInputs, type FreeAlternative } from '@/shared/transport/tripExpenses';
import { makeRouteLedger, type RouteChoice } from '@/shared/transport/routeBudget';
import type { TripStop } from '@/shared/utils/tripPlanner';
import type { AttractionDetail } from '@/shared/types/attraction';

import { getPlannerDraft, type PlannerStatus } from '@/components/mascot/mascotState';

interface Props { currentLanguage: 'th' | 'en'; onMascotStatus?: (status: PlannerStatus) => void }
type TripPlanPlace = Pick<AttractionDetail, 'id' | 'coordinates' | 'description'> & Partial<AttractionDetail> & Pick<ScheduleStop, 'openingHours'>;
type TripPlanDay = Omit<ScheduleDay,'stops'> & {stops?: Array<TripPlanPlace | null>; transfers?: PublicTransfer[]};
type TripPlanResponse = {
  province: string;
  days?: TripPlanDay[];
  completeness?: { status: string; requestedDays: number; plannedDays: number };
  publicRoadLimit?: number;
  provider?: string;
  catalogueEvidence?: Array<{id:string;name:string;nameLocal:string;province:string;sourceUrl?:string|null;verifiedAt?:string|null}>;
  recovery?: { googlePlacesUsed?: boolean; sources?: Record<string, string> };
  budget?: { estimatedTotal?: number | null } & Partial<AdmissionBudget>;
};
type BasicTripPlanResponse = {
  transfers?: Array<PublicTransfer & {day:number}>;
  status: string;
  stops?: Array<{ day: number; place: TripPlanPlace }>;
  legs?: Array<{ day: number; from: string; to: string } & NonNullable<ScheduleLeg['road']>>;
};
type RequestedStop = { name: string; included: boolean };
type Message = { id: number; role: 'user' | 'assistant'; text: string; plan?: TripPlanResponse; stop?: RequestedStop; ride?:SelectedRoute };
const API='https://painaidee-api-production.up.railway.app';
const money=(n:number)=>'฿'+n.toLocaleString('th-TH');
const provinceKey=(value?:string)=>value==='กรุงเทพฯ'?'กรุงเทพมหานคร':value;
const stopNames:Record<string,string[]>=publicStopNames;
const stopKey=(value?:string)=>value?.normalize('NFC').trim().toLowerCase().replace(/\s+/g,'');
const missingStop=(name:string,th:boolean)=>Error(th
 ? 'แผนนี้ยังไม่มีจุดแวะที่ขอ · '+name+' กรุณาแก้ไขทริปเพื่อลองใหม่ หรือเลือกยอมรับแผนอื่นในแบบฟอร์ม'
 : 'The requested stop is missing from this itinerary · '+name+'. Edit your trip to retry or allow an alternative in the form.');
const missingPrompt=(intent:TripIntent,th:boolean)=>{
  if(!intent.province)return th?'อยากไปเที่ยวจังหวัดไหนครับ?':'Which province would you like to visit?';
  if(intent.days<1||intent.days>5)return th?'อยากเที่ยวกี่วันครับ? (1–5 วัน)':'How many days? (1–5)';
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
 const appliedReference=useRef<{id:string; text:string}>();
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
 const [trip,setTrip]=useState(emptyTrip);
 const [profile,setProfile]=useState(()=>readProfile());
 const [profileNotice,setProfileNotice]=useState('');
 useEffect(()=>{
  const refresh=(e:StorageEvent)=>{if(e.key===PROFILE_KEY||e.key===null)setProfile(readProfile());};
  window.addEventListener('storage',refresh);
  return ()=>window.removeEventListener('storage',refresh);
 },[]);
 const changeProfile=(next:PreferenceProfile|null)=>{
  // Check current consent again, including changes made in another tab.
  if(next&&profile&&!readProfile()){setProfile(null);return false;}
  if(!writeProfile(next)){setProfileNotice(th?'เบราว์เซอร์ไม่อนุญาตให้แก้ข้อมูลที่บันทึก':'This browser could not change the saved preferences');return false;}
  setProfile(next);setProfileNotice('');return true;
 };
 const togglePlace=(list:ProfileList,place:ProfilePlace)=>{
  const current=readProfile();
  if(!current){setProfile(null);return;}
  const next=toggleProfilePlace(current,list,place);
  if(!next){setProfileNotice(th?'บันทึกได้ไม่เกิน 20 แห่งต่อรายการ':'You can save up to 20 places in each list');return;}
  changeProfile(next);
 };
 const [lastItinerary,setLastItinerary]=useState<SavedDay[]>([]);
 const [saved,setSaved]=useState<SavedTrip[]>(readSavedTrips);
 const [activeSavedId,setActiveSavedId]=useState<string|null>(null);
 const [saveStatus,setSaveStatus]=useState('');
 const [openSaved,setOpenSaved]=useState(false);
 const [selectedRoute,setSelectedRoute]=useState<SelectedRoute | null>(null);
 const [expenses,setExpenses]=useState<ExpenseInputs>({});
 const [admissions,setAdmissions]=useState<AdmissionLine[]>([]);
 const [freeAlternatives,setFreeAlternatives]=useState<FreeAlternative[]>([]);
 const [hasPlan,setHasPlan]=useState(false);
 const [review,setReview]=useState<TripSetupSubmission|null>(null);
 const [revisionError,setRevisionError]=useState('');
 const setupPanel=useRef<HTMLDetailsElement>(null);
 const latestReply=useRef<HTMLDivElement>(null);
 const latestPlan=useRef<HTMLDivElement>(null);
 const budgetPanel=useRef<HTMLDivElement>(null);
 const lastPlanId=messages.reduce<number|undefined>((id,message)=>message.plan?message.id:id,undefined);
 const previousRoute=useRef(selectedRoute);
 const revisionReady=useRef(false);
 const restoreEditor=useRef(false);
 const jump=(target:HTMLElement|null)=>{
  target?.focus({preventScroll:true});
  target?.scrollIntoView?.({block:'start'});
 };
 const editTrip=()=>{
  if(!setupPanel.current)return;
  setupPanel.current.open=true;
  jump(setupPanel.current.querySelector('summary'));
 };
 const bottom=useRef<HTMLDivElement>(null);
 const facets=useQuery({queryKey:['places','facets'],queryFn:({signal})=>getRailwayPlaceFacets(signal),staleTime:300000});
 const provinces=facets.data?.provinces??[];
 const referenceDetail=reference.data?.id===referenceId ? reference.data : undefined;
 const rawProvince=referenceDetail?.province.trim();
 const referenceProvince=rawProvince&&provinces.includes(rawProvince)?rawProvince:provinceKey(rawProvince);
 const waypoint=referenceDetail&&referenceProvince&&provinces.includes(referenceProvince)
  ? {name:referenceDetail.nameLocal?.trim()||referenceDetail.name.trim(),province:referenceProvince}
  : undefined;
 const matchesWaypoint=(point:TripContext['waypoints'][number])=>
  Boolean(waypoint && point.name===waypoint.name && point.province===waypoint.province);
 const waypointAdded=trip.waypoints.some(matchesWaypoint);
 const waypointLimit=trip.waypoints.length>=5 ||
  trip.waypoints.filter(point=>point.province===null||point.province===waypoint?.province).length>=3;
 useEffect(()=>{
  const applied=appliedReference.current;
  if(referenceDetail&&applied?.id===referenceDetail.id)return;
  if(!referenceDetail){
   if(applied && applied.id!==referenceId){
    appliedReference.current=undefined;
    setDraft(current=>current===applied.text?'':current);
   }
   return;
  }
  const text=th? `อยากเที่ยว${referenceDetail.province} โดยสนใจ ${referenceDetail.nameLocal || referenceDetail.name}`
   : `Plan a trip in ${referenceDetail.provinceEn || tripProvinceLabel(referenceDetail.province,false)}, interested in ${referenceDetail.name}`;
  appliedReference.current={id:referenceDetail.id,text};
  setDraft(current=>!current||current===applied?.text?text:current);
 },[referenceDetail,referenceId,th]);
 useEffect(()=>{
  // Keep the setup and handoff visible until there is conversation to follow.
  const routeChanged=selectedRoute!==previousRoute.current;
  previousRoute.current=selectedRoute;
  if(restoreEditor.current){
   restoreEditor.current=false;
   jump(setupPanel.current?.querySelector<HTMLButtonElement>('button[type="submit"]')??null);
   return;
  }
  if(review||(!messages.length&&!pending&&!selectedRoute))return;
  try{
   const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   const reply=(!routeChanged||revisionReady.current)&&!pending&&messages[messages.length-1]?.role==='assistant';
   revisionReady.current=false;
   const target=reply?latestReply.current:bottom.current;
   target?.scrollIntoView({behavior:reduced?'instant':'smooth',block:reply?'start':'end'});
  }catch{
   // Scrolling is optional; browser failures must not crash the chat.
  }
 },[messages,pending,selectedRoute,review]);
 const add=(role:Message['role'],text:string,plan?:TripPlanResponse,stop?:RequestedStop,ride?:SelectedRoute)=>
  setMessages(m=>[...m,{id:Date.now()+Math.random(),role,text,plan,stop,ride}]);
 const transport=transportFromTrip(trip);
 const setupTrip:TripSetupFields={
  destinations:trip.destinations.length?trip.destinations:referenceProvince&&provinces.includes(referenceProvince)?[referenceProvince]:[],
  days:trip.days,people:trip.people,budget:trip.budget,budgetUnit:trip.budgetUnit,transport:selectedRoute?'public':trip.transport,
 };
 const toggleWaypoint=()=>{
  if(!waypoint || request.current || (!waypointAdded&&waypointLimit))return;
  const next:TripContext={...trip,
   destinations:trip.destinations.length?trip.destinations:[waypoint.province],
   waypoints:waypointAdded?trip.waypoints.filter(point=>!matchesWaypoint(point)):[waypoint,...trip.waypoints],
  };
  if(transportFromTrip(next).destination!==transport.destination)setSelectedRoute(null);
  setTrip(next);
  setLastItinerary([]);setAdmissions([]);setFreeAlternatives([]);setHasPlan(false);
 };
 const editSaved=(items:SavedTrip[])=>{
  const ok=writeSavedTrips(items);
  if(ok)setSaved(items);
  setSaveStatus(ok?(th?'บันทึกบนเบราว์เซอร์นี้แล้ว':'Saved on this browser'):(th?'เบราว์เซอร์ไม่อนุญาตให้บันทึก':'This browser would not allow saving.'));
  return ok;
 };
 const saveTrip=()=>{
  const id=activeSavedId??crypto.randomUUID();
  if(editSaved([{id,trip,updatedAt:Date.now(),itinerary:lastItinerary},...saved.filter(x=>x.id!==id)].slice(0,10)))setActiveSavedId(id);
 };
 const openTrip=(item:SavedTrip)=>{
  resetChat();
  setTrip(item.trip);
  setActiveSavedId(item.id);
  setLastItinerary(item.itinerary);
  setOpenSaved(false);
  add('assistant',th?'เปิดทริปที่บันทึกแล้วครับ บอกส่วนที่อยากแก้ หรือพิมพ์ “จัดแผนต่อ” ได้เลย':'Your saved trip is open. Tell me what to change, or ask to continue planning.',
   item.itinerary.some(d=>d.stops.length)?{province:item.trip.destinations[0],publicRoadLimit:item.trip.transport==='public'?(item.trip.avoidLongDrives?45:90):undefined,days:item.itinerary.map(d=>({...d,stops:d.stops.map(stop=>({...stop,description:''}))})),
    completeness:{status:'saved',requestedDays:item.trip.days??item.itinerary.length,plannedDays:item.itinerary.filter(d=>d.stops.length).length}}:undefined);
 };
 const selectRoute=(choice:RouteChoice,options:RouteChoice[],context=trip)=>{
   if (selectedRoute?.choice.id===choice.id) {
     bottom.current?.scrollIntoView({behavior:'auto',block:'end'});
     return;
   }
   if(selectedRoute&&selectedRoute.choice.id!==choice.id)setExpenses(previous=>({...previous,returnTransport:undefined}));
   // Stop a pre-selection plan from rendering later with the old unallocated budget.
   const active=request.current;
   request.current=null;
   active?.abort();
   setPending(false);
   setMascotStatus('idle');
   const details=toTripIntent(context,th);
   const initialBudget=details.totalBudget;
   const initialOutbound=choice.estimatePerPerson!==null && details.people>=1 && details.people<=10
     ? choice.estimatePerPerson * details.people : null;
   setSelectedRoute({
     choice,options,initialBudget,initialOutbound,
     ledger: initialBudget!==null && initialOutbound!==null ? makeRouteLedger(initialBudget,initialOutbound,true) : null,
   });
 };
 const chooseNationwide=(choice:RouteChoice,options:RouteChoice[],origin:string,destination:string)=>{
  const next:TripContext={...trip,origin,destinations:[destination],waypoints:[],transport:'public'};
  if(trip.origin!==origin||trip.destinations.join('|')!==destination||trip.transport!=='public'){
   setExpenses({});setAdmissions([]);setFreeAlternatives([]);setHasPlan(false);setLastItinerary([]);setActiveSavedId(null);
  }
  setTrip(next);
  selectRoute(choice,options,next);
  composer.current?.focus();
 };
 const submit=async(textOverride?:string,preferFree=false,setup?:TripSetupSubmission,revision?:ReturnType<typeof prepareRevision>)=>{
  const value=(textOverride??draft).trim();
  if(!value||request.current||facets.isLoading)return;
  if(!setup)setDraft('');
  if(!revision){add('user',value);setSaveStatus('');}
  setRevisionError('');
  const controller=new AbortController();
  request.current=controller;
  setPending(true);setMascotStatus('thinking');
  try{
   let next:TripContext;
   if(setup){
    next=revision?.next??withSetup(trip,setup);
   }else{
    const local=extractLocalTurn(value,trip,provinces);
    let inferred={};
    // Executable API route in full deployments. Missing/unsupported free inference uses the local patch.
    const intentController=new AbortController();
    const intentTimeout=setTimeout(()=>intentController.abort(),4600);
    const abortIntent=()=>intentController.abort();
    controller.signal.addEventListener('abort',abortIntent,{once:true});
    try {
     const response=await fetch('/api/ai/trip-intent',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({message:value,context:trip}),signal:intentController.signal});
     if(response.ok)inferred=readTripPatch((await response.json()).patch,provinces);
    } catch { /* deterministic parser remains usable */ }
    finally {clearTimeout(intentTimeout);controller.signal.removeEventListener('abort',abortIntent);}
    if(request.current!==controller)return;
    next=applyTripPatch(trip,{...inferred,...local});
   }
   const parsed=toTripIntent(next,th);
   let ride=revision?revision.ride:selectedRoute;
   let currentExpenses=revision?.inputs??expenses;
   if(!revision){
    setTrip(next);
    const scopeChanged=(trip.days!==null&&next.days!==trip.days)||(trip.people!==null&&next.people!==trip.people)||
     (trip.origin!==null&&next.origin!==trip.origin)||next.transport!==trip.transport||
     (trip.destinations.length>0&&next.destinations.join('|')!==trip.destinations.join('|'));
    currentExpenses=scopeChanged?{}:expenses;
    if(scopeChanged)setExpenses({});
    if(JSON.stringify(next)!==JSON.stringify(trip))setLastItinerary([]);
    if(scopeChanged||next.style!==trip.style||JSON.stringify(next.waypoints)!==JSON.stringify(trip.waypoints)){
     setAdmissions([]);setFreeAlternatives([]);setHasPlan(false);
    }
    const nextTransport=transportFromTrip(next);
    const sameRoute=nextTransport.destination===transport.destination&&nextTransport.origin===transport.origin
     &&next.transport===trip.transport;
    if(!sameRoute)ride=null;
    if(!sameRoute&&selectedRoute)setSelectedRoute(null);
    if(ride&&next.people!==trip.people){
     // A confirmed group fare cannot be reused for a different group size.
     // Complete estimates can be safely recomputed; incomplete fares need confirmation again.
     const initialOutbound=ride.choice.estimatePerPerson!==null?Math.round(ride.choice.estimatePerPerson*parsed.people*100)/100:null;
     ride={...ride,initialBudget:parsed.totalBudget,initialOutbound,
      ledger:parsed.totalBudget!==null&&initialOutbound!==null?makeRouteLedger(parsed.totalBudget,initialOutbound,true):null};
     setSelectedRoute(ride);
    }
   }
   if(ride&&!ride.ledger){
    add('assistant',th?'บันทึกงบและค่าเดินทางขาไปในการ์ดก่อนนะครับ แล้วค่อยจัดแผนจากงบที่เหลือ':'Save the outbound fare and budget in the card before planning with the balance.');
    setMascotStatus('idle');return;
   }
   const question=missingPrompt(parsed,th);
   if(question){add('assistant',question);setMascotStatus('idle');return;}
   const total=parsed.totalBudget!;
   const travel=ride?.ledger?makeRouteLedger(total,ride.ledger.outbound,ride.ledger.estimated):null;
   if(!revision&&ride?.ledger&&travel&&travel.total!==ride.ledger.total){
    setSelectedRoute({...ride,initialBudget:travel.total,ledger:travel});
   }
   const beforeAdmission=tripExpenseLedger(total,travel?.outbound??null,currentExpenses,[],false);
   const balance=travel?.balance;
   const available=beforeAdmission.fixedOver?null:Math.round((total-beforeAdmission.fixed)*100)/100;
   if(available===null){
    add('assistant',th?'ยอดที่ทราบแล้วเกินงบก่อนรวมค่าเข้า ลองเลือกเส้นทางที่ถูกลง หรือปรับค่าที่พักและจำนวนวันครับ':
      'Known costs exceed the budget before admission. Try a cheaper route, lower lodging costs or a shorter trip.');
    setMascotStatus('idle');return;
   }
   if(travel&&!setup){
    // Intercity transit does not imply hiring a car after arrival.
    parsed.transport=/เช่ารถ|ขับรถเที่ยว|rent a car|self-drive/i.test(value)?'car':'public';
   }
   const freeOnly=preferFree||available===0;
   const timeout=setTimeout(()=>controller.abort(),65000);
   let result:TripPlanResponse;
   let usedFallback=false;
   try{
    const segments=allocateProvinceDays(next.destinations,parsed.days,available);
    const planFor=async(segment:typeof segments[number]):Promise<TripPlanResponse>=>{
     const {province,days,budget}=segment;
     const waypoints=next.waypoints.filter(point=>point.province===province||(!point.province&&segment.offset===0))
      .map(point=>({name:point.name,...(referenceDetail&&matchesWaypoint(point)?{id:referenceDetail.id}:{})}));
     const personalization=rankingHints(readProfile());
     const response=await fetch(API+'/api/ai/trip-plan',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({message:itineraryMessage(next,province,budget,days,parsed.people),
       province,days,people:parsed.people,budget,transport:parsed.transport,includeSchedule:true,
       ...(personalization?{personalization}:{}),...(freeOnly?{budgetPreference:'free_admission'}:{})}),signal:controller.signal});
     if(response.ok){
      const plan:TripPlanResponse=await response.json();
      if(freeOnly){
       const confirmed=readAdmissionLines(plan.days??[],plan.budget);
       if(!confirmed.length||confirmed.some(line=>line.amount!==0))throw Error(th?
        'ยังยืนยันค่าเข้าฟรีของแผนนี้ไม่ได้ จึงไม่แสดงว่าเป็นแผนเข้าฟรีครับ':
        'The admission costs could not be verified, so this is not shown as a free-admission plan.');
      }
      return plan;
     }
     if(response.status===422&&freeOnly)throw Error(th?'ยังไม่มีสถานที่เข้าฟรีที่มีหลักฐานและจัดเข้ากับแผนนี้ได้ ลองเปลี่ยนจังหวัดหรือลดเงื่อนไขครับ':
      'No verified free-admission itinerary matches these constraints. Try another destination or relax the constraints.');
     if(freeOnly&&response.status>=500)throw Error(th?'ยังยืนยันแผนที่เข้าฟรีไม่ได้ ลองใหม่อีกครั้งครับ':'Free-admission verification is unavailable. Please retry.');
     if(response.status===429)throw Error(th?'มีคำขอมากเกินไป กรุณารอสักครู่':'Too many requests. Please wait.');
     if(response.status<500&&response.status!==422){
      const body=await response.json().catch(()=>({}));
      throw Error(body.error||'Unable to plan this trip');
     }
     usedFallback=true;
     const fallback=await fetch(API+'/api/trips/basic-road-plan',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({province,days,waypoints,transport:parsed.transport,maxRoadMinutes:parsed.avoidLongDrives?45:90}),signal:controller.signal});
     if(fallback.status===422&&waypoints.length)throw missingStop(waypoints.map(p=>p.name).join(', '),th);
     if(!fallback.ok)throw Error(th?`ยังไม่มีสถานที่หรือเส้นทางที่ตรวจสอบได้ครบสำหรับ ${province}`:`There are not enough verified places or roads for ${province}.`);
     const basic:BasicTripPlanResponse=await fallback.json();
     return {province,days:Array.from({length:days},(_,i)=>({day:i+1,
      stops:(basic.stops||[]).filter(stop=>stop.day===i+1).map(stop=>stop.place),
      transfers:basic.transfers?.filter(leg=>leg.day===i+1),
      legs:(basic.legs||[]).filter(leg=>leg.day===i+1).map(({from,to,status,durationMinutes})=>({from,to,road:{status,durationMinutes}})),
     })),
      completeness:{status:basic.status,requestedDays:days,plannedDays:new Set((basic.stops||[]).map(stop=>stop.day)).size},
      publicRoadLimit:parsed.transport==='public'?(parsed.avoidLongDrives?45:90):undefined,provider:'smart_fallback',budget:{estimatedTotal:null}};
    };
    if(segments.length===1){
     result=await planFor(segments[0]);
    }else{
     const parts=await Promise.allSettled(segments.map(planFor));
     if(parts.every(part=>part.status==='rejected'))throw (parts[0] as PromiseRejectedResult).reason;
     const days=parts.flatMap((part,i)=>{
      const {days:count,offset}=segments[i];
      return Array.from({length:count},(_,j)=>({
       ...(part.status==='fulfilled'?part.value.days?.find(d=>d.day===j+1):undefined),day:offset+j+1}));
     });
     const catalogueEvidence=Array.from(new Map(parts.flatMap(part=>part.status==='fulfilled'?(part.value.catalogueEvidence??[]).map(entry=>[entry.id,entry] as const):[])).values());
     const admissionBudget:AdmissionBudget={method:'itemized',
      admissions:parts.flatMap(part=>part.status==='fulfilled'?readAdmissionLines(part.value.days??[],part.value.budget):[]),
      freeAlternatives:parts.flatMap(part=>part.status==='fulfilled'&&Array.isArray(part.value.budget?.freeAlternatives)?part.value.budget.freeAlternatives:[]).slice(0,4)};
     result={province:parsed.province,publicRoadLimit:parsed.transport==='public'&&usedFallback?(parsed.avoidLongDrives?45:90):undefined,days,catalogueEvidence,budget:admissionBudget,completeness:{status:'partial',requestedDays:parsed.days,
       plannedDays:days.filter(day=>day.stops?.length).length}};
    }
   }finally{clearTimeout(timeout);}
   if(request.current!==controller)return;
   for(const point of next.waypoints){
    const expectedId=referenceDetail&&matchesWaypoint(point)?referenceDetail.id:undefined;
    const included=result.days?.some(day=>day.stops?.some(place=>{
     if(!place||!place.id||(point.province&&place.province&&provinceKey(place.province)!==provinceKey(point.province)))return false;
     if(expectedId)return place.id===expectedId;
     const name=stopKey(point.name);
     if(['เขาสก','khaosok'].includes(name))return place.id==='curated-khao-sok-national-park';
     return !!name&&[place.name,place.nameLocal,...(stopNames[place.id]??[])].some(label=>stopKey(label)===name);
    }));
    if(!included)throw missingStop(point.name,th);
   }
   if(revision){
    if(!result?.days?.some(day=>day.stops?.some(Boolean)))throw Error(th?'ยังไม่มีสถานที่สำหรับแผนใหม่ ลองปรับเงื่อนไขอีกครั้ง':'No stops found. Try adjusting your trip.');
    revisionReady.current=true;
    if(setupPanel.current)setupPanel.current.open=false;
    setTrip(next);
    setExpenses(revision.inputs);
    setSelectedRoute(revision.ride);
    setReview(null);
    setSaveStatus('');
    add('user',value);
   }
   setMascotStatus(result?.days?.some(day=>day.stops?.some(Boolean))?'success':'idle');
   const complete=result?.completeness?.status==='complete';
   const source=usedFallback||result?.provider==='smart_fallback'?(th?'Smart Planner แสดงสถานที่ที่พบ กรุณาตรวจสอบการเดินทางก่อนออกทริป':'Smart Planner found these places. Check transport before traveling.'):result?.recovery?.googlePlacesUsed?(th?'AI + Smart Planner เสริมสถานที่จาก Google Maps':'AI + Smart Planner supplemented by Google Maps'):result?.recovery?(th?'AI + Smart Planner เติมเฉพาะส่วนที่ขาด':'AI + Smart Planner filled missing parts'):(th?'AI จัดแผนและตรวจเงื่อนไขแล้ว':'AI planned and checked the trip');
   const multi=next.destinations.length>1?(th?'จัดแผนทีละจังหวัด ยังไม่ยืนยันเวลาและค่าเดินทางระหว่างจังหวัด':'Plans by province. Interprovince travel time and costs are not verified.'):source;
   const requested=next.destinations.join(' → ');
   setLastItinerary(savedItinerary(result?.days));
   const lines=readAdmissionLines(result?.days??[],result?.budget);
   setAdmissions(lines);
   setHasPlan(true);
   setFreeAlternatives(Array.isArray(result?.budget?.freeAlternatives)?result.budget!.freeAlternatives!.slice(0,4):[]);
   if(preferFree)setExpenses(previous=>({...previous,admissions:undefined}));
   const stop:RequestedStop|undefined=referenceDetail&&next.waypoints.some(matchesWaypoint)
    ? {name:(th?referenceDetail.nameLocal||referenceDetail.name:referenceDetail.name),
       included:Boolean(result?.days?.some(day=>day.stops?.some(place=>place?.id===referenceDetail.id)))}
    : undefined;
   add('assistant',`${multi}\n${complete?(th?'จัดแผนครบตามจำนวนวันที่ขอ':'All requested days planned'):(th?'แผนบางส่วน: ยังมีวันที่หรือเส้นทางที่ตรวจสอบไม่ครบ':'Partial plan: some days or roads remain unverified')}\n${requested} · ${parsed.days} ${th?'วัน':'days'} · ${money(available)} ${beforeAdmission.fixed===0?(th?'งบที่ระบุ':'requested budget'):
    balance!==undefined&&beforeAdmission.fixed===travel?.outbound?(th?'งบหลังหักค่าเดินทางขาไป':'budget after outbound travel'):(th?'งบหลังหักรายการที่ทราบ':'budget after known costs')}`,result,stop,ride&&travel&&parsed.transport==='public'&&next.destinations.length===1&&
    provinceKey(transportGraph.destinations[ride.choice.destinationId]?.province)===provinceKey(next.destinations[0])?{...ride,ledger:travel}:undefined);
  }catch(error){
   if(request.current!==controller)return;
   setMascotStatus('error');
   const reason=error instanceof Error&&error.name==='AbortError'
    ? (th?'การสร้างแผนใช้เวลานานเกินไป กรุณาลองใหม่':'Request timed out. Please retry.')
    : (error instanceof Error?error.message:(th?'เกิดข้อผิดพลาด กรุณาลองใหม่':'Something went wrong.'));
   if(revision){setRevisionError(reason);return;}
   if(!setup)setDraft(previous=>previous||value);
   add('assistant',reason);
  }
  finally{
   if(request.current===controller){request.current=null;setPending(false);}
  }
 };
 const cancelReview=()=>{
  restoreEditor.current=true;
  const active=request.current;
  request.current=null;
  active?.abort();
  setPending(false);
  setMascotStatus('idle');
  setRevisionError('');
  setReview(null);
 };
 const resetChat=()=>{
  setReview(null);
  const active=request.current;
  request.current=null;
  active?.abort();
  setPending(false);
  setMessages([]);
  setTrip(emptyTrip());
  setLastItinerary([]);
  setActiveSavedId(null);
  setSaveStatus('');
  setSelectedRoute(null);
  setExpenses({});setAdmissions([]);setFreeAlternatives([]);setHasPlan(false);
  setDraft('');
  setMascotStatus('idle');
 };
 const submitSetup=(fields:TripSetupSubmission,revision?:ReturnType<typeof prepareRevision>)=>{
  if(!revision&&(lastPlanId!==undefined||fields.omitStops)){setReview(fields);setRevisionError('');return;}
  const budgetLabel=fields.budgetUnit==='person_day'?(th?'ต่อคนต่อวัน':'per person per day'):(th?'รวมทั้งกลุ่ม':'group total');
  const mode=fields.transport==='public'?(th?'รถสาธารณะ':'Public transport'):(th?'ขับรถเอง':'Self-drive');
  const destination=fields.destinations.map(name=>tripProvinceLabel(name,th)).join(' → ');
  const summary=th
   ? `${destination} · ${fields.days} วัน · ${fields.people} คน · ${money(fields.budget)} ${budgetLabel} · ${mode}`
   : `${destination} · ${fields.days} days · ${fields.people} travelers · ${money(fields.budget)} ${budgetLabel} · ${mode}`;
  void submit(summary,false,fields,revision);
 };
 const details=toTripIntent(trip,th);
 const displayTotal=selectedRoute?.ledger?.total??details.totalBudget;
 const routeLedger=selectedRoute?.ledger??null;
 const previewLedger=displayTotal!==null?tripExpenseLedger(displayTotal,routeLedger?.outbound??null,selectedRoute?{...expenses,outbound:undefined}:expenses,admissions,hasPlan):null;
 const cheaper=selectedRoute&&previewLedger?.overBudget?cheaperRoute(selectedRoute.choice,selectedRoute.options,details.people,routeLedger?.outbound??null):null;
 return <div className="trip-setup-theme relative flex h-[100dvh] min-h-0 w-full max-w-full min-w-0 flex-col overflow-hidden bg-background">
  {review&&<TripRevisionDialog th={th} trip={trip} fields={review} route={selectedRoute} expenses={expenses}
    pending={pending} error={revisionError} onCancel={cancelReview} onConfirm={revision=>submitSetup(review,revision)}/>}
  <header className="z-20 flex w-full min-w-0 shrink-0 items-center gap-2 border-b bg-background/95 px-3 py-3 backdrop-blur sm:gap-3 sm:px-4">
   <Link to="/" aria-label={th?'กลับหน้าแรก':'Home'} className="flex size-[44px] shrink-0 items-center justify-center rounded-full hover:bg-muted"><ArrowLeft className="h-5 w-5"/></Link>
   <span className="hidden h-10 w-10 items-center sm:flex justify-center rounded-full bg-teal-500/15 text-teal-500"><Sparkles className="h-5 w-5"/></span>
   <div className="min-w-0 flex-1"><h1 className="font-semibold">PaiNaiDee AI</h1><p className="text-xs text-muted-foreground">{th?'ผู้ช่วยวางแผนเที่ยวส่วนตัว':'Your personal trip planner'}</p></div>
   <button type="button" className="min-h-[44px] shrink-0 rounded-lg border px-2 py-2 text-xs" aria-expanded={openSaved}
     onClick={()=>setOpenSaved(v=>!v)}>{th?'แผนที่บันทึก':'Saved trips'}</button>
   <button type="button" onClick={resetChat} aria-label={th?'เริ่มแชตใหม่':'New chat'} className="flex size-[44px] shrink-0 items-center justify-center rounded-full border"><Plus className="h-5 w-5"/></button>
  </header>
  {!!messages.length&&<TripShortcuts th={th}
    edit={editTrip}
    reply={()=>jump(latestReply.current)}
    itinerary={lastPlanId!==undefined?()=>jump(latestPlan.current):undefined}
    budget={displayTotal!==null&&details.province?()=>jump(budgetPanel.current):undefined}
  />}
  <main className="min-h-0 min-w-0 w-full flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-4 sm:px-6" aria-label={th?'บทสนทนาวางแผนเที่ยว':'Trip planning conversation'}>
   <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
    {referenceId&&<TripReference th={th} detail={referenceDetail} loading={reference.isLoading} waypoint={waypoint}
     added={waypointAdded} limitReached={waypointLimit} pending={pending} onToggle={toggleWaypoint}/>}
    {profile&&referenceDetail&&<PreferencePlaceActions th={th} profile={profile} onToggle={togglePlace}
     places={[profilePlace({id:referenceDetail.id,name:referenceDetail.nameLocal||referenceDetail.name})].filter((p):p is ProfilePlace=>p!==null)}/>}
    <details ref={setupPanel} open={!messages.length} className="group min-w-0">
     <summary className="mb-2 flex gap-2 min-h-[44px] cursor-pointer items-center rounded-xl border bg-card px-4 text-sm font-semibold group-open:mb-3">
      {th?'ตั้งค่าทริปด้วยแบบฟอร์ม':'Trip setup form'}
      <span aria-hidden className="ml-auto transition-transform group-open:rotate-180 motion-reduce:transition-none">⌄</span>
     </summary>
     <TripSetup key={JSON.stringify([setupTrip,trip.waypoints])} stops={trip.waypoints.map(p=>p.name)} th={th} trip={setupTrip} provinces={provinces}
      loaded={facets.isSuccess} pending={pending} editing={lastPlanId!==undefined} onSubmit={submitSetup}/>
     {facets.isError&&<Button type="button" variant="outline" onClick={()=>void facets.refetch()} className="mt-2 min-h-[44px]">
      {th?'ลองโหลดจังหวัดอีกครั้ง':'Retry loading provinces'}
     </Button>}
    </details>
    <TripPreferences th={th} profile={profile} onChange={changeProfile} onTogglePlace={togglePlace}
     pending={pending} budgetSet={trip.budget!==null} routeSelected={!!selectedRoute}
     onUseBudget={budget=>{setTrip(t=>t.budget===null?{...t,budget,budgetUnit:'person_day'}:t);setLastItinerary([]);composer.current?.focus();}}
     onUseTransport={mode=>{
      if(trip.transport!==mode){setExpenses({});setAdmissions([]);setFreeAlternatives([]);setHasPlan(false);setLastItinerary([]);}
      setTrip(t=>({...t,transport:mode}));composer.current?.focus();
     }}/>
    {profileNotice&&<p role="status" className="text-xs text-muted-foreground">{profileNotice}</p>}
    <TripKnowledgePanel th={th}/>
    <NationwideTransportPicker th={th} selectedRouteId={selectedRoute?.choice.id} onChoose={chooseNationwide} onPlan={text=>{setDraft(text);composer.current?.focus();}}/>
    {openSaved&&<section aria-label={th?'แผนที่บันทึก':'Saved trips'} className="space-y-2 rounded-2xl border bg-card p-3 text-sm">
     <p className="text-muted-foreground">{th?'บันทึกเงื่อนไขและแผนจากคลังไปไหนดีในเบราว์เซอร์นี้ ไม่เก็บแชตหรือสถานที่จาก Google Maps':'Trip details and PaiNaiDee itinerary stops stay in this browser. Chat and Google Maps places are not saved.'}</p>
     {!saved.length&&<p>{th?'ยังไม่มีทริปที่บันทึก':'No saved trips yet'}</p>}
     {saved.map(item=><div key={item.id} className="flex items-center justify-between gap-2">
      <button type="button" className="text-left underline" onClick={()=>openTrip(item)}>{item.trip.destinations.join(' → ')|| (th?'ทริปยังไม่ระบุปลายทาง':'Untitled trip')}</button>
      <button type="button" className="shrink-0 rounded border px-2 py-1 text-xs" aria-label={(th?'ลบทริป ':'Delete trip ')+item.trip.destinations.join(' → ')}
       onClick={()=>{if(editSaved(saved.filter(x=>x.id!==item.id))&&activeSavedId===item.id)setActiveSavedId(null);}}>{th?'ลบ':'Delete'}</button>
     </div>)}
    </section>}
    {trip.destinations.length>0&&<section aria-label={th?'เงื่อนไขทริป':'Trip details'} className="rounded-2xl border border-teal-500/30 bg-card p-3 text-sm">
     <p className="font-semibold">{th?'เงื่อนไขทริป':'Trip details'}</p>
     <p>{[trip.origin,...trip.destinations].filter(Boolean).join(' → ')}</p>
     <p className="mt-1 text-xs text-muted-foreground">{[
      trip.days!==null?`${trip.days} ${th?'วัน':'days'}`:null,
      trip.people!==null?`${trip.people} ${th?'คน':'travelers'}`:null,
      trip.budget!==null?`${money(trip.budget)}${trip.budgetUnit==='person_day'?(th?' / คน / วัน':' / person / day'):''}`:null,
      trip.waypoints.length?`${th?'จุดแวะ:':'Stops:'} ${trip.waypoints.map(w=>w.name).join(', ')}`:null,
     ].filter(Boolean).join(' · ')}</p>
     <button type="button" onClick={saveTrip} className="mt-2 min-h-[44px] rounded-lg border px-3 py-2 text-xs">{activeSavedId?(th?'อัปเดตแผนที่บันทึก':'Update saved trip'):(th?'บันทึกทริป':'Save trip')}</button>
    </section>}
    {saveStatus&&<p role="status" className="text-xs text-muted-foreground">{saveStatus}</p>}
    {!messages.length&&<div className="space-y-4 py-10 text-center"><span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-teal-500/10 text-teal-500"><Sparkles className="h-8 w-8"/></span><h2 className="text-2xl font-bold">{th?'อยากไปเที่ยวที่ไหน?':'Where would you like to go?'}</h2><p className="text-sm text-muted-foreground">{th?'บอกจังหวัด จำนวนวัน งบรวม และสไตล์ที่ชอบได้เลย':'Tell me your destination, days, budget and travel style'}</p><button type="button" onClick={()=>submit(th?'อยากเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท เน้นธรรมชาติ ไม่อยากขับรถไกล':'Chiang Mai 3 days budget 6000 baht nature short drives')} className="rounded-2xl border px-4 py-3 text-left text-sm hover:bg-muted">{th?'ลอง: เชียงใหม่ 3 วัน งบ 6,000 บาท เน้นธรรมชาติ':'Try: Chiang Mai, 3 days, ฿6,000, nature'}</button></div>}
    <div role="log" aria-label={th?"ประวัติการสนทนา":"Conversation history"} aria-relevant="additions" className="flex min-w-0 flex-col gap-4">
    {messages.map((message,index)=><div key={message.id}
     ref={index===messages.length-1?latestReply:undefined} tabIndex={-1}
     className={message.plan?'w-full min-w-0 scroll-mt-3 rounded-3xl':message.role==='user'?'flex min-w-0 justify-end':'flex min-w-0 items-start gap-1.5 sm:gap-2'}>
     {message.role==='assistant'&&!message.plan&&<span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500/15 text-teal-500"><Bot className="h-4 w-4"/></span>}
     <div className={message.plan?'min-w-0 rounded-3xl border bg-card p-3 text-[15px] leading-6 shadow-sm [overflow-wrap:anywhere] sm:p-5':`min-w-0 max-w-[calc(100%-2.5rem)] break-words rounded-2xl px-3 py-3 text-[15px] leading-6 whitespace-pre-line sm:max-w-[88%] sm:px-4 ${message.role==='user'?'rounded-br-sm bg-primary text-primary-foreground':'rounded-bl-sm border bg-card'}`}>
      {message.plan?<div className="rounded-2xl bg-primary/10 p-4">
       <p className="mb-2 flex items-center gap-2 text-xs font-bold text-primary"><Sparkles aria-hidden size={16}/>PaiNaiDee AI</p>
       <p className="whitespace-pre-line">{message.text}</p>
      </div>:message.text}
      {message.stop&&<p className="mt-2 rounded-lg bg-muted px-3 py-2">
       {message.stop.included?(th?'จัดจุดแวะลงในแผนแล้ว':'Included in this itinerary'):(th?'แผนนี้ยังไม่มีจุดแวะที่ขอ':'The requested stop is missing from this itinerary')} · {message.stop.name}
      </p>}
      {message.plan&&<div ref={message.id===lastPlanId?latestPlan:undefined} tabIndex={-1} className="mt-4 w-full min-w-0 max-w-full scroll-mt-3 space-y-4"><div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{th?'แผนเที่ยวรายวัน':'Day-by-day itinerary'}</h2>
        {message.id===lastPlanId&&<Button variant="outline" type="button" className="min-h-[44px] rounded-xl text-primary" disabled={pending} onClick={editTrip}>
         {th?'ปรับเงื่อนไขทริป':'Adjust trip details'}
        </Button>}
       </div>
       {message.ride&&<TripConnection th={th} days={message.plan.days??[]} ride={message.ride} pending={pending}
        balance={previewLedger?.balance} local={expenses.localTransport} apply={message.id===lastPlanId&&hasPlan&&message.ride.choice===selectedRoute?.choice&&message.ride.ledger?.outbound===routeLedger?.outbound?
         value=>setExpenses(previous=>({...previous,localTransport:value})):undefined}/>}
       {message.plan.publicRoadLimit?<PublicTripDays maxRoadMinutes={message.plan.publicRoadLimit} days={message.plan.days??[]} th={th}/>:message.plan.completeness?.status!=='saved'&&message.plan.days?.some(d=>d.stops?.some(Boolean))&&<TripTimeSchedule days={message.plan.days} th={th}/>}
       {message.id===lastPlanId&&hasPlan&&message.ride&&message.ride.choice===selectedRoute?.choice&&routeLedger&&previewLedger&&
        <TripReturn people={details.people} estimated={routeLedger.estimated} th={th} choice={selectedRoute.choice} days={message.plan.days??[]} ledger={previewLedger} pending={pending}
         apply={value=>setExpenses(previous=>({...previous,returnTransport:value}))}/>}
       <h3 className="text-base font-semibold">{th?'แผนที่สถานที่แนะนำ':'Suggested places on the map'}</h3><TripTimelineMap key={message.id} th={th} days={message.plan.completeness?.requestedDays??message.plan.days?.length??1} stops={planStops(message.plan)} available={[]} verifiedRoad={message.plan.completeness?.status==='complete'}/><TripCatalogueReferences th={th} places={message.plan.catalogueEvidence}/>{profile&&<PreferencePlaceActions th={th}
       profile={profile} onToggle={togglePlace} places={[...new Map(planStops(message.plan).flatMap(({place})=>{
        if(String(place.source)==='google_places')return [];
        const entry=profilePlace({id:place.id,name:place.nameLocal||place.name});
        return entry?[[entry.id,entry] as const]:[];
       })).values()]}/>}{message.plan.recovery?.sources&&<p className="text-xs text-muted-foreground">{Object.entries(message.plan.recovery.sources).map(([d,s])=>`${th?'วันที่':'Day'} ${d}: ${s==='ai'?'AI':s==='smart'?'Smart Planner':s==='hybrid'?'AI + Smart Planner':s==='google'?'Google Maps':'Partial'}`).join(' · ')}</p>}</div>}
     </div>
     {message.role==='user'&&<span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted"><UserRound className="h-4 w-4"/></span>}
    </div>)}
    </div>
    {transport.destination && <TripTransportCosts key={`${transport.destination}:${transport.origin}`} th={th}
      destinationId={transport.destination} suggestedOrigin={transport.origin}
      selectedRouteId={selectedRoute?.choice.id} onSelectRoute={selectRoute} onOriginChange={() => {setSelectedRoute(null);setExpenses(previous=>({...previous,returnTransport:undefined}));}} />}
    {selectedRoute && <TripRouteBudget people={details.people} key={selectedRoute.choice.id+':'+details.people}
      th={th} choice={selectedRoute.choice} ledger={selectedRoute.ledger}
      initialBudget={selectedRoute.initialBudget} initialOutbound={selectedRoute.initialOutbound}
      arrival={['khao-sok','donsak-seatran'].includes(selectedRoute.choice.destinationId)
        ? (th?'สุราษฎร์ฯ':'Surat Thani') : transportGraph.destinations[selectedRoute.choice.destinationId].name[th?'th':'en']}
      knownOutbound={selectedRoute.choice.estimatePerPerson===null?(selectedRoute.choice.knownPerPerson??0)*details.people:undefined}
      cheaper={cheaper??undefined}
      onChooseCheaper={cheaper?()=>selectRoute(cheaper.choice,selectedRoute.options):undefined}
      onSave={ledger=>{
       setSelectedRoute(current=>current?{...current,initialBudget:ledger.total,initialOutbound:ledger.outbound,ledger}:null);
       setTrip(current=>({...current,budget:ledger.total,budgetUnit:'total'}));
      }}
      onEdit={()=>setSelectedRoute(current=>current?{...current,ledger:null}:null)}
      onContinue={()=>void submit(th?'ช่วยจัดแผนเที่ยวต่อ':'Plan the rest of my trip')}
      pending={pending} />}
    {displayTotal!==null&&details.province&&<div ref={budgetPanel} tabIndex={-1} className="min-w-0 scroll-mt-3 rounded-2xl"><TripExpenseBudget th={th} total={displayTotal}
      outbound={routeLedger?.outbound??null} outboundEstimated={Boolean(routeLedger?.estimated)} allowManualOutbound={!selectedRoute}
      inputs={expenses} admissions={admissions} freeAlternatives={freeAlternatives} hasPlan={hasPlan}
      pending={pending} days={trip.days} onChange={setExpenses}
      onFreePlan={()=>void submit(th?'จัดแผนใหม่โดยเน้นที่เข้าฟรี':'Replan with free admission',true)}
      onShorterTrip={()=>void submit(th?`เปลี่ยนเป็น ${Math.max(1,(trip.days??1)-1)} วัน`:
       `Change to ${Math.max(1,(trip.days??1)-1)} days`)} /></div>}
    {pending&&<div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none"/>{th?'กำลังจัดทริปและตรวจเส้นทางถนน...':'Planning and verifying road routes...'}</div>}
    <div ref={bottom}/>
   </div>
  </main>
  <form onSubmit={e=>{e.preventDefault();void submit();}} className="z-30 w-full min-w-0 shrink-0 border-t bg-background px-2 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:px-3">
   <div className="mx-auto flex w-full min-w-0 max-w-3xl items-end gap-2 rounded-3xl border bg-card p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring">
    <textarea ref={composer} aria-label={th?'ข้อความถึง PaiNaiDee AI':'Message PaiNaiDee AI'} rows={1} maxLength={500} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void submit();}}} placeholder={th?'ถามเรื่องทริปหรือบอกสถานที่ที่อยากไป...':'Ask about your next trip...'} className="max-h-32 min-h-[44px] min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base outline-none"/>
    <button type="submit" disabled={pending||!draft.trim()||facets.isLoading} aria-label={th?'ส่งข้อความ':'Send'} className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"><Send className="h-5 w-5"/></button>
   </div>
   {facets.isError&&<p className="mx-auto mt-1 max-w-3xl text-xs text-red-500">{th?'ไม่สามารถโหลดรายชื่อจังหวัดได้ กรุณาลองใหม่':'Unable to load provinces. Please retry.'}</p>}
   <div className="mx-auto mt-1 flex max-w-3xl items-center justify-center gap-4 text-[11px] text-muted-foreground"><Link to="/privacy" className="hover:underline">Privacy Policy</Link><Link to="/terms" className="hover:underline">Terms of Use</Link></div>
  </form>
 </div>;
}
