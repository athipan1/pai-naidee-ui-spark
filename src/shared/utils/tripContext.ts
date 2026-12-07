import provinceNames from '../../../api/province-names.en.json';
import { parseTripIntent, type TripIntent } from './tripIntent';
import { detectTransportDestination, transportContext } from '../transport/transportIntent';
import { transportGraph } from '../transport/hubSeed';

export type PlaceRef = { name: string; province: string | null };
export type TripContext = {
  origin: string | null;
  destinations: string[];
  waypoints: PlaceRef[];
  days: number | null;
  people: number | null;
  budget: number | null;
  budgetUnit: 'total' | 'person_day';
  style: TripIntent['style'];
  transport: TripIntent['transport'];
  avoidLongDrives: boolean;
};
export type TripPatch = Partial<TripContext>;
export const emptyTrip = (): TripContext => ({
  origin: null, destinations: [], waypoints: [], days: null, people: null,
  budget: null, budgetUnit: 'total', style: 'balanced', transport: 'car', avoidLongDrives: false,
});
const aliases = Object.entries(provinceNames);
const thaiNumber: Record<string, number> = {ศูนย์:0,หนึ่ง:1,เอ็ด:1,สอง:2,ยี่:2,สาม:3,สี่:4,ห้า:5,หก:6,เจ็ด:7,แปด:8,เก้า:9};
const units: Record<string, number> = {สิบ:10,ร้อย:100,พัน:1000,หมื่น:10000,แสน:100000};
const digits = '๐๑๒๓๔๕๖๗๘๙';
const wordNumber = '(?:ศูนย์|หนึ่ง|เอ็ด|สอง|ยี่|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย|พัน|หมื่น|แสน|[0-9,])+';
function amount(raw: string) {
 const value = raw.replaceAll(',', '');
 if (/^\d+$/.test(value)) return Number(value);
 let pending = 0, total = 0;
 for (const {0: token} of value.matchAll(/\d+|ศูนย์|หนึ่ง|เอ็ด|สอง|ยี่|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย|พัน|หมื่น|แสน/g)) {
   if (token in units) { total += (pending || 1) * units[token]; pending = 0; }
   else pending = thaiNumber[token] ?? Number(token);
 }
 return total + pending;
}
const lastAmount = (matches: Iterable<RegExpMatchArray>) => {
 const m = [...matches].at(-1);
 return m ? amount(m[1]) : null;
};
const escape = (s:string) => Array.from(s,c=>'[.*+?^$${}()|[]\\'.includes(c)?'\\'+c:c).join('');
function mentions(text:string, provinces:string[]) {
 const entries = provinces.map(p=>[p, p==='กรุงเทพมหานคร'?'Bangkok':aliases.find(([key])=>key===p)?.[1]] as const);
 const found = entries.flatMap(([name,en])=>{
  const re = new RegExp((name==='กรุงเทพมหานคร'?'กรุงเทพ(?:มหานคร|ฯ)?':escape(name))+(en?'|\\b'+escape(en).replaceAll(' ','\\s+')+'\\b':''),'gi');
  return [...text.matchAll(re)].map(m=>({ name, start:m.index!, end:m.index!+m[0].length }));
 }).sort((a,b)=>a.start-b.start||b.end-a.end);
 return found.filter((f,i)=>!found.slice(0,i).some(prev=>prev.start<=f.start&&prev.end>=f.end));
}
const distinct = <T>(values:T[]) => Array.from(new Set(values));
export function extractLocalTurn(raw:string, previous:TripContext, provinces:string[]):TripPatch {
 const text = raw.trim().replace(/[๐-๙]/g,c=>String(digits.indexOf(c)));
 const patch:TripPatch={};
 const numbers=(unit:string)=>lastAmount(text.matchAll(new RegExp('('+wordNumber+')\\s*(?:'+unit+')','gi')));
 const bare=/^\d[\d,]*$/.test(text)?amount(text):null;
 const days=numbers('วัน(?!ที่)|days?\\b')??(previous.days===null&&bare!==null&&bare<=5?bare:null), people=numbers('คน(?!ต่อ)|people\\b|persons?\\b');
 const budget=lastAmount(text.matchAll(new RegExp('(?:งบ(?:ประมาณ)?|budget|มีเงิน|ไม่เกิน)\\s*(?:(?:เป็น|รวม|ทั้งหมด|ประมาณ|ไม่เกิน|ที่)\\s*)*(?:฿\\s*)?('+wordNumber+')','gi')))
   ?? numbers('บาท|baht\\b') ?? (previous.days!==null&&previous.budget===null ? bare : null);
 if(days!==null && days<=99) patch.days=days;
 if(people!==null && people<=99) patch.people=people;
 if(budget!==null && budget<=500000) {
  patch.budget=budget;
  patch.budgetUnit=/(?:ต่อคนต่อวัน|คน\/วัน|คนต่อวัน)/.test(text)?'person_day':'total';
 }
 const base=parseTripIntent(text,[]);
 if (base.style!=='balanced') patch.style=base.style;
 if (/ไม่เน้น|เที่ยวผสม|balanced/i.test(text)) patch.style='balanced';
 if (base.avoidLongDrives) patch.avoidLongDrives=true;
 if (/เดินทางไกลได้|ขับ(?:รถ)?ไกลได้|long drives? (?:are )?ok/i.test(text)) patch.avoidLongDrives=false;
 if (base.transport==='public') patch.transport='public';
 if (/ขับรถเอง|รถยนต์|รถส่วนตัว|เช่ารถเที่ยว|เดินทางเอง|self.driv/i.test(text)) patch.transport='car';

 // Separate an explicit departure clause before resolving destinations.
 const originCue=/(?:ออกจาก|เดินทางจาก|เริ่มจาก|จาก|ตอนนี้อยู่(?:ที่)?|อยู่(?:ที่)?|ต้นทาง(?:เป็น)?[:：]?|\bfrom\b)\s*(?:จ\.|จังหวัด\s*)?/i.exec(text);
 const from=originCue ? text.slice(originCue.index+originCue[0].length) : '';
 const afterBoundary=from.search(/อยาก|จะไป|\s+ไป|ไป(?:เที่ยว|ที่)|แวะ|แล้ว|→|\bto\b/i);
 const firstOrigin=mentions(from,provinces).find(m=>m.start===0);
 const originPart=firstOrigin?.name ?? (afterBoundary>=0 ? from.slice(0,afterBoundary).trim() : '');
 const mapped=transportContext([text]);
 if(originCue && (originPart || mapped.origin)) patch.origin=mapped.origin || originPart.slice(0,80);
 let remaining=text;
 if(originCue) {
  const consumed=firstOrigin?.end ?? (afterBoundary>=0?afterBoundary:from.length);
  remaining=text.slice(0,originCue.index)+' '+from.slice(consumed);
 }
 const locations=mentions(remaining,provinces);
 const known=mapped.destination&&!mapped.destination.startsWith('province:')?transportGraph.destinations[mapped.destination]:undefined;
 const knownInDestination=known && transportContext([remaining]).destination===mapped.destination ? known : undefined;
 const add=/แวะ|เพิ่ม|ต่อที่|แล้วไป|\balso\b|\badd\b/i.test(remaining);
 const remove=/เอา.{0,40}ออก|(?:ไม่แวะ|ไม่ไป)|\bremove\b/i.test(remaining);
 const selected=locations.map(m=>m.name);
 if (knownInDestination && provinces.includes(knownInDestination.province) && !selected.includes(knownInDestination.province)) {
   selected.unshift(knownInDestination.province);
 }
 if (selected.length) {
  patch.destinations = (remove ? previous.destinations.filter(p=>!selected.includes(p)) : add
    ? distinct([...previous.destinations,...selected]) : distinct(selected)).slice(0,3);
 }
 const point=/(?:แวะ(?:ที่)?|จุดแวะ(?:คือ)?[:：]?|สนใจ|(?:อยาก)?ไปเที่ยว(?:ที่)?|\bstop at\b)\s*([^,;\n]{2,80})/i.exec(remaining)?.[1]
   ?.split(/\s+|แล้ว|ก่อน|งบ|จำนวน|เป็นเวลา/)[0]?.trim();
 if (knownInDestination && !remove) {
   const name=knownInDestination.name.th;
   patch.waypoints=[...(add?previous.waypoints.filter(p=>p.name!==name):[]),{name,province:knownInDestination.province}].slice(-5);
 } else if (point && !remove && !locations.some(l=>l.name===point) && !/^(?:ธรรมชาติ|ทะเล|ภูเขา|น้ำตก)$/.test(point)) {
   if (add || locations.length) patch.waypoints=[...previous.waypoints.filter(p=>p.name!==point),{name:point,province:selected.at(-1)??previous.destinations.at(-1)??null}].slice(-5);
 }
 if (remove && point) patch.waypoints=previous.waypoints.filter(p=>p.name!==point);
 if (patch.destinations && !patch.waypoints) patch.waypoints=previous.waypoints.filter(w=>w.province===null||patch.destinations!.includes(w.province));
 return patch;
}
export function applyTripPatch(context:TripContext, patch:TripPatch):TripContext {
 return {...context,...patch};
}
export function toTripIntent(trip:TripContext,th:boolean):TripIntent {
 const {destinations,days:requested,people:party,budget,budgetUnit,style,transport,avoidLongDrives}=trip;
 const days=requested??0, people=party??1;
 const totalBudget=budget===null?null:budget*(budgetUnit==='person_day'?Math.max(days,1)*Math.max(people,1):1);
 const issues:string[]=[];
 if(people<1||people>10) issues.push(th?'จำนวนผู้เดินทางต้องอยู่ระหว่าง 1–10 คน':'Choose between 1 and 10 travelers.');
 if(totalBudget!==null && (totalBudget<500*Math.max(days,1)*people||totalBudget>500000))
  issues.push(th?'งบรวมต้องไม่น้อยกว่า 500 บาทต่อคนต่อวัน และไม่เกิน 500,000 บาท':'Budget must be at least ฿500 per person per day and no more than ฿500,000.');
 if(destinations.length>days&&days>0) issues.push(th?'ขออย่างน้อยจังหวัดละ 1 วัน หรือระบุจังหวัดที่อยากตัดออกครับ':'Allow at least one day per province, or remove a province.');
 return {province:destinations[0]??'',days,people,totalBudget,style,transport,avoidLongDrives,maxLegKm:avoidLongDrives?30:100,issues};
}
export function itineraryMessage(trip:TripContext,province:string,budget:number,days:number,people:number){
 return JSON.stringify({province,days,people,budget,origin:trip.origin,
  style:trip.style, driving:trip.avoidLongDrives?'avoid long drives':'standard',
  waypoints:trip.waypoints.filter(p=>p.province===null||p.province===province).map(p=>p.name).slice(0,3).map(s=>s.slice(0,40)),
 });
}
export function allocateProvinceDays(destinations:string[],days:number,budget:number) {
 let offset=0;
 return destinations.map((province,i)=>{
  const count=Math.floor(days/destinations.length)+(i<days%destinations.length?1:0);
  const satang=Math.round(budget*100);
  const allocation=(Math.floor(satang*(offset+count)/days)-Math.floor(satang*offset/days))/100;
  const segment={province,days:count,budget:allocation,offset};
  offset+=count;
  return segment;
 });
}
export function transportFromTrip(trip:TripContext) {
 const first=trip.destinations[0];
 const target=trip.waypoints.find(w=>w.province===first&&detectTransportDestination(w.name)&&
  !detectTransportDestination(w.name)?.startsWith('province:'));
 return transportContext([trip.origin?'อยู่ '+trip.origin:'',target?.name??first??'']);
}
export function readTripPatch(value:unknown,provinces:string[]):TripPatch {
 if (!value||typeof value!=='object'||Array.isArray(value)) return {};
 const v=value as Record<string,unknown>, result:TripPatch={};
 const short=(s:unknown):s is string=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=80&&!/[<>\u0000-\u001f]/u.test(s);
 if(short(v.origin)) result.origin=v.origin;
 const mapProvince=(p:unknown)=>p==='กรุงเทพฯ'&&provinces.includes('กรุงเทพมหานคร')?'กรุงเทพมหานคร':p;
 const province=(p:unknown):p is string=>typeof p==='string'&&provinces.includes(p);
 if(Array.isArray(v.destinations)&&v.destinations.length<=3) {
  const named=v.destinations.map(mapProvince);
  if(named.every(province)) result.destinations=distinct(named);
 }
 if(Array.isArray(v.waypoints)&&v.waypoints.length<=5) {
  const named=v.waypoints.map((p:unknown)=>{
   if(!p||typeof p!=='object')return null;
   const {name,province:raw}=p as Record<string,unknown>, area=mapProvince(raw);
   return short(name)&&(area===null||province(area))?{name,province:area as string|null}:null;
  });
  if(named.every((p):p is PlaceRef=>p!==null)) result.waypoints=named;
 }
 for(const key of ['days','people','budget'] as const) {
  const n=v[key];
  if(typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=(key==='budget'?500000:99)) result[key]=n;
 }
 if(v.budgetUnit==='total'||v.budgetUnit==='person_day')result.budgetUnit=v.budgetUnit;
 if(v.style==='balanced'||v.style==='nature'||v.style==='culture')result.style=v.style;
 if(v.transport==='car'||v.transport==='public')result.transport=v.transport;
 if(typeof v.avoidLongDrives==='boolean')result.avoidLongDrives=v.avoidLongDrives;
 return result;
}
const savedKey='painaidee.saved-trips.v1';
export type SavedStop={id:string;name:string;province:string;coordinates:{lat:number;lng:number}};
export type SavedDay={day:number;stops:SavedStop[]};
export type SavedTrip={ id:string; trip:TripContext; updatedAt:number; itinerary:SavedDay[] };
export function savedItinerary(value:unknown):SavedDay[]{
 if(!Array.isArray(value))return [];
 return value.slice(0,5).flatMap(d=>{
  if(!d||!Number.isInteger(d.day)||d.day<1||d.day>5||!Array.isArray(d.stops))return [];
  const stops:SavedStop[]=d.stops.slice(0,3).flatMap((s:unknown)=>{
   if(!s||typeof s!=='object')return [];
   const place=s as Record<string,unknown>;
   const {id,name,province,coordinates,source,googleMapsUri,googlePlaceId}=place;
   if(typeof id!=='string'||!/^(?:[a-z0-9_-]{1,100}|cms:[a-f0-9-]{36})$/i.test(id)||source==='google_places'||googleMapsUri||googlePlaceId
    ||typeof name!=='string'||!name||typeof province!=='string'||!province
    ||!coordinates||typeof coordinates!=='object')return [];
   const {lat,lng}=coordinates as Record<string,unknown>;
   if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||lat<5||lat>21||lng<97||lng>106)return [];
   return [{id,name:name.slice(0,200),province:province.slice(0,80),coordinates:{lat,lng}}];
  });
  return [{day:d.day,stops}];
 });
}
export function readSavedTrips(){
 try {
  const raw=localStorage.getItem(savedKey);
  if(!raw||raw.length>50000) return [];
  const stored:unknown=JSON.parse(raw);
  if(!Array.isArray(stored))return [];
  const provinces=[...Object.keys(provinceNames),'กรุงเทพมหานคร'];
  return stored.slice(0,10).flatMap(s=>typeof s?.id==='string'&&s.id.length<=80&&Number.isFinite(s.updatedAt)
   ? [{id:s.id,updatedAt:s.updatedAt,itinerary:savedItinerary(s.itinerary),trip:applyTripPatch(emptyTrip(),readTripPatch(s.trip,provinces))}] : []) as SavedTrip[];
 }catch{return [];}
}
export function writeSavedTrips(trips:SavedTrip[]){
 try{localStorage.setItem(savedKey,JSON.stringify(trips.slice(0,10)));return true;}catch{return false;}
}
