import { beforeEach, describe, expect, it } from 'vitest';
import { blankProfile, PROFILE_KEY, profilePlace, rankingHints, readProfile, toggleProfilePlace, writeProfile } from './tripPersonalization';

describe('opt-in trip preferences',()=>{
  beforeEach(()=>localStorage.clear());
  it('does not create a profile on read and ignores data without explicit opt-in',()=>{
    expect(readProfile()).toBeNull();
    expect(localStorage.getItem(PROFILE_KEY)).toBeNull();
    localStorage.setItem(PROFILE_KEY, JSON.stringify({version:1,profile:blankProfile()}));
    expect(readProfile()).toBeNull();
  });
  it('persists only selected fields and sends only ranking hints',()=>{
    const profile={...blankProfile(),interests:['nature'] as const,dailyBudget:1500,transport:'public' as const};
    const favorite={id:'place-a',name:'อุทยานตัวอย่าง'};
    const selected=toggleProfilePlace({...profile,interests:[...profile.interests]},'favorites',favorite)!;
    expect(writeProfile(selected)).toBe(true);
    expect(readProfile()).toEqual(selected);
    expect(rankingHints(readProfile())).toEqual({interests:['nature'],favorites:['place-a'],visited:[]});
    localStorage.setItem('saved-trip-sentinel','saved');
    expect(writeProfile(null)).toBe(true);
    expect(readProfile()).toBeNull();
    expect(rankingHints(readProfile())).toBeUndefined();
    expect(localStorage.getItem('saved-trip-sentinel')).toBe('saved');
  });
  it('refuses Google identifiers, corrupt storage and oversized lists',()=>{
    expect(profilePlace({id:'google:external',name:'Other'})).toBeNull();
    localStorage.setItem(PROFILE_KEY,'corrupt');
    expect(readProfile()).toBeNull();
    const profile={...blankProfile(),visited:Array.from({length:20},(_,i)=>({id:'v'+i,name:'Place '+i}))};
    expect(toggleProfilePlace(profile,'visited',{id:'extra',name:'Extra'})).toBeNull();
    expect(toggleProfilePlace(profile,'visited',profile.visited[0])?.visited).toHaveLength(19);
  });
});
