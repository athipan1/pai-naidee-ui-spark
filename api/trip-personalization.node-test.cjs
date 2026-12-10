const test=require('node:test');
const assert=require('node:assert/strict');
const {readRankingHints}=require('./trip-personalization.cjs');
const {selectTripCandidates,validateRequest,requestPreferences}=require('./ai-trip-plan.cjs');

test('ranking payload allows only bounded enum values and first-party ID syntax',()=>{
  const raw={interests:['culture','ignored','culture','__proto__'],favorites:['a','google:abc','<bad>','a'],visited:['b'],dailyBudget:600,transport:'car',secret:'not accepted'};
  assert.deepEqual(readRankingHints(raw),{interests:['culture'],favorites:['a'],visited:['b']});
  assert.equal(readRankingHints({favorites:Array(21).fill('a')}),null);
  const body={message:'เที่ยวเชียงใหม่',province:'เชียงใหม่',days:1,people:1,budget:1000};
  assert.equal(validateRequest(body).personalization,undefined);
  assert.deepEqual(validateRequest({...body,personalization:raw}).personalization,readRankingHints(raw));
});

test('favorite and interest preferences reorder only eligible places; exact requests win over visit history',()=>{
  const make=(id,category,rating,province='เชียงใหม่')=>({id,category,rating,province,coordinates:{lat:18.8,lng:98.9},tags:[]});
  const places=[make('popular','ธรรมชาติ',5),make('match','วัด',3),make('favorite','ธรรมชาติ',2),make('visited','วัด',4),make('outside','วัด',5,'ระยอง')];
  const hints={interests:['culture'],favorites:['favorite','outside'],visited:['visited','popular']};
  const pick=(input,style,knowledge)=>selectTripCandidates(places,{province:'เชียงใหม่',days:1,...input},requestPreferences(style),knowledge).map(p=>p.id);
  assert.deepEqual(pick({},'เที่ยวทั่วไป'),['popular','visited','match','favorite']);
  assert.deepEqual(pick({personalization:hints},'เที่ยวทั่วไป'),['favorite','match','visited','popular']);
  assert.deepEqual(pick({personalization:hints},'เที่ยวธรรมชาติเท่านั้น'),['favorite','popular']);
  assert.equal(pick({personalization:hints},'ขอไปวัดด้วย',new Map([['visited',{exact:true}]]))[0],'visited');
});
