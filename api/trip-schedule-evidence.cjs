'use strict';
const { freshFact } = require('./trip-knowledge.cjs');
const { isGooglePlace } = require('./google-trip-places.cjs');

async function readPublishedHours(sql, ids, now = Date.now()) {
  if (!sql || !ids.length) return new Map();
  const rows = await sql`
    SELECT d.place_id, d.evidence -> 'openingHours' AS hours
    FROM place_publication_details d INNER JOIN places p ON p.id = d.place_id
    WHERE d.place_id IN ${sql(ids)}
    AND COALESCE(d.evidence ->> 'publicationMode','') <> 'admin_direct'
  `;
  return new Map(rows.flatMap(row => {
    const fact = freshFact(row.hours, now);
    return fact ? [[String(row.place_id), {
      status:'sourced', value:fact.text, source:'PaiNaiDee catalogue',
      sourceUrl:fact.sourceUrl, checkedAt:fact.checkedAt+'T00:00:00+07:00',
    }]] : [];
  }));
}

async function addScheduleEvidence(days, lookup, preferences, { transport, getSql, route, readHours = readPublishedHours }) {
  const ids = [...new Set(days.flatMap(day => day.stops)
    .filter(stop => !isGooglePlace(stop) && !String(stop.id).startsWith('google:'))
    .map(stop => String(stop.id)))].slice(0, 15);
  const firstPartyIds = new Set(ids);
  let hours = new Map();
  try { hours = await readHours(getSql?.(), ids); } catch { /* incomplete evidence is safe */ }
  const alternatives = [];
  const output = days.map(day => {
    const stops = day.stops.map(stop => ({
      ...stop, category: stop.category ?? lookup.get(String(stop.id))?.category,
      openingHours: hours.get(String(stop.id)) ?? stop.openingHours ?? { status:'unverified' },
    }));
    const scheduleLegs = [];
    // Only query local directed road alternatives; never call Google or guess public transport times.
    if (transport === 'car' && (day.legs.some(leg => leg.road?.status === 'verified_route') ||
      stops.some(stop => stop.openingHours.status === 'sourced'))) {
      for (const from of stops.slice(0, 3)) for (const to of stops.slice(0, 3)) {
        if (from === to || !firstPartyIds.has(String(from.id)) || !firstPartyIds.has(String(to.id)) ||
          day.legs.some(leg => leg.from === from.id && leg.to === to.id)) continue;
        alternatives.push({ from, to, scheduleLegs });
      }
    }
    return { ...day, stops, scheduleLegs };
  });
  const queries = alternatives.slice(0, 4);
  const routes = await Promise.all(queries.map(async ({ from, to }) => {
    try { return await route(from, to, 'car'); } catch { return null; }
  }));
  for (const [i, road] of routes.entries()) {
    if (road?.status !== 'verified_route' || !Number.isFinite(road.durationMinutes) ||
      road.durationMinutes < 0 || (preferences.avoidLong && road.durationMinutes > preferences.maxRoadMinutes)) continue;
    const { from, to, scheduleLegs } = queries[i];
    scheduleLegs.push({ from: from.id, to: to.id, road });
  }
  return output;
}
module.exports = { addScheduleEvidence, readPublishedHours };
