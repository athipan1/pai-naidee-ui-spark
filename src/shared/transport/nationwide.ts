import provinces from '../../../api/province-names.en.json';
import rail from './railNetworks.json';
import type { Destination, Hub, HubGraph, Leg, Origin } from './hubGraph';

const bks = { name: 'บขส. 999', url: 'https://tstweb.transport.co.th/Home' };
const dTicket = { name: 'รฟท. D-Ticket', url: 'https://dticket.railway.co.th/' };
const seatran = { name: 'Seatran Ferry', url: 'https://www.seatranferry.com/booking/trip_list' };
const thaiAir = { name: 'Thai Airways', url: 'https://www.thaiairways.com/flights/en-th/' };
const coachProof = {
  khaoKho: 'https://transport.co.th/home/%E0%B8%82%E0%B9%88%E0%B8%B2%E0%B8%A7%E0%B8%AA%E0%B8%B2%E0%B8%A3-%E0%B8%9A%E0%B8%82%E0%B8%AA/2026/10/30/bks-%E0%B8%A3%E0%B9%88%E0%B8%A7%E0%B8%A1%E0%B9%80%E0%B8%9D%E0%B9%89%E0%B8%B2%E0%B8%AF-%E0%B8%A3%E0%B8%B1%E0%B8%9A%E0%B9%80%E0%B8%AA%E0%B8%94%E0%B9%87%E0%B8%88-2/',
  south: 'https://transport.co.th/home/%E0%B8%82%E0%B9%88%E0%B8%B2%E0%B8%A7%E0%B8%AA%E0%B8%B2%E0%B8%A3-%E0%B8%9A%E0%B8%82%E0%B8%AA/2026/01/16/%E0%B8%9A%E0%B8%82%E0%B8%AA-%E0%B8%88%E0%B8%B1%E0%B8%94%E0%B8%A3%E0%B8%96%E0%B9%82%E0%B8%94%E0%B8%A2%E0%B8%AA%E0%B8%B2%E0%B8%A3%E0%B9%83%E0%B8%AB%E0%B8%A1%E0%B9%88-36-%E0%B8%97/',
};
const label = (th: string, en: string) => ({ th, en });
const nationalHubDefs: Record<string, Hub> = {
  moChit: { name: label('หมอชิต 2', 'Bangkok Northern Bus Terminal (Mo Chit 2)'), kind: 'terminal' },
  phuketBus: { name: label('สถานีขนส่งภูเก็ต', 'Phuket Bus Terminal (check terminal with operator)'), kind: 'terminal' },
  hatYaiBus: { name: label('จุดจอด บขส. หาดใหญ่', 'BKS Hat Yai Stop (confirm exact stop)'), kind: 'stop' },
  khaoKho: { name: label('จุดจอดเขาค้อ (เช็กจุดจอดกับ บขส.)', 'Khao Kho bus stop (confirm with BKS)'), kind: 'stop' },
  nathon: { name: label('ท่าเรือซีทราน หน้าทอน', 'Seatran Nathon Pier'), kind: 'pier' },
  cnx: { name: label('สนามบินเชียงใหม่ (CNX)', 'Chiang Mai Airport (CNX)'), kind: 'airport' },
  hkt: { name: label('สนามบินภูเก็ต (HKT)', 'Phuket Airport (HKT)'), kind: 'airport' },
};
const provinceHubs: Record<string, string[]> = {
  'กรุงเทพฯ': ['moChit'], 'ภูเก็ต': ['phuketBus', 'hkt'], 'เชียงใหม่': ['cnx'],
  'เพชรบูรณ์': ['khaoKho'], 'สงขลา': ['hatYaiBus'],
};
export const nationwideProvinces = Object.entries(provinces).map(([th, en]) => ({
  id: 'province:' + th, name: label(th, en),
})).sort((a, b) => a.name.th.localeCompare(b.name.th, 'th'));

function railLegs(): Leg[] {
  const legs = new Map<string, Leg>();
  for (const service of rail.services) {
    const [line, direction, number, stops] = service as [number, number, string, string[]];
    for (let from = 0; from < stops.length - 1; from++) {
      for (let to = from + 1; to < stops.length; to++) {
        const key = stops[from] + ':' + stops[to];
        const leg = legs.get(key);
        const evidence = `https://ttsview.railway.co.th/SRT_Schedule2022.php?line=${line}&ln=th&trip=${direction}`;
        if (!leg) {
          legs.set(key, { from: 'rail:' + stops[from], to: 'rail:' + stops[to],
            mode: 'train', phase: 'trunk', source: dTicket, evidence, serviceIds: [number] });
        } else if (leg.evidence === evidence && leg.serviceIds && leg.serviceIds.length < 3 && !leg.serviceIds.includes(number)) {
          leg.serviceIds.push(number);
        }
      }
    }
  }
  return [...legs.values()];
}

