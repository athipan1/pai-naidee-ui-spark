import { thaiToday } from "./fareDates";
import { parseMoney } from "./routeBudget";
import type { Leg } from "./hubGraph";

const day = 86400000;
export const checkedAt = "2026-12-30T13:16:00+07:00";
const reviewAt = "2027-01-06T00:00:00+07:00";
export const seatranId = "surat-town-seatran";
export function validSearch(date: string, people: number, now = Date.now()) {
  const d = new Date(date + "T00:00:00Z");
  return (
    Number.isInteger(people) &&
    people > 0 &&
    people <= 10 &&
    Number.isFinite(+d) &&
    d.toISOString().slice(0, 10) === date &&
    date >= thaiToday(now) &&
    date <= thaiToday(now + 180 * day)
  );
}
export function isSeatran(leg: Leg) {
  return (
    leg.from === "suratTown" &&
    leg.to === "donsakSeatran" &&
    leg.mode === "bus" &&
    leg.source?.name === "12Go"
  );
}
// Public examples, not inventory. Never put a benchmark into the expense ledger.
export function references(
  leg: Leg | undefined,
  date: string,
  people: number,
  now = Date.now(),
  airportBus = false
) {
  if (
    !validSearch(date, people, now) ||
    now < Date.parse(checkedAt) ||
    now >= Date.parse(reviewAt) ||
    date >= reviewAt.slice(0, 10)
  )
    return [];
  if (airportBus)
    return [{ name: "Phuket Smart Bus", price: 100, group: 100 * people }];
  if (!leg) return [];
  const examples: Array<[string, number]> = [];
  if (
    leg.from === "saiTai" &&
    leg.to === "suratTerminal" &&
    leg.mode === "bus" &&
    leg.source?.name === "ThaiRoute"
  )
    examples.push(
      ["Nakhon Si Racha Tour · Economy", 621],
      ["Bangkok Bus Lines · VIP32", 725]
    );
  if (
    leg.from === "rayong2" &&
    leg.to === "bkk" &&
    leg.mode === "van" &&
    leg.source?.name === "BH Rayong"
  )
    examples.push(["BH Rayong", 400]);
  if (
    leg.from === "saiTai" &&
    leg.to === "khaoSokPavilion" &&
    leg.mode === "bus" &&
    leg.source?.name === "BusX" &&
    date === "2026-12-31"
  )
    examples.push(["Krung Siam Tour · 19:00", 1166]);
  return examples.map(([name, price]) => ({
    name,
    price,
    group: price * people,
  }));
}
export type DatedFare = { amount: number; checked: number; expires: number };
export function readFare(
  raw: unknown,
  date: string,
  people: number,
  now = Date.now()
): DatedFare | null {
  if (
    !raw ||
    typeof raw !== "object" ||
    people > 8 ||
    !validSearch(date, people, now)
  )
    return null;
  const r = raw as Record<string, unknown>;
  const checked =
    typeof r.checkedAt === "string" ? Date.parse(r.checkedAt) : NaN;
  const expires =
    typeof r.expiresAt === "string" ? Date.parse(r.expiresAt) : NaN;
  if (
    r.status !== "quoted" ||
    r.seller !== "12Go" ||
    r.routeId !== seatranId ||
    r.date !== date ||
    r.travelers !== people ||
    r.currency !== "THB" ||
    typeof r.totalSatang !== "number" ||
    !Number.isSafeInteger(r.totalSatang) ||
    r.totalSatang <= 0 ||
    r.totalSatang > 50000000 ||
    !(checked <= now && expires > now && expires <= checked + 600000)
  )
    return null;
  return { amount: r.totalSatang / 100, checked, expires };
}
export function compareTotals(
  values: string[],
  people: number,
  perPerson: boolean
) {
  const amounts = values.map(parseMoney);
  if (
    !Number.isInteger(people) ||
    people < 1 ||
    people > 10 ||
    !values[0] ||
    amounts[0] === null ||
    (values[1] && amounts[1] === null)
  )
    return null;
  const factor = perPerson ? people : 1;
  const totals = amounts.flatMap((v) =>
    v === null ? [] : [Math.round(v * 100) * factor]
  );
  if (totals.some((v) => v > 50000000)) return null;
  return {
    group: Math.min(...totals) / 100,
    saving: (Math.max(...totals) - Math.min(...totals)) / 100,
    winner: totals.indexOf(Math.min(...totals)),
  };
}
