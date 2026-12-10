import { describe,expect,it } from 'vitest';
import { findOrigin,journeyFare,planJourneys } from './hubGraph';
import { transportGraph } from './hubSeed';
import { nationwideProvinces } from './nationwide';
import { transportContext } from './transportIntent';
import data from './railNetworks.json';

const route=(origin:string,province:string)=>planJourneys(transportGraph,findOrigin(transportGraph,origin)??'','province:'+province);
describe('nationwide transport graph',()=>{
 it('accepts 77 province keys, but does not invent a service to an uncovered province',()=>{
  expect(nationwideProvinces).toHaveLength(77);
  expect(new Set(nationwideProvinces.map(p=>p.id)).size).toBe(77);
  for(const p of nationwideProvinces){
   expect(findOrigin(transportGraph,p.name.th)).toBeDefined();
   expect(transportGraph.destinations[p.id]).toBeDefined();
  }
  expect(route('กรุงเทพมหานคร','บึงกาฬ')).toEqual([]);
 });
 it('only creates rail edges from trains serving both stations in the documented direction',()=>{
  const rails=transportGraph.legs.filter(leg=>leg.mode==='train');
  expect(rails.length).toBeGreaterThan(100);
  for(const leg of rails){
   expect(leg.source?.url).toContain('dticket.railway.co.th');
   expect(leg.fare).toBeUndefined();
   for(const id of leg.serviceIds??[]){
    const supported=data.services.some(raw=>{
     const [line,dir,number,stops]=raw as [number,number,string,string[]];
     const from=stops.indexOf(leg.from.slice(5)),to=stops.indexOf(leg.to.slice(5));
     return number===id&&from>=0&&from<to&&leg.evidence?.includes('line='+line)&&leg.evidence?.endsWith('trip='+dir);
    });
    expect(supported).toBe(true);
   }
  }
 });
 it('compares official rail and flight links on Bangkok–Chiang Mai without inventing prices',()=>{
  const options=route('Bangkok','เชียงใหม่');
  expect(options.map(x=>x.kind)).toEqual(expect.arrayContaining(['train','flight']));
  expect(journeyFare(options.find(x=>x.kind==='train')!,Date.now())).toBeNull();
  expect(route('เชียงใหม่','กรุงเทพฯ').find(x=>x.kind==='train')?.legs[0]?.from).toBe('rail:chiang-mai');
 });
 it('joins a cross-region route only at evidenced hubs and represents the ferry separately',()=>{
  const gondola=planJourneys(transportGraph,'bangkok','koh-samui').find(j=>j.kind==='train');
  expect(gondola?.legs.map(l=>l.mode)).toEqual(['train','transfer','bus','ferry']);
  for(let i=1;i<(gondola?.legs.length??0);i++)expect(gondola!.legs[i-1].to).toBe(gondola!.legs[i].from);
  const cross=route('เชียงใหม่','ขอนแก่น').find(j=>j.kind==='train');
  expect(cross?.legs).toHaveLength(2);
  expect(cross?.legs[0].to).toBe(cross?.legs[1].from);
 });
 it('keeps the legacy coach choice and resolves Thai and English nationwide chat cues',()=>{
  expect(planJourneys(transportGraph,'rayong','khao-sok').map(x=>x.kind)).toEqual(['coach-ticket','ground','flight']);
  expect(transportContext(['จากนครราชสีมาไปขอนแก่น'])).toEqual({origin:'นครราชสีมา',destination:'province:ขอนแก่น'});
  expect(transportContext(['From Bangkok to Chiang Mai'])).toEqual({origin:'กรุงเทพฯ',destination:'province:เชียงใหม่'});
  expect(transportContext(['อยู่ระยอง'])).toEqual({origin:'ระยอง',destination:undefined});
  expect(transportContext(['ไปเชียงใหม่','เปลี่ยนไปเขาค้อ'])).toEqual({origin:'',destination:'khao-kho'});
 });
});
