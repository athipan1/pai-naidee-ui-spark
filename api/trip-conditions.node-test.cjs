const test = require('node:test');
const assert = require('node:assert/strict');
const { createConditionsHandler, createWeatherReader, parkConditions, summarize } = require('./trip-conditions.cjs');

const today = '2026-12-15';
const now = Date.parse(today + 'T00:00:00Z');
const latest = new Date(now - 3600000).toISOString();
const official = 'https://news.dnp.go.th/news/43500';
const row = (time, value, amount) => ({ time, data: {
  instant: { details: { air_temperature: value } },
  next_1_hours: { details: { precipitation_amount: amount } },
} });
const data = { properties: { meta: { updated_at: latest }, timeseries: [
  row(today+'T02:00:00Z', 23.6, 0), row(today+'T07:00:00Z', 29.7, 2), row(today+'T18:00:00Z', 44, 20),
] } };
const notice = {
  place:'erawan', scope:'site', status:'open', areaTh:'น้ำตกเอราวัณ', areaEn:'Erawan Falls',
  sourceUrl:official, reviewedAt:latest, publishedAt:'2026-12-14T12:00:00Z',from:today,through:'2026-12-17',
};

test('summarize daytime samples using Thai dates, no invented temperature/rain, rejecting stale data', () => {
  assert.deepEqual(summarize(data, today, now),{ updatedAt:latest, lowC:24, highC:30, rain:'forecast' });
  assert.equal(summarize(data,'2026-12-16',now),null);
  assert.equal(summarize(data,today,now+20*3600000),null);
  assert.equal(summarize({properties:{meta:data.properties.meta,timeseries:[row(today+'T02:00:00Z',23,undefined)]}},today,now).rain,'unverified');
});
test('verified partial closure is not a whole-site closure; stale/unofficial notices are unverified', () => {
  const area = {...notice,scope:'area',status:'closed',areaTh:'น้ำตกชั้น 7',areaEn:'Waterfall level 7'};
  assert.equal(parkConditions('erawan',today,now,[notice,area]).status,'partial');
  assert.equal(parkConditions('erawan',today,now,[area]).notices[0].areaEn,'Waterfall level 7');
  assert.equal(parkConditions('erawan',today,now,[{...notice,status:'closed'},area]).status,'closed');
  assert.equal(parkConditions('erawan',today,now,[{...notice,reviewedAt:'2026-12-10T00:00:00Z'}]).status,'unverified');
  assert.equal(parkConditions('erawan',today,now,[{...notice,sourceUrl:'https://dnp.go.th.example.org'}]).status,'unverified');
  assert.equal(parkConditions('erawan','2026-12-18',now,[notice]).status,'unverified');
  assert.equal(parkConditions('khao-sok',today,now,[notice]).status,'unverified');
});
test('later reopening wins; an official closure is preferred for tied contradictory evidence', () => {
  const closed = {...notice,status:'closed'};
  assert.equal(parkConditions('erawan',today,now,[notice,closed,notice]).status,'closed');
  assert.equal(parkConditions('erawan',today,now,[closed,{...notice,publishedAt:'2026-12-14T18:00:00Z'}]).status,'open');
});
test('MET receives only approved park coordinates, reuses in-flight results and honors Expires/Last-Modified', async () => {
  let t=now, calls=0;
  const read=createWeatherReader(async (url, options) => {
    assert.equal(url.origin,'https://api.met.no');
    assert.equal(String(url.searchParams),'lat=14.3688&lon=99.1447');
    assert.match(options.headers['User-Agent'],/github\.com\/athipan1/);
    calls++;
    if (calls===1) return new Response(JSON.stringify(data),{headers:{expires:new Date(now+3600000).toUTCString(),'Last-Modified':new Date(now-3600000).toUTCString()}});
    assert.equal(options.headers['If-Modified-Since'],new Date(now-3600000).toUTCString());
    return new Response(null,{status:304});
  },()=>t);
  const result=await Promise.all([read('erawan'),read('erawan')]);
  assert.deepEqual(result,[data,data]); assert.equal(calls,1);
  t+=1800000; assert.deepEqual(await read('erawan'),data); assert.equal(calls,1);
  t+=1800001; assert.deepEqual(await read('erawan'),data); assert.equal(calls,2);
});
test('provider errors degrade only weather; valid official status remains visible', async () => {
  let calls=0;
  const handler=createConditionsHandler({now:()=>now, notices:[notice],readWeather:async()=>{calls++;throw Error('offline');}});
  const run=async query=>{
    const response={code:200};
    await handler({query},{set(k,v){response[k]=v},status(n){response.code=n;return this},json(body){response.body=body}});
    return response;
  };
  const r=await run({place:'erawan',date:today});
  assert.equal(r.code,200);
  assert.equal(r.body.forecast,null);
  assert.equal(r.body.park.status,'open');
  assert.equal(r['Cache-Control'],'no-store');
  for(const query of [{place:'__proto__',date:today},{place:'erawan',date:'2026-12-32'},{place:'erawan',date:'2026-12-14'}, {place:'erawan',date:'2026-12-22'}]) {
    assert.equal((await run(query)).code,400);
  }
  assert.equal(calls,1);
});
