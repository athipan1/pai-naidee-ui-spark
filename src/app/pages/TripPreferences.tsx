import { useState } from 'react';
import { blankProfile, interests, validDailyBudget, type Interest, type PreferenceProfile, type ProfileList, type ProfilePlace } from '@/shared/utils/tripPersonalization';

type Props = {
  th: boolean;
  profile: PreferenceProfile | null;
  onChange: (profile: PreferenceProfile | null) => boolean;
  onTogglePlace: (list: ProfileList, place: ProfilePlace) => void;
  onUseBudget: (budget: number) => void;
  onUseTransport: (transport: 'car'|'public') => void;
  budgetSet: boolean;
  routeSelected: boolean;
  pending: boolean;
};
const control='rounded-lg border px-2.5 py-2 text-xs disabled:opacity-40';
export function PreferencePlaceActions({th,profile,places,onToggle}:{
  th:boolean; profile:PreferenceProfile; places:ProfilePlace[];
  onToggle:(list:ProfileList,place:ProfilePlace)=>void;
}) {
  if (!places.length) return null;
  return <details className="rounded-lg border px-2.5 py-2 text-xs">
    <summary className="cursor-pointer font-medium">{th?'บันทึกสถานที่โปรดหรือเคยไป':'Save favorites or visited places'}</summary>
    <ul className="mt-2 space-y-2">{places.map(place=><li key={place.id} className="flex flex-wrap items-center gap-1.5">
      <span className="min-w-0 flex-1 break-words">{place.name}</span>
      {(['favorites','visited'] as const).map(list=>{
        const selected=profile[list].some(p=>p.id===place.id);
        const label=list==='favorites'?(th?'สถานที่โปรด':'Favorite'):(th?'เคยไปแล้ว':'Visited');
        return <button key={list} type="button" aria-pressed={selected} aria-label={label+': '+place.name}
          className={control+(selected?' border-teal-600 bg-teal-500/15':'')}
          onClick={()=>onToggle(list,place)}>{label}</button>;
      })}
    </li>)}</ul>
  </details>;
}

