'use strict';
const {links, connects} = require('./public-network.mjs');

function networkFor(byId, maxRoadMinutes, edges=links) {
  const outgoing = new Map();
  for (const edge of edges) {
    if (byId.get(edge.from)?.province !== edge.province ||
        byId.get(edge.to)?.province !== edge.province ||
        (edge.roadMinutesUpper ?? 0) > maxRoadMinutes) continue;
    if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
    outgoing.get(edge.from).push(edge);
  }
  return outgoing;
}

// Search over visits, not geographic proximity. Each state retains its own
// visited stops and day capacity. Only return paths covering every request.
function orderedPath(graph, requested, days) {
  if (requested.length < 2) return [];
  const initial = {id:requested[0], day:1, order:1, cursor:1, changes:0, path:[]};
  const queue=[initial];
  let best;
  for (let index=0; index<queue.length && index<4096; index++) {
    const state=queue[index];
    const previous=state.path.at(-1)?.edge;
    for (const edge of graph.get(state.id) || []) {
      if (!connects(previous,edge) || edge.to===initial.id || state.path.some(p=>p.edge.to===edge.to)) continue;
      if (requested.indexOf(edge.to)>state.cursor) continue;
      const cursor=state.cursor+Number(edge.to===requested[state.cursor]);
      const changes=state.changes+Number(!!previous && edge.line!==previous.line);
      if (best && (changes>best.changes || (changes===best.changes && state.path.length+1>=best.path.length))) continue;
      for (const advance of edge.flexibleDay ? [1,0] : [Number(edge.nextDay)]) {
        const day=state.day+advance;
        const order=advance ? 1 : state.order+1;
        if (day>days || order>3) continue;
        const path=[...state.path,{edge,day}];
        if (cursor===requested.length) { best={path,changes}; break; }
        if (queue.length<4096) queue.push({id:edge.to,day,order,cursor,path,changes});
      }
    }
  }
  return best?.path;
}
module.exports={networkFor,orderedPath};