export function extendNationwideGraph(pilot: HubGraph): HubGraph {
  const hubs: Record<string, Hub> = { ...pilot.hubs, ...nationalHubDefs };
  const origins: Record<string, Origin> = { ...pilot.origins };
  const destinations: Record<string, Destination> = { ...pilot.destinations };
  const hubsByProvince = new Map(Object.entries(provinceHubs).map(([province, ids]) => [province, [...ids]]));
  for (const [id, station] of Object.entries(rail.stations)) {
    const hub = 'rail:' + id;
    hubs[hub] = { kind: 'station', name: station.name };
    hubsByProvince.set(station.province, [...(hubsByProvince.get(station.province) ?? []), hub]);
  }
  const existingOrigin: Record<string, string> = { 'กรุงเทพฯ': 'bangkok', 'ระยอง': 'rayong', 'สุราษฎร์ธานี': 'surat' };
  for (const province of nationwideProvinces) {
    const ids = hubsByProvince.get(province.name.th) ?? [];
    const originId = existingOrigin[province.name.th] ?? province.id;
    const prior = origins[originId];
    const all = [...new Set([...(prior?.hubs ?? []), ...ids])];
    origins[originId] = { name: province.name, aliases: prior?.aliases, hubs: all };
    destinations[province.id] = {
      name: province.name, province: province.name.th, hub: all[0], alternativeHubs: all.slice(1),
      aliases: prior?.aliases,
    };
  }
  // Separate boarding points within a province are not silently joined.
  destinations['province:สุราษฎร์ธานี'].alternativeHubs = [
    ...(destinations['province:สุราษฎร์ธานี'].alternativeHubs ?? []), 'suratTerminal', 'urt',
  ];
  const special: Record<string, Pick<Destination, 'name' | 'province' | 'hub' | 'aliases'>> = {
    'khao-kho': { name: label('เขาค้อ', 'Khao Kho'), province: 'เพชรบูรณ์', hub: 'khaoKho' },
    'koh-samui': { name: label('เกาะสมุย', 'Koh Samui'), province: 'สุราษฎร์ธานี', hub: 'nathon', aliases: ['สมุย', 'Ko Samui'] },
    'hua-hin': { name: label('หัวหิน', 'Hua Hin'), province: 'ประจวบคีรีขันธ์', hub: 'rail:hua-hin' },
    'hat-yai': { name: label('หาดใหญ่', 'Hat Yai'), province: 'สงขลา', hub: 'rail:hat-yai' },
    'pak-chong': { name: label('ปากช่อง', 'Pak Chong'), province: 'นครราชสีมา', hub: 'rail:pak-chong' },
  };
  Object.assign(destinations, special);
  destinations['hat-yai'].alternativeHubs = ['hatYaiBus'];
  for (const id of ['hat-yai','hua-hin','pak-chong','khao-kho']) {
    const point=destinations[id];
    if(point.hub)origins[id]={name:point.name,hubs:[point.hub,...(point.alternativeHubs??[])]};
  }
  origins.samui = {name:special['koh-samui'].name,aliases:special['koh-samui'].aliases,hubs:['nathon']};
  const legs: Leg[] = pilot.legs.map(leg => leg.to === 'donsakSeatran' ? { ...leg, phase: 'transfer' } : leg);
  legs.push(...railLegs(),
    { from:'rail:surat-rail', to:'suratTown', mode:'transfer', phase:'transfer' },
    { from:'suratTown', to:'rail:surat-rail', mode:'transfer', phase:'transfer' },
    { from:'rail:aphivat', to:'moChit', mode:'transfer', phase:'transfer' },
    { from:'moChit', to:'rail:aphivat', mode:'transfer', phase:'transfer' },
    { from:'moChit', to:'khaoKho', mode:'bus', phase:'trunk', source:bks, evidence:coachProof.khaoKho },
    { from:'khaoKho', to:'moChit', mode:'bus', phase:'trunk', source:bks, evidence:coachProof.khaoKho },
    { from:'saiTai', to:'phuketBus', mode:'bus', phase:'trunk', source:bks, evidence:coachProof.south },
    { from:'saiTai', to:'hatYaiBus', mode:'bus', phase:'trunk', source:bks, evidence:coachProof.south },
    { from:'donsakSeatran', to:'nathon', mode:'ferry', phase:'transfer', source:seatran, evidence:'https://www.seatranferry.com/info/seatran_ferry' },
    { from:'nathon', to:'donsakSeatran', mode:'ferry', phase:'access', source:seatran, evidence:'https://www.seatranferry.com/info/seatran_ferry' },
  );
  for (const airport of ['cnx','hkt']) {
    legs.push({from:'bkk',to:airport,mode:'flight',phase:'trunk',source:thaiAir},
      {from:airport,to:'bkk',mode:'flight',phase:'trunk',source:thaiAir});
  }
  return { hubs, origins, destinations, legs, maxTrunks: 2 };
}