export default function TripPreferences({th,profile,onChange,onTogglePlace,onUseBudget,onUseTransport,budgetSet,routeSelected,pending}:Props) {
  const [confirmClear,setConfirmClear]=useState(false);
  const [budgetDraft,setBudget]=useState<string|null>(null);
  const budget=budgetDraft??String(profile?.dailyBudget??'');
  const [note,setNote]=useState('');
  return <details className="min-w-0 rounded-2xl border bg-card px-3 py-2.5 text-sm">
    <summary className="cursor-pointer font-semibold">
      {th?'ความชอบของฉัน':'My travel preferences'}
      <span className="ml-2 text-xs font-normal text-muted-foreground">{profile?(th?'เปิดอยู่':'On'):(th?'ปิดอยู่':'Off')}</span>
    </summary>
    <div className="mt-3 space-y-3">
      <p className="text-xs leading-relaxed text-muted-foreground">{th
        ?'เก็บเฉพาะสิ่งที่คุณเลือกไว้ในเบราว์เซอร์นี้ ไม่ซิงก์ข้ามเครื่อง ไม่เก็บแชตหรือพิกัด เมื่อขอจัดทริป ไปไหนดีใช้หมวดหมู่และรหัสสถานที่จากคลังเพื่อเรียงคำแนะนำ โดยไม่ส่งโปรไฟล์ให้ผู้ให้บริการ AI'
        :'Only what you choose is stored in this browser. No cross-device sync, chat or location tracking. When you plan a trip, PaiNaiDee uses categories and catalogue IDs to rank ideas without sending your profile to its AI provider.'}</p>
      {!profile ? <button type="button" className={control+' border-teal-600'} onClick={()=>{if(onChange(blankProfile())){setBudget(null);setNote('');}}}>
        {th?'ยินยอมและเปิดใช้':'Agree and enable'}
      </button> : <>
        <fieldset className="space-y-1">
          <legend className="mb-1 font-medium">{th?'หมวดที่สนใจ':'Interests'}</legend>
          <div className="flex flex-wrap gap-1.5">{(Object.keys(interests) as Interest[]).map(key=>{
            const checked=profile.interests.includes(key);
            return <button key={key} type="button" aria-pressed={checked} className={control+(checked?' border-teal-600 bg-teal-500/15':'')}
              onClick={()=>onChange({...profile,interests:checked?profile.interests.filter(v=>v!==key):[...profile.interests,key]})}>
              {interests[key][th?'th':'en']}</button>;
          })}</div>
        </fieldset>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event=>{
          event.preventDefault();
          const value=budget.trim()===''?null:Number(budget);
          if(value!==null&&!validDailyBudget(value)){setNote(th?'ใส่งบ 500 ถึง 50,000 บาทต่อคนต่อวัน':'Enter ฿500 to ฿50,000 per person per day');return;}
          if(onChange({...profile,dailyBudget:value})){setBudget(null);setNote(th?'บันทึกงบแล้ว':'Budget preference saved');}
        }}>
          <label className="min-w-0 text-xs">{th?'งบที่ชอบ (บาท/คน/วัน)':'Preferred budget (THB/person/day)'}
            <input type="number" min={500} max={50000} step={1} value={budget} onChange={e=>setBudget(e.target.value)}
              className="mt-1 block w-36 max-w-full rounded-lg border bg-background px-2 py-2" />
          </label>
          <button type="submit" className={control}>{th?'บันทึกงบ':'Save budget'}</button>
          {profile.dailyBudget!==null&&<button type="button" className={control} disabled={budgetSet||pending}
            onClick={()=>{if(profile.dailyBudget!==null){onUseBudget(profile.dailyBudget);setNote(th?'ใช้งบที่บันทึกกับทริปนี้แล้ว':'Saved budget applied to this trip');}}}>
            {th?'ใช้งบกับทริปนี้':'Use budget for this trip'}</button>}
        </form>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 text-xs">{th?'เดินทางที่ชอบ':'Preferred transport'}
            <select value={profile.transport} onChange={e=>{
              const v=e.target.value;
              if(v===''||v==='public'||v==='car')onChange({...profile,transport:v});
            }} className="mt-1 block max-w-full rounded-lg border bg-background px-2 py-2">
              <option value="">{th?'ไม่ระบุ':'Not set'}</option>
              <option value="car">{th?'รถยนต์':'Car'}</option>
              <option value="public">{th?'รถสาธารณะ':'Public transport'}</option>
            </select>
          </label>
          {profile.transport!==''&&<button type="button" disabled={routeSelected||pending} className={control}
            onClick={()=>{if(profile.transport){onUseTransport(profile.transport);setNote(th?'ใช้รูปแบบเดินทางกับทริปนี้แล้ว':'Saved transport applied to this trip');}}}>
            {th?'ใช้กับทริปนี้':'Use for this trip'}</button>}
        </div>
        <p className="text-xs text-muted-foreground">{th
          ?'เพิ่มสถานที่ได้จากผลจัดทริปหรือหน้าวางแผนที่เปิดจากสถานที่จริง จุดที่เคยไปจะถูกลดลำดับ แต่ยังขอให้ใส่ในทริปได้'
          :'Save places from a generated itinerary or the planner opened from a place. Previously visited places rank lower unless specifically requested.'}</p>
        <div className="grid gap-2 sm:grid-cols-2">{(['favorites','visited'] as const).map(list=>
          <div key={list} className="min-w-0 space-y-1 rounded-lg border p-2">
            <p className="font-medium">{list==='favorites'?(th?'สถานที่โปรด':'Favorites'):(th?'เคยไปแล้ว':'Visited')} · {profile[list].length}/20</p>
            {profile[list].map(place=><div key={place.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 break-words text-xs">{place.name}</span>
              <button type="button" className={control+' shrink-0'} aria-label={(th?'เอาออก: ':'Remove: ')+place.name}
                onClick={()=>onTogglePlace(list,place)}>{th?'เอาออก':'Remove'}</button>
            </div>)}
          </div>)}</div>
        {!confirmClear?<button type="button" className={control} onClick={()=>setConfirmClear(true)}>
          {th?'ปิดและล้างความชอบ':'Turn off and clear preferences'}</button>
          :<div className="space-y-2 rounded-lg border p-2">
            <p className="text-xs">{th?'ล้างความชอบทั้งหมดในเบราว์เซอร์นี้ โดยไม่ลบทริปที่บันทึกไว้?':'Clear all preferences in this browser without deleting saved trips?'}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={control} onClick={()=>{if(onChange(null)){setConfirmClear(false);setBudget(null);setNote(th?'ปิดและล้างแล้ว':'Preferences cleared and turned off');}}}>
                {th?'ยืนยันล้างและปิด':'Confirm clear and turn off'}</button>
              <button type="button" className={control} onClick={()=>setConfirmClear(false)}>{th?'ยกเลิก':'Cancel'}</button>
            </div>
          </div>}
      </>}
      <p role="status" className="text-xs text-muted-foreground">{note}</p>
    </div>
  </details>;
}
