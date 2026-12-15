import { describe,it,expect } from 'vitest';
import { conditionSignal,pilotPlace } from './tripConditionEvent';
const now=Date.parse('2026-12-15T00:00:00Z'),date='2026-12-16';
const notice={scope:'site',status:'closed',source:'https://www.dnp.go.th/notice',checkedAt:'2026-12-14T12:00:00Z',from:'2026-12-15',through:'2026-12-17'};
const response={place:'erawan',date,park:{status:'closed',notices:[notice]},forecast:null};
describe('scoped Phase 8 condition signals',()=>{
 it('matches only a named pilot site with nearby coordinates',()=>{
  expect(pilotPlace({nameLocal:'น้ำตกเอราวัณ',coordinates:{lat:14.3688,lng:99.1447}})).toBe('erawan');
  expect(pilotPlace({nameLocal:'น้ำตกเอราวัณ',coordinates:{lat:13,lng:99}})).toBeNull();
  expect(pilotPlace({nameLocal:'อุทยานแห่งชาติเขาสก',coordinates:{lat:8.9149,lng:98.5301}})).toBeNull();
 });
 it('accepts only a current whole-site official closure covering the visit',()=>{
  expect(conditionSignal(response,'erawan',date,now)).toEqual({kind:'closure',source:notice.source,checkedAt:notice.checkedAt});
  for(const n of [{...notice,scope:'area'},{...notice,source:'https://dnp.go.th.evil.test/'},{...notice,checkedAt:'2026-12-10T00:00:00Z'},{...notice,through:'2026-12-15'}]){
   expect(conditionSignal({...response,park:{status:'closed',notices:[n]}},'erawan',date,now)).toEqual({kind:'unknown'});
  }
  expect(conditionSignal(response,'khao-sok',date,now)).toEqual({kind:'unknown'});
  expect(conditionSignal(response,'erawan','2026-12-17',now)).toEqual({kind:'unknown'});
 });
 it('treats forecast only as advisory and rejects stale data',()=>{
  const r={...response,park:{status:'unverified',notices:[]},forecast:{rain:'forecast',updatedAt:'2026-12-14T22:00:00Z'}};
  expect(conditionSignal(r,'erawan',date,now).kind).toBe('rain');
  expect(conditionSignal({...r,forecast:{rain:'forecast',updatedAt:'2026-12-12T00:00:00Z'}},'erawan',date,now).kind).toBe('unknown');
  expect(conditionSignal(null,'erawan',date,now).kind).toBe('unknown');
 });
});
