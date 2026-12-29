import { makeRouteLedger, type RouteChoice, type RouteLedger } from '@/shared/transport/routeBudget';
import { tripExpenseLedger, type ExpenseInputs } from '@/shared/transport/tripExpenses';
import { applyTripPatch, transportFromTrip, toTripIntent, type TripContext } from '@/shared/utils/tripContext';
import type { TripSetupSubmission } from './TripSetup';

export type SelectedRoute = {
  choice: RouteChoice;
  options: RouteChoice[];
  initialBudget: number | null;
  initialOutbound: number | null;
  ledger: RouteLedger | null;
};

export function withSetup(trip: TripContext, fields: TripSetupSubmission) {
  const { omitStops, ...setup } = fields;
  return applyTripPatch(trip, {
    ...setup,
    waypoints: omitStops ? [] : trip.waypoints.filter(p => p.province === null || fields.destinations.includes(p.province)),
  });
}

export function prepareRevision(trip: TripContext, fields: TripSetupSubmission, route: SelectedRoute | null,
  expenses: ExpenseInputs, fare: number | null) {
  const next = withSetup(trip, fields);
  const total = toTripIntent(next, true).totalBudget!;
  const before = transportFromTrip(trip);
  const after = transportFromTrip(next);
  const sameDestination = trip.destinations[0] === next.destinations[0] &&
    before.destination === after.destination && before.origin === after.origin;
  const keep = route && !fields.omitStops && sameDestination && fields.transport === 'public' ? route : null;
  const partyChanged = (trip.people ?? 1) !== fields.people;
  const resetExpenses = partyChanged || trip.days !== fields.days || !sameDestination ||
    (route ? !keep : trip.transport !== fields.transport) || trip.destinations.join('|') !== fields.destinations.join('|');
  const estimate = keep?.choice.estimatePerPerson;
  const recalculate = partyChanged && estimate != null;
  const needsFare = !!keep && !recalculate && (partyChanged || !keep.ledger);
  const outbound = needsFare ? fare : recalculate ? Math.round(estimate * fields.people * 100) / 100 : keep?.ledger?.outbound ?? null;
  const ledger = outbound === null ? null : makeRouteLedger(total, outbound, recalculate || (!needsFare && !!keep?.ledger?.estimated));
  const ride = keep ? { ...keep, initialBudget: total, initialOutbound: outbound, ledger } : null;
  const inputs = resetExpenses ? {} : expenses;
  const costs = tripExpenseLedger(total, outbound, inputs, [], false);
  const available = Math.round((total - costs.fixed) * 100) / 100;
  return { next, total, ride, inputs, resetExpenses, needsFare, available,
    valid: (!ride || !!ledger) && !costs.fixedOver };
}
