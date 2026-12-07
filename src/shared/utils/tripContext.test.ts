import { describe,expect,it } from 'vitest';
import { allocateProvinceDays,applyTripPatch,emptyTrip,extractLocalTurn,itineraryMessage,readTripPatch,savedItinerary,toTripIntent,transportFromTrip,type TripContext } from './tripContext';

const provinces=['เชียงใหม่','เชียงราย','ระยอง','สุราษฎร์ธานี','กรุงเทพมหานคร'];
const turn=(value:string,trip:TripContext=emptyTrip())=>applyTripPatch(trip,extractLocalTurn(value,trip,provinces));

describe('structured trip edits',()=>{
 it('reads Thai number words, separates origin and first destination, keeps values on a budget-only edit',()=>{
  const original=turn('อยู่ระยอง อยากไปเที่ยวเขาสก สองคน สามวัน งบห้าพัน');
  expect(original).toMatchObject({origin:'ระยอง',destinations:['สุราษฎร์ธานี'],days:3,people:2,budget:5000});
  expect(transportFromTrip(original).destination).toBeTruthy();
  expect(turn('เปลี่ยนงบเป็นเจ็ดพัน',original)).toEqual({...original,budget:7000});
  expect(turn('เปลี่ยนเป็น ๔ วัน',original)).toEqual({...original,days:4});
 });
 it('preserves ordered provinces and handles add/remove without resurrecting stale constraints',()=>{
  const original=turn('เที่ยวเชียงใหม่ แล้วไปเชียงราย 3 วัน งบหกพัน');
  expect(original.destinations).toEqual(['เชียงใหม่','เชียงราย']);
  expect(turn('ไม่แวะเชียงราย',original).destinations).toEqual(['เชียงใหม่']);
  expect(turn('เพิ่มสุราษฎร์ธานี',original).destinations).toEqual(['เชียงใหม่','เชียงราย','สุราษฎร์ธานี']);
  expect(allocateProvinceDays(original.destinations,3,6000)).toEqual([
   {province:'เชียงใหม่',days:2,budget:4000,offset:0},{province:'เชียงราย',days:1,budget:2000,offset:2},
  ]);
 });
 it('changes the outbound target when replacing a known place within the same province',()=>{
  const one=turn('อยู่ ระยอง อยากไปเที่ยวเขาสก สุราษฎร์ธานี');
  const two=turn('เปลี่ยนไปท่าเรือดอนสัก',one);
  expect(transportFromTrip(two).destination).not.toBe(transportFromTrip(one).destination);
  expect(two.waypoints).toHaveLength(1);
  expect(two.origin).toBe('ระยอง');
 });
 it('recomputes a per-person per-day budget and accepts numeric follow-ups',()=>{
  const provisional=turn('เชียงใหม่ สองคน งบ 1,000 บาทต่อคนต่อวัน');
  expect(toTripIntent(turn('3',provisional),true).totalBudget).toBe(6000);
  expect(turn('5000',turn('เชียงใหม่ 2 วัน')).budget).toBe(5000);
 });
 it('whitelists model fields and sends current values, not conversation history',()=>{
  expect(readTripPatch({budget:9000,days:2.5,destinations:['Other'],madeUp:true},provinces)).toEqual({budget:9000});
  const t=turn('เชียงใหม่ 2 วัน งบ 5000 บาท');
  expect(JSON.parse(itineraryMessage(t,'เชียงใหม่',7000,2,1))).toMatchObject({budget:7000,days:2,province:'เชียงใหม่'});
 });
 it('does not persist Google places or extra fields in saved itinerary',()=>{
  const stop={id:'local',name:'วัด',province:'เชียงใหม่',coordinates:{lat:18.8,lng:98.9},extra:'drop'};
  expect(savedItinerary([{day:1,stops:[stop,{...stop,id:'google:verified',source:'google_places'}]}]))
   .toEqual([{day:1,stops:[{id:'local',name:'วัด',province:'เชียงใหม่',coordinates:{lat:18.8,lng:98.9}}]}]);
 });
});
