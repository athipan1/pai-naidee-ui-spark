import type { Journey } from "./hubGraph";
export type RouteChoice = {
  journey?: Journey;
  id: string;
  title: string;
  destinationId: string;
  estimatePerPerson: number | null;
  sellerFare?: { name: string; url: string };
  knownPerPerson?: number;
  missingFareCount?: number;
  fareSources?: Array<{name:string;url:string}>;
};

export type RouteLedger = { total: number; outbound: number; balance: number; estimated: boolean };

export function parseMoney(value: string): number | null {
  const digits = '๐๑๒๓๔๕๖๗๘๙';
  const clean = value.trim().replace(/[๐-๙]/g, char => String(digits.indexOf(char)));
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(clean)) return null;
  const amount = Number(clean.replaceAll(',', ''));
  return Number.isFinite(amount) && amount <= 500000 ? amount : null;
}

export function makeRouteLedger(total: number, outbound: number, estimated = false): RouteLedger | null {
  if (!Number.isFinite(total) || total <= 0 || total > 500000 ||
      !Number.isFinite(outbound) || outbound < 0 || outbound > 500000) return null;
  const totalSatang = Math.round(total * 100);
  const outboundSatang = Math.round(outbound * 100);
  if (!totalSatang) return null;
  return { total: totalSatang / 100, outbound: outboundSatang / 100,
    balance: (totalSatang - outboundSatang) / 100, estimated };
}
