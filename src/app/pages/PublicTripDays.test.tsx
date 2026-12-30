import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { links } from '../../../api/public-network.mjs';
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
    expect(html).toContain('count only when entered');
    expect(html).toContain('No onward destination');
  });
});

describe('regional transfer cards',()=>{
  for(const edge of links.filter(l=>l.flexibleDay)){
    it('renders '+edge.en+' with its source and no live fare',()=>{
      const pair=[{day:1,stops:[{id:edge.from},{id:edge.to}]}];
      for(const th of [true,false]){
        const html=renderToStaticMarkup(<PublicTripDays days={pair} th={th} maxRoadMinutes={90}/>);
        expect(html).toContain(th?edge.th:edge.en);
        expect(html).toContain(edge.url);
        expect(html).toContain(th?'ยังไม่ได้ยืนยันรอบ':'Suggestions only');
        expect(html).not.toContain('฿');
      }
    });
  }
});

it('distinguishes an interchange from consecutive stops on the same line',()=>{
  const change=renderToStaticMarkup(<PublicTripDays days={days} th maxRoadMinutes={90}/>);
  expect(change).toContain('เปลี่ยนพาหนะ');
  expect(change).not.toContain('ใช้สายเดิม');
  const buses=links.filter(l=>l.line==='phuket-south');
  const stops=[{id:buses[0].from},...buses.slice(0,2).map(l=>({id:l.to}))];
  const same=renderToStaticMarkup(<PublicTripDays days={[{day:1,stops}]} th={false} maxRoadMinutes={90}/>);
  expect(same).toContain('Same line');
  expect(same).not.toContain('Change service');
});

it('does not replace an unknown or unrecognized API transfer with a guessed line',()=>{
  for(const transfer of [{status:'unknown'},{status:'suggested',line:'other'}]){
    const selected=[days[0],{...days[1],transfers:[{from:van.from,to:van.to,...transfer}]}];
    const html=renderToStaticMarkup(<PublicTripDays days={selected} th={false} maxRoadMinutes={90}/>);
    expect(html).not.toContain(van.url);
    expect(html).toContain('unconfirmed');
  }
});
