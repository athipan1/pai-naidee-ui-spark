import { describe,expect,it } from 'vitest';
import { optimizeItineraryDay,type ScheduleDay } from './itinerarySchedule';
import { proposeReplan,eventKey,revisedSchedules,revisedItinerary,type AppliedRevision } from './tripReplanning';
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

describe('revision integration',()=>{
 it('synchronizes skipped stops and leaves other days untouched',()=>{
  const result=proposeReplan(schedule,day,{kind:'closure',stopId:'c'},[],now);
  if(!result.ok)throw Error('fixture must be feasible');
  const revisions:AppliedRevision[]=[{...result,day:1,kind:'closure',eventKey:eventKey(1,schedule.date,{kind:'closure',stopId:'c'})}];
  const other={...day,day:2};
  const resultDays=revisedItinerary([day,other],revisions);
  expect(resultDays[0].stops?.map(s=>s?.id)).toEqual(['a','b']);
  expect(resultDays[1]).toBe(other);
  expect(revisedSchedules([schedule],revisions)[0].blocks).toEqual(result.blocks);
  expect(revisedItinerary([day,other],[])[0]).toBe(day);
  expect(day.stops?.length).toBe(3);
 });
 it('composes successive changes and undoes only the last change',()=>{
  const delay={kind:'delay',stopId:'c',minutes:1} as const;
  const first=proposeReplan(schedule,day,delay,[],now);
  if(!first.ok)throw Error('fixture must be feasible');
  const r1:AppliedRevision={...first,day:1,kind:'delay',eventKey:eventKey(1,schedule.date,delay)};
  const revised=revisedSchedules([schedule],[r1])[0];
  const second=proposeReplan(revised,day,{kind:'closure',stopId:'c'},[],now);
  if(!second.ok)throw Error('fixture must be feasible');
  const r2:AppliedRevision={...second,day:1,kind:'closure',eventKey:eventKey(1,schedule.date,{kind:'closure',stopId:'c'})};
  expect(revisedItinerary([day],[r1,r2])[0].stops?.map(s=>s?.id)).toEqual(['a','b']);
  expect(revisedSchedules([schedule],[r1,r2])[0].blocks).toEqual(second.blocks);
  expect(revisedSchedules([schedule],[r1])[0].blocks).toEqual(first.blocks);
  expect(revisedItinerary([day],[r1])[0].stops?.length).toBe(3);
 });
 it('uses a stable key including date and duration',()=>{
  const e={kind:'delay',stopId:'a',minutes:15} as const;
  expect(eventKey(1,schedule.date,e)).toBe(eventKey(1,schedule.date,{...e}));
  expect(eventKey(1,schedule.date,e)).not.toBe(eventKey(1,schedule.date,{...e,minutes:16}));
  expect(eventKey(1,schedule.date,e)).not.toBe(eventKey(2,schedule.date,e));
 });
});
