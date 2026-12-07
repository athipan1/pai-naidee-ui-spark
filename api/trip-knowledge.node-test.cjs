'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {searchInput,retrieveKnowledge,answerKnowledge,freshFact,rankWithModel,registerKnowledgeRoute}=require('./trip-knowledge.cjs');
const now=Date.parse('2026-12-07T16:00:00Z');
const arun={id:'curated-wat-arun',name:'Wat Arun',nameLocal:'วัดอรุณราชวราราม',category:'Temple',province:'กรุงเทพมหานคร',exact:true,summary:'วัดริมเจ้าพระยา',sourceUrl:null,verifiedAt:null};

test('Thai aliases, province-only discovery, category concepts and Phase 1 JSON are retrievable',()=>{
 const hours=searchInput('วัดอรุณเปิดกี่โมง');
 assert.ok(hours.aliasIds.includes('curated-wat-arun'));
 assert.equal(searchInput('แนะนำที่เที่ยวเชียงใหม่').area,'เชียงใหม่');
 assert.equal(searchInput('แนะนำที่เที่ยวเชียงใหม่').terms.length,0);
 assert.ok(searchInput('เชียงใหม่มีน้ำตกที่ไหนบ้าง').terms.some(({term})=>term==='waterfall'));
 assert.ok(searchInput(JSON.stringify({waypoints:['วัดอรุณ'],origin:'ระยอง',budget:5000}),'กรุงเทพมหานคร').aliasIds.includes('curated-wat-arun'));
});

test('Postgres retrieval binds data, reads only public places and strips time-sensitive description claims',async()=>{
 let calls=0;
 const sql=async(parts,...args)=>{
  calls++;
  assert.ok(parts.join('?').includes('FROM places p'));
  assert.doesNotMatch(parts.join('?'),/private|draft|places_candidate/);
  assert.equal(args.at(-1),5);
  assert.ok(args[0].includes('waterfall'));
  return [{id:'local',name:'Waterfall',name_local:'น้ำตกจริง',province:'เชียงใหม่',category:'Waterfall',
   description:'น้ำตกในป่า; เปิด 08:00; ค่าเข้า 50 บาท',source_url:'https://park.example.test/place'}];
 };
 sql.json=JSON.stringify;
 const [place]=await retrieveKnowledge(sql,'เชียงใหม่มีน้ำตกที่ไหนบ้าง','',5);
 assert.equal(place.summary,'น้ำตกในป่า');
 assert.equal(calls,1);
});

test('hours and fees use recent evidence only and do not call AI for precise facts',async()=>{
 const result=await answerKnowledge('วัดอรุณเปิดกี่โมง ค่าเข้าเท่าไหร่',{
  now,getSql:()=>({}),retrieve:async()=>[arun],
  getPlaceById:async()=>({placeFacts:{
   openingHours:{text:'08.00–17.00 น.',checkedAt:'2026-12-01',sourceUrl:'https://place.example.test/hours'},
   admissionFee:{text:'฿200',checkedAt:'2026-10-01',sourceUrl:'https://place.example.test/fee'},
  }}),rank:()=>assert.fail('precise facts should never use model'),
 });
 assert.equal(result.status,'partial');
 assert.equal(result.places[0].facts.openingHours.text,'08.00–17.00 น.');
 assert.equal(result.places[0].facts.admissionFee,null);
 assert.equal(result.places[0].summary,'');
 assert.equal(freshFact({text:'10',checkedAt:'2026-12-08',sourceUrl:'https://park.example.test/'},now),null);
 assert.equal(freshFact({text:'10',checkedAt:'2026-12-01',sourceUrl:'javascript:void(0)'},now),null);
});

test('no exact location means no opening hours are shown from a neighboring result',async()=>{
 const result=await answerKnowledge('วัดเปิดกี่โมง',{getSql:()=>({}),retrieve:async()=>[{...arun,exact:false}],
  getPlaceById:()=>assert.fail('must resolve exact place first')});
 assert.equal(result.status,'need_place');
 assert.deepEqual(result.places,[]);
});

