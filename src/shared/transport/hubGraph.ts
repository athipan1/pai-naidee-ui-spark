export type Label = Readonly<{ th: string; en: string }>;
export type Mode = 'bus' | 'van' | 'flight' | 'transfer' | 'train' | 'ferry';
export type Phase = 'access' | 'transfer' | 'trunk' | 'last-mile';
export type Hub = { name: Label; kind: 'terminal' | 'airport' | 'pier' | 'stop' | 'station' };
export type Leg = {
  from: string;
  to: string;
  mode: Mode;
  phase: Phase;
  source?: { name: string; url: string };
  // A single seller ticket for both coach segments; 'via' isn't an independent bookable leg.
  through?: { via: string; operator: string };
  evidence?: string;
  serviceIds?: string[];
  fare?: { thb: number; reviewAt: string };
};
export type Origin = { name: Label; aliases?: readonly string[]; hubs: readonly string[] };
export type Destination = { name: Label; aliases?: readonly string[]; hub?: string; alternativeHubs?: readonly string[]; province: string };
export type HubGraph = {
  hubs: Readonly<Record<string, Hub>>;
  origins: Readonly<Record<string, Origin>>;
  destinations: Readonly<Record<string, Destination>>;
  legs: readonly Leg[];
  maxTrunks?: 1 | 2;
};
export type Journey = { kind: 'ground' | 'flight' | 'coach-ticket' | 'train' | 'ferry'; legs: readonly Leg[] };

export const normalizePlace = (value: string) =>
  value.normalize('NFKC').toLowerCase().trim().replace(/^จังหวัด\s*/, '').replace(/[\s.\-ฯ]+/g, '');

export function labels(place: { name: Label; aliases?: readonly string[] }) {
  return [place.name.th, place.name.en, ...(place.aliases ?? [])];
}

export function findOrigin(graph: HubGraph, value: string) {
  const key = normalizePlace(value);
  return Object.keys(graph.origins).find(id => labels(graph.origins[id]).some(n => normalizePlace(n) === key));
}

export function activeFare(leg: Leg, now: number): number | null {
  return leg.fare && Number.isFinite(leg.fare.thb) && leg.fare.thb > 0 &&
    now < Date.parse(leg.fare.reviewAt) ? leg.fare.thb : null;
}

export function journeyFare(journey: Journey, now: number): number | null {
  const fares = journey.legs.map(leg => activeFare(leg, now));
  if (fares.some(fare => fare === null)) return null;
  return fares.reduce<number>((sum, fare) => sum + (fare ?? 0), 0);
}

type State = Journey & { hub: string; stage: 0 | 1 | 2; trunks: number; score: number };

// Bounded search over (hub, stage, journey type, hops). Never bridge hubs implicitly.
// Access and explicit transfers → up to two evidenced trunks → final leg. Local routes may skip trunks.
export function planJourneys(graph: HubGraph, originId: string, destinationId: string): Journey[] {
  const origin = Object.hasOwn(graph.origins, originId) ? graph.origins[originId] : undefined;
  const destination = Object.hasOwn(graph.destinations, destinationId) ? graph.destinations[destinationId] : undefined;
  if (!origin || !destination) return [];
  const arrivalHubs = new Set([destination.hub, ...(destination.alternativeHubs ?? [])].filter((hub): hub is string => Boolean(hub)));
  if (!origin.hubs.length || !arrivalHubs.size) return [];
  const maxTrunks = graph.maxTrunks ?? 1;
  const byHub = new Map<string, Leg[]>();
  for (const leg of graph.legs) {
    if (!Object.hasOwn(graph.hubs, leg.from) || !Object.hasOwn(graph.hubs, leg.to) || leg.from === leg.to) continue;
    if (leg.through && (
      leg.mode !== 'bus' || leg.phase !== 'trunk' || !leg.source ||
      !Object.hasOwn(graph.hubs, leg.through.via) || leg.through.via === leg.from || leg.through.via === leg.to
    )) continue;
    const outgoing = byHub.get(leg.from) ?? [];
    outgoing.push(leg);
    byHub.set(leg.from, outgoing);
  }
  let frontier: State[] = origin.hubs.map(hub => ({ hub, kind: 'ground', stage: 0, trunks: 0, legs: [], score: 0 }));
  const answers = new Map<Journey['kind'], State>();
  for (let hops = 0; hops <= 6 && frontier.length; hops += 1) {
    const next = new Map<string, State>();
    for (const state of frontier) {
      if (arrivalHubs.has(state.hub) && state.legs.length) {
        if ((answers.get(state.kind)?.score ?? Infinity) > state.score) answers.set(state.kind, state);
        continue;
      }
      if (hops === 6) continue;
      for (const leg of byHub.get(state.hub) ?? []) {
        if (leg.mode === 'flight' && leg.phase !== 'trunk') continue;
        if (leg.phase === 'access' && state.stage !== 0) continue;
        if (leg.phase === 'trunk' && (state.trunks>=maxTrunks || state.kind==='coach-ticket')) continue;
        // An airport itinerary may connect with road/rail, but do not assume an airside connection.
        if (leg.mode === 'flight' && state.kind==='flight') continue;
        if (state.legs.some(previous=>previous.from===leg.to)) continue;
        if (leg.phase === 'last-mile' && !arrivalHubs.has(leg.to)) continue;
        // A destination-specific through ticket must not act as a transfer hub for another trip.
        if (leg.through && !arrivalHubs.has(leg.to)) continue;
        const kind = leg.through ? 'coach-ticket' : leg.mode === 'flight' ? 'flight' :
          state.kind === 'flight' ? 'flight' : leg.mode === 'train' || state.kind === 'train' ? 'train' :
          leg.mode === 'ferry' || state.kind === 'ferry' ? 'ferry' : state.kind;
        const trunks = state.trunks + (leg.phase === 'trunk' ? 1 : 0);
        const stage = leg.phase === 'last-mile' ? 2 : leg.phase === 'trunk' ? 1 : state.stage;
        if (state.stage === 2) continue;
        // Prefer fewer changes, and a direct scheduled connection over a separately arranged transfer.
        const score = state.score + (leg.mode === 'transfer' ? 3 : 1);
        const id = JSON.stringify([leg.to, stage, kind, trunks]);
        if ((next.get(id)?.score ?? Infinity) > score) {
          next.set(id, { hub: leg.to, stage, kind, score, trunks, legs: [...state.legs, leg] });
        }
      }
    }
    frontier = [...next.values()];
  }
  return (['coach-ticket', 'ground', 'train', 'flight', 'ferry'] as const).flatMap(kind => {
    const answer = answers.get(kind);
    return answer ? [{ kind, legs: answer.legs }] : [];
  });
}
