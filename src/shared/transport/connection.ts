import { transportGraph as graph } from "./hubSeed";
import { parseMoney, type RouteChoice } from "./routeBudget";
import { moneySum } from "./tripExpenses";
import type { Label, Mode } from "./hubGraph";
import type { ScheduleDay, ScheduleStop } from "../utils/itinerarySchedule";

export const modeLabel: Record<Mode, Label> = {
  bus: { th: "รถบัส", en: "Bus" },
  van: { th: "รถตู้/มินิบัส", en: "Van / minibus" },
  flight: { th: "เครื่องบิน", en: "Flight" },
  transfer: { th: "ต่อรถเอง", en: "Arrange a transfer" },
  train: { th: "รถไฟ", en: "Train" },
  ferry: { th: "เรือ", en: "Ferry" },
};

const stations = new Map([
  ["rail:pak-chong", "cms:aef16050-bc28-4c18-a4a9-f9113763a30c"],
  ["rail:nakhon-ratchasima", "cms:c9b647ee-ff95-4d1a-ad81-da12c857001a"],
]);
const patong = "cms:b2438f57-cece-4be7-ae09-cd2e0036153b";
const beachStops = new Set([
  patong,
  "cms:fc8d46cd-5f9b-4e3a-b3db-f2ea424781e0",
  "cms:3ebe52e0-e035-4da9-a72b-d38f942dfc20",
  "cms:cfad4e42-cf65-437a-8e7a-a7460e6a0bcc",
]);

export function connectionKind(hub: string, first: string) {
  if (stations.get(hub) === first) return "station";
  if (hub === "hkt" && beachStops.has(first)) return "airportBus";
  if (hub === "phuketBus" && first === patong) return "checkTerminal";
  if (first === "curated-khao-sok-national-park") {
    if (hub === "khaoSokPavilion" || hub === "khaoSokStop") return "park";
    if (hub === "urt" || hub === "suratTown" || hub === "suratTerminal")
      return "van";
  }
  return "unknown";
}

export function checkedTotal(values: string[]) {
  const prices = values.map(parseMoney);
  if (!prices.length || prices.includes(null)) return null;
  const total = moneySum(prices);
  return total <= 500000 ? total : null;
}

export function connectTrip(
  choice: RouteChoice,
  days: ScheduleDay[],
  lang: "th" | "en"
) {
  const legs = choice.journey?.legs;
  const hub = legs?.at(-1)?.to;
  const destination = graph.destinations[choice.destinationId];
  if (
    !hub ||
    !legs ||
    !destination ||
    ![destination.hub, ...(destination.alternativeHubs ?? [])].includes(hub)
  )
    return null;
  if (
    legs.some(
      (leg, i) =>
        !graph.hubs[leg.from] ||
        !graph.hubs[leg.to] ||
        (leg.through && !graph.hubs[leg.through.via]) ||
        (i > 0 && legs[i - 1].to !== leg.from)
    )
  )
    return null;
  const stops = days
    .flatMap((d) => d.stops ?? [])
    .filter((s): s is ScheduleStop => !!s);
  const first = stops[0];
  const name = (s: ScheduleStop) =>
    (lang === "th" ? s.nameLocal : s.name) || s.nameLocal || s.name;
  if (!first || !days[0]?.stops?.[0] || stops.some((stop) => !name(stop)))
    return null;
  const arrival = graph.hubs[hub].name[lang];
  const kind = connectionKind(hub, first.id);
  const outbound = legs.map((leg) => ({
    mode: modeLabel[leg.mode][lang],
    path: [
      graph.hubs[leg.from],
      ...(leg.through ? [graph.hubs[leg.through.via]] : []),
      graph.hubs[leg.to],
    ]
      .map((h) => h.name[lang])
      .join(" → "),
    through: leg.through?.operator,
  }));
  const local = stops.flatMap((stop, i) =>
    i === 0 && kind === "station"
      ? []
      : [(i ? name(stops[i - 1]) : arrival) + " → " + name(stop)]
  );
  const params = new URLSearchParams({
    api: "1",
    origin: graph.hubs[hub].name.th,
    destination: (first.nameLocal || first.name) + " " + destination.province,
    travelmode: "transit",
  });
  return {
    outbound,
    local,
    kind,
    arrival,
    first: name(first),
    hub,
    map: "https://www.google.com/maps/dir/?" + params,
  };
}
