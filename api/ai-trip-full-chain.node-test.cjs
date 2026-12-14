'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {registerAiTripRoutes}=require('./ai-trip-plan.cjs');
const originalFetch=global.fetch;
const originals={OPENROUTER_API_KEY:process.env.OPENROUTER_API_KEY,OPENROUTER_MODEL:process.env.OPENROUTER_MODEL,GEOAPIFY_API_KEY:process.env.GEOAPIFY_API_KEY,AI_MAX_OUTPUT_TOKENS:process.env.AI_MAX_OUTPUT_TOKENS};
const json=(data,status=200)=>({ok:status>=200&&status<300,status,headers:{get:()=>null},json:async()=>data});
function fakePlaces(){
 return Array.from({length:6},(_,i)=>({id:'nature-'+(i+1),name:'Nature '+(i+1),nameLocal:'Nature '+(i+1),province:'เชียงใหม่',category:'Nature',tags:['Nature'],rating:5-i*.1,coordinates:{lat:18.80+i*.002,lng:98.90+i*.002}}));
}
async function invoke(modelOutput,{free=false,quotes,personalization}={}){
 let handler;
 registerAiTripRoutes({post:(path,_limiter,h)=>{assert.equal(path,'/api/ai/trip-plan');handler=h;}},{
  listPlaces:async()=>({attractions:fakePlaces()}),
  ...(quotes?{readAdmissionPrices:async()=>quotes}:{}),
  getSql:()=>async()=>[{model_id:'nvidia/nemotron-3.5-lightning:free',structured_output:false,updated_at:new Date()}],
 });
 const calls=[];
 global.fetch=async(url,options={})=>{
  calls.push(String(url));
  if(String(url).includes('openrouter.ai')) {
   const payload=JSON.parse(options.body);
   assert.equal(payload.model,'nvidia/nemotron-3.5-lightning:free');
   assert.equal(payload.max_tokens,2400);
   assert.equal(payload.provider.allow_fallbacks,false);
   if(personalization) {
    const prompt=payload.messages.find(m=>m.role==='user').content;
    assert.ok(!prompt.includes('private-visit-test-fixture'));
    assert.ok(!Object.hasOwn(JSON.parse(prompt),'personalization'));
   }
   return json({model:payload.model,choices:[{finish_reason:'stop',message:{content:modelOutput}}],usage:{prompt_tokens:100,completion_tokens:200,total_tokens:300,cost:0}});
  }
  if(String(url).includes('geoapify.com/v1/routing'))return json({features:[{properties:{distance:1200,time:600}}]});
  return json({});
 };
 const req={body:{message:'เที่ยวเชียงใหม่ 3 วัน งบ 10000 ชอบธรรมชาติ ไม่อยากขับรถไกล',province:'เชียงใหม่',days:3,people:1,budget:free?300:10000,transport:'car',...(personalization?{personalization}:{}),...(free?{budgetPreference:'free_admission'}:{})},ip:'127.0.0.1',headers:{}};
 const res={statusCode:200,status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;}};
 await handler(req,res);
 return {res,calls};
}
test('full backend integration: selected free model -> JSON -> places -> road -> budget',async()=>{
 process.env.OPENROUTER_API_KEY='stub-not-real';process.env.OPENROUTER_MODEL='nvidia/nemotron-3.5-lightning:free';process.env.AI_MAX_OUTPUT_TOKENS='2400';process.env.GEOAPIFY_API_KEY='stub-not-real';
 try {
  const output='Here is your itinerary:\n'+String.fromCharCode(96).repeat(3)+'json\n'+JSON.stringify({days:[1,2,3].map(day=>({day,placeIds:['nature-'+(day*2-1),'nature-'+day*2]}))})+'\n'+String.fromCharCode(96).repeat(3);
  const {res,calls}=await invoke(output,{personalization:{interests:['nature'],favorites:['nature-4'],visited:['private-visit-test-fixture']}});
  assert.equal(res.statusCode,200,JSON.stringify(res.body));
  assert.equal(res.body.status,'complete');
  assert.equal(res.body.completeness.status,'complete');
  assert.equal(res.body.days.length,3);
  assert.ok(res.body.days.every(day=>day.stops.length===2));
  assert.ok(res.body.days.every(day=>day.legs.length===1&&day.legs[0].road.status==='verified_route'));
  assert.equal(res.body.budget.requested,10000);
  assert.equal(res.body.budget.estimatedTotal,null);
  assert.equal(res.body.budget.status,'incomplete');
  assert.ok(res.body.budget.admissions.every(line=>line.amount===null));
  assert.equal(res.body.budget.verifiedPrices,false);
  assert.ok(calls.some(url=>url.includes('openrouter.ai')));
  assert.ok(calls.some(url=>url.includes('geoapify.com/v1/routing')));
 } finally {global.fetch=originalFetch;for(const [key,value] of Object.entries(originals))value===undefined?delete process.env[key]:process.env[key]=value;}
});
test('full backend rejects hallucinated IDs and recovers with verified Smart Planner places',async()=>{
 process.env.OPENROUTER_API_KEY='stub-not-real';process.env.OPENROUTER_MODEL='nvidia/nemotron-3.5-lightning:free';process.env.AI_MAX_OUTPUT_TOKENS='2400';process.env.GEOAPIFY_API_KEY='stub-not-real';
 try {
  const {res}=await invoke(JSON.stringify({days:[{day:1,placeIds:['invented-id']}]}));
  assert.equal(res.statusCode,200,JSON.stringify(res.body));
  assert.equal(res.body.provider,'smart_fallback');
  assert.equal(res.body.status,'complete');
  assert.equal(res.body.days.length,3);
  assert.ok(res.body.days.every(day=>day.stops.every(stop=>stop.id!=='invented-id')));
 } finally {global.fetch=originalFetch;for(const [key,value] of Object.entries(originals))value===undefined?delete process.env[key]:process.env[key]=value;}
});

test('free replan does not choose a paid or unpriced place even if the model proposes it',async()=>{
 process.env.OPENROUTER_API_KEY='stub-not-real';process.env.OPENROUTER_MODEL='nvidia/nemotron-3.5-lightning:free';process.env.AI_MAX_OUTPUT_TOKENS='2400';process.env.GEOAPIFY_API_KEY='stub-not-real';
 try {
  const source={sourceUrl:'https://park.example.test/fees',checkedAt:'2026-12-06'};
  const quotes=new Map([['nature-1',{...source,unitAmount:200}],['nature-2',{...source,unitAmount:0}],['nature-3',{...source,unitAmount:0}]]);
  const {res}=await invoke(JSON.stringify({days:[{day:1,placeIds:['nature-1','nature-4']}]}),{free:true,quotes});
  assert.equal(res.statusCode,200,JSON.stringify(res.body));
  assert.ok(res.body.budget.admissions.length>0);
  assert.ok(res.body.budget.admissions.every(x=>x.amount===0));
  assert.equal(res.body.budget.estimatedTotal,null);
  const missing=await invoke('unused',{free:true,quotes:new Map()});
  assert.equal(missing.res.statusCode,422);
  assert.equal(missing.res.body.code,'NO_VERIFIED_FREE_ADMISSION');
 } finally {global.fetch=originalFetch;for(const [key,value] of Object.entries(originals))value===undefined?delete process.env[key]:process.env[key]=value;}
});
