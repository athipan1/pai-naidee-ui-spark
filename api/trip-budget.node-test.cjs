'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseAdmission,admissionQuote,itemizeTripBudget,readTripAdmission}=require('./trip-budget.cjs');
const now=Date.parse('2026-12-07T10:00:00Z');
const fresh={text:'ค่่าเข้า',checkedAt:'2026-12-01',sourceUrl:'https://park.example.test/fee'};

test('only an explicit free or a single unambiguous per-person price is recognized',()=>{
 assert.equal(parseAdmission('เข้าชมฟรี'),0);
 assert.equal(parseAdmission('ค่าเข้า: ๑๒๕ บาท/คน'),125);
 assert.equal(parseAdmission('1,250 THB per person'),1250);
 for(const text of ['คนไทย 40 บาท ต่างชาติ 200 บาท','50–120 บาท/คน','ราคา 100 บาท','ฟรีเฉพาะเด็ก','20 บาท/คัน','เข้าฟรี (เฉพาะวันหยุด)']){
  assert.equal(parseAdmission(text),null,text);
 }
});

test('only current admission evidence with a valid source can be costed',()=>{
 assert.equal(admissionQuote({...fresh,text:'เข้าฟรี'},now).unitAmount,0);
 assert.equal(admissionQuote({...fresh,text:'200 บาท/คน',checkedAt:'2026-11-01'},now),null);
 assert.equal(admissionQuote({...fresh,text:'200 บาท/คน',checkedAt:'2026-12-08'},now),null);
 assert.equal(admissionQuote({...fresh,text:'200 บาท/คน',sourceUrl:'javascript:void(0)'},now),null);
});

test('itemization accounts for per-person amounts without counting unknown as zero',()=>{
 const quote=admissionQuote({...fresh,text:'150 บาท/คน'},now);
 const free=admissionQuote({...fresh,text:'เข้าฟรี'},now);
 const result=itemizeTripBudget({requested:250,people:2,days:[{stops:[{id:'a',name:'Paid'},{id:'b',name:'Missing'}]}],
  quotes:new Map([['a',quote],['c',free]]),alternatives:[{id:'c',name:'Free nearby'}]});
 assert.equal(result.knownSubtotal,300);
 assert.equal(result.estimatedTotal,null);
 assert.equal(result.status,'over_budget');
 assert.equal(result.missingAdmissions,1);
 assert.deepEqual(result.admissions.map(x=>x.amount),[300,null]);
 assert.equal(result.admissions[0].sourceUrl,'https://park.example.test/fee');
 assert.equal(result.freeAlternatives[0].name,'Free nearby');
 assert.ok(!('categories' in result));
});

test('reviewed admission lookup reads published places and filters unsupported records',async()=>{
 const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok'}).format(new Date());
 const sql=async(parts,...params)=>{
  const statement=parts.join('?');
  assert.match(statement,/FROM place_publication_details/);
  assert.match(statement,/INNER JOIN places/);
  assert.match(statement,/<> 'admin_direct'/);
  assert.deepEqual(params[0],['a','b']);
  return [{place_id:'a',admission:{...fresh,text:'เข้าชมฟรี',checkedAt:now}},
   {place_id:'b',admission:{...fresh,text:'ไม่แน่ใจ',checkedAt:now}}];
 };
 const proxy=Object.assign((part,...args)=>Array.isArray(part)&&!Object.hasOwn(part,'raw')?part:sql(part,...args),{});
 const quotes=await readTripAdmission(()=>proxy,['a','b','a']);
 assert.equal(quotes.get('a').unitAmount,0);
 assert.equal(quotes.has('b'),false);
});
