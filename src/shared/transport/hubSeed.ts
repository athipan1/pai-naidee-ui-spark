import type { HubGraph } from './hubGraph';
import { extendNationwideGraph } from './nationwide';

const label = (th: string, en: string) => ({ th, en });
const thaiRoute = 'https://thairoute.com/en-us/timetable/rayongtour/Rayong-Tour';
const phantip = 'https://www.phantiptravel.com/how-to-get-to-khao-sok-national-park';

const pilotGraph: HubGraph = {
  hubs: {
    rayong2: { name: label('บขส. ระยอง แห่งที่ 2', 'Rayong Bus Terminal 2'), kind: 'terminal' },
    ekkamai: { name: label('เอกมัย', 'Ekkamai Bus Terminal'), kind: 'terminal' },
    saiTai: { name: label('สายใต้ใหม่', 'Bangkok Southern Bus Terminal (Sai Tai Mai)'), kind: 'terminal' },
    bkk: { name: label('สนามบินสุวรรณภูมิ (BKK)', 'Suvarnabhumi Airport (BKK)'), kind: 'airport' },
    dmk: { name: label('สนามบินดอนเมือง (DMK)', 'Don Mueang Airport (DMK)'), kind: 'airport' },
    suratTerminal: { name: label('สถานีขนส่งสุราษฎร์ธานี', 'Surat Thani Bus Terminal'), kind: 'terminal' },
    suratTown: { name: label('สำนักงานพันทิพย์ ตัวเมืองสุราษฎร์ธานี', 'Phantip Office, Surat Thani Town'), kind: 'stop' },
    urt: { name: label('สนามบินสุราษฎร์ธานี (URT)', 'Surat Thani Airport (URT)'), kind: 'airport' },
    khaoSokStop: { name: label('จุดจอดรถตู้เขาสก (พนม)', 'Khao Sok Minivan Office (Phanom)'), kind: 'stop' },
    khaoSokPavilion: { name: label('ศาลาปากทางเข้าเขาสก', 'Khao Sok National Park Bus Stop (Entrance Pavilion)'), kind: 'stop' },
    donsakSeatran: { name: label('ท่าเรือซีทราน ดอนสัก', 'Seatran Donsak Pier'), kind: 'pier' },
  },
  origins: {
    rayong: { name: label('ระยอง', 'Rayong'), hubs: ['rayong2'] },
    bangkok: { name: label('กรุงเทพฯ', 'Bangkok'), aliases: ['กรุงเทพ', 'กรุงเทพมหานคร', 'กทม'], hubs: ['saiTai', 'bkk', 'dmk'] },
    surat: { name: label('สุราษฎร์ธานี', 'Surat Thani'), aliases: ['สุราษฎร์', 'สุราษฎร์ฯ', 'ตัวเมืองสุราษฎร์ธานี'], hubs: ['suratTown'] },
  },
  destinations: {
    'khao-sok': { name: label('เขาสก', 'Khao Sok'), aliases: ['อุทยานแห่งชาติเขาสก', 'Khao Sok National Park', 'Khaosok'], hub: 'khaoSokStop', alternativeHubs: ['khaoSokPavilion'], province: 'สุราษฎร์ธานี' },
    'donsak-seatran': { name: label('ท่าเรือซีทราน ดอนสัก', 'Seatran Donsak Pier'), aliases: ['ท่าเรือดอนสัก', 'Donsak Pier', 'Don Sak Pier'], hub: 'donsakSeatran', province: 'สุราษฎร์ธานี' },
  },
  legs: [
    { from: 'rayong2', to: 'saiTai', mode: 'van', phase: 'access', source: { name: 'ThaiRoute', url: thaiRoute } },
    { from: 'rayong2', to: 'ekkamai', mode: 'van', phase: 'access', source: { name: 'ThaiRoute', url: thaiRoute } },
    { from: 'ekkamai', to: 'saiTai', mode: 'transfer', phase: 'transfer' },
    { from: 'rayong2', to: 'bkk', mode: 'van', phase: 'access', source: { name: 'BH Rayong', url: 'https://booking.bh-rayong.com/bus/rayong-bus-terminal-2/suvarnabhumi-airport-bus-stop-bh-rayong-gate-5/35953' }, fare: { thb: 400, reviewAt: '2027-01-06T00:00:00+07:00' } },
    { from: 'saiTai', to: 'suratTerminal', mode: 'bus', phase: 'trunk', source: { name: 'ThaiRoute', url: 'https://booking.thairoute.com/bus/bangkok/surat-thani/6119' }, fare: { thb: 621, reviewAt: '2027-01-06T00:00:00+07:00' } },
    {
      from: 'saiTai', to: 'khaoSokPavilion', mode: 'bus', phase: 'trunk',
      through: { via: 'suratTerminal', operator: 'Krung Siam Tour' },
      source: { name: 'BusX', url: 'https://booking.busx.com/bus/bangkok-bus-terminal-southern-sai-tai-mai/khao-sok-national-park-bus-stop-pavilion-at-the-entrance/718429' },
    },
    { from: 'bkk', to: 'urt', mode: 'flight', phase: 'trunk', source: { name: 'Vietjet', url: 'https://www.vietjetair.com/th/flight-tickets/flights-from-bangkok-to-surat-thani' } },
    { from: 'dmk', to: 'urt', mode: 'flight', phase: 'trunk', source: { name: 'AirAsia MOVE', url: 'https://www.airasia.com/flights/th/th/from-bangkok-don-mueang-dmk-to-surat-thani-urt/' } },
    { from: 'suratTerminal', to: 'suratTown', mode: 'transfer', phase: 'transfer' },
    { from: 'suratTown', to: 'khaoSokStop', mode: 'van', phase: 'last-mile', source: { name: 'Phantip Travel', url: phantip } },
    { from: 'urt', to: 'khaoSokStop', mode: 'van', phase: 'last-mile', source: { name: 'Phantip Travel', url: phantip } },
    { from: 'suratTown', to: 'donsakSeatran', mode: 'bus', phase: 'last-mile', source: { name: '12Go', url: 'https://12go.asia/en/bus/phantip-travel-surat-thani/seatran-donsak-pier' } },
    { from: 'urt', to: 'donsakSeatran', mode: 'van', phase: 'last-mile', source: { name: '12Go', url: 'https://12go.asia/en/van/surat-thani-airport/donsak' } },
  ],
};

export const transportGraph=extendNationwideGraph(pilotGraph);
