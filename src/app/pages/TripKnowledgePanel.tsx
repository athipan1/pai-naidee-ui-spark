import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MapPin, Search } from 'lucide-react';

type EvidencePlace = {id:string;name:string;nameLocal:string;province:string;sourceUrl?:string|null;verifiedAt?:string|null};
type Fact = {text:string;sourceUrl:string;checkedAt:string};
type KnowledgePlace = EvidencePlace & {category:string;summary:string;facts:{openingHours:Fact|null;admissionFee:Fact|null}};
type KnowledgeResponse = {
 status:'grounded'|'partial'|'need_place'|'no_match';
 requested:{hours:boolean;fees:boolean};
 places:KnowledgePlace[];
 method:'catalog'|'catalog_ai';
};
const endpoint='https://painaidee-api-production.up.railway.app/api/ai/trip-knowledge';

function externalUrl(value?:string|null) {
 if(!value)return undefined;
 try {
  const u=new URL(value);
  if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;
 }catch { /* unrecognized source URI */ }
 return undefined;
}
function dateLabel(date:string,th:boolean) {
 const exact=/^\d{4}-\d{2}-\d{2}$/.test(date)?Date.parse(date):NaN;
 return Number.isFinite(exact)?new Intl.DateTimeFormat(th?'th-TH':'en-GB',{dateStyle:'medium',timeZone:'UTC'}).format(exact):date;
}
const placePath=(id:string)=>'/attraction/'+encodeURIComponent(id);
function Source({url,label}:{url:string;label:string}) {
 return <a href={url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 underline underline-offset-2">
  {label}<ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true"/>
 </a>;
}
function FactRow({fact,th,name}:{fact:Fact|null;th:boolean;name:string}) {
 const url=externalUrl(fact?.sourceUrl);
 return <div className="mt-2 border-t pt-2">
  <dt className="font-medium">{name}</dt>
  <dd>{fact&&url?<>{fact.text}<div className="mt-1 text-xs text-muted-foreground">
   <Source url={url} label={th?'ดูแหล่งข้อมูล':'View source'}/>
   {' · '}{th?'ตรวจเมื่อ':'Checked'} {dateLabel(fact.checkedAt,th)}
  </div></>:(th?'ยังไม่มีข้อมูลล่าสุดที่ยืนยันได้':'No recently verified information available')}</dd>
 </div>;
}
export function TripCatalogueReferences({th,places}:{th:boolean;places?:EvidencePlace[]}) {
 if(!places?.length)return null;
 return <details className="rounded-xl border px-3 py-2 text-xs">
  <summary className="cursor-pointer font-medium">{th?'อ้างอิงจากคลังไปไหนดี':'PaiNaiDee catalogue references'}</summary>
  <ul className="mt-2 space-y-2">
   {places.map(p=><li key={p.id}><Link className="underline" to={placePath(p.id)}>{th?p.nameLocal||p.name:p.name||p.nameLocal}</Link>
    {p.province?' · '+p.province:''}
   </li>)}
  </ul>
 </details>;
}
export default function TripKnowledgePanel({th}:{th:boolean}) {
 const [query,setQuery]=useState('');
 const [answer,setAnswer]=useState<KnowledgeResponse|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{const current=active.current;active.current=null;current?.abort();},[]);
 const search=async()=>{
  const question=query.trim();
  if(question.length<3||active.current)return;
  const ctrl=new AbortController();
  active.current=ctrl;
  setBusy(true);setAnswer(null);setError('');
  const timeout=setTimeout(()=>ctrl.abort(),10000);
  try{
   const options={method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question}),signal:ctrl.signal};
   let response:Response|undefined;
   try{response=await fetch(endpoint,options);}catch{
    if(ctrl.signal.aborted)throw Error('Catalogue request cancelled');
    // Preview origins may not be authorized by the Railway CORS allowlist.
   }
   // The same-origin adapter uses only the existing public catalogue and no secrets.
   if(!response||response.status===404)response=await fetch('/api/ai/trip-knowledge',options);
   if(response.status===429){setError(th?'ค้นหาบ่อยเกินไป ลองใหม่อีกสักครู่':'Too many requests. Try again shortly.');return;}
   if(response.status===404){setError(th?'ระบบค้นจากคลังยังไม่เปิดใช้งานบนเซิร์ฟเวอร์นี้':'Catalogue answers are not enabled on this server yet.');return;}
   if(!response.ok)throw Error('Catalogue request failed');
   const result:KnowledgeResponse=await response.json();
   if(!Array.isArray(result.places)||!result.requested)throw Error('Invalid catalogue response');
   if(active.current===ctrl)setAnswer(result);
  }catch{
   if(active.current===ctrl)setError(th?'ยังค้นข้อมูลไม่ได้ ลองใหม่อีกครั้งครับ':'Could not search the catalogue. Please try again.');
  }finally{
   clearTimeout(timeout);
   if(active.current===ctrl){active.current=null;setBusy(false);}
  }
 };
 return <details className="rounded-2xl border border-teal-500/25 bg-card px-3 py-2">
  <summary className="cursor-pointer py-1 text-sm font-semibold">{th?'ถามข้อมูลสถานที่':'Ask about places'}</summary>
  <section aria-label={th?'ค้นจากคลังไปไหนดี':'Search the PaiNaiDee catalogue'} className="space-y-3 pt-2 text-sm">
   <p className="text-xs text-muted-foreground">{th?'ลองถาม “วัดอรุณเปิดกี่โมง” หรือ “น้ำตกเชียงใหม่มีที่ไหนบ้าง”':'Try “What are Wat Arun’s opening hours?” or “Waterfalls in Chiang Mai”.'}</p>
   <form onSubmit={e=>{e.preventDefault();void search();}} className="flex min-w-0 gap-2">
    <input value={query} onChange={e=>setQuery(e.target.value)} maxLength={400} disabled={busy}
     aria-label={th?'คำถามเกี่ยวกับสถานที่':'Question about a place'}
     placeholder={th?'ชื่อสถานที่ หรือสิ่งที่อยากรู้':'Place name or question'} className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base"/>
    <button disabled={busy||query.trim().length<3} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-teal-500 px-3 font-medium text-slate-950 disabled:opacity-50" type="submit">
     <Search className="h-4 w-4" aria-hidden="true"/>{th?'ค้นจากคลัง':'Search'}
    </button>
   </form>
   <div aria-live="polite">
    {busy&&<p role="status" className="text-muted-foreground">{th?'กำลังค้นจากข้อมูลที่เผยแพร่แล้ว…':'Searching published places…'}</p>}
    {error&&<p role="alert">{error}</p>}
    {answer?.status==='no_match'&&<p>{th?'ยังไม่พบในคลัง ลองระบุชื่อสถานที่หรือจังหวัดเพิ่มครับ':'No match in the catalogue. Try adding a place name or province.'}</p>}
    {answer?.status==='need_place'&&<p>{th?'ขอชื่อสถานที่ให้ชัดขึ้นครับ จะได้ไม่ตอบเวลาเปิดหรือค่าเข้าผิดแห่ง':'Please be more specific so we can check the right place’s hours or fees.'}</p>}
    {!!answer?.places.length&&<div className="space-y-2">
     <p className="text-xs text-muted-foreground">{th?'ข้อมูลจากคลังไปไหนดี':'From the PaiNaiDee catalogue'}</p>
     {answer.places.map(p=>{
      const source=externalUrl(p.sourceUrl);
      return <article key={p.id} className="min-w-0 space-y-1 break-words rounded-xl border bg-background p-3">
       <h2 className="font-semibold"><Link to={placePath(p.id)} className="underline underline-offset-2">{th?p.nameLocal||p.name:p.name||p.nameLocal}</Link></h2>
       <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3 shrink-0" aria-hidden="true"/>{p.province}{p.category?' · '+p.category:''}</p>
       {p.summary&&<p className="text-sm">{p.summary}</p>}
       {(answer.requested.hours||answer.requested.fees)&&<dl>
        {answer.requested.hours&&<FactRow fact={p.facts.openingHours} th={th} name={th?'เวลาเปิด':'Opening hours'}/>}
        {answer.requested.fees&&<FactRow fact={p.facts.admissionFee} th={th} name={th?'ค่าเข้า':'Admission'}/>}
       </dl>}
       {source&&!answer.requested.hours&&!answer.requested.fees&&<p className="text-xs text-muted-foreground"><Source url={source} label={th?'แหล่งข้อมูลสถานที่':'Place source'}/></p>}
      </article>;
     })}
    </div>}
   </div>
  </section>
 </details>;
}
