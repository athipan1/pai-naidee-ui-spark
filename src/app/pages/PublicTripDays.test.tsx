import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import links from '../../../api/public-trip-links.json';
import { PublicTripDays } from './PublicTripDays';

const [van, boat] = links;
const days = [
  {day:1, stops:[{id:van.from}]},
  {day:2, stops:[{id:van.to},{id:boat.to}]},
  {day:3, stops:[]},
];

describe('public transfer advice', () => {
  it('keeps named stops but suppresses the van when the road limit is too short', () => {
    const html = renderToStaticMarkup(<PublicTripDays days={days} th maxRoadMinutes={45}/>);
    expect(html).not.toContain(van.url);
    expect(html).toContain('ยังไม่ยืนยันการเดินทางมายังจุดนี้');
    expect(html).toContain(boat.url);
  });
  it('explains pending costs and missing days in English', () => {
    const html = renderToStaticMarkup(<PublicTripDays days={days} th={false} maxRoadMinutes={90}/>);
    expect(html).toContain(van.url);
    expect(html).toContain(boat.en);
    expect(html).toContain('not been deducted');
    expect(html).toContain('No onward destination');
  });
});
