'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { addScheduleEvidence, readPublishedHours } = require('./trip-schedule-evidence.cjs');

test('uses dated HTTPS opening evidence only', async () => {
  const now = Date.parse('2026-12-07T00:00:00Z');
  const present = { text:'09:00-17:00', checkedAt:'2026-12-04', sourceUrl:'https://venue.example/hours' };
  const rows = [
    {place_id:'ok', hours:present},
    {place_id:'old', hours:{...present,checkedAt:'2026-09-01'}},
    {place_id:'bad', hours:{...present,sourceUrl:'http://venue.example/hours'}},
  ];
  const result = await readPublishedHours((s)=>Array.isArray(s)&&s.raw?rows:'ids', ['ok','old','bad'], now);
  assert.deepEqual([...result.keys()], ['ok']);
  assert.equal(result.get('ok').checkedAt,'2026-12-04T00:00:00+07:00');
});

test('caps extra directed road calls, avoids Google and rejects overlong legs when requested', async () => {
  const place = id => ({id,coordinates:{lat:13,lng:100}});
  const stops = ['a','b','c','google:d'].map(place), made=[];
  const hours = {status:'sourced',value:'09:00-17:00'};
  const existing = [{from:'a',to:'b',road:{status:'verified_route',durationMinutes:18}}];
  const days = [{day:1,stops,legs:existing},{day:2,stops:[place('e'),place('f')],legs:[]}];
  const out = await addScheduleEvidence(days,new Map([['a',{category:'beach'}]]),{avoidLong:true,maxRoadMinutes:45},{
    transport:'car',readHours:async(_sql,ids)=>{
      assert.equal(ids.includes('google:d'),false);
      return new Map([['a',hours],['e',hours]]);
    },
    route:async(from,to)=>{
      made.push([from.id,to.id]);
      return {status:'verified_route',durationMinutes:from.id==='a'?50:14};
    },
  });
  assert.equal(made.length,4);
  assert.equal(out[0].scheduleLegs.length,3);
  assert.equal(out[0].stops[0].category,'beach');
  assert.equal(out[0].stops[0].openingHours,hours);
  assert.equal(out[0].legs,existing);
});

test('does not query road services for public transport and tolerates missing facts', async () => {
  const out = await addScheduleEvidence([{day:1,stops:[{id:'a'},{id:'b'}],legs:[]}],new Map(),{},{
    transport:'public',readHours:async()=>{throw Error('temporary');},
    route:async()=>assert.fail('public routing'),
  });
  assert.deepEqual(out[0].scheduleLegs,[]);
  assert.equal(out[0].stops[0].openingHours.status,'unverified');
});
