import { expect, it } from "vitest";
import { planJourneys, type Journey } from "./hubGraph";
import { transportGraph } from "./hubSeed";
import { returnTrip } from "./returnTrip";
const route = (from: string, to: string, kind: Journey["kind"]) => ({
  id: "test",
  destinationId: to,
  title: "Test",
  estimatePerPerson: null,
  journey: planJourneys(transportGraph, from, to).find((r) => r.kind === kind)!,
});
const rayong = route("rayong", "khao-sok", "coach-ticket");
const lake = [
  {
    day: 2,
    stops: [
      {
        id: "cms:340df81f-9454-423a-8416-59bd5258a554",
        name: "Three Brothers",
      },
    ],
  },
];
it("uses a separate train and van and requires a boat confirmation", () => {
  const trip = returnTrip(rayong, lake, "en")!;
  expect(trip.boat).toBe(true);
  expect(trip.legs.map((l) => l.mode)).toEqual(["train", "transfer", "van"]);
  expect(trip.legs[2].to).toBe("Rayong Bus Terminal 2");
  expect(trip.legs[2].source?.name).toBe("BH Rayong");
  expect(new URL(trip.map).searchParams.get("origin")).toContain("ท่าเรือ");
});
it("does not make up the last stop or a return coach", () => {
  expect(returnTrip(rayong, [...lake, { day: 3, stops: [] }], "th")).toBeNull();
  expect(
    returnTrip({ ...rayong, destinationId: "hat-yai" }, lake, "th")
  ).toBeNull();
  const bus = route("bangkok", "province:สงขลา", "ground");
  expect(
    returnTrip(bus, [{ day: 1, stops: [{ id: "x", name: "Hat Yai" }] }], "en")
      ?.legs
  ).toEqual([]);
});
it("connects Phuket beaches northbound and uses the actual reverse flight", () => {
  const trip = returnTrip(
    route("bangkok", "province:ภูเก็ต", "flight"),
    [
      {
        day: 1,
        stops: [
          { id: "cms:b2438f57-cece-4be7-ae09-cd2e0036153b", name: "Patong" },
        ],
      },
    ],
    "th"
  )!;
  expect(trip.airport).toBe(true);
  expect(trip.legs[0].from).toContain("HKT");
  expect(trip.legs[0].to).toContain("BKK");
});
it("allows an explicitly different Bangkok arrival", () => {
  const t = returnTrip(
    route("bangkok", "khao-sok", "coach-ticket"),
    lake,
    "th"
  )!;
  expect(t.changed).toBe(true);
  expect(t.home).toContain("อภิวัฒน์");
});
