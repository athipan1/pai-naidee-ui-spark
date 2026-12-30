import { expect, it } from "vitest";
import {
  compareTotals,
  isSeatran,
  readFare,
  references,
  validSearch,
} from "./fareComparison";
import { transportGraph as graph } from "./hubSeed";
const now = Date.parse("2026-12-30T09:00:00Z"),
  date = "2026-12-31";
const fare = {
  status: "quoted",
  seller: "12Go",
  date,
  routeId: "surat-town-seatran",
  currency: "THB",
  travelers: 2,
  totalSatang: 51345,
  checkedAt: new Date(now).toISOString(),
  expiresAt: new Date(now + 600000).toISOString(),
};
it("counts group fares once, preserves satang and Thai digits and accepts explicit zero", () => {
  expect(compareTotals(["๑๐๐.๑๑", "90.01"], 2, true)).toEqual({
    group: 180.02,
    saving: 20.2,
    winner: 1,
  });
  expect(compareTotals(["1,000", ""], 4, false)?.group).toBe(1000);
  expect(compareTotals(["0", ""], 2, true)?.group).toBe(0);
  for (const a of [
    ["", ""],
    ["250", "-3"],
    ["300000", ""],
    ["100.333", ""],
  ])
    expect(compareTotals(a, 2, true)).toBeNull();
});
it("checks dates in Thailand including midnight, rejects rollovers", () => {
  expect(validSearch("2026-12-30", 1, Date.parse("2026-12-30T17:00:00Z"))).toBe(
    false
  );
  expect(validSearch("2027-02-30", 2, now)).toBe(false);
  expect(validSearch(date, 10, now)).toBe(true);
});
it("matches only the town bus and requires a fresh exact party quote", () => {
  expect(graph.legs.filter(isSeatran).map((l) => l.from)).toEqual([
    "suratTown",
  ]);
  expect(readFare(fare, date, 2, now)?.amount).toBe(513.45);
  for (const patch of [
    { routeId: "urt-seatran" },
    { totalSatang: 0 },
    { totalSatang: 0.5 },
    { totalSatang: 50000001 },
    { status: "unavailable" },
    { currency: "USD" },
    { seller: "other" },
    { date: "2027-01-01" },
    { travelers: 1 },
    { expiresAt: new Date(now + 600001).toISOString() },
  ]) {
    expect(readFare({ ...fare, ...patch }, date, 2, now)).toBeNull();
  }
  expect(readFare(fare, date, 2, now + 600000)).toBeNull();
});
it("limits benchmarks to matching products and the review window", () => {
  const leg = graph.legs.find(
    (l) => l.to === "suratTerminal" && l.from === "saiTai"
  )!;
  expect(references(leg, date, 2, now).map((x) => x.group)).toEqual([
    1242, 1450,
  ]);
  expect(references({ ...leg, to: "suratTown" }, date, 2, now)).toEqual([]);
  expect(references(leg, "2027-01-06", 2, now)).toEqual([]);
  expect(references(undefined, date, 2, now, true)[0].group).toBe(200);
});
