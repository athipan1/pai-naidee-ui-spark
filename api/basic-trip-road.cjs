'use strict';
const { createRateLimiter } = require('./security.cjs');
const { roadLeg } = require('./ai-trip-plan.cjs');
const valid = p => p && typeof p.id === 'string' && p.id.length < 120 && Number.isFinite(p.coordinates?.lat) && Number.isFinite(p.coordinates?.lng) && p.coordinates.lat >= 5 && p.coordinates.lat <= 21 && p.coordinates.lng >= 97 && p.coordinates.lng <= 106;
const identity = p => ({id:p.id,name:p.name,nameLocal:p.nameLocal,province:p.province,category:p.category,rating:p.rating,reviewCount:p.reviewCount,image:p.image,publishedPrimaryImage:p.publishedPrimaryImage,imageIssues:p.imageIssues,mediaCredits:p.mediaCredits,images:Array.isArray(p.images)?p.images:[],tags:Array.isArray(p.tags)?p.tags:[],coordinates:{lat:p.coordinates.lat,lng:p.coordinates.lng}});
const normalized = name => String(name || '').normalize('NFC').trim().toLowerCase().replace(/\s+/g,'');
const stopNames = require('./public-stop-names.json');
const provinceKey = name => name === 'กรุงเทพฯ' ? 'กรุงเทพมหานคร' : name;
function waypointMatch(point, place) {
  if(point.id)return place.id===point.id;
  const name=normalized(point.name);
  if(['เขาสก','khaosok'].includes(name))return place.id==='curated-khao-sok-national-park';
  return !!name && [place.name,place.nameLocal,...(stopNames[place.id] || [])].some(label=>normalized(label)===name);
}
const publicLinks = require('./public-trip-links.json');

// Suggestions are directional, not evidence of live availability or verified road legs.
function publicPlan(all, anchors, days, maxRoadMinutes) {
  const byId = new Map(all.map(p => [p.id, p]));
  const requested = [...new Set(anchors)];
  const stops = [], transfers = [], used = new Set();
  let day = 1, order = 0;
  function add(place) {
    stops.push({id:place.id, day, order:++order, place:identity(place)});
    used.add(place.id);
  }
  const available = edge => byId.get(edge.from)?.province === edge.province &&
    byId.get(edge.to)?.province === edge.province && !used.has(edge.to) &&
    (edge.roadMinutesUpper ?? 0) <= maxRoadMinutes &&
    (edge.nextDay ? day < days : order < 3 || (edge.flexibleDay && day < days));
  // Only insert intermediate visits if the full path fits. Reserve later
  // requested stops and keep the fixed day rules on the Khao Sok corridor.
  function firstHop(origin, destination) {
    const capacity = day < days ? days - day + 2 : 3 - order;
    const queue = [{id:origin, depth:0, first:null}];
    const seen = new Set(used);
    for (const {id, depth, first} of queue) {
      if (depth >= capacity) break;
      for (const edge of publicLinks) {
        if (edge.from !== id || !edge.flexibleDay || seen.has(edge.to) || !available(edge)) continue;
        if (edge.to === destination) return first || edge;
        seen.add(edge.to);
        queue.push({id:edge.to, depth:depth+1, first:first || edge});
      }
    }
  }
  // Prefer a connected pair over the arbitrary first catalogue row.
  const start = requested[0] ? undefined : publicLinks.find(available);
  const first = requested[0] || byId.get(start?.from) || all[0];
  if (first) add(first);
  while (stops.length) {
    const prev = stops.at(-1).place;
    const next = requested.find(p => !used.has(p.id));
    const options = publicLinks.filter(edge => edge.from === prev.id && available(edge));
    let link = next ? options.find(edge => edge.to === next.id) : options[0];
    if (!link && next && next === requested.at(-1)) link = firstHop(prev.id, next.id);
    if (!link && (!next || day === days)) break;
    if (!link || link.nextDay || (link.flexibleDay && day < days)) { day++; order = 0; }
    const target = link ? byId.get(link.to) : next;
    transfers.push({day, from:prev.id, to:target.id, status:link ? 'suggested' : 'unknown', mode:link?.mode});
    add(target);
  }
  if (requested.some(p => !used.has(p.id))) return {status:'unavailable',stops:[],legs:[],routingCalls:0};
  return {status:'partial',stops,transfers,legs:[],routingCalls:0,roadVerified:false};
}

