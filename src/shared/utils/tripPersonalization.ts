import taxonomy from '../../../api/trip-interest-taxonomy.json';

export const PROFILE_KEY = 'painaidee.trip-preferences.v1';
export const interests = taxonomy;
export type Interest = keyof typeof interests;
export type TravelPreference = '' | 'car' | 'public';
export type ProfilePlace = { id: string; name: string };
export type PreferenceProfile = {
  interests: Interest[];
  dailyBudget: number | null;
  transport: TravelPreference;
  favorites: ProfilePlace[];
  visited: ProfilePlace[];
};
export type ProfileList = 'favorites' | 'visited';
export const blankProfile = (): PreferenceProfile => ({
  interests: [], dailyBudget: null, transport: '', favorites: [], visited: [],
});
export const validDailyBudget = (value: number) => Number.isInteger(value) && value >= 500 && value <= 50000;
export function profilePlace(raw: unknown): ProfilePlace | null {
  if (!raw || typeof raw !== 'object') return null;
  const {id,name} = raw as Partial<ProfilePlace>;
  if (typeof id !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(id) || typeof name !== 'string') return null;
  const label = name.replace(/[\p{Cc}\p{Cf}]/gu,'').trim().slice(0,100);
  return label ? {id,name:label} : null;
}
const readPlaces = (values: unknown) => !Array.isArray(values) ? [] : [...new Map(
  values.slice(0,20).flatMap(value => { const place=profilePlace(value); return place ? [[place.id,place] as const] : []; }),
).values()];
export function readProfile(storage?: Storage): PreferenceProfile | null {
  try {
    const value=(storage ?? window.localStorage).getItem(PROFILE_KEY);
    if (!value || value.length>15000) return null;
    const {version,consent,profile}=JSON.parse(value) ?? {};
    if (version!==1 || consent!==true || !profile || typeof profile!=='object' || Array.isArray(profile)) return null;
    return {
      interests: Array.isArray(profile.interests) ? [...new Set(profile.interests.slice(0,5).filter(
        (v:unknown):v is Interest => typeof v==='string' && Object.hasOwn(interests,v),
      ))] as Interest[] : [],
      dailyBudget: validDailyBudget(profile.dailyBudget) ? profile.dailyBudget : null,
      transport: profile.transport==='car'||profile.transport==='public' ? profile.transport : '',
      favorites: readPlaces(profile.favorites), visited: readPlaces(profile.visited),
    };
  } catch { return null; }
}
export function writeProfile(profile: PreferenceProfile | null, storage?: Storage): boolean {
  try {
    const target=storage ?? window.localStorage;
    if (profile===null) target.removeItem(PROFILE_KEY);
    else target.setItem(PROFILE_KEY,JSON.stringify({version:1,consent:true,profile}));
    return true;
  } catch { return false; }
}
export function toggleProfilePlace(profile: PreferenceProfile, list: ProfileList, place: ProfilePlace) {
  const current=profile[list];
  if (current.some(p=>p.id===place.id)) return {...profile,[list]:current.filter(p=>p.id!==place.id)};
  if (current.length>=20) return null;
  return {...profile,[list]:[...current,place]};
}
export function rankingHints(profile: PreferenceProfile | null) {
  if (!profile || !(profile.interests.length || profile.favorites.length || profile.visited.length)) return undefined;
  // No place names, coordinates, budget or transport preferences in ranking metadata.
  return {interests:profile.interests,favorites:profile.favorites.map(p=>p.id),visited:profile.visited.map(p=>p.id)};
}
