'use strict';
const {registerKnowledgeRoute,searchInput,exactMatch,tidy,sourceText,publicUrl,routingMode}=require('./trip-knowledge.cjs');
const ORIGIN='https://painaidee-api-production.up.railway.app';
const read=async(path,request)=>{
 const response=await request(ORIGIN+path,{signal:AbortSignal.timeout(5500),headers:{Accept:'application/json'}});
 if(response.status===404)return null;
 if(!response.ok)throw Error('Public catalogue unavailable');
 return response.json();
};
function registerPublicKnowledgePreview(app,request=fetch){
 const getPlaceById=id=>read('/api/places/'+encodeURIComponent(id),request);
 registerKnowledgeRoute(app,{
  getSql:()=>null,
  getPlaceById,
  rank:async()=>[], // Preview does not need database or LLM credentials.
  retrieve:async(_sql,question)=>{
   const {area,terms,aliasIds,queryKey}=searchInput(question);
   if(!area&&!terms.length&&!aliasIds.length)return [];
   const precise=routingMode(question);
   const search=(precise.hours||precise.fees?terms[0]:terms.find(t=>t.weight===4)??terms[0])?.term;
   const params=new URLSearchParams({limit:'12'});
   if(area)params.set('province',area==='กรุงเทพมหานคร'?'กรุงเทพฯ':area);
   if(search)params.set('search',search);
   const [result,known]=await Promise.all([
    aliasIds.length?Promise.resolve(null):read('/api/places?'+params,request),
    Promise.all(aliasIds.slice(0,2).map(getPlaceById)),
   ]);
   const rows=[...known.filter(Boolean),...(Array.isArray(result?.attractions)?result.attractions:[])].slice(0,12);
   return rows.filter(r=>typeof r.id==='string').map(r=>({
    id:r.id,name:tidy(r.name,100),nameLocal:tidy(r.nameLocal||r.name,100),province:tidy(r.province,80),
    category:tidy(r.category,80),summary:sourceText(r),sourceUrl:publicUrl(r.source?.url),verifiedAt:null,
    ...(aliasIds.includes(r.id)?{publishedFacts:r.placeFacts??{}}:{}),
    exact:aliasIds.includes(r.id)||[r.name,r.nameLocal].some(name=>exactMatch(name,queryKey)),
   }));
  },
 });
}
module.exports={registerPublicKnowledgePreview};