test('generation can only rank retrieved IDs; malformed answers never supply a new place or claims',async()=>{
 const evidence=[arun,{...arun,id:'local-two'}];
 let content='{"ids":["outside-catalogue"]}';
 const options={key:'mock',configFor:async()=>({model:'example/schema:free',paidEnabled:false}),request:async(url,req)=>{
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
  const body=JSON.parse(req.body);
  assert.deepEqual(body.response_format.json_schema.schema.properties.ids.items.enum,['curated-wat-arun','local-two']);
  return {choices:[{finish_reason:'stop',message:{content}}]};
 }};
 assert.deepEqual(await rankWithModel('แนะนำวัด',evidence,()=>{},options),[]);
 content='{"ids":["local-two"],"hours":"always open"}';
 assert.deepEqual(await rankWithModel('แนะนำวัด',evidence,()=>{},options),[]);
 content='{"ids":["local-two"]}';
 assert.deepEqual(await rankWithModel('แนะนำวัด',evidence,()=>{},options),['local-two']);
 const answer=await answerKnowledge('แนะนำวัด',{getSql:()=>null,retrieve:async()=>evidence,
  getPlaceById:()=>assert.fail('detail not needed'),rank:async()=>{throw Error('unavailable');}});
 assert.equal(answer.method,'catalog');
 assert.equal(answer.places.length,2);
});

test('knowledge route distinguishes a catalogue outage from zero matches',async()=>{
 let handler;
 registerKnowledgeRoute({post:(path,_limit,h)=>{assert.equal(path,'/api/ai/trip-knowledge');handler=h;}},{
  getSql:()=>null,retrieve:async()=>{throw Error('offline');}
 });
 const res={set:(k,v)=>assert.deepEqual([k,v],['Cache-Control','no-store']),status(n){this.code=n;return this;},json(value){return value;}};
 await handler({body:{question:'x'.repeat(401)}},res);
 assert.equal(res.code,400);
 await handler({body:{question:'เชียงใหม่มีอะไรเที่ยว'}},res);
 assert.equal(res.code,503);
});

test('preview adapter fetches only the existing public catalogue and its stable place ID',async()=>{
 const {registerPublicKnowledgePreview}=require('./trip-knowledge-public.cjs');
 let handler;
 const paths=[];
 registerPublicKnowledgePreview({post:(_path,_limit,h)=>{handler=h;}},async(url)=>{
  const target=new URL(url);
  assert.equal(target.origin,'https://painaidee-api-production.up.railway.app');
  paths.push(target.pathname);
  return {ok:true,json:async()=>({...arun,description:'วัดริมน้ำ',placeFacts:{
   openingHours:{text:'09.00–16.00 น.',checkedAt:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok'}).format(new Date()),sourceUrl:'https://park.example.test/'}
  }})};
 });
 const result=await handler({body:{question:'วัดอรุณเปิดกี่โมง'}},{set:()=>{},json:value=>value});
 assert.equal(result.places[0].id,'curated-wat-arun');
 assert.equal(result.places[0].facts.openingHours.text,'09.00–16.00 น.');
 assert.ok(paths.length>=1&&paths.every(path=>path==='/api/places/curated-wat-arun'));
});

test('planner keeps requested retrieval candidates without bypassing geography and validation',()=>{
 const {selectTripCandidates}=require('./ai-trip-plan.cjs');
 const rows=Array.from({length:30},(_,i)=>({id:String(i),province:'เชียงใหม่',category:'Nature',rating:5,coordinates:{lat:18.8,lng:98.9}}));
 const explicit={id:'requested',province:'เชียงใหม่',category:'Nature',rating:0,coordinates:{lat:18.8,lng:98.9}};
 const bad={...explicit,id:'other',province:'กระบี่'};
 const input={province:'เชียงใหม่',days:1};
 const list=selectTripCandidates([...rows,explicit,bad],input,{nature:true},new Map([['requested',{exact:true}],['other',{exact:true}]]));
 assert.equal(list[0].id,'requested');
 assert.ok(!list.some(item=>item.id==='other'));
 assert.ok(list.length<=24);
});
