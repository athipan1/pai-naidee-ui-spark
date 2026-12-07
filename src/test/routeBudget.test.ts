import { expect, it } from 'vitest';
import { makeRouteLedger, parseMoney } from '@/shared/transport/routeBudget';

it('uses one outbound total and retains satang precision', () => {
  expect(makeRouteLedger(5000, 1250)).toEqual({total:5000,outbound:1250,balance:3750,estimated:false});
  expect(makeRouteLedger(5000, 1300.55, true)).toEqual({total:5000,outbound:1300.55,balance:3699.45,estimated:true});
  expect(makeRouteLedger(100, 120)?.balance).toBe(-20);
});

it('keeps unknown fares distinct from an entered zero and validates budget amounts', () => {
  expect(parseMoney('๑,๒๕๐.๕๐')).toBe(1250.5);
  expect(parseMoney('0')).toBe(0);
  expect(['',' ','-5','1e3','1,2','500000.01','100.001'].map(parseMoney)).toEqual(Array(7).fill(null));
  expect(makeRouteLedger(0, 500)).toBeNull();
  expect(makeRouteLedger(5000, NaN)).toBeNull();
  expect(makeRouteLedger(5000, -80)).toBeNull();
});
