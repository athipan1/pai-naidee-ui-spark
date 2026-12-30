import lines from './public-trip-lines.json' with {type:'json'};

// A line is one direction only. Never bridge gaps by filtering its stop list.
export function compileLines(input) {
  const ids = new Set();
  return input.flatMap(line => {
    const {id, province, mode, source, url, day, stops} = line;
    if (!id || ids.has(id) || !province || !source || !url?.startsWith('https://') ||
        !['flex','same','next'].includes(day) || !Array.isArray(stops) || stops.length < 2 ||
        new Set(stops.map(s=>s.id)).size !== stops.length) throw Error('Invalid transit line '+id);
    ids.add(id);
    return stops.slice(1).map((end,i) => {
      const start = stops[i];
      const minutes = end.minutesFromPrevious;
      if (!start.id || !end.id || (['bus','van','songthaew'].includes(mode) && !(Number.isFinite(minutes) && minutes>0)))
        throw Error('Missing stop or road time on '+id);
      return {
        line:id, province, mode, source, url, from:start.id, to:end.id,
        accepts:line.acceptsTransfersFrom ?? [],
        nextDay:day==='next', flexibleDay:day==='flex', roadMinutesUpper:minutes,
        th:start.th && end.th ? line.titleTh+' '+start.th+' → '+end.th : line.titleTh,
        en:start.en && end.en ? line.titleEn+' · '+start.en+' → '+end.en : line.titleEn,
        noteTh:end.noteTh ?? line.noteTh, noteEn:end.noteEn ?? line.noteEn,
      };
    });
  });
}

export const links = compileLines(lines);

export function connects(previous, edge) {
  return !previous || (previous.to === edge.from && previous.province === edge.province &&
    (previous.line === edge.line || edge.accepts.includes(previous.line)));
}
