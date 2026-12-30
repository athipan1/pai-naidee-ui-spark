'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {rankRoadStops}=require('./basic-trip-road.cjs');
const places=['a','b','c','d'].map((id,i)=>({id,coordinates:{lat:13+i*.01,lng:100+i*.01}}));
test('chooses fastest verified road leg, not input ordering',async()=>{const route=async(a,b)=>({status:'verified_route',distanceKm:b.id==='c'?2:10,durationMinutes:b.id==='c'?8:35});const r=await rankRoadStops(places,{days:1,maxRoadMinutes:45,mode:'car'},route);assert.equal(r.stops[1].id,'c');assert.equal(r.legs[0].durationMinutes,8);});
test('rejects unknown and long routes without fallback',async()=>{const r=await rankRoadStops(places,{days:1,maxRoadMinutes:45,mode:'car'},async()=>({status:'unverified'}));assert.equal(r.status,'partial');assert.equal(r.stops.length,1);assert.equal(r.legs.length,0);});
test('never calls routing for unsupported coordinates',async()=>{let calls=0;const r=await rankRoadStops([{id:'bad',coordinates:{lat:99,lng:100}}],{days:2,mode:'car'},async()=>{calls++;return {status:'verified_route'}});assert.equal(calls,0);assert.equal(r.status,'partial');});

for(const days of [2,3,4,5]){
 test('multi-day '+days+' uses bounded routes and canonical IDs',async()=>{
  const many=Array.from({length:18},(_,i)=>({id:'p'+String(i).padStart(2,'0'),name:'Place '+i,nameLocal:'ที่ '+i,province:'กาญจนบุรี',category:'nature',rating:4,images:[],tags:[],coordinates:{lat:13+i*.002,lng:100+i*.002}}));
  let calls=0;
  const result=await rankRoadStops(many,{days,maxRoadMinutes:90,mode:'car'},async()=>{calls++;return {status:'verified_route',distanceKm:8,durationMinutes:12};});
  assert.equal(result.status,'complete');
  assert.equal(result.stops.length,days*3);
  assert.equal(result.legs.length,days*2);
  assert.ok(calls<=36);
  assert.equal(result.routingCalls,calls);
  assert.ok(result.stops.every(stop=>stop.id===stop.place.id&&stop.place.nameLocal));
  assert.equal(new Set(result.stops.map(stop=>stop.id)).size,result.stops.length);
 });
 test('multi-day '+days+' fails closed on unavailable roads',async()=>{
  const many=Array.from({length:days*3},(_,i)=>({id:'p'+i,coordinates:{lat:13+i*.002,lng:100+i*.002}}));
  const result=await rankRoadStops(many,{days,maxRoadMinutes:90,mode:'car'},async()=>({status:'unverified'}));
  assert.equal(result.status,'partial');assert.equal(result.legs.length,0);
 });
}

test('public fallback puts the requested park before catalogue order and leaves unverified days empty',async()=>{
 const island={id:'island',province:'สุราษฎร์ธานี',nameLocal:'อ่าวโฉลกหลำ',coordinates:{lat:9.7,lng:100}};
 const park={...island,id:'curated-khao-sok-national-park',nameLocal:'อุทยานแห่งชาติเขาสก'};
 const options={days:2,mode:'public',waypoints:[{name:'เขาสก'}]};
 const result=await rankRoadStops([...Array.from({length:45},(_,i)=>({...island,id:String(i)})),park],options);
 assert.equal(result.status,'partial');
 assert.deepEqual(result.stops.map(x=>x.id),[park.id]);
 assert.equal(result.routingCalls,0);
 assert.equal(result.roadVerified,false);
 assert.equal((await rankRoadStops([island],options)).status,'unavailable');
 assert.equal((await rankRoadStops([park],{...options,waypoints:[{id:'wrong',name:park.nameLocal}]})).status,'unavailable');
});

