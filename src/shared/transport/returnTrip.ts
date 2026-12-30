import { planJourneys, type HubGraph, type Leg } from "./hubGraph";
import { transportGraph as graph } from "./hubSeed";
import { connectionKind } from "./connection";
import type { RouteChoice } from "./routeBudget";
import type { ScheduleDay } from "../utils/itinerarySchedule";

// This passenger minibus terminal is separate from the Mo Chit 2 coach terminal.
const bh = {
  name: "BH Rayong",
  url: "https://www.bh-rayong.com/en-us/timetables",
};
const homeLegs: Leg[] = [
  {
    from: "rail:aphivat",
    to: "chatuchakVan",
    mode: "transfer",
    phase: "transfer",
  },
  {
    from: "chatuchakVan",
    to: "rayong2",
    mode: "van",
    phase: "last-mile",
    source: bh,
  },
  { from: "bkk", to: "rayong2", mode: "van", phase: "last-mile", source: bh },
];
const hubs: HubGraph["hubs"] = {
  ...graph.hubs,
  chatuchakVan: {
    kind: "terminal",
    name: {
      th: "สถานีเดินรถโดยสารขนาดเล็ก จตุจักร (หมอชิต)",
      en: "Chatuchak Minibus Station (Mo Chit)",
    },
  },
};
const legs = [...graph.legs, ...homeLegs];
const lake = "cms:340df81f-9454-423a-8416-59bd5258a554";
const pier = "cms:ebd7ca99-01cc-4935-a6a6-aa9d62eb913f";
export function returnTrip(
  choice: RouteChoice,
  days: ScheduleDay[],
  lang: "th" | "en"
) {
  const out = choice.journey?.legs;
  const start = out?.[0]?.from,
    arrival = out?.at(-1)?.to;
  const destination = graph.destinations[choice.destinationId];
  const last = days.at(-1)?.stops?.at(-1);
  if (
    !start ||
    !arrival ||
    !destination ||
    !last ||
    !hubs[start] ||
    !hubs[arrival] ||
    ![destination.hub, ...(destination.alternativeHubs ?? [])].includes(arrival)
  )
    return null;
  const name =
    (lang === "th" ? last.nameLocal : last.name) || last.name || last.nameLocal;
  if (!name) return null;
  const isLake =
    destination.province === "สุราษฎร์ธานี" &&
    (last.id === lake || last.id === pier);
  const sok = isLake || choice.destinationId === "khao-sok";
  // Only search directional services. A return can use a different hub, explicitly shown.
  const departure = sok
    ? "rail:surat-rail"
    : arrival === "phuketBus"
      ? "hkt"
      : arrival;
  const home =
    sok && ["saiTai", "bkk", "dmk"].includes(start)
      ? "rail:aphivat"
      : arrival === "phuketBus" && start === "saiTai"
        ? "bkk"
        : start;
  const result =
    departure === home
      ? []
      : planJourneys(
          {
            hubs,
            legs,
            maxTrunks: 2,
            origins: {
              away: { name: hubs[departure].name, hubs: [departure] },
            },
            destinations: {
              home: { name: hubs[home].name, hub: home, province: "" },
            },
          },
          "away",
          "home"
        );
  const route = result.find(
    (r) =>
      r.legs.some((l) => l.source) &&
      r.legs.every((l) => l.source || l.mode === "transfer")
  );
  const station = connectionKind(departure, last.id) === "station";
  const airport = connectionKind(departure, last.id) === "airportBus";
  const source = isLake
    ? {
        name: "Thailand Trains",
        url: "https://www.thailandtrains.com/travel-from-ratchaprapha-dam-to-surat-thani-railway-station/",
      }
    : airport
      ? {
          name: "Phuket Smart Bus",
          url: "https://www.phuketsmartbus.com/timetable/",
        }
      : null;
  const origin =
    last.id === lake && isLake
      ? "ท่าเรือเขื่อนเชี่ยวหลาน"
      : (last.nameLocal || last.name) + " " + destination.province;
  const map =
    "https://www.google.com/maps/dir/?" +
    new URLSearchParams({
      api: "1",
      origin,
      destination: hubs[departure].name.th,
      travelmode: "transit",
    });
  return {
    name,
    home: hubs[home].name[lang],
    departure: hubs[departure].name[lang],
    station,
    airport,
    isLake,
    boat: isLake && last.id === lake,
    source,
    map,
    changed: home !== start,
    legs:
      route?.legs.map((l) => ({
        ...l,
        from: hubs[l.from].name[lang],
        to: hubs[l.to].name[lang],
      })) ?? [],
  };
}
