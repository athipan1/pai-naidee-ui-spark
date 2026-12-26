import { useQueries } from '@tanstack/react-query';
import { getRailwayAttractionDetail } from '@/services/railway-api.service';
import { attractionKeys } from '@/shared/hooks/useAttractionQueries';
import OptimizedImage from '@/components/common/OptimizedImage';
import { withPublishedPlaceImages } from '@/shared/utils/publishedPlaceImages';
import { useId, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, useMap } from 'react-leaflet';
import { ArrowDown, ArrowUp, MapPinned, Navigation, Plus, Trash2, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { TripStop } from '@/shared/utils/tripPlanner';
import { auditTripRoute, mapDirectionsUrl } from '@/shared/utils/tripPlanner';
import type { AttractionDetail } from '@/shared/types/attraction';

type Props = { stops: TripStop[]; available: AttractionDetail[]; days: number; th: boolean; onChange?: (next: TripStop[]) => void; verifiedRoad?: boolean };
const valid = (p: AttractionDetail) => Number.isFinite(p.coordinates?.lat) && Number.isFinite(p.coordinates?.lng) && p.coordinates.lat >= 5 && p.coordinates.lat <= 21 && p.coordinates.lng >= 97 && p.coordinates.lng <= 106;
function FocusMap({ points }: { points: [number,number][] }) {
  const map=useMap();
  // Reuse the map when switching days. Animating an about-to-unmount map can
  // leave pending Leaflet frame callbacks accessing a removed pane in Safari.
  useEffect(()=>{
    map.stop();
    if(points.length>1)map.fitBounds(points,{padding:[26,26],animate:false});
    else if(points.length===1)map.setView(points[0],12,{animate:false});
  },[map,points]);
  return null;
}
export default function TripTimelineMap({stops,available,days,th,onChange,verifiedRoad=false}:Props){
  const panelId=useId();
  const ids = [...new Set(stops.map(s => s.place.id))];
  const published = useQueries({queries: ids.map(id => ({
    queryKey: attractionKeys.detail(id), queryFn: () => getRailwayAttractionDetail(id),
    staleTime: 0, refetchInterval: 30_000, retry: false,
    enabled: !stops.some(s => s.place.id === id && (s.place.source as unknown) === 'google_places'),
  }))});
  const primaryFor = (id: string) => {
    const current = published[ids.indexOf(id)];
    return current?.data && !current.isError ? withPublishedPlaceImages(current.data).image : '/placeholder-attraction.svg';
  };
  const [selectedDay,setSelectedDay]=useState(1);
  const [addId,setAddId]=useState('');
  const [mapExpanded,setMapExpanded]=useState(false);
  const daily=stops.filter(s=>s.day===selectedDay).sort((a,b)=>a.order-b.order);
  const usesGooglePlaces=daily.some(s=>(s.place as AttractionDetail & {source?: string}).source==='google_places');
  const points=useMemo<[number,number][]>(()=>daily.filter(s=>valid(s.place)).map(s=>[s.place.coordinates.lat,s.place.coordinates.lng]),[stops,selectedDay]);
  const availablePlaces=available.filter(p=>valid(p)&&!stops.some(s=>s.place.id===p.id));
  const updateDay=(nextDay:TripStop[])=>onChange?.([...stops.filter(s=>s.day!==selectedDay),...nextDay.map((s,i)=>({...s,day:selectedDay,order:i+1}))]);
  const move=(index:number,direction:number)=>{const next=[...daily],target=index+direction;if(target<0||target>=next.length)return;[next[index],next[target]]=[next[target],next[index]];updateDay(next);};
  const directions=mapDirectionsUrl(daily);
  const audit=auditTripRoute(daily,100);
  return <section className="w-full min-w-0 max-w-full space-y-3 overflow-hidden" aria-label={th?'ไทม์ไลน์ทริปและแผนที่':'Trip timeline and map'}>
    <div className="flex max-w-full gap-2 overflow-x-auto p-1" role="tablist" aria-label={th?'เลือกวัน':'Select day'}>
      {Array.from({length:days},(_,i)=>i+1).map(day=><button key={day} role="tab" aria-selected={selectedDay===day} id={panelId+'-'+day} aria-controls={panelId} tabIndex={selectedDay===day?0:-1}
       onClick={()=>setSelectedDay(day)}
       onKeyDown={event=>{
         const target:Record<string,number>={ArrowRight:day%days+1,ArrowLeft:day===1?days:day-1,Home:1,End:days};
         const next=target[event.key];
         if(typeof next!=='number')return;
         event.preventDefault();
         setSelectedDay(next);
         document.getElementById(panelId+'-'+next)?.focus();
       }}
       className={`min-h-[44px] shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors motion-reduce:transition-none ${selectedDay===day?'border-primary bg-primary text-primary-foreground':'border-border bg-background hover:border-teal-400'}`}>{th?'วันที่':'Day'} {day}</button>)}
    </div>
    <div id={panelId} role="tabpanel" aria-labelledby={panelId+'-'+selectedDay} tabIndex={0} className="grid w-full min-w-0 grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        {daily.length===0&&<div className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">{onChange?(th?'ยังไม่มีจุดแวะในวันนี้ เพิ่มสถานที่จากรายการด้านล่าง':'No stops for this day. Add one below.'):(th?'วันนี้ยังไม่มีจุดแวะ ลองปรับทริปในแชต':'No stops yet. Ask in chat to adjust the trip.')}</div>}
        <ol className="space-y-3">
          {daily.map((stop,i)=><li key={stop.place.id} className="relative min-w-0 max-w-full rounded-2xl border bg-card p-2 shadow-sm sm:p-3">
            <span className="absolute left-4 top-4 z-10 flex size-8 items-center justify-center rounded-full bg-card font-bold text-primary shadow-sm sm:left-5 sm:top-5">{i+1}</span>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:gap-3">
                <OptimizedImage src={primaryFor(stop.place.id)} alt={stop.place.name} loading="lazy" className="h-36 w-full max-w-full rounded-xl object-cover sm:h-28 sm:w-32 sm:shrink-0"/>
                <div className="min-w-0 break-words">{(stop.place as AttractionDetail & {source?: string;googleMapsUri?: string}).source==='google_places'?
                  <a href={(stop.place as AttractionDetail & {googleMapsUri?: string}).googleMapsUri||mapDirectionsUrl([stop])} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] max-w-full items-center [overflow-wrap:anywhere] font-semibold hover:underline">{th?stop.place.nameLocal||stop.place.name:stop.place.name}</a>:
                  <Link to={`/attraction/${encodeURIComponent(stop.place.id)}`} className="inline-flex min-h-[44px] max-w-full items-center [overflow-wrap:anywhere] font-semibold hover:underline">{th?stop.place.nameLocal||stop.place.name:stop.place.name}</Link>}
                  <p className="mt-1 text-[13px] text-muted-foreground">{stop.place.category} · {stop.place.province}</p>
                  {(stop.place as AttractionDetail & {source?: string}).source==='google_places'&&<p className="mt-1 text-[13px] text-muted-foreground">{th?'ข้อมูลสถานที่จาก ':'Place data from '}<span translate="no" className="whitespace-nowrap font-normal text-[#5e5e5e] dark:text-white">Google Maps</span></p>}
                  <p className="mt-1 text-[13px] text-amber-800 dark:text-amber-300">{th?'เวลาเปิดปิดยังไม่ยืนยัน':'Opening hours unverified'}</p></div>
              </div>
              {i>0&&<p className="text-[13px] text-muted-foreground">{th?'ระยะเส้นตรงจากจุดก่อนหน้า':'Straight-line from previous'}: {audit.legs[i-1]?.straightLineKm??'–'} km · {th?'เวลาเดินทางยังไม่ยืนยัน':'Travel time unverified'}</p>}
              {onChange&&<div className="flex flex-wrap gap-2"><button aria-label={th?'เลื่อนขึ้น':'Move up'} disabled={i===0} onClick={()=>move(i,-1)} className="flex size-[44px] items-center justify-center rounded-lg border disabled:opacity-30"><ArrowUp size={16}/></button><button aria-label={th?'เลื่อนลง':'Move down'} disabled={i===daily.length-1} onClick={()=>move(i,1)} className="flex size-[44px] items-center justify-center rounded-lg border disabled:opacity-30"><ArrowDown size={16}/></button><button onClick={()=>updateDay(daily.filter(s=>s.place.id!==stop.place.id))} className="flex items-center gap-1 rounded-lg border border-red-500/30 px-3 py-2 text-[13px] text-red-600"><Trash2 size={14}/>{th?'นำออก':'Remove'}</button></div>}
            </div>
          </li>)}
        </ol>
        {onChange&&<div className="flex min-w-0 flex-wrap gap-2 rounded-xl border bg-muted/30 p-3"><select aria-label={th?'เพิ่มสถานที่':'Add place'} value={addId} onChange={e=>setAddId(e.target.value)} className="h-[44px] min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm"><option value="">{th?'เลือกสถานที่จริงเพื่อเพิ่ม':'Choose a verified place'}</option>{availablePlaces.map(p=><option key={p.id} value={p.id}>{p.nameLocal||p.name}</option>)}</select><button disabled={!addId||daily.length>=3} onClick={()=>{const p=availablePlaces.find(x=>x.id===addId);if(p){updateDay([...daily,{place:p,day:selectedDay,order:daily.length+1}]);setAddId('');}}} className="flex h-[44px] items-center gap-1 rounded-lg bg-teal-500 px-3 text-sm font-semibold text-white disabled:opacity-40"><Plus size={16}/>{th?'เพิ่ม':'Add'}</button><p className="w-full text-[13px] text-muted-foreground">{th?'ไม่เกิน 3 สถานที่ต่อวัน การแก้ไขจะต้องตรวจเส้นทางและเวลาทำการอีกครั้ง':'Maximum 3 places per day. Edited routes and hours require revalidation.'}</p></div>}
      </div>
      <div className="min-w-0 max-w-full space-y-3">
        <button type="button" onClick={()=>setMapExpanded(value=>!value)} aria-expanded={mapExpanded} className="flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3 py-2 text-sm font-medium"><span className="flex items-center gap-2"><MapPinned size={16}/>{th?'แผนที่เส้นทาง':'Route map'}</span><ChevronDown size={16} className={mapExpanded?'rotate-180':''}/></button>
        {mapExpanded&&<div className="w-full min-w-0 overflow-hidden rounded-2xl border">
          {usesGooglePlaces?<div className="flex min-h-36 flex-col items-center justify-center gap-3 bg-muted/30 p-4 text-center text-sm"><MapPinned size={20}/><p>{th?'วันที่มีข้อมูลสถานที่ Google Maps ให้เปิดดูเส้นทางบน Google Maps โดยตรง':'For Google Maps places, view the route on Google Maps.'}</p><span translate="no" className="text-[13px] font-normal text-[#5e5e5e] dark:text-white">Google Maps</span></div>:
          points.length>0?<MapContainer center={points[0]} zoom={11} zoomAnimation={false} fadeAnimation={false} markerZoomAnimation={false} scrollWheelZoom={false} className="h-52 w-full sm:h-80" style={{zIndex:0}}>
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
            <FocusMap points={points}/>
            {points.map((point,i)=><CircleMarker key={i} center={point} radius={9} pathOptions={{color:'#0d9488',fillColor:'#14b8a6',fillOpacity:.9}}><Popup>{daily[i]?.place.nameLocal||daily[i]?.place.name}</Popup></CircleMarker>)}
            {points.length>1&&<Polyline positions={points} pathOptions={{color:'#0d9488',weight:3,dashArray:'6 8'}}/>}
          </MapContainer>:<div className="flex h-52 items-center justify-center gap-2 bg-muted text-sm text-muted-foreground"><MapPinned size={18}/>{th?'เพิ่มสถานที่เพื่อดูแผนที่':'Add places to view map'}</div>}
        </div>}
        {mapExpanded&&!usesGooglePlaces&&<p className="text-[13px] leading-5 text-muted-foreground">{th?'เส้นประบนแผนที่แสดงการเชื่อมจุดตามลำดับ ไม่ใช่เส้นทางถนนที่ยืนยันแล้ว':'Dashed lines connect stops, not verified road routes.'}{verifiedRoad?'':''}</p>}
        {directions&&<a href={directions} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground"><Navigation size={18}/>{th?'เปิดเส้นทางใน Google Maps':'Open in Google Maps'}</a>}
      </div>
    </div>
  </section>;
}