const [van, boat] = require('./public-network.mjs').links;
const corridor = [van.from,van.to,boat.to].map((id,i)=>({...places[i],id,province:van.province}));
const publicOptions = {mode:'public',days:2,waypoints:[{name:'เขาสก'}]};
test('public suggestions span days without claiming verified roads or fares',async()=>{
 const result=await rankRoadStops([...places,...corridor].reverse(),publicOptions,()=>assert.fail('road call'));
 assert.deepEqual(result.stops.map(s=>[s.day,s.order,s.id]),[[1,1,van.from],[2,1,van.to],[2,2,boat.to]]);
 assert.deepEqual(result.transfers.map(t=>[t.status,t.mode]),[['suggested','van'],['suggested','boat']]);
 assert.equal(result.status,'partial');
 assert.equal(result.roadVerified,false);
 assert.deepEqual(result.legs,[]);
 assert.equal(result.routingCalls,0);
});
test('no skipped pier, unrequested third day, long van, or reverse boat',async()=>{
 const ids=async(input,options={})=>(await rankRoadStops(input,{...publicOptions,...options})).stops.map(s=>s.id);
 assert.deepEqual(await ids([corridor[0],corridor[2]]),[van.from]);
 assert.deepEqual(await ids(corridor.slice(0,2)),[van.from,van.to]);
 assert.deepEqual(await ids(corridor,{days:1}),[van.from]);
 assert.deepEqual(await ids(corridor,{maxRoadMinutes:45}),[van.from]);
 assert.deepEqual(await ids([...corridor,...places],{days:5}),corridor.map(p=>p.id));
 assert.deepEqual(await ids(corridor,{waypoints:[{id:boat.to}]}),[boat.to]);
 assert.deepEqual(await ids([corridor[0],{...corridor[1],province:'other'}]),[van.from]);
});
test('explicit second stop takes priority over suggested connections',async()=>{
 const result=await rankRoadStops([...corridor,...places],{...publicOptions,waypoints:[{id:van.from},{id:'b'}]});
 assert.deepEqual(result.stops.map(s=>s.id),[van.from,'b']);
 assert.equal(result.transfers[0].status,'unknown');
});

