// Adapter for Phase 8A's bounded, explicitly checked pilot response.
// No province-wide assumptions; a forecast is not a safety verdict.
type PilotPlace='khao-sok'|'erawan';
const HOUR=3600000;
const sites:Record<PilotPlace,{lat:number;lng:number;names:string[]}>={
 'khao-sok':{lat:8.9149,lng:98.5301,names:['ที่ทำการอุทยานแห่งชาติเขาสก','ที่ทำการอุทยานเขาสก','khao sok national park headquarters','khao sok park headquarters']},
 erawan:{lat:14.3688,lng:99.1447,names:['น้ำตกเอราวัณ','erawan waterfall','erawan falls']},
};
export function pilotPlace(stop:{name?:string;nameLocal?:string;coordinates?:unknown}):PilotPlace|null{
 const pos=stop.coordinates as {lat?:unknown;lng?:unknown}|undefined;
 if(typeof pos?.lat!=='number'||typeof pos.lng!=='number'||!Number.isFinite(pos.lat)||!Number.isFinite(pos.lng))return null;
 const names=[stop.name,stop.nameLocal].map(n=>n?.trim().toLowerCase().replace(/\s+/g,' '));
 for(const [key,site] of Object.entries(sites)){
  if(site.names.some(n=>names.includes(n))&&Math.hypot(pos.lat-site.lat,pos.lng-site.lng)<=0.01)return key as PilotPlace;
 }
 return null;
}
type RecordValue=Record<string,unknown>;
const record=(v:unknown):RecordValue|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as RecordValue:null;
const validDate=(v:unknown):v is string=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function official(value:unknown){
 try{if(typeof value!=='string')return false;const u=new URL(value);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&(u.hostname==='dnp.go.th'||u.hostname.endsWith('.dnp.go.th'));}catch{return false;}
}
export type ConditionSignal={kind:'closure';source:string;checkedAt:string}|{kind:'rain';checkedAt:string}|{kind:'unknown'};
export function conditionSignal(value:unknown,place:PilotPlace,date:string,now=Date.now()):ConditionSignal{
 const r=record(value);
 if(!r||r.place!==place||r.date!==date||!validDate(date)||date<new Date(now+7*HOUR).toISOString().slice(0,10)||date>new Date(now+7*HOUR+6*24*HOUR).toISOString().slice(0,10))return {kind:'unknown'};
 const park=record(r.park),forecast=record(r.forecast);
 if(park?.status==='closed'&&Array.isArray(park.notices)){
  for(const raw of park.notices){
   const n=record(raw);if(!n||n.scope!=='site'||n.status!=='closed'||!official(n.source)||typeof n.checkedAt!=='string'||!validDate(n.from)||!validDate(n.through)||n.from>date||n.through<date)continue;
   const checked=Date.parse(n.checkedAt);
   if(Number.isFinite(checked)&&checked<=now&&now-checked<=48*HOUR)return {kind:'closure',source:n.source as string,checkedAt:n.checkedAt};
  }
 }
 if(forecast?.rain==='forecast'&&typeof forecast.updatedAt==='string'){
  const checked=Date.parse(forecast.updatedAt);
  if(Number.isFinite(checked)&&checked<=now&&now-checked<=18*HOUR)return {kind:'rain',checkedAt:forecast.updatedAt};
 }
 return {kind:'unknown'};
}
