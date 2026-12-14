'use strict';
const taxonomy = require('./trip-interest-taxonomy.json');
function readRankingHints(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const read = (v,max,allowed) => !Array.isArray(v) || v.length>max ? [] : [...new Set(v.filter(allowed))];
  const id = v => typeof v==='string' && /^[a-z0-9_-]{1,80}$/i.test(v);
  const interests=read(raw.interests,5,v=>typeof v==='string' && Object.hasOwn(taxonomy,v));
  const favorites=read(raw.favorites,20,id), visited=read(raw.visited,20,id);
  return interests.length||favorites.length||visited.length ? {interests,favorites,visited} : null;
}
function preferenceScore(place,hints) {
  if (!hints) return 0;
  const id=String(place.id);
  const tags=[place.category,...(Array.isArray(place.tags)?place.tags:[])].filter(v=>typeof v==='string')
    .join(' ').normalize('NFC').toLowerCase();
  const categoryFit=hints.interests.some(key=>taxonomy[key].terms.some(term=>tags.includes(term))) ? 2 : 0;
  return (hints.favorites.includes(id)?4:0)+categoryFit-(hints.visited.includes(id)?3:0);
}
module.exports={readRankingHints,preferenceScore};