const names = require('./public-stop-names.json');
const connections = require('./public-network.mjs').links.filter(edge => edge.flexibleDay);
const fixture = (id,province) => ({...places[0], id, province, name:names[id].at(-1)});
for (const edge of connections) {
 test('directed public connection: '+edge.en, async()=>{
  const pair = [edge.from,edge.to].map(id=>fixture(id,edge.province));
  const options = {mode:'public',days:2,waypoints:[{name:names[edge.from][0]},{id:edge.to}]};
  const result=await rankRoadStops([...pair].reverse(),options,()=>assert.fail('unexpected road lookup'));
  assert.deepEqual(result.stops.map(s=>[s.id,s.day]),[[edge.from,1],[edge.to,2]]);
  assert.equal(result.status,'partial');
  assert.deepEqual(result.transfers,[{day:2,from:edge.from,to:edge.to,status:'suggested',mode:edge.mode,line:edge.line}]);
  assert.equal(result.roadVerified,false);
  assert.equal(new URL(edge.url).protocol,'https:');
  assert.ok(edge.th && edge.en && edge.noteTh && edge.noteEn && edge.source);
  const missing=await rankRoadStops(pair.slice(0,1),options);
  assert.equal(missing.status,'unavailable');
 });
}
test('a province-only public plan chooses connected stops, respects day capacity and avoids loops',async()=>{
 const buses=connections.filter(l=>l.line.startsWith('phuket-'));
 const input=[places[0],...buses.map(l=>fixture(l.from,l.province))];
 const plan=await rankRoadStops(input,{mode:'public',days:1});
 assert.deepEqual(plan.stops.map(s=>s.id),buses.slice(0,3).map(l=>l.from));
 const longer=await rankRoadStops(input,{mode:'public',days:5});
 assert.equal(longer.stops.length,4);
 assert.equal(new Set(longer.stops.map(s=>s.id)).size,4);
 const limited=await rankRoadStops(input,{mode:'public',days:2,maxRoadMinutes:15,waypoints:[{id:buses[2].from}]});
 assert.ok(!limited.stops.some(s=>s.id===buses[2].to));
});
test('Bangkok aliases work together without accepting a place in the wrong province',async()=>{
 const arun=fixture('curated-wat-arun','กรุงเทพฯ');
 const pho=fixture('curated-wat-pho','กรุงเทพมหานคร');
 const options={mode:'public',days:2,waypoints:[{name:'วัดอรุณ'}]};
 assert.equal((await rankRoadStops([pho,arun],options)).transfers.length,1);
 assert.equal((await rankRoadStops([{...pho,province:'กระบี่'},arun],options)).transfers.length,0);
});
test('Patong to Rawai uses a full chain in either direction or leaves the transfer unknown',async()=>{
 const ids=connections.filter(l=>l.line.startsWith('phuket-')).slice(0,4).map(l=>l.from);
 const rows=ids.map(id=>fixture(id,'ภูเก็ต'));
 const options={days:2,mode:'public',waypoints:[{name:'ป่าตอง'},{name:'ราไวย์'}]};
 const plan=await rankRoadStops(rows,options);
 assert.deepEqual(plan.stops.map(s=>s.id),ids);
 assert.deepEqual(plan.stops.map(s=>s.day),[1,2,2,2]);
 assert.ok(plan.transfers.every(t=>t.status==='suggested'));
 const back=await rankRoadStops(rows,{...options,waypoints:[...options.waypoints].reverse()});
 assert.deepEqual(back.stops.map(s=>s.id),[...ids].reverse());
 for(const result of [await rankRoadStops(rows.filter((_,i)=>i!==2),options),
                      await rankRoadStops(rows,{...options,maxRoadMinutes:15})]){
   assert.deepEqual(result.stops.map(s=>s.id),[ids[0],ids[3]]);
   assert.equal(result.transfers[0].status,'unknown');
 }
 assert.equal((await rankRoadStops(rows,{...options,days:1})).status,'unavailable');
});

const { compileLines, links } = require('./public-network.mjs');
const { networkFor, orderedPath } = require('./public-path.cjs');
test('line migration preserves directional stop count and source metadata',()=>{
 assert.equal(links.length,26);
 assert.equal(new Set(links.map(l=>l.line)).size,20);
 for(const edge of links)assert.ok(edge.th && edge.en && edge.source && edge.url.startsWith('https://'));
});
test('connects van to boat only through the municipal pier and on the correct day',async()=>{
 const opts={...publicOptions,waypoints:[{id:van.from},{id:boat.to}]};
 const plan=await rankRoadStops(corridor,opts);
 assert.deepEqual(plan.stops.map(s=>[s.id,s.day]),[[van.from,1],[van.to,2],[boat.to,2]]);
 assert.deepEqual(plan.transfers.map(t=>t.mode),['van','boat']);
 for (const r of [await rankRoadStops([corridor[0],corridor[2]],opts),
                  await rankRoadStops(corridor,{...opts,maxRoadMinutes:45})]){
   assert.deepEqual(r.transfers.map(t=>t.status),['unknown']);
 }
 assert.equal((await rankRoadStops(corridor,{...opts,days:1})).status,'unavailable');
});
test('routes through intermediates before a non-final waypoint in either direction',async()=>{
 const ids=connections.filter(l=>l.line.startsWith('phuket-')).slice(0,4).map(l=>l.from);
 const rows=ids.map(id=>fixture(id,'ภูเก็ต'));
 for(const chain of [ids,[...ids].reverse()]){
  const plan=await rankRoadStops(rows,{mode:'public',days:2,waypoints:[chain[0],chain[2],chain[3]].map(id=>({id}))});
  assert.deepEqual(plan.stops.map(s=>s.id),chain);
  assert.ok(plan.transfers.every(t=>t.status==='suggested'));
 }
});
test('prefers fewer transfers, rejects unlisted changes, missing stops and reverse service',()=>{
 const line=(id,ids,acceptsTransfersFrom=[])=>({id,mode:'train',province:'test',source:'test',url:'https://example.org/',day:'flex',
   titleTh:'สาย',titleEn:'Line',stops:[...ids].map(id=>({id,th:id,en:id})),acceptsTransfersFrom});
 const map=new Map([...('abcde')].map(id=>[id,{id,province:'test'}]));
 const graph=(...lines)=>networkFor(map,90,compileLines(lines));
 const a=line('short','ab'), b=line('change','be',['short']), direct=line('through','acde');
 assert.equal(orderedPath(graph(a,line('no-change','be')),['a','e'],2),undefined);
 assert.deepEqual(orderedPath(graph(a,b,direct),['a','e'],2).map(p=>p.edge.to),['c','d','e']);
 assert.deepEqual(orderedPath(graph(a,b,direct),['a','e'],1).map(p=>p.edge.to),['b','e']);
 assert.equal(orderedPath(graph(direct),['e','a'],2),undefined);
 assert.equal(orderedPath(graph(direct),['a','d','c'],2),undefined);
 map.delete('c');
 assert.equal(orderedPath(graph(direct),['a','e'],2),undefined);
 assert.throws(()=>compileLines([line('loop','aba')]));
 assert.throws(()=>compileLines([a,a]));
 assert.throws(()=>compileLines([{...a,mode:'bus'}]));
});

