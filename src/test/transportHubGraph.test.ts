import { describe, expect, it } from 'vitest';
import { findOrigin, journeyFare, planJourneys, type HubGraph, type Journey } from '@/shared/transport/hubGraph';
import { transportGraph as graph } from '@/shared/transport/hubSeed';
import { transportContext } from '@/shared/transport/transportIntent';

const hubs = (path: Journey) => [path.legs[0].from, ...path.legs.map(leg => leg.to)];

describe('transport hub graph', () => {
  it('checks the seed for directed physical stops and sources', () => {
    for (const origin of Object.values(graph.origins)) {
      for (const hub of origin.hubs) expect(graph.hubs[hub]).toBeDefined();
    }
    for (const [id,dest] of Object.entries(graph.destinations)) {
      if(dest.hub)expect(graph.hubs[dest.hub]).toBeDefined();
      else expect(id.startsWith('province:')).toBe(true); // An uncovered province has no invented terminal.
      for (const alt of dest.alternativeHubs??[]) expect(graph.hubs[alt]).toBeDefined();
    }
    for (const leg of graph.legs) {
      expect(graph.hubs[leg.from]).toBeDefined();
      expect(graph.hubs[leg.to]).toBeDefined();
      expect(leg.from).not.toBe(leg.to);
      if (leg.mode !== 'transfer') expect(new URL(leg.source!.url).protocol).toBe('https:');
      if (leg.mode === 'flight') {
        expect(leg.phase).toBe('trunk');
        expect(graph.hubs[leg.from].kind).toBe('airport');
        expect(graph.hubs[leg.to].kind).toBe('airport');
      }
    }
  });

  it('builds separate coach and air routes, preferring the direct feeder to Sai Tai and showing the transfer in Surat', () => {
    const [, ground, air] = planJourneys(graph, 'rayong', 'khao-sok');
    expect([ground.kind, air.kind]).toEqual(['ground', 'flight']);
    expect(hubs(ground)).toEqual(['rayong2', 'saiTai', 'suratTerminal', 'suratTown', 'khaoSokStop']);
    expect(ground.legs[2].mode).toBe('transfer');
    expect(hubs(air)).toEqual(['rayong2', 'bkk', 'urt', 'khaoSokStop']);
    for (const path of [ground, air]) {
      path.legs.slice(1).forEach((leg, index) => expect(leg.from).toBe(path.legs[index].to));
    }
  });

  it('reuses the trunk for new spokes and supports short last-mile-only trips without suggesting a flight', () => {
    const options = planJourneys(graph, 'bangkok', 'donsak-seatran');
    const ground=options.find(path=>path.kind==='ground')!;
    const air=options.find(path=>path.kind==='flight')!;
    expect(options.some(path=>path.kind==='train')).toBe(true);
    expect(hubs(ground)).toEqual(['saiTai', 'suratTerminal', 'suratTown', 'donsakSeatran']);
    expect(hubs(air)).toEqual(['bkk', 'urt', 'donsakSeatran']);
    const local = planJourneys(graph, 'surat', 'khao-sok');
    expect(local.map(path => path.kind)).toEqual(['ground']);
    expect(hubs(local[0])).toEqual(['suratTown', 'khaoSokStop']);
  });

  it('never joins different terminals without a real edge and does not turn a feeder into a reversed leg', () => {
    const disconnected: HubGraph = { ...graph, legs: graph.legs.filter(leg => leg.mode !== 'transfer') };
    expect(planJourneys(disconnected, 'rayong', 'khao-sok').map(path => path.kind)).toEqual(['coach-ticket', 'flight']);
    expect(planJourneys(graph, 'nonexistent', 'khao-sok')).toEqual([]);
    expect(planJourneys(graph, 'rayong', 'unknown')).toEqual([]);
    expect(findOrigin(graph, 'จังหวัด  ระยอง')).toBe('rayong');
    expect(findOrigin(graph, 'กรุงเทพมหานคร')).toBe('bangkok');
  });

  it('keeps the pavilion and van office distinct and preserves the original coach and flight paths', () => {
    const [ticket, ground, air] = planJourneys(graph, 'rayong', 'khao-sok');
    expect([ticket.kind, ground.kind, air.kind]).toEqual(['coach-ticket', 'ground', 'flight']);
    expect(hubs(ticket)).toEqual(['rayong2', 'saiTai', 'khaoSokPavilion']);
    expect(ticket.legs[1].through?.via).toBe('suratTerminal');
    expect(ticket.legs.filter(leg => leg.source?.name === 'BusX')).toHaveLength(1);
    expect(hubs(air).at(-1)).toBe('khaoSokStop');
    expect(hubs(planJourneys(graph, 'bangkok', 'khao-sok')[0])).toEqual(['saiTai', 'khaoSokPavilion']);
    expect(planJourneys(graph, 'rayong', 'donsak-seatran').map(path => path.kind)).toEqual(['ground', 'flight']);
  });

  it('ignores a through ticket when its intermediate terminal is not known', () => {
    const bad: HubGraph = { ...graph, legs: graph.legs.map(leg => leg.through
      ? { ...leg, through: { ...leg.through, via: 'unverified' } }
      : leg) };
    expect(planJourneys(bad, 'rayong', 'khao-sok').map(path => path.kind)).toEqual(['ground', 'flight']);
  });

  it('does not total missing fares, and rejects totals containing expired prices', () => {
    const cutoff = Date.parse('2027-01-06T00:00:00+07:00');
    const path = planJourneys(graph, 'rayong', 'khao-sok').find(journey => journey.kind === 'ground')!;
    expect(journeyFare(path, cutoff - 1)).toBeNull();
    const priced = { ...path, legs: path.legs.filter(leg => leg.fare) };
    expect(journeyFare(priced, cutoff - 1)).toBe(621);
    expect(journeyFare(priced, cutoff)).toBeNull();
  });

  it('reads Thai and English origins, clears outdated ones, and keeps the selected destination on follow-ups', () => {
    expect(transportContext(['ตอนนี้อยู่ ระยอง อยากไปเที่ยวเขาสก', 'เดินทางเอง'])).toEqual({ origin: 'ระยอง', destination: 'khao-sok' });
    expect(transportContext(['Travel from Bangkok to Khao Sok'])).toEqual({ origin: 'กรุงเทพฯ', destination: 'khao-sok' });
    expect(transportContext(['อยากไปท่าเรือดอนสัก', 'ต้นทาง: สุราษฎร์ธานี'])).toEqual({ origin: 'สุราษฎร์ธานี', destination: 'donsak-seatran' });
    expect(transportContext(['อยู่ระยอง ไปเขาสก', 'ออกจากชลบุรี'])).toEqual({ origin: 'ชลบุรี', destination: 'khao-sok' });
    expect(transportContext(['อยู่ระยอง ไปเขาสก', 'ไม่ได้ออกจากระยอง'])).toEqual({ origin: '', destination: 'khao-sok' });
    expect(transportContext(['อยู่ระยอง ไปเขาสก', 'ออกจากที่บ้าน'])).toEqual({ origin: '', destination: 'khao-sok' });
    expect(transportContext(['อยู่ระยอง ไปเขาสก', 'อยากไปเที่ยวเชียงใหม่'])).toEqual({ origin: 'ระยอง', destination: 'province:เชียงใหม่' });
  });
});
