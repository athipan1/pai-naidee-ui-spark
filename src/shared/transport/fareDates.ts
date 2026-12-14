// Thailand UTC+7 has no daylight saving time.
export function thaiToday(now = Date.now()) {
  return new Date(now + 7 * 60 * 60_000).toISOString().slice(0, 10);
}
