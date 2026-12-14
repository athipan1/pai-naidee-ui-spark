export type OpeningEvidence = {
  status?: string; value?: string; source?: string; sourceUrl?: string; checkedAt?: string;
};
export type ScheduleStop = {
  id: string; name?: string; nameLocal?: string; category?: string; openingHours?: OpeningEvidence;
};
export type ScheduleLeg = {
  from: string; to: string; road?: { status: string; durationMinutes?: number };
};
export type ScheduleBlock = { start: number; end: number } & (
  { kind: 'visit'; stop: ScheduleStop; hoursKnown: boolean } |
  { kind: 'travel'; from: ScheduleStop; to: ScheduleStop; routeMinutes: number } |
  { kind: 'rest' } | { kind: 'wait'; stop: ScheduleStop }
);
export type ScheduleDay = {
  day: number; stops?: Array<(ScheduleStop | null)>; legs?: ScheduleLeg[];
  scheduleLegs?: ScheduleLeg[];
};
type Window = [number, number];
type DeferredReason = 'closed' | 'travel_unknown' | 'no_time' | 'not_selected';
const DAY = 86_400_000;
const START = 9 * 60, END = 18 * 60, REST_START = 12 * 60 + 30, REST_END = 13 * 60 + 15;
const WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoDate(value: string): Date | null {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function scheduleDate(start: string, day: number): string {
  const date = parseIsoDate(start);
  return date && Number.isInteger(day) && day >= 1 && day <= 5
    ? new Date(+date + (day - 1) * DAY).toISOString().slice(0, 10) : '';
}

const parseClock = (text: string) => {
  const [h, m] = text.split(/[:.]/).map(Number);
  return (h < 24 && m < 60) || (h === 24 && m === 0) ? h * 60 + m : NaN;
};
function weekdaySet(text: string): number[] {
  return text.split(',').flatMap(part => {
    const [first, last] = part.trim().split('-').map(day => WEEK.indexOf(day));
    if (last === undefined) return [first];
    return Array.from({ length: (last - first + 7) % 7 + 1 }, (_, i) => (first + i) % 7);
  });
}

export function openingWindows(evidence: OpeningEvidence | undefined, date: string, now = Date.now()): Window[] | null {
  if (evidence?.status !== 'sourced' || typeof evidence.value !== 'string' || evidence.value.length > 300 ||
      typeof evidence.checkedAt !== 'string') return null;
  const checked = Date.parse(evidence.checkedAt);
  if (!Number.isFinite(checked) || checked > now || now - checked > 30 * DAY) return null;
  const dateValue = parseIsoDate(date);
  // Evidence checked over 30 days before the visit is not enough to rely on.
  if (dateValue && +dateValue - checked > 30 * DAY) return null;
  const raw = evidence.value.trim().replace(/[–—]/g, '-');
  if (raw === '24/7') return [[0, 1440]];
  // Strict subset only: reject special holidays, appointment qualifiers, and overnight ranges.
  const range = '\\d{1,2}[:.]\\d{2}';
  const timeSpan = `${range}\\s*-\\s*${range}`;
  const days = '(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?';
  const rule = new RegExp(`^(?:(${days}(?:,\\s*${days})*)\\s+)?(${timeSpan}(?:,\\s*${timeSpan})*|off|closed)$`);
  const daily = new RegExp(`^(?:เปิดทุกวัน|ทุกวัน|daily)\\s*(?:เวลา\\s*)?(${timeSpan})(?:\\s*น\\.)?$`, 'i');
  const clauses = (daily.exec(raw)?.[1] ?? raw).split(';');
  const week = WEEK.map((): Window[] => []);
  const defined = new Set<number>();
  for (const part of clauses) {
    const match = rule.exec(part.trim());
    if (!match) return null;
    const selected = match[1] ? weekdaySet(match[1]) : WEEK.map((_, i) => i);
    const hours: Window[] = [];
    if (!/^(?:off|closed)$/.test(match[2])) {
      for (const span of match[2].split(',')) {
        const [start, end] = span.trim().split(/\s*-\s*/).map(parseClock);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return null;
        hours.push([start, end]);
      }
    }
    for (const i of selected) {
      // Overlapping day rules have priority semantics this parser does not implement.
      if (defined.has(i)) return null;
      defined.add(i);
      week[i] = hours.sort((a, b) => a[0] - b[0]);
    }
  }
  if (dateValue) return week[dateValue.getUTCDay()];
  return week.every(value => JSON.stringify(value) === JSON.stringify(week[0])) ? week[0] : null;
}

export function activityMinutes(stop: ScheduleStop): number {
  const text = stop.category ?? '';
  if (/hiking|trek|theme park|เดินป่า|สวนสนุก/.test(text.toLowerCase())) return 120;
  if (/national park|waterfall|beach|อุทยาน|น้ำตก|ชายหาด/i.test(text)) return 90;
  if (/viewpoint|cafe|café|จุดชมวิว|คาเฟ่/i.test(text)) return 45;
  return 60;
}

const key = (from: string, to: string) => JSON.stringify([from, to]);
const fitRest = (start: number, length: number) =>
  start < REST_END && start + length > REST_START ? REST_END : start;

export function optimizeItineraryDay(day: ScheduleDay, startDate = '', now = Date.now()) {
  const date = scheduleDate(startDate, day.day);
  const stops = [...new Map((day.stops ?? []).filter((p): p is ScheduleStop =>
    !!p && typeof p.id === 'string' && !!p.id).map(p => [p.id, p])).values()];
  const candidates = stops.slice(0, 3);
  const windows = new Map(candidates.map(stop => [stop.id, openingWindows(stop.openingHours, date, now)]));
  const roads = new Map<string, number>();
  for (const leg of [...(day.legs ?? []), ...(day.scheduleLegs ?? [])]) {
    const minutes = leg?.road?.durationMinutes;
    if (leg?.road?.status === 'verified_route' && typeof minutes === 'number' &&
        Number.isFinite(minutes) && minutes >= 0 && minutes <= 24 * 60) {
      const pair = key(leg.from, leg.to);
      if (!roads.has(pair)) roads.set(pair, Math.ceil(minutes));
    }
  }
  type Plan = { blocks: ScheduleBlock[]; order: ScheduleStop[]; time: number; travel: number; known: number };
  let best: Plan = { blocks: [], order: [], time: START, travel: 0, known: 0 };
  function search(plan: Plan) {
    // Retain the planner's original order whenever there is no improvement.
    const score = [plan.order.length, plan.known, -plan.travel, -plan.time];
    const oldScore = [best.order.length, best.known, -best.travel, -best.time];
    const difference = score.findIndex((n, i) => n !== oldScore[i]);
    if (difference >= 0 && score[difference] > oldScore[difference]) best = plan;
    for (const stop of candidates) {
      if (plan.order.some(x => x.id === stop.id)) continue;
      const previous = plan.order.at(-1);
      const route = previous ? roads.get(key(previous.id, stop.id)) : 0;
      if (route === undefined) continue;
      const travel = previous ? route + 10 : 0;
      const depart = fitRest(plan.time, travel);
      const arrival = depart + travel;
      const hours = windows.get(stop.id) ?? null;
      const length = activityMinutes(stop);
      const slot = (hours ?? [[START, END]] as Window[]).map(([open, close]) => {
        const start = fitRest(Math.max(arrival, open, START), length);
        return { start, end: start + length, limit: Math.min(close, END) };
      }).find(x => x.end <= x.limit);
      if (!slot) continue;
      const blocks = [...plan.blocks];
      if (previous) blocks.push({ kind: 'travel', start: depart, end: arrival, from: previous, to: stop, routeMinutes: route });
      if (slot.start > arrival) {
        for (const [start, end] of [[arrival, Math.min(slot.start, REST_START)], [Math.max(arrival, REST_END), slot.start]]) {
          if (end > start) blocks.push({ kind: 'wait', start, end, stop });
        }
      }
      blocks.push({ kind: 'visit', start: slot.start, end: slot.end, stop, hoursKnown: hours !== null });
      search({ blocks, order: [...plan.order, stop], time: slot.end, travel: plan.travel + travel, known: plan.known + Number(hours !== null) });
    }
  }
  search(best);
  const deferred = stops.filter(stop => !best.order.some(x => x.id === stop.id)).map(stop => {
    const hours = windows.get(stop.id);
    const last = best.order.at(-1);
    const reason: DeferredReason = hours?.length === 0 ? 'closed'
      : !candidates.includes(stop) ? 'not_selected'
      : last && !roads.has(key(last.id, stop.id)) ? 'travel_unknown' : 'no_time';
    return { stop, reason };
  });
  const blocks: ScheduleBlock[] = best.order.length ? [...best.blocks, { kind: 'rest' as const, start: REST_START, end: REST_END }]
    .sort((a, b) => a.start - b.start) : [];
  return { day: day.day, date, blocks, deferred, hasUnverifiedHours: best.order.length > best.known };
}
