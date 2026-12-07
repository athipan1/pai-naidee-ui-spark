import { labels, normalizePlace } from './hubGraph';
import { transportGraph } from './hubSeed';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function transportContext(messages: readonly string[]) {
  let origin = '';
  let destination: string | undefined;
  const destinations = Object.entries(transportGraph.destinations);
  for (const message of messages) {
    const normalized = normalizePlace(message);
    const requested = destinations.find(([, value]) =>
      labels(value).some(name => normalized.includes(normalizePlace(name))))?.[0];
    const newDestination = /(?:อยาก\s*(?:ไป|เที่ยว)|ไปเที่ยว|เปลี่ยน(?:เป็น|ไป)|เที่ยวที่|\bvisit\b|\btrip\s+to\b)/i.test(message);
    if (requested || newDestination) destination = requested;
    const signal = /(?:จาก|อยู่(?:ที่)?|ต้นทาง[:：]?|\bfrom\b)\s*(?:จังหวัด\s*)?/ig;
    const matches = [...message.matchAll(signal)];
    const last = matches.at(-1);
    if (!last || last.index === undefined) continue;
    const before = message.slice(0, last.index);
    const part = message.slice(last.index + last[0].length);
    if (/(?:ไม่\s*(?:ได้\s*)?(?:ออก|เดินทาง|เริ่ม|ไป)?\s*|\bnot\s*)$/i.test(before)) {
      origin = '';
      continue;
    }
    // Unknown origins clear an older match rather than silently reusing it.
    origin = Object.values(transportGraph.origins).find(value =>
      labels(value).some(name => new RegExp(
        '^' + escapeRegex(name) + (/[a-z]$/i.test(name) ? '\\b' : '(?=$|[^ก-๙]|ไป|จะ|อยาก|เดินทาง|เที่ยว)'),
        'i',
      ).test(part)))?.name.th ?? '';
  }
  return { origin, destination };
}
