'use strict';

const DAY=86400000;
const MAX=500000;
const round=amount=>Math.round(amount*100)/100;

// Only parse unambiguous THB prices. Do not choose a visitor tier, price range,
// child rate or optional surcharge on the traveler's behalf.
function parseAdmission(text) {
 if(typeof text!=='string'||text.length>160)return null;
 const digits='๐๑๒๓๔๕๖๗๘๙';
 const value=text.normalize('NFKC').trim().replace(/[๐-๙]/g,d=>String(digits.indexOf(d))).replace(/\s+/g,' ');
 if(/^(?:ฟรี|เข้าฟรี|เข้าชมฟรี|ไม่เก็บค่าเข้า(?:ชม)?|free admission|admission free)$/i.test(value))return 0;
 const match=/^(?:ค่าเข้า(?:ชม)?\s*[:：]?\s*)?((?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?)\s*(?:บาท|THB)\s*(?:\/\s*คน|ต่อคน|per person)$/i.exec(value);
 if(!match)return null;
 const price=Number(match[1].replaceAll(',',''));
 return Number.isFinite(price)&&price>=0&&price<=MAX?price:null;
}

function admissionQuote(fact,now=Date.now()){
 if(!fact||typeof fact.checkedAt!=='string'||fact.checkedAt.length>35)return null;
 const checkedAt=/^\d{4}-\d{2}-\d{2}$/.test(fact.checkedAt)?fact.checkedAt+'T00:00:00+07:00':fact.checkedAt;
 const timestamp=Date.parse(checkedAt);
 if(!Number.isFinite(timestamp)||timestamp>now||now-timestamp>30*DAY)return null;
 let source;
 try{source=new URL(fact.sourceUrl);}catch{return null;}
 if(source.protocol!=='https:'||source.username||source.password||source.href.length>1000)return null;
 const unitAmount=parseAdmission(fact.text);
 if(unitAmount===null)return null;
 return {unitAmount,sourceUrl:source.href,checkedAt:fact.checkedAt};
}

async function readTripAdmission(getSql,ids){
 const unique=[...new Set(ids.filter(id=>typeof id==='string'&&id.length<=120))].slice(0,45);
 if(!unique.length)return new Map();
 const sql=getSql();
 // Use only existing reviewed public records. Do not apply migrations or require any new data.
 try{
  const rows=await sql`
   SELECT d.place_id, d.evidence -> 'admissionFee' AS admission
   FROM place_publication_details d INNER JOIN places p ON p.id = d.place_id
   WHERE d.place_id IN ${sql(unique)}
   AND COALESCE(d.evidence ->> 'publicationMode','') <> 'admin_direct'
  `;
  return new Map(rows.flatMap(row=>{
   const quote=admissionQuote(row.admission);
   return quote?[[String(row.place_id),quote]]:[];
  }));
 }catch(error){
  if(error?.code==='42P01')return new Map();
  throw error;
 }
}

function itemizeTripBudget({days,people,requested,quotes,alternatives=[]}){
 const admissions=days.flatMap(d=>d.stops).filter(Boolean).map(stop=>{
  const id=String(stop.id),quote=quotes.get(id);
  return {
   id,name:stop.name||stop.nameLocal||id,amount:quote?round(quote.unitAmount*people):null,
   ...(quote?{sourceUrl:quote.sourceUrl,checkedAt:quote.checkedAt}:{}),
  };
 });
 const missingAdmissions=admissions.filter(line=>line.amount===null).length;
 const knownSubtotal=round(admissions.reduce((sum,item)=>sum+(item.amount??0),0));
 const planned=new Set(admissions.map(line=>line.id));
 const freeAlternatives=alternatives.filter(place=>!planned.has(String(place.id))&&quotes.get(String(place.id))?.unitAmount===0)
  .slice(0,4).map(place=>({id:String(place.id),name:place.nameLocal||place.name,...quotes.get(String(place.id))}));
 return {
  method:'itemized',requested,estimatedTotal:null,knownSubtotal,missingAdmissions,admissions,freeAlternatives,
  status:knownSubtotal>requested?'over_budget':'incomplete',
  unpricedCategories:['returnTransport','localTransport','accommodation','meals'],verifiedPrices:false,
 };
}
module.exports={parseAdmission,admissionQuote,readTripAdmission,itemizeTripBudget};