test('adding an ordered stop extends the route without editing other pairs',()=>{
 const original=require('./public-trip-lines.json').find(l=>l.id==='phuket-south');
 const stops=[...original.stops,{id:'test-extension',th:'จุดทดสอบ',en:'Test stop',minutesFromPrevious:10}];
 const edges=compileLines([{...original,stops}]);
 const rows=new Map(stops.map(s=>[s.id,{province:original.province}]));
 const path=orderedPath(networkFor(rows,90,edges),[stops[0].id,'test-extension'],2);
 assert.deepEqual(path.map(p=>p.edge.to),stops.slice(1).map(s=>s.id));
 assert.equal(path.length,4);
 assert.deepEqual(path.map(p=>p.day),[1,2,2,2]);
});

test('regional lines preserve the ten provinces and both supported directions',async()=>{
 const provinces=['เชียงใหม่','เชียงราย','นครราชสีมา','ชลบุรี','ตราด'];
 assert.equal(new Set(links.map(e=>e.province)).size,10);
 for(const province of provinces){
  const pair=links.filter(e=>e.province===province);
  assert.equal(pair.length,2);
  const [out,back]=pair;
  assert.equal(out.from,back.to);
  assert.equal(out.to,back.from);
  const rows=pair.map(e=>fixture(e.from,province));
  for(const e of pair){
   const plan=await rankRoadStops(rows,{days:5,mode:'public',waypoints:[{name:names[e.from].at(-1)}]});
   assert.deepEqual(plan.stops.map(p=>p.id),[e.from,e.to]);
   assert.equal(plan.transfers[0].line,e.line);
   assert.equal(plan.status,'partial');
   assert.equal(plan.routingCalls,0);
   const wrong=rows.map(p=>p.id===e.to?{...p,province:'other'}:p);
   const blocked=await rankRoadStops(wrong,{days:2,mode:'public',waypoints:[{id:e.from}]});
   assert.equal(blocked.transfers.length,0);
   if(e.mode==='bus'||e.mode==='songthaew'){
    const short=await rankRoadStops(rows,{days:2,mode:'public',waypoints:[{id:e.from}],maxRoadMinutes:15});
    assert.equal(short.transfers.length,0);
   }
  }
 }
});