async function rankRoadStops(places,{days,maxRoadMinutes=90,mode='car',waypoints=[]},route=roadLeg){
  const all=[...new Map(places.filter(valid).map(p=>[p.id,p])).values()]
    .map(p=>mode==='public' && p.province==='กรุงเทพฯ'?{...p,province:provinceKey(p.province)}:p);
  const anchors=waypoints.map(point=>all.find(p=>waypointMatch(point,p)));
  if(anchors.some(p=>!p))return {status:'unavailable',stops:[],legs:[],routingCalls:0};
  if(mode==='public')return publicPlan(all,anchors,days,maxRoadMinutes);
  const pool=[...new Set([...anchors,...all])].slice(0,40);
  const used=new Set(),output=[],legs=[],rejectedCounts={LONG_DRIVE:0,ROUTE_UNVERIFIED:0};
  const cache=new Map();let calls=0;
  const lookup=async(a,b)=>{
    const key=mode+':'+a.id+':'+b.id;
    if(cache.has(key))return cache.get(key);
    if(calls>=36)return {status:'unverified',reason:'routing_budget_exhausted'};
    calls++;
    const road=await route(a,b,mode);
    cache.set(key,road);
    return road;
  };
  for(let day=1;day<=days;day++){
    // Never start a new day at an unrelated place just because it is next in the catalogue.
    if(day>1 && anchors.length && !anchors.some(p=>!used.has(p.id)))break;
    let prev=null;
    for(let order=1;order<=3;order++){
      const available=pool.filter(p=>!used.has(p.id));
      if(!available.length)break;
      if(!prev){const first=anchors.find(p=>!used.has(p.id))||available[0];output.push({id:first.id,day,order,place:identity(first)});used.add(first.id);prev=first;continue;}
      const evaluated=[];
      // Bound provider calls: nearest geographic candidates are only a shortlist,
      // never evidence of road distance or time.
      const shortlist=available.map(p=>({p,d:(p.coordinates.lat-prev.coordinates.lat)**2+(p.coordinates.lng-prev.coordinates.lng)**2})).sort((a,b)=>a.d-b.d||a.p.id.localeCompare(b.p.id)).slice(0,3);
      for(const {p:candidate} of shortlist){
        const road=await lookup(prev,candidate);
        if(road.status==='verified_route'&&Number.isFinite(road.durationMinutes)&&road.durationMinutes>=0&&road.durationMinutes<=maxRoadMinutes&&Number.isFinite(road.distanceKm)&&road.distanceKm>=0)evaluated.push({candidate,road});
        else rejectedCounts[road.status==='verified_route'?'LONG_DRIVE':'ROUTE_UNVERIFIED']++;
      }
      evaluated.sort((a,b)=>a.road.durationMinutes-b.road.durationMinutes||a.candidate.id.localeCompare(b.candidate.id));
      if(!evaluated.length)break;
      const best=evaluated[0];
      output.push({id:best.candidate.id,day,order,place:identity(best.candidate)});
      legs.push({day,from:prev.id,to:best.candidate.id,...best.road});
      used.add(best.candidate.id);prev=best.candidate;
    }
  }
  if(anchors.some(p=>!used.has(p.id)))return {status:'unavailable',stops:[],legs:[],routingCalls:calls};
  const complete=Array.from({length:days},(_,i)=>output.filter(p=>p.day===i+1).length>=2).every(Boolean)
    && legs.length===output.length-days;
  return {status:complete?'complete':'partial',stops:output,legs,rejectedCounts,routingCalls:calls,roadVerified:legs.length>0};
}
function registerBasicTripRoadRoutes(app,{listPlaces,route=roadLeg}){
 const limiter=createRateLimiter({windowMs:60_000,max:5,keyPrefix:'basic-road-trip'});
 app.post('/api/trips/basic-road-plan',limiter,async(req,res)=>{
  const {province,days,transport,maxRoadMinutes,waypoints=[]}=req.body||{};
  if(!Array.isArray(waypoints)||waypoints.length>5||waypoints.some(p=>!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>160||
    (p.id!==undefined&&(typeof p.id!=='string'||!p.id.trim()||p.id.length>=120))))return res.status(400).json({code:'INVALID_WAYPOINTS'});
  if(typeof province!=='string'||!province.trim()||province.length>80||!Number.isInteger(days)||days<1||days>5||!['car','public'].includes(transport)||!Number.isFinite(maxRoadMinutes)||maxRoadMinutes<15||maxRoadMinutes>240)return res.status(400).json({code:'INVALID_REQUEST'});
  try{
   const pages=[];
   for(let page=1;page<=3;page++){const r=await listPlaces({province,limit:50,page});const batch=Array.isArray(r.attractions)?r.attractions:[];pages.push(...batch);if(batch.length<50)break;}
   const candidates=[...new Map(pages.filter(valid).map(p=>[p.id,p])).values()];
   if(!candidates.length)return res.status(422).json({code:'NO_PLACES'});
   const result=await rankRoadStops(candidates.filter(p=>(transport!=='public'&&!waypoints.length)||provinceKey(p.province)===provinceKey(province)),{days,maxRoadMinutes,mode:transport,waypoints},route);
   if(result.status==='unavailable')return res.status(422).json({code:'WAYPOINT_UNAVAILABLE'});
   return res.json(result);
  }catch(error){console.error('Basic road planner failed:',error?.message);return res.status(503).json({code:'ROUTE_SERVICE_UNAVAILABLE'});}
 });
}
module.exports={registerBasicTripRoadRoutes,rankRoadStops};
