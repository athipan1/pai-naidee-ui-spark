import { describe,expect,it } from 'vitest';
import { optimizeItineraryDay,type ScheduleDay } from './itinerarySchedule';
import { proposeReplan } from './tripReplanning';
const now=Date.parse('2026-12-15T00:00:00Z');
const hours={status:'sourced',value:'Mo-Su 09:00-18:00',checkedAt:'2026-12-14T00:00:00Z'};
const day:ScheduleDay={day:1,stops:[{id:'a',category:'cafe',openingHours:hours},{id:'b',category:'cafe',openingHours:hours},{id:'c',category:'cafe',openingHours:hours}],legs:[{from:'a',to:'b',road:{status:'verified_route',durationMinutes:10}},{from:'b',to:'c',road:{status:'verified_route',durationMinutes:10}}]};
const schedule=optimizeItineraryDay(day,'2026-12-16',now);
describe('bounded dynamic replanning',()=>{
 it('skips the final visit without changing earlier visits or mutating the source',()=>{
  const before=JSON.stringify(schedule);const result=proposeReplan(schedule,day,{kind:'closure',stopId:'c'},[],now);
  expect(result.ok).toBe(true);
  if(result.ok){expect(result.removed).toEqual(['c']);expect(result.blocks.filter(b=>b.kind==='visit')).toEqual(schedule.blocks.filter(b=>b.kind==='visit'&&b.stop.id!=='c'));}
  expect(JSON.stringify(schedule)).toBe(before);
 });
 it('refuses a missing directed connector',()=>expect(proposeReplan(schedule,day,{kind:'closure',stopId:'b'},[],now)).toEqual({ok:false,reason:'route'}));
 it('refuses a changed starting location',()=>expect(proposeReplan(schedule,day,{kind:'rain',stopId:'a'},[],now)).toEqual({ok:false,reason:'route'}));
 it('keeps protected visits',()=>expect(proposeReplan(schedule,day,{kind:'closure',stopId:'c'},['c'],now)).toEqual({ok:false,reason:'protected'}));
 it('rejects historical dates and missing dates',()=>{
  expect(proposeReplan({...schedule,date:'2026-12-14'},day,{kind:'closure',stopId:'c'},[],now)).toEqual({ok:false,reason:'date'});
  expect(proposeReplan({...schedule,date:''},day,{kind:'closure',stopId:'c'},[],now)).toEqual({ok:false,reason:'date'});
 });
 it('rejects out-of-range delay',()=>expect(proposeReplan(schedule,day,{kind:'delay',stopId:'c',minutes:181},[],now)).toEqual({ok:false,reason:'event'}));
 it('checks opening evidence before shifting',()=>{
  const unknown={...schedule,blocks:schedule.blocks.map(b=>b.kind==='visit'&&b.stop.id==='c'?{...b,stop:{...b.stop,openingHours:undefined}}:b)};
  expect(proposeReplan(unknown,day,{kind:'delay',stopId:'c',minutes:1},[],now)).toEqual({ok:false,reason:'hours'});
 });
 it('applies a short delay without touching earlier visits',()=>{
  const result=proposeReplan(schedule,day,{kind:'delay',stopId:'c',minutes:1},[],now);
  expect(result.ok).toBe(true);
  if(result.ok){expect(result.changed).toEqual(['c']);expect(result.blocks.filter(b=>b.kind==='visit'&&b.stop.id!=='c')).toEqual(schedule.blocks.filter(b=>b.kind==='visit'&&b.stop.id!=='c'));}
 });
 it('connects two retained visits only with verified directed evidence',()=>{
  const connected:ScheduleDay={...day,scheduleLegs:[{from:'a',to:'c',road:{status:'verified_route',durationMinutes:10}}]};
  const result=proposeReplan(schedule,connected,{kind:'closure',stopId:'b'},[],now);
  expect(result.ok).toBe(true);
  if(result.ok)expect(result.blocks).toContainEqual(expect.objectContaining({kind:'travel',from:expect.objectContaining({id:'a'}),to:expect.objectContaining({id:'c'})}));
 });
 it('does not shift a later locked activity',()=>expect(proposeReplan(schedule,day,{kind:'delay',stopId:'b',minutes:1},['c'],now)).toEqual({ok:false,reason:'protected'}));
 it('does not change an ongoing visit on the same Thai date',()=>{
  const during=Date.parse('2026-12-16T02:15:00Z');
  expect(proposeReplan(schedule,day,{kind:'delay',stopId:'a',minutes:5},[],during)).toEqual({ok:false,reason:'protected'});
 });
 it('does not shift into lunch or after the day ends',()=>expect(proposeReplan(schedule,day,{kind:'delay',stopId:'c',minutes:60},[],now)).toEqual({ok:false,reason:'time'}));
});
