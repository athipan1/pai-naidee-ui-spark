import { labels, normalizePlace } from './hubGraph';
import { transportGraph } from './hubSeed';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const destinations = Object.entries(transportGraph.destinations);
const specific = destinations.filter(([id]) => !id.startsWith('province:'));
const boundaries = /^(?:$|\s|[0-9๐-๙,.;:?!]|และ|แล้ว|งบ|พัก|เที่ยว|วัน|ด้วย|โดย|ครับ|ค่ะ|ไป|อยาก|จะ|เดินทาง)/i;

export function detectTransportDestination(text: string) {
  const value = text.trim().replace(/^(?:ที่\s*)?(?:จังหวัด\s*|จ\.\s*)?/i, '');
  const compact = normalizePlace(value);
  const poi = specific.find(([,place]) =>
    labels(place).some(name => compact.includes(normalizePlace(name))))?.[0];
  if (poi) return poi;
  const byStart = destinations.filter(([id]) => id.startsWith('province:')).flatMap(([id,province]) =>
    labels(province).map(name => ({ id, name }))).sort((a,b) => b.name.length-a.name.length);
  return byStart.find(({name})=> {
    const match = new RegExp('^'+escapeRegex(name).replaceAll(' ','\\s*'),'i').exec(value);
    return Boolean(match && boundaries.test(value.slice(match[0].length)));
  })?.id;
}

export function transportContext(messages: readonly string[]) {
  let origin = '';
  let destination: string | undefined;
  const originPlaces = Object.values(transportGraph.origins).flatMap(place=>labels(place).map(name=>({place,name})))
    .sort((a,b)=>b.name.length-a.name.length);
  for (const message of messages) {
    // Resolve origin before looking for a destination, so “อยู่เชียงใหม่” never becomes a holiday target.
    const anchor = /(?:จาก|อยู่(?:ที่)?|ต้นทาง[:：]?|\bfrom\b)\s*(?:จ\.\s*|จังหวัด\s*)?/ig;
    const last = [...message.matchAll(anchor)].at(-1);
    let remainder = message;
    if (last?.index !== undefined) {
      const before = message.slice(0,last.index);
      const tail = message.slice(last.index+last[0].length);
      const negated=/(?:ไม่\s*(?:ได้\s*)?(?:ออก|เดินทาง|เริ่ม|ไป)?\s*|\bnot\s*)$/i.test(before);
      const matched = originPlaces.find(({name}) => {
        const hit=new RegExp('^'+escapeRegex(name).replaceAll(' ','\\s*'),'i').exec(tail);
        return Boolean(hit&&boundaries.test(tail.slice(hit[0].length)));
      });
      origin = !negated ? matched?.place.name.th ?? '' : '';
      if (matched) {
        const extent=new RegExp('^'+escapeRegex(matched.name).replaceAll(' ','\\s*'),'i').exec(tail)?.[0].length??0;
        remainder=before+' '+tail.slice(extent);
      } else {
        const next=tail.search(/อยาก|ไป(?:เที่ยว|ที่)|\s+ไป|\bto\b/i);
        remainder=before+' '+(next>=0?tail.slice(next):'');
      }
    }
    const cue=/(?:อยาก\s*(?:ไปเที่ยว|ไป|เที่ยว)|ไปเที่ยว|เปลี่ยน(?:เป็น|ไป)|เที่ยวที่|เที่ยว|ไป|\bvisit\b|\btrip\s+to\b|\bto\b)/i.exec(remainder);
    const requested=detectTransportDestination(cue?remainder.slice(cue.index+cue[0].length):remainder);
    if (requested) destination=requested;
  }
  return { origin, destination };
}
