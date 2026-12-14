import { describe, expect, it } from 'vitest';
import { openingWindows, optimizeItineraryDay, scheduleDate, type ScheduleLeg } from './itinerarySchedule';

const now = Date.parse('2026-12-07T05:00:00Z');
const fact = (value: string, checkedAt = '2026-12-05T10:00:00+07:00') =>
  ({ status:'sourced', value, checkedAt });
const place = (id: string, hours?: string, category?: string) =>
  ({ id, name:id, category, openingHours:hours ? fact(hours) : undefined });
const leg = (from: string, to: string, durationMinutes: number): ScheduleLeg =>
  ({ from, to, road:{ status:'verified_route', durationMinutes } });

describe('opening hours evidence', () => {
  it('uses Thai calendar days without UTC offset drift', () => {
    expect(scheduleDate('2026-12-31', 2)).toBe('2027-01-01');
    expect(scheduleDate('2026-02-29', 1)).toBe('');
    expect(openingWindows(fact('Mo-Fr 09:00-12:00; Sa-Su off'),'2026-12-07', now)).toEqual([[540,720]]);
    expect(openingWindows(fact('Mo-Fr 09:00-12:00; Sa-Su off'),'2026-12-12', now)).toEqual([]);
    expect(openingWindows(fact('Mo-Fr 09:00-12:00; Sa-Su off'),'', now)).toBeNull();
    expect(openingWindows(fact('เปิดทุกวัน เวลา 09.00–17.00 น.'),'', now)).toEqual([[540,1020]]);
  });
  it('leaves stale, far-future, holiday, overnight and ambiguous text unknown', () => {
    expect(openingWindows(fact('24/7','2026-07-01'),'2026-12-09',now)).toBeNull();
    expect(openingWindows(fact('24/7'),'2027-02-01',now)).toBeNull();
    for (const value of ['Mo-Su 09:00-17:00; PH off','20:00-02:00','09:00-17:00 (last entry 16:00)','Mo-Su 09:00-17:00; Mo off','12:80-17:00']) {
      expect(openingWindows(fact(value),'2026-12-07',now)).toBeNull();
    }
  });
});
describe('time optimization', () => {
  it('puts a morning-only stop first, adds directed travel and does not overlap lunch', () => {
    const day = { day:1, stops:[place('late','13:00-18:00','trail'),place('morning','09:00-11:00'),place('beach','13:00-17:30','beach')],
      legs:[leg('late','morning',30),leg('morning','beach',70)],
      scheduleLegs:[leg('morning','late',55),leg('late','beach',20)] };
    const result = optimizeItineraryDay(day,'2026-12-07',now);
    const visits = result.blocks.filter(b=>b.kind==='visit');
    expect(visits.map(b=>b.stop.id)).toEqual(['morning','late','beach']);
    expect(visits[1].start).toBe(795);
    expect(visits.at(-1)?.end).toBe(975);
    expect(result.deferred).toEqual([]);
    expect(result.blocks.some(b=>b.kind==='rest'&&b.start===750&&b.end===795)).toBe(true);
    result.blocks.slice(1).forEach((b,i)=>expect(b.start).toBeGreaterThanOrEqual(result.blocks[i].end));
  });
  it('does not time missing legs or a stop closed on that weekday', () => {
    const result = optimizeItineraryDay({ day:1, stops:[place('anchor','09:00-17:00'),place('missing'),place('closed','Tu-Su 09:00-17:00')] },'2026-12-07',now);
    expect(result.blocks.filter(b=>b.kind==='visit').map(b=>b.stop.id)).toEqual(['anchor']);
    expect(result.deferred.map(x=>x.reason)).toEqual(['travel_unknown','closed']);
  });
  it('does not squeeze an activity into an undersized or split opening window', () => {
    const result = optimizeItineraryDay({ day:1, stops:[place('short','09:00-09:30, 10:00-10:30')] },'2026-12-07',now);
    expect(result.blocks).toEqual([]);
    expect(result.deferred[0].reason).toBe('no_time');
  });
  it('does not treat a reverse route or unverified durations as confirmed', () => {
    const day = { day:1, stops:[place('a','09:00-10:00'),place('b','13:00-16:00')],
      legs:[leg('b','a',15),{from:'a',to:'b',road:{status:'unverified',durationMinutes:15}}] };
    expect(optimizeItineraryDay(day,'',now).blocks.filter(b=>b.kind==='visit')).toHaveLength(1);
  });
});
