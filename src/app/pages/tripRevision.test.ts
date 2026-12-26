import { describe, expect, it } from 'vitest';
import { makeRouteLedger } from '@/shared/transport/routeBudget';
import { emptyTrip } from '@/shared/utils/tripContext';
import { prepareRevision, type SelectedRoute } from './tripRevision';
import type { TripSetupSubmission } from './TripSetup';

const fields: TripSetupSubmission = {
  destinations: ['สุราษฎร์ธานี'], days: 2, people: 2, budget: 5000, budgetUnit: 'total', transport: 'public',
};
const trip = { ...emptyTrip(), ...fields, origin: 'ระยอง', waypoints: [{ name: 'เขาสก', province: 'สุราษฎร์ธานี' }] };
const route: SelectedRoute = {
  choice: { id: 'bus', title: 'Bus', destinationId: 'khao-sok', estimatePerPerson: null },
  options: [], initialBudget: 5000, initialOutbound: 1250, ledger: makeRouteLedger(5000, 1250),
};

describe('trip revision preview', () => {
  it('keeps a confirmed fare once and converts a per-person daily budget', () => {
    const review = prepareRevision(trip, { ...fields, budget: 1500, budgetUnit: 'person_day' }, route, { outbound: '1250', meals: '300' }, null);
    expect(review).toMatchObject({ total: 6000, available: 4450, valid: true, ride: { ledger: { outbound: 1250 } } });
    expect(route.ledger?.total).toBe(5000);
  });
  it('requires a new group fare if the party changes and pricing is incomplete', () => {
    const updated = { ...fields, people: 3 };
    expect(prepareRevision(trip, updated, route, {}, null).valid).toBe(false);
    expect(prepareRevision(trip, updated, route, {}, 1800)).toMatchObject({ valid: true, available: 3200 });
  });
  it('recomputes an estimate and removes stale manual expenses when the party changes', () => {
    const priced = { ...route, choice: { ...route.choice, estimatePerPerson: 550.25 } };
    const review = prepareRevision(trip, { ...fields, people: 3 }, priced, { meals: '200' }, null);
    expect(review).toMatchObject({ available: 3349.25, inputs: {}, ride: { ledger: { estimated: true, outbound: 1650.75 } } });
  });
  it('drops the old route and out-of-province stops without altering the original', () => {
    const other = prepareRevision(trip, { ...fields, destinations: ['เชียงใหม่'] }, route, {}, null);
    expect(other).toMatchObject({ ride: null, available: 5000, next: { waypoints: [] } });
    expect(trip.waypoints).toHaveLength(1);
    expect(prepareRevision(trip, { ...fields, transport: 'car' }, route, {}, null).ride).toBeNull();
  });
  it('rejects known costs over budget and accepts an exact balance', () => {
    expect(prepareRevision(trip, { ...fields, budget: 1249 }, route, {}, null).valid).toBe(false);
    expect(prepareRevision(trip, { ...fields, budget: 1250 }, route, {}, null)).toMatchObject({ valid: true, available: 0 });
  });
});
