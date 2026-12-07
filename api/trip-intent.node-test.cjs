'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {schema,readContext,extractIntent,registerTripIntentRoute}=require('./trip-intent.cjs');
const blanks=Object.fromEntries(schema.required.map(key=>[key,null]));
const config={model:'example/available:free',paidEnabled:false};

test('uses a strict structured schema and returns only changed fields',async()=>{
 const patch=await extractIntent('ไปเชียงใหม่สองคน งบห้าพัน',{}, {apiKey:'mock',config,request:async(url,req)=>{
  const body=JSON.parse(req.body);
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(body.response_format.type,'json_schema');
  assert.equal(body.response_format.json_schema.strict,true);
  assert.deepEqual(body.response_format.json_schema.schema,schema);
  assert.equal(body.provider.require_parameters,true);
  return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({...blanks,people:2,budget:5000})}}]};
 }});
 assert.deepEqual(patch,{people:2,budget:5000});
});

test('invalid, out-of-schema and paid responses cannot update a trip',async()=>{
 assert.equal(readContext({...blanks,people:2.5},true),null);
 assert.equal(readContext({...blanks,destinations:['not a province']},true),null);
 assert.equal(readContext({...blanks,waypoints:[{name:'x',province:'เชียงใหม่',unexpected:true}]},true),null);
 assert.equal(readContext({...blanks,tools:[]},true),null);
 assert.equal(await extractIntent('test',{}, {apiKey:'mock',config:{...config,paidEnabled:true},request:()=>assert.fail('paid request')}),null);
});

test('route returns safe fallback when inference is down and rejects invalid context',async()=>{
 let handler;
 registerTripIntentRoute({post:(url,_limit,h)=>{assert.equal(url,'/api/ai/trip-intent');handler=h;}},{extract:async()=>{throw Error('not available');}});
 const res={set:(name,v)=>{assert.equal(name,'Cache-Control');assert.equal(v,'no-store');},status(n){this.code=n;return this;},json(value){return value;}};
 assert.deepEqual(await handler({body:{message:'สองคน',context:{}}},res),{patch:{},source:'fallback'});
 await handler({body:{message:'สองคน',context:{origin:{illegal:true}}}},res);
 assert.equal(res.code,400);
});
