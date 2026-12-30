import { test, expect } from '@playwright/test';

const chiangMaiPlan = {
  province: 'เชียงใหม่',
  provider: 'ai',
  completeness: { status: 'complete', requestedDays: 3, plannedDays: 3 },
  budget: { estimatedTotal: 6000 },
  days: [
    { day: 1, stops: [
      { id: 'doi-suthep', name: 'Wat Phra That Doi Suthep', nameLocal: 'วัดพระธาตุดอยสุเทพ', coordinates: { lat: 18.804, lng: 98.922 }, province: 'เชียงใหม่' },
      { id: 'doi-pui', name: 'Doi Pui', nameLocal: 'ดอยปุย', coordinates: { lat: 18.82, lng: 98.91 }, province: 'เชียงใหม่' },
    ] },
    { day: 2, stops: [
      { id: 'doi-inthanon', name: 'Doi Inthanon', nameLocal: 'ดอยอินทนนท์', coordinates: { lat: 18.59, lng: 98.49 }, province: 'เชียงใหม่' },
    ] },
    { day: 3, stops: [
      { id: 'mae-kampong', name: 'Mae Kampong', nameLocal: 'แม่กำปอง', coordinates: { lat: 18.865, lng: 99.35 }, province: 'เชียงใหม่' },
    ] },
  ],
};

const park = { id:'curated-khao-sok-national-park', name:'Khao Sok National Park', nameLocal:'อุทยานแห่งชาติเขาสก',
  province:'สุราษฎร์ธานี', coordinates:{lat:8.91,lng:98.53} };
const sokPlan = { province:park.province, days:[{day:1,stops:[park]}], completeness:{status:'partial',plannedDays:1,requestedDays:2} };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (location.origin === 'null') return;
    window.localStorage.setItem('painaidee.language', new URLSearchParams(location.search).get('locale') === 'en' ? 'en' : 'th');
  });
  // Catalogue photo refreshes must use fixture IDs/data, never Production.
  await page.route('**/api/places/*', route => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1)!);
    const stop = chiangMaiPlan.days.flatMap(day => day.stops).find(place => place.id === id);
    return route.fulfill({json:{id,name:stop?.name||'Fixture place',nameLocal:stop?.nameLocal||'สถานที่จำลอง',province:'เชียงใหม่',category:'Nature',rating:0,reviewCount:0,description:'Fixture',tags:[],images:[],image:'/placeholder-attraction.svg',mediaCredits:[],coordinates:stop?.coordinates||{lat:18.8,lng:98.9}}});
  });
  await page.route('**/api/places/facets', route => route.fulfill({ json: {
    provinces: ['เชียงใหม่', 'สุราษฎร์ธานี', 'กรุงเทพมหานคร', 'ระยอง'], categories: ['Nature', 'Culture'],
  } }));
  await page.route('**/api/ai/trip-plan', route => route.fulfill({ json: chiangMaiPlan }));
  await page.route('**/api/ai/trip-intent', route => route.fulfill({json:{patch:{},source:'fallback'}}));
});

test('legal pages are public and reachable from trip planner on mobile', async ({ page }) => {
  await page.goto('/trip-planner');
  await page.getByRole('link', { name: 'Privacy Policy' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { name: /นโยบายความเป็นส่วนตัว/ })).toBeVisible();
  await page.getByRole('link', { name: 'Terms of Use' }).first().click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole('heading', { name: /ข้อกำหนดการใช้งาน/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ข้อกำหนด Google Maps Platform' })).toHaveAttribute('href', 'https://cloud.google.com/maps-platform/terms');
});

test('nationwide pickup offers supported rail/flight and handles an uncovered province safely',async({page})=>{
 await page.goto('/trip-planner');
 await page.getByText('ค้นเส้นทางทั่วไทย',{exact:true}).click();
 const picker=page.getByRole('region',{name:'ค้นเส้นทางระหว่างจังหวัด'});
 const from=picker.getByLabel('เลือกจังหวัดต้นทาง');
 const to=picker.getByLabel('เลือกจังหวัดปลายทาง');
 await expect(from.locator('option')).toHaveCount(78);
 await expect(to.locator('option')).toHaveCount(78);
 await from.selectOption('province:กรุงเทพฯ');
 await to.selectOption('province:เชียงใหม่');
 await expect(picker.getByRole('article',{name:'รถไฟ',exact:true})).toBeVisible();
 await expect(picker.getByRole('article',{name:'เครื่องบิน',exact:true})).toContainText('บินตรงถึงสนามบินปลายทาง');
 await expect(picker.getByLabel('จังหวัดต้นทาง',{exact:true})).toHaveCount(0);
 const train=picker.getByRole('article',{name:'รถไฟ',exact:true});
 await train.getByText('ดูรายละเอียด',{exact:true}).click();
 await expect(train.getByRole('link',{name:/เช็กรอบและราคา/})).toHaveAttribute('href','https://dticket.railway.co.th/');
 await expect(train.getByText(/ตัวอย่างขบวนที่จอดทั้งสองสถานี/)).toBeVisible();
 await to.selectOption('province:บึงกาฬ');
 await expect(picker.getByRole('status')).toContainText('ยังไม่มีข้อมูลจุดต่อรถครบ');
 await expect(picker.getByRole('article')).toHaveCount(0);
 await expect(picker.getByRole('link',{name:'ค้นรถทัวร์ บขส.'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('complete Chiang Mai prompt renders three-day itinerary and expandable map without crashing', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  let requestBody: Record<string, unknown> | undefined;
  await page.route('**/api/ai/trip-plan', route => {
    requestBody = route.request().postDataJSON();
    return route.fulfill({ json: chiangMaiPlan });
  });

  await page.goto('/trip-planner');
  const textbox = page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
  await expect(textbox).toBeVisible();
  await textbox.fill('อยากเที่ยวเชียงใหม่ 3 วัน งบ 6,000 บาท');
  await expect(page.getByRole('button', { name: 'ส่งข้อความ' })).toBeEnabled();
  await page.getByRole('button', { name: 'ส่งข้อความ' }).click();

  await expect(page.getByText('แผนเที่ยวรายวัน')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'วันที่ 1' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'วันที่ 2' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'วันที่ 3' })).toBeVisible();
  expect(requestBody).toMatchObject({ province: 'เชียงใหม่', days: 3, budget: 6000 });

  const mapToggle = page.getByRole('button', { name: 'แผนที่เส้นทาง' });
  await expect(mapToggle).toHaveAttribute('aria-expanded', 'false');
  await mapToggle.click();
  await expect(mapToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.leaflet-container')).toBeVisible();
  expect(browserErrors).toEqual([]);

  await page.getByRole('tab', { name: 'วันที่ 2' }).click();
  await expect(page.getByRole('region',{name:'ไทม์ไลน์ทริปและแผนที่'}).getByText('ดอยอินทนนท์').first()).toBeVisible();
  expect(browserErrors).toEqual([]);
  await mapToggle.click();
  await expect(mapToggle).toHaveAttribute('aria-expanded', 'false');

  expect(browserErrors).toEqual([]);
  await expect(page.getByText('Oops! Something went wrong')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('missing budget is requested in chat instead of crashing the page', async ({ page }) => {
  await page.goto('/trip-planner');
  const textbox = page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
  await textbox.fill('อยากเที่ยวเชียงใหม่ 3 วัน');
  await expect(page.getByRole('button', { name: 'ส่งข้อความ' })).toBeEnabled();
  await page.getByRole('button', { name: 'ส่งข้อความ' }).click();

  await expect(page.getByText('ตั้งงบประมาณรวมไว้กี่บาทครับ?')).toBeVisible();
  await expect(page.getByText('Oops! Something went wrong')).toHaveCount(0);
});

test('new chat and greeting survive non-function scrollIntoView returns', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: () => Promise.resolve(),
    });
  });

  await page.goto('/trip-planner');
  await page.getByRole('button', { name: 'เริ่มแชตใหม่' }).click();
  await expect(page.getByRole('heading', { name: 'อยากไปเที่ยวที่ไหน?' })).toBeVisible();

  await page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' }).fill('สวัสดี');
  await page.getByRole('button', { name: 'ส่งข้อความ' }).click();
  await expect(page.getByText('อยากไปเที่ยวจังหวัดไหนครับ?')).toBeVisible();
  await expect(page.getByText('Oops! Something went wrong')).toHaveCount(0);
});

test('real-shaped partial hybrid AI response renders safely with incomplete days', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  await page.route('**/api/ai/trip-plan', route => route.fulfill({ json: {
    status: 'partial',
    provider: 'hybrid_ai_smart',
    province: 'เชียงใหม่',
    completeness: { status: 'partial', requestedDays: 3, plannedDays: 3, verifiedPlaces: 4, reasons: ['INSUFFICIENT_STOPS'] },
    recovery: { status: 'incremental_partial', keptDays: [1], filledDays: [], sources: { '1': 'ai', '2': 'partial', '3': 'partial' } },
    days: [
      { day: 1, stops: [
        { id: 'curated-wat-phra-singh', name: 'วัดพระสิงห์วรมหาวิหาร', province: 'เชียงใหม่', coordinates: { lat: 18.78875, lng: 98.981214 }, openingHours: { status: 'unverified' } },
        { id: 'curated-wat-phra-that-doi-suthep', name: 'วัดพระธาตุดอยสุเทพราชวรวิหาร', province: 'เชียงใหม่', coordinates: { lat: 18.8052, lng: 98.9216 }, openingHours: { status: 'sourced', value: 'Mo-Su 06:00-20:00' } },
      ], legs: [{ from: 'curated-wat-phra-singh', to: 'curated-wat-phra-that-doi-suthep', road: { status: 'verified_route', distanceKm: 16.4, durationMinutes: 23 } }] },
      { day: 2, stops: [{ id: 'curated-bua-tong-waterfall', name: 'น้ำตกบัวตอง (น้ำตกเหนียว)', province: 'เชียงใหม่', coordinates: { lat: 19.0692, lng: 99.07949 }, openingHours: { status: 'unverified' } }], legs: [] },
      { day: 3, stops: [{ id: '3', name: 'ดอยอินทนนท์', province: 'เชียงใหม่', coordinates: { lat: 18.5888, lng: 98.487 }, openingHours: { status: 'unverified' } }], legs: [] },
    ],
    budget: { requested: 6000, estimatedTotal: 6000, verifiedPrices: false },
  } }));

  await page.goto('/trip-planner');
  await page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' }).fill('อยากเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท');
  await page.getByRole('button', { name: 'ส่งข้อความ' }).click();
  await expect(page.getByText('แผนเที่ยวรายวัน')).toBeVisible();
  await expect(page.getByText(/แผนบางส่วน/)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'วันที่ 3' })).toBeVisible();
  expect(browserErrors).toEqual([]);
  await expect(page.getByText('Oops! Something went wrong')).toHaveCount(0);
});

test('Google Places supplemented days show attribution and external Google map without Leaflet mixing', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  await page.route('**/api/ai/trip-plan', route => route.fulfill({ json: {
    status: 'complete', provider: 'hybrid_ai_google', province: 'เชียงใหม่',
    completeness: { status: 'complete', requestedDays: 4, plannedDays: 4, verifiedPlaces: 8, reasons: [] },
    recovery: { status: 'incremental_complete', googlePlacesUsed: 2, sources: { '1': 'ai', '2': 'google', '3': 'smart', '4': 'smart' } },
    days: Array.from({ length: 4 }, (_, index) => ({
      day: index + 1,
      stops: [0, 1].map(i => index === 1 ? {
        id: `google:ChIJtestPlace${i}`, name: `จุดชมวิว Google ${i + 1}`, source: 'google_places',
        googleMapsUri: `https://maps.google.com/?cid=${i + 1}`,
        province: 'เชียงใหม่', coordinates: { lat: 18.8 + i * .01, lng: 98.9 + i * .01 },
      } : {
        id: `local-${index}-${i}`, name: `สถานที่ในฐานข้อมูล ${index + 1}-${i + 1}`,
        province: 'เชียงใหม่', coordinates: { lat: 18.8 + i * .01, lng: 98.9 + i * .01 },
      }),
      legs: [{ from: index === 1 ? 'google:ChIJtestPlace0' : `local-${index}-0`, to: index === 1 ? 'google:ChIJtestPlace1' : `local-${index}-1`, road: { status: 'verified_route', durationMinutes: 15, distanceKm: 4 } }],
    })),
    budget: { requested: 5000, estimatedTotal: 5000, verifiedPrices: false },
  } }));

  await page.goto('/trip-planner');
  await page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' }).fill('อยากเที่ยวเชียงใหม่ 4 วัน งบ 5000 บาท');
  await page.getByRole('button', { name: 'ส่งข้อความ' }).click();
  await expect(page.getByRole('tab', { name: 'วันที่ 4' })).toBeVisible();
  await page.getByRole('tab', { name: 'วันที่ 2' }).click();
  await expect(page.getByRole('link', { name: 'จุดชมวิว Google 1' })).toHaveAttribute('href', /maps\.google\.com/);
  await expect(page.getByText('Google Maps', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'แผนที่เส้นทาง' }).click();
  await expect(page.getByText(/ให้เปิดดูเส้นทางบน Google Maps โดยตรง/)).toBeVisible();
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'เปิดเส้นทางใน Google Maps' })).toBeVisible();
  expect(browserErrors).toEqual([]);
  await expect(page.getByText('Oops! Something went wrong')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('hub graph compares coach and flight from the trip chat without skipping terminal transfers', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/trip-planner');
  const send = page.getByRole('button', { name: 'ส่งข้อความ' });
  const chat = page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
  await chat.fill('ตอนนี้อยู่ ระยอง อยากไปเที่ยวเขาสก สุราษฎร์ธานี');
  await send.click();
  const inbound = page.getByRole('region', { name: 'เดินทางไปเขาสกยังไง?' });
  await inbound.getByRole('button', { name: 'รถสาธารณะ' }).click();
  const ticket = inbound.getByRole('article', { name: 'รถทัวร์ตั๋วเดียวถึงเขาสก' });
  const ticketLink = ticket.getByRole('link', { name: /BusX/ });
  await expect(ticket.getByText('เปลี่ยนรถที่สถานีเดิมในตั๋วเดียว')).toBeVisible();
  await expect(ticket.getByText('จองแยก 2 ช่วง', { exact: true })).toBeVisible();
  await expect(ticket.getByText('เช็กราคาบางช่วง', { exact: true })).toBeVisible();
  await expect(ticket.getByText(/ยังรวมค่าเดินทางไม่ได้/)).toBeHidden();
  await expect(ticket.getByText(/รถช่วงแรกไปจุดขึ้นรถทัวร์ต้องจองแยก/)).toBeHidden();
  await expect(inbound.locator('details[open]')).toHaveCount(0);
  await expect(ticketLink).toHaveCount(0);
  await ticket.getByText('ดูรายละเอียด', { exact: true }).click();
  await expect(inbound.locator('details[open]')).toHaveCount(1);
  await expect(ticket.getByText(/ยังรวมค่าเดินทางไม่ได้/)).toBeVisible();
  await expect(ticket.getByText(/เปลี่ยนรถที่ สถานีขนส่งสุราษฎร์ธานี โดยไม่ต้องย้ายสถานี/)).toBeVisible();
  await expect(ticket.getByText(/รถช่วงแรกไปจุดขึ้นรถทัวร์ต้องจองแยก/)).toBeVisible();
  await expect(ticket.getByText(/สายใต้ใหม่ → ศาลาปากทางเข้าเขาสก/)).toBeVisible();
  await expect(inbound.getByRole('link', { name: /BusX/ })).toHaveCount(1);
  await expect(ticket.getByRole('link', { name: /BusX/ })).toHaveAttribute('href', /\/718429$/);
  await ticket.getByText('ซ่อนรายละเอียด', { exact: true }).click();
  await expect(ticketLink).toHaveCount(0);
  const ground = inbound.getByRole('article', { name: 'รถทัวร์ + รถต่อ' });
  const flight = inbound.getByRole('article', { name: 'เครื่องบิน + รถต่อ' });
  await ground.getByText('ดูรายละเอียด', { exact: true }).click();
  await expect(ground.getByText(/สถานีขนส่งสุราษฎร์ธานี → สำนักงานพันทิพย์/)).toBeVisible();
  await expect(ground.getByText(/ต้องเปลี่ยนจุดขึ้นรถและจัดรถต่อเอง/)).toBeVisible();
  await flight.getByText('ดูรายละเอียด', { exact: true }).click();
  await expect(flight.getByText(/สุวรรณภูมิ \(BKK\) → สนามบินสุราษฎร์ธานี \(URT\)/)).toBeVisible();
  await expect(flight.getByRole('link', { name: /Vietjet/ })).toHaveAttribute('href', /vietjetair\.com/);
  await expect(flight.getByText(/ยังรวมค่าเดินทางไม่ได้/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  await inbound.getByLabel('จังหวัดต้นทาง', { exact: true }).fill('บึงกาฬ');
  await expect(inbound.getByRole('status')).toContainText('ยังไม่มีข้อมูลจุดต่อรถครบ');
  await expect(inbound.getByRole('article')).toHaveCount(0);
  await chat.fill('เปลี่ยนไปท่าเรือดอนสัก');
  await send.click();
  const donsak = page.getByRole('region', { name: 'เดินทางไปท่าเรือซีทราน ดอนสักยังไง?' });
  await donsak.getByRole('button', { name: 'รถสาธารณะ' }).click();
  await donsak.getByRole('article', { name: 'เครื่องบิน + รถต่อ' }).getByText('ดูรายละเอียด', { exact: true }).click();
  await expect(donsak.getByText(/สนามบินสุราษฎร์ธานี \(URT\) → ท่าเรือซีทราน ดอนสัก/)).toBeVisible();
  const airportLeg = donsak.getByRole('article', { name: 'เครื่องบิน + รถต่อ' });
  await expect(airportLeg.getByText(/เลือกจุดลงท่าเรือซีทราน ดอนสักก่อนจอง/)).toBeVisible();
  await expect(airportLeg.getByRole('link', { name: /เช็กท่าเรือและราคา/ })).toHaveAttribute('href', 'https://12go.asia/en/van/surat-thani-airport/donsak');
  await expect(airportLeg.getByLabel('วันเดินทาง')).toHaveCount(0);
  await expect(inbound).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the trip planner uses the attraction province rather than the stated origin', async ({ page }) => {
  let requestedProvince: unknown;
  await page.route('**/api/ai/trip-plan', route => {
    requestedProvince = route.request().postDataJSON().province;
    return route.fulfill({ json: sokPlan });
  });
  await page.goto('/trip-planner');
  await page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' }).fill('อยู่ระยอง อยากไปเที่ยวเขาสก 3 วัน งบ 5000 บาท');
  await page.getByRole('button', { name: 'ส่งข้อความ' }).click();
  await expect(page.getByText(/สุราษฎร์ธานี · 3 วัน/)).toBeVisible();
  expect(requestedProvince).toBe('สุราษฎร์ธานี');
});

test('choosing a route records the fare, subtracts once and uses the balance for the next itinerary', async ({ page }) => {
  const calls: Array<{ budget:number; people:number; province:string; transport:string; days:number }> = [];
  await page.route('**/api/ai/trip-plan', route => {
    calls.push(route.request().postDataJSON());
    return route.fulfill({json: sokPlan});
  });
  await page.goto('/trip-planner');
  const chat=page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'});
  const send=page.getByRole('button',{name:'ส่งข้อความ'});
  await chat.fill('อยู่ระยอง อยากไปเที่ยวเขาสก งบ 5,000 บาท ไป 2 คน');
  await send.click();
  await page.getByRole('button',{name:'รถสาธารณะ',exact:true}).click();
  const ticket=page.getByRole('article',{name:'รถทัวร์ตั๋วเดียวถึงเขาสก'});
  await expect(ticket.getByRole('link',{name:/BusX/})).toHaveCount(0);
  await ticket.getByRole('button',{name:'เลือกเส้นทางนี้',exact:true}).click();
  await expect(page).toHaveURL(/\/trip-planner$/);
  const budget=page.getByRole('region',{name:'งบหลังเลือกเส้นทาง'});
  await expect(budget.getByLabel('งบรวมของทริป (บาท)')).toHaveValue('5000');
  await expect(budget.getByText(/งบคงเหลือ:/)).toHaveCount(0);
  expect(calls).toHaveLength(0);
  await budget.getByLabel('ค่าเดินทางขาไปรวมทุกคน (บาท)').fill('1,250');
  await budget.getByRole('button',{name:'บันทึกแล้วคำนวณงบ'}).click();
  await expect(budget.getByText('หักค่าเดินทางขาไป: 1,250 บาท')).toBeVisible();
  await expect(budget.getByText('งบคงเหลือ: 3,750 บาท')).toBeVisible();
  await expect(budget.getByText('พอถึงสุราษฎร์ฯแล้วจะเที่ยวต่อยังไง?')).toBeVisible();
  await budget.getByRole('button',{name:'จัดแผนต่อด้วยงบที่เหลือ'}).click();
  await expect(page.getByText('อยากเที่ยวกี่วันครับ? (1–5 วัน)').last()).toBeVisible();
  expect(calls).toHaveLength(0);
  await chat.fill('อยากเที่ยวธรรมชาติ 2 วัน');
  await send.click();
  await expect(page.getByText(/งบหลังหักค่าเดินทางขาไป/)).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({budget:3750,people:2,province:'สุราษฎร์ธานี',transport:'public',days:2});
  await page.getByRole('button', { name: 'ปรับเงื่อนไขทริป' }).click();
  await page.getByLabel('งบประมาณ (บาท)', { exact: true }).fill('6500');
  await page.getByText('ตรวจเงื่อนไขก่อนสร้างใหม่').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/ใช้เส้นทางเดิม/)).toBeVisible();
  await expect(dialog.getByText(/งบก่อนหักค่าเข้า.*5,250/)).toBeVisible();
  expect(calls).toHaveLength(1);
  await dialog.getByText('ยืนยันและสร้างแผนใหม่').click();
  await expect(dialog).toHaveCount(0);
  await expect(budget.getByText('งบคงเหลือ: 5,250 บาท')).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(calls[1]).toMatchObject({budget:5250,people:2,province:'สุราษฎร์ธานี',transport:'public',days:2});
  await page.getByRole('button',{name:'เริ่มแชตใหม่'}).click();
  await expect(budget).toHaveCount(0);
});

test('Thai follow-ups edit one field and saved trips reopen with an editable itinerary',async({page})=>{
 const planCalls:Array<{days:number;people:number;budget:number;province:string;message:string}>=[];
 const intentCalls:Array<{message:string;context:Record<string,unknown>}>=[];
 await page.route('**/api/ai/trip-intent',route=>{
  const body=route.request().postDataJSON();
  intentCalls.push(body);
  return route.fulfill({json:{patch:body.message==='เติมอีกหน่อย' ? {budget:8000} : {},source:'llm'}});
 });
 await page.route('**/api/ai/trip-plan',route=>{
  planCalls.push(route.request().postDataJSON());
  return route.fulfill({json:chiangMaiPlan});
 });
 await page.goto('/trip-planner');
 const chat=page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'});
 const send=page.getByRole('button',{name:'ส่งข้อความ'});
 const ask=async(message:string)=>{await chat.fill(message);await send.click();};
 await ask('จากระยองไปเที่ยวเชียงใหม่ สองคน สามวัน งบห้าพัน');
 await expect(page.getByText(/เชียงใหม่ · 3 วัน · ฿5,000/)).toBeVisible();
 await ask('ขอเปลี่ยนงบเป็นเจ็ดพัน');
 await expect(page.getByText(/เชียงใหม่ · 3 วัน · ฿7,000/)).toBeVisible();
 expect(planCalls[1]).toMatchObject({days:3,people:2,budget:7000,province:'เชียงใหม่'});
 expect(intentCalls[1]).toMatchObject({message:'ขอเปลี่ยนงบเป็นเจ็ดพัน',context:{origin:'ระยอง',people:2,days:3,budget:5000}});
 expect(planCalls[1].message).not.toMatch(/ห้าพัน|เจ็ดพัน/);
 await page.getByRole('button',{name:'บันทึกทริป',exact:true}).click();
 await expect(page.getByText('บันทึกบนเบราว์เซอร์นี้แล้ว')).toBeVisible();
 await page.reload();
 await page.getByRole('button',{name:'แผนที่บันทึก',exact:true}).click();
 await page.getByRole('button',{name:'เชียงใหม่',exact:true}).click();
 await expect(page.getByText('แผนเที่ยวรายวัน')).toBeVisible();
 await expect(page.getByRole('region',{name:'เงื่อนไขทริป'})).toContainText('3 วัน · 2 คน · ฿7,000');
 await ask('เติมอีกหน่อย');
 await expect(page.getByText(/เชียงใหม่ · 3 วัน · ฿8,000/)).toBeVisible();
 expect(planCalls[2]).toMatchObject({days:3,people:2,budget:8000,province:'เชียงใหม่'});
});

test('multi-province planning uses ordered day and budget allocations without claiming verified transfers',async({page})=>{
 await page.route('**/api/places/facets',route=>route.fulfill({json:{provinces:['เชียงใหม่','เชียงราย'],categories:[]}}));
 const calls:Array<{province:string;days:number;budget:number}>=[];
 await page.route('**/api/ai/trip-plan',route=>{
  const body=route.request().postDataJSON();
  calls.push(body);
  return route.fulfill({json:{...chiangMaiPlan,province:body.province,days:chiangMaiPlan.days.slice(0,body.days)}});
 });
 await page.goto('/trip-planner');
 await page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'}).fill('เชียงใหม่ แล้วไปเชียงราย สามวัน งบหกพัน');
 await page.getByRole('button',{name:'ส่งข้อความ'}).click();
 await expect(page.getByText(/ยังไม่ยืนยันเวลาและค่าเดินทางระหว่างจังหวัด/)).toBeVisible();
 await expect(page.getByRole('tab',{name:'วันที่ 3'})).toBeVisible();
 expect(calls).toEqual(expect.arrayContaining([
  expect.objectContaining({province:'เชียงใหม่',days:2,budget:4000}),
  expect.objectContaining({province:'เชียงราย',days:1,budget:2000}),
 ]));
});

test('place knowledge renders dated evidence and refuses to invent missing fees',async({page})=>{
 await page.route('**/api/ai/trip-knowledge',route=>{
  expect(route.request().postDataJSON()).toEqual({question:'วัดอรุณเปิดกี่โมง ค่าเข้าเท่าไหร่'});
  if(route.request().url().includes('.up.railway.app/'))return route.abort(); // Preview CORS fallback.
  return route.fulfill({json:{status:'partial',method:'catalog',requested:{hours:true,fees:true},places:[{
   id:'curated-wat-arun',name:'Wat Arun',nameLocal:'วัดอรุณ',province:'กรุงเทพมหานคร',category:'วัด',summary:'',
   facts:{openingHours:{text:'08.00–17.00 น.',sourceUrl:'https://park.example.test/hours',checkedAt:'2026-12-01'},admissionFee:null}
  }]}});
 });
 await page.goto('/trip-planner');
 await page.getByText('ถามข้อมูลสถานที่',{exact:true}).click();
 const panel=page.getByRole('region',{name:'ค้นจากคลังไปไหนดี'});
 await panel.getByRole('textbox',{name:'คำถามเกี่ยวกับสถานที่'}).fill('วัดอรุณเปิดกี่โมง ค่าเข้าเท่าไหร่');
 await panel.getByRole('button',{name:'ค้นจากคลัง'}).click();
 await expect(panel.getByRole('link',{name:'วัดอรุณ'})).toHaveAttribute('href','/attraction/curated-wat-arun');
 await expect(panel.getByRole('link',{name:'ดูแหล่งข้อมูล'})).toHaveAttribute('href','https://park.example.test/hours');
 await expect(panel.getByText('08.00–17.00 น.')).toBeVisible();
 await expect(panel.getByText('ยังไม่มีข้อมูลล่าสุดที่ยืนยันได้')).toBeVisible();
 await expect(page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('time schedule reorders visits and updates weekday closures without guessing travel', async ({page}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00+07:00'));
  const opening = (value: string) => ({status:'sourced',value,checkedAt:'2026-12-05T08:00:00+07:00'});
  const [morning, afternoon] = chiangMaiPlan.days[0].stops;
  const third = chiangMaiPlan.days[2].stops[0];
  await page.route('**/api/ai/trip-plan', route => {
    expect(route.request().postDataJSON()).toMatchObject({includeSchedule:true});
    return route.fulfill({json:{
      ...chiangMaiPlan,
      completeness:{status:'partial',requestedDays:1,plannedDays:1},
      days:[{day:1,stops:[
        {...afternoon,openingHours:opening('13:00-17:00'),category:'viewpoint'},
        {...morning,openingHours:opening('Mo-Fr 09:00-11:00; Sa-Su off')},third,
      ],legs:[{from:afternoon.id,to:morning.id,road:{status:'verified_route',durationMinutes:35}}],
      scheduleLegs:[{from:morning.id,to:afternoon.id,road:{status:'verified_route',durationMinutes:20}}]}],
    }});
  });
  await page.goto('/trip-planner');
  await page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'}).fill('อยากเที่ยวเชียงใหม่ 1 วัน งบ 4000 บาท');
  await page.getByRole('button',{name:'ส่งข้อความ'}).click();
  const schedule = page.getByRole('region',{name:'ตารางเวลาเที่ยว'});
  await schedule.getByLabel('วันเริ่มเที่ยว (ไม่บังคับ)').fill('2026-12-07');
  const rows = schedule.locator('ol li');
  await expect(rows.first()).toContainText('09:00–10:00');
  await expect(rows.first()).toContainText('วัดพระธาตุดอยสุเทพ');
  await expect(rows.filter({hasText:'พักกลางวัน'})).toContainText('12:30–13:15');
  await expect(rows.filter({hasText:'เผื่อ 10 นาที'})).toContainText('20 นาที');
  await expect(schedule.getByText(/แม่กำปอง.*ยังไม่ทราบเวลาเดินทาง/)).toBeVisible();
  await schedule.screenshot({path:testInfo.outputPath('phase5-schedule.png')});
  await schedule.getByLabel('วันเริ่มเที่ยว (ไม่บังคับ)').fill('2026-12-12');
  await expect(schedule.getByText(/วัดพระธาตุดอยสุเทพ.*ปิดตามข้อมูลของวันที่เลือก/)).toBeVisible();
  await expect(schedule.locator('ol').getByText('วัดพระธาตุดอยสุเทพ')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('expense ledger deducts selected route, shows sourced charges, and replans for free admission when over budget',async({page})=>{
 const calls:Array<{budget:number;budgetPreference?:string}>=[];
 const paid={id:park.id,name:'Khao Sok Entrance',nameLocal:'ทางเข้าเขาสก',province:'สุราษฎร์ธานี',coordinates:{lat:8.91,lng:98.53}};
 const free={...park};
 await page.route('**/api/ai/trip-plan',route=>{
  const request=route.request().postDataJSON();
  calls.push(request);
  const isFree=request.budgetPreference==='free_admission';
  const place=isFree?free:paid;
  return route.fulfill({json:{
   province:'สุราษฎร์ธานี',provider:'ai',completeness:{status:'partial',requestedDays:1,plannedDays:1},
   days:[{day:1,stops:[place]}],
   budget:{method:'itemized',estimatedTotal:null,admissions:[
    {id:place.id,name:place.nameLocal,amount:isFree?0:200,sourceUrl:'https://park.example.test/admission',checkedAt:'2026-12-06'},
   ],freeAlternatives:[{id:'local-free',name:'จุดเดินเล่นเข้าฟรี',sourceUrl:'https://park.example.test/free',checkedAt:'2026-12-06'}]},
  }});
 });
 await page.goto('/trip-planner');
 const text=page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'});
 const send=page.getByRole('button',{name:'ส่งข้อความ'});
 await text.fill('อยู่ระยอง อยากไปเที่ยวเขาสก งบ 2,000 บาท');
 await send.click();
 await page.getByRole('button',{name:'รถสาธารณะ',exact:true}).click();
 await page.getByRole('article',{name:'รถทัวร์ตั๋วเดียวถึงเขาสก'}).getByRole('button',{name:'เลือกเส้นทางนี้',exact:true}).click();
 const ride=page.getByRole('region',{name:'งบหลังเลือกเส้นทาง'});
 await ride.getByLabel('ค่าเดินทางขาไปรวมทุกคน (บาท)').fill('1200');
 await ride.getByRole('button',{name:'บันทึกแล้วคำนวณงบ'}).click();
 await expect(ride.getByText('งบคงเหลือ: 800 บาท')).toBeVisible();
 const itemized=page.getByRole('region',{name:'งบทริปตามรายการ'});
 await itemized.getByText('กรอกค่าใช้จ่ายที่เช็กมาเอง',{exact:true}).click();
 await itemized.getByLabel('ค่าที่พักทุกคืน').fill('700');
 await text.fill('เปลี่ยนเป็น 1 วัน');
 await send.click();
 // Answering the initial missing day count does not erase a quote the user entered.
 await expect(page.getByText('แผนเที่ยวรายวัน').last()).toBeVisible();
 await expect(itemized.getByLabel('ค่าที่พักทุกคืน')).toHaveValue('700');
 await expect(itemized.getByText('ยอดที่ทราบแล้ว: 2,100 บาท')).toBeVisible();
 await expect(itemized.getByText('ต้องลดอย่างน้อย: 100 บาท')).toBeVisible();
 await itemized.getByText('ดูค่าเข้าแต่ละสถานที่',{exact:true}).click();
 await expect(itemized.getByRole('link',{name:/แหล่งอ้างอิง/}).first()).toHaveAttribute('href','https://park.example.test/admission');
 await itemized.getByRole('button',{name:'จัดแผนใหม่โดยเน้นที่เข้าฟรี'}).click();
 await expect(itemized.getByText('ยอดที่ทราบแล้ว: 1,900 บาท')).toBeVisible();
 await expect(itemized.getByText('ยังสรุปงบทั้งทริปไม่ได้')).toBeVisible();
 expect(calls).toHaveLength(2);
 expect(calls[1]).toMatchObject({budget:100,budgetPreference:'free_admission'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('nationwide rail choice carries through the budget and timed itinerary', async ({page})=>{
 const calls:Array<Record<string,unknown>>=[];
 await page.route('**/api/ai/trip-plan',route=>{
  calls.push(route.request().postDataJSON());
  return route.fulfill({json:chiangMaiPlan});
 });
 await page.goto('/trip-planner');
 const chat=page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'});
 await chat.fill('อยากเที่ยวเชียงใหม่ 3 วัน งบ 5000 บาท ไป 2 คน');
 await page.getByRole('button',{name:'ส่งข้อความ'}).click();
 await expect(page.getByRole('region',{name:'ตารางเวลาเที่ยว'})).toBeVisible();
 await page.getByText('ค้นเส้นทางทั่วไทย',{exact:true}).click();
 const picker=page.getByRole('region',{name:'ค้นเส้นทางระหว่างจังหวัด'});
 await picker.getByLabel('เลือกจังหวัดต้นทาง').selectOption('province:กรุงเทพฯ');
 await picker.getByLabel('เลือกจังหวัดปลายทาง').selectOption('province:เชียงใหม่');
 const rail=picker.getByRole('article',{name:'รถไฟ',exact:true});
 await rail.getByRole('button',{name:'เลือกเส้นทางนี้',exact:true}).click();
 await expect(rail.getByRole('button',{name:'เลือกเส้นทางนี้แล้ว'})).toBeVisible();
 const budget=page.getByRole('region',{name:'งบหลังเลือกเส้นทาง'});
 await expect(budget.getByLabel('งบรวมของทริป (บาท)')).toHaveValue('5000');
 await budget.getByLabel('ค่าเดินทางขาไปรวมทุกคน (บาท)').fill('1100');
 await budget.getByRole('button',{name:'บันทึกแล้วคำนวณงบ'}).click();
 await expect(budget.getByText('หักค่าเดินทางขาไป: 1,100 บาท')).toBeVisible();
 await budget.getByRole('button',{name:'จัดแผนต่อด้วยงบที่เหลือ'}).click();
 await expect(page.getByRole('region',{name:'ตารางเวลาเที่ยว'})).toHaveCount(2);
 expect(calls).toHaveLength(2);
 expect(calls[1]).toMatchObject({province:'เชียงใหม่',budget:3900,people:2,days:3,includeSchedule:true,transport:'public'});
});

test('preferences are opt-in, reusable on this browser, and never sent after deletion', async ({page}) => {
  const key='painaidee.trip-preferences.v1';
  const requests:Array<Record<string,unknown>>=[];
  await page.route('**/api/ai/trip-plan', route=>{
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:chiangMaiPlan});
  });
  const ask=async(text:string)=>{
    const results=page.getByText('จัดแผนครบตามจำนวนวันที่ขอ',{exact:false});
    const prior=await results.count();
    await page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'}).fill(text);
    await page.getByRole('button',{name:'ส่งข้อความ'}).click();
    await expect(results).toHaveCount(prior+1);
  };
  await page.goto('/trip-planner');
  expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBeNull();
  await ask('อยากเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท');
  expect(requests[0]).not.toHaveProperty('personalization');
  await page.getByText('ความชอบของฉัน',{exact:false}).click();
  await page.getByRole('button',{name:'ยินยอมและเปิดใช้'}).click();
  await page.getByRole('button',{name:'วัดและวัฒนธรรม'}).click();
  await page.getByLabel('งบที่ชอบ (บาท/คน/วัน)').fill('1250');
  await page.getByRole('button',{name:'บันทึกงบ',exact:true}).click();
  await page.getByLabel('เดินทางที่ชอบ').selectOption('public');
  await page.getByText('บันทึกสถานที่โปรดหรือเคยไป',{exact:true}).click();
  await page.getByRole('button',{name:'สถานที่โปรด: วัดพระธาตุดอยสุเทพ'}).click();
  await page.getByRole('button',{name:'เคยไปแล้ว: ดอยปุย'}).click();
  await page.reload();
  await page.getByText('ความชอบของฉัน',{exact:false}).click();
  await expect(page.getByLabel('งบที่ชอบ (บาท/คน/วัน)')).toHaveValue('1250');
  await expect(page.getByLabel('เดินทางที่ชอบ')).toHaveValue('public');
  await page.getByRole('button',{name:'ใช้งบกับทริปนี้'}).click();
  await page.getByRole('button',{name:'ใช้กับทริปนี้',exact:true}).click();
  await ask('อยากเที่ยวเชียงใหม่ 3 วัน 2 คน');
  expect(requests[1]).toMatchObject({budget:7500,transport:'public',
    personalization:{interests:['culture'],favorites:['doi-suthep'],visited:['doi-pui']}});
  await ask('เปลี่ยนงบเป็น 6000 บาท ขับรถเอง');
  expect(requests[2]).toMatchObject({budget:6000,transport:'car',includeSchedule:true});
  const ledger=page.getByRole('region',{name:'งบทริปตามรายการ'});
  await ledger.getByText('กรอกค่าใช้จ่ายที่เช็กมาเอง').click();
  await ledger.getByLabel('ค่าที่พักทุกคืน').fill('500');
  await ask('ช่วยจัดทริปเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท');
  expect(requests[3]).toMatchObject({budget:5500,includeSchedule:true,personalization:{interests:['culture']}});
  await expect(ledger.getByText('ยอดที่ทราบแล้ว: 500 บาท')).toBeVisible();
  await expect(page.getByRole('region',{name:'ตารางเวลาเที่ยว'}).last()).toBeVisible();
  await page.getByRole('button',{name:'บันทึกทริป',exact:true}).click();
  await page.getByRole('button',{name:'ปิดและล้างความชอบ'}).click();
  await page.getByRole('button',{name:'ยืนยันล้างและปิด'}).click();
  expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBeNull();
  await ask('ช่วยจัดทริปเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท');
  expect(requests[4]).toMatchObject({budget:5500,includeSchedule:true});
  expect(requests[4]).not.toHaveProperty('personalization');
  await page.getByRole('button',{name:'แผนที่บันทึก',exact:true}).click();
  await expect(page.getByRole('region',{name:'แผนที่บันทึก'}).getByRole('button',{name:'เชียงใหม่',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});


test('Seatran seller handoff is direct and does not show or call disabled fare checking', async ({ page, context }) => {
  const direct = 'https://12go.asia/en/bus/phantip-travel-surat-thani/seatran-donsak-pier';
  let fareRequests = 0;
  let sellerRequests = 0;
  // Verify actual navigation without sending traffic to the third-party seller in CI.
  await context.route(direct, route => {
    sellerRequests++;
    return route.fulfill({ contentType: 'text/html', body: '<h1>Seatran seller fixture</h1>' });
  });
  await page.route('**/api/travel/fare-check', route => {
    fareRequests++;
    return route.abort();
  });
  await page.goto('/trip-planner');
  const chat = page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
  await chat.fill('ตอนนี้อยู่ระยอง อยากไปเที่ยวท่าเรือดอนสัก สุราษฎร์ธานี 2 คน งบ 5000 บาท');
  await page.getByRole('button', { name: 'ส่งข้อความ' }).click();
  const section = page.getByRole('region', { name: 'เดินทางไปท่าเรือซีทราน ดอนสักยังไง?' });
  await section.getByRole('button', { name: 'รถสาธารณะ' }).click();
  const ground = section.getByRole('article', { name: 'รถทัวร์ + รถต่อ' });
  await ground.getByRole('button', { name: 'เลือกเส้นทางนี้', exact: true }).click();
  await ground.getByText('ดูรายละเอียด', { exact: true }).click();
  const link = ground.getByRole('link', { name: /เช็กรอบและราคา 12Go/ });
  await expect(link).toHaveAttribute('href', direct);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(ground.getByLabel('วันเดินทาง')).toHaveCount(0);
  await expect(ground.getByLabel('ผู้โดยสาร')).toHaveCount(0);
  await expect(ground.getByRole('button', { name: 'เช็กราคา', exact: true })).toHaveCount(0);
  await expect(ground.getByText(/ค่าคอมมิชชัน/)).toHaveCount(0);
  const [seller] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await expect(seller.getByRole('heading', { name: 'Seatran seller fixture' })).toBeVisible();
  await expect(seller).toHaveURL(direct);
  await seller.close();
  await expect(ground.getByRole('button', { name: 'เลือกเส้นทางนี้แล้ว' })).toHaveAttribute('aria-pressed', 'true');
  expect(fareRequests).toBe(0);
  expect(sellerRequests).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('Bangkok Khao Sok direct seller opens separately and uses only the entered group fare', async ({ page, context }) => {
  const requests: Array<{ budget: number; people: number }> = [];
  let liveFareRequests = 0;
  await context.route('https://booking.busx.com/**/718429', route =>
    route.fulfill({ contentType: 'text/html', body: '<h1>BusX seller fixture</h1>' }));
  await page.route('**/api/travel/fare-check', route => {
    liveFareRequests++;
    return route.fulfill({json:{}});
  });
  await page.route('**/api/ai/trip-plan', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:sokPlan});
  });

  await page.goto('/trip-planner');
  const chat = page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
  const send = page.getByRole('button', { name: 'ส่งข้อความ' });
  await chat.fill('อยู่กรุงเทพฯ อยากเที่ยวเขาสก สุราษฎร์ธานี ไป 2 คน งบ 5,000 บาท');
  await send.click();
  await page.getByRole('button', { name: 'รถสาธารณะ', exact: true }).click();
  const ticket = page.getByRole('article', { name: 'รถทัวร์ตั๋วเดียวถึงเขาสก' });
  await expect(ticket.getByText('สายใต้ใหม่ → ศาลาปากทางเข้าเขาสก', { exact: true }).filter({visible:true})).toBeVisible();
  await expect(ticket.getByText(/ไม่ใช่ที่ทำการอุทยานหรือท่าเรือเขื่อนเชี่ยวหลาน/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth+1)).toBe(true);

  const direct = ticket.getByRole('link', { name: /ดูรอบและราคาจริง.*BusX/ });
  await expect(direct).toHaveAttribute('href', /^https:\/\/booking\.busx\.com\/bus\/.+\/718429$/);
  await ticket.getByRole('button', {name:'เลือกเส้นทางนี้',exact:true}).click();
  const budget = page.getByRole('region', {name:'งบหลังเลือกเส้นทาง'});
  const fare = budget.getByLabel('ค่าเดินทางขาไปรวมทุกคน (บาท)');
  await expect(fare).toHaveValue('');
  await expect(budget.getByText(/งบคงเหลือ:/)).toHaveCount(0);
  const [seller] = await Promise.all([page.waitForEvent('popup'), direct.click()]);
  await expect(seller.getByRole('heading', {name:'BusX seller fixture'})).toBeVisible();
  await seller.close();
  await expect(fare).toHaveValue('');
  await fare.fill('0');
  await budget.getByRole('button', {name:'บันทึกแล้วคำนวณงบ'}).click();
  await expect(budget.getByRole('alert')).toBeVisible();
  await fare.fill('๒,๐๐๐');
  await budget.getByRole('button', {name:'บันทึกแล้วคำนวณงบ'}).click();
  await expect(budget.getByText('หักค่าเดินทางขาไป: 2,000 บาท (ยอดที่คุณกรอก)')).toBeVisible();
  await expect(budget.getByText('งบคงเหลือ: 3,000 บาท')).toBeVisible();
  await chat.fill('อยากเที่ยวธรรมชาติ 2 วัน');
  await send.click();
  await expect(page.getByText(/งบหลังหักค่าเดินทางขาไป/)).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({budget:3000,people:2});

  await chat.fill('เปลี่ยนเป็น 3 คน');
  await send.click();
  await expect(fare).toHaveValue('');
  await expect(budget.getByText(/งบคงเหลือ:/)).toHaveCount(0);
  expect(requests).toHaveLength(1);
  expect(liveFareRequests).toBe(0);
});

test('place handoff and structured setup send the requested stop only after explicit action', async ({ page }) => {
  const requests: Array<Record<string, unknown>> = [];
  let intentRequests = 0;
  await page.route('**/api/ai/trip-intent', route => {
    intentRequests += 1;
    return route.fulfill({ json: { patch: {} } });
  });
  await page.route('**/api/ai/trip-plan', route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    return route.fulfill({ json: {
      ...chiangMaiPlan,
      completeness: { status: 'complete', requestedDays: body.days, plannedDays: body.days },
      days: chiangMaiPlan.days.slice(0, body.days),
    } });
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/trip-planner?place=doi-suthep');
  const reference = page.getByRole('region', { name: 'สถานที่ที่สนใจ', exact: true });
  const setup = page.getByRole('form', { name: 'ตั้งเงื่อนไขทริป' });
  await expect(reference.getByRole('link', { name: 'วัดพระธาตุดอยสุเทพ' })).toBeInViewport();
  await expect(setup.getByLabel('จังหวัดปลายทาง')).toHaveValue('เชียงใหม่');
  const addStop = reference.getByRole('button', { name: 'เพิ่มเป็นจุดแวะที่สนใจ' });
  await expect(addStop).toHaveAttribute('aria-pressed', 'false');
  expect(requests).toHaveLength(0);
  await addStop.press('Enter');
  await expect(reference.getByRole('button', { name: 'เพิ่มแล้ว · นำจุดแวะออก' })).toHaveAttribute('aria-pressed', 'true');
  expect(requests).toHaveLength(0);
  await setup.getByLabel('จำนวนวัน').fill('2');
  await setup.getByLabel('จำนวนคน').fill('2');
  await setup.getByLabel('งบประมาณ (บาท)').fill('1200');
  await setup.getByLabel('หน่วยงบ').selectOption('person_day');
  await setup.getByLabel('วิธีเดินทาง').selectOption('public');
  await setup.getByRole('button', { name: 'จัดแผนเที่ยว', exact: true }).click();

  await expect(page.getByText(/จัดจุดแวะลงในแผนแล้ว · วัดพระธาตุดอยสุเทพ/)).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ province: 'เชียงใหม่', days: 2, people: 2, budget: 4800, transport: 'public' });
  expect(JSON.parse(String(requests[0].message)).waypoints).toEqual(['วัดพระธาตุดอยสุเทพ']);
  expect(intentRequests).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

  await reference.getByRole('button', { name: 'เพิ่มแล้ว · นำจุดแวะออก' }).click();
  await expect(addStop).toHaveAttribute('aria-pressed', 'false');
  expect(requests).toHaveLength(1);
});

test('reports a requested stop missing from the generated itinerary, using place ID', async ({ page }) => {
  await page.route('**/api/ai/trip-plan', route => route.fulfill({ json: {
    ...chiangMaiPlan,
    completeness: { status: 'partial', requestedDays: 1, plannedDays: 1 },
    days: [{ day: 1, stops: [{ ...chiangMaiPlan.days[0].stops[0], id: 'same-name-different-place' }] }],
  } }));
  await page.goto('/trip-planner?place=doi-suthep');
  await page.getByRole('button', { name: 'เพิ่มเป็นจุดแวะที่สนใจ' }).click();
  const setup = page.getByRole('form', { name: 'ตั้งเงื่อนไขทริป' });
  await setup.getByLabel('จำนวนวัน').fill('1');
  await setup.getByLabel('งบประมาณ (บาท)').fill('1500');
  await setup.getByRole('button', { name: 'จัดแผนเที่ยว', exact: true }).click();
  await expect(page.getByText(/แผนนี้ยังไม่มีจุดแวะที่ขอ · วัดพระธาตุดอยสุเทพ/)).toBeVisible();
});

test('missing place context keeps English trip setup and chat usable', async ({ page }) => {
  await page.route('**/api/places/missing-trip-reference', route => route.fulfill({
    status: 404, json: { error: 'Not found' },
  }));
  await page.goto('/trip-planner?place=missing-trip-reference&locale=en');
  await expect(page.getByText('Destination context unavailable. You can still plan a trip.')).toBeVisible();
  const setup = page.getByRole('form', { name: 'Set up your trip' });
  await setup.getByLabel('Destination province').selectOption('เชียงใหม่');
  await expect(setup.getByRole('option', { name: 'Chiang Mai' })).toBeAttached();
  await page.getByRole('textbox', { name: 'Message PaiNaiDee AI' }).fill('Chiang Mai 2 days');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('What is your total budget in baht?')).toBeVisible();
});

test('mobile shortcuts preserve drafts, switch days by keyboard and never regenerate the plan', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let plans = 0;
  await page.route('**/api/ai/trip-plan', route => {
    plans++;
    return route.fulfill({ json: chiangMaiPlan });
  });
  await page.goto('/trip-planner');
  const chat = page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
  await chat.fill('อยากเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท');
  await chat.press('Enter');
  const nav = page.getByRole('navigation', { name: 'ทางลัดในทริป' });
  await expect(nav.getByText('แผนล่าสุด')).toBeVisible();
  await expect(page.getByText('จัดแผนครบตามจำนวนวันที่ขอ', { exact: false })).toBeInViewport();
  await chat.fill('เพิ่มวันพักหนึ่งวัน');
  await nav.getByText('ดูงบ').click();
  await expect(page.getByRole('heading', { name: 'งบทริปตามรายการ' })).toBeInViewport();
  await nav.getByText('แผนล่าสุด').click();
  await expect(page.getByRole('heading', { name: 'แผนเที่ยวรายวัน' })).toBeInViewport();
  const tabs = page.getByRole('tab');
  expect(await nav.getByRole("button").evaluateAll(buttons => buttons.every(b => b.offsetHeight >= 44 && b.offsetWidth >= 44))).toBe(true);
  await tabs.first().press('ArrowLeft');
  await expect(tabs.last()).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'วันที่ 3' })).toContainText('แม่กำปอง');
  await tabs.last().press('Home');
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await nav.getByText('แก้ไขทริป').click();
  await expect(page.getByLabel('จำนวนวัน')).toHaveValue('3');
  await page.getByLabel('จำนวนวัน').fill('4');
  await nav.getByText('ข้อความล่าสุด').click();
  await expect(chat).toHaveValue('เพิ่มวันพักหนึ่งวัน');
  await nav.getByText('แก้ไขทริป').click();
  await expect(page.getByLabel('จำนวนวัน')).toHaveValue('4');
  expect(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(plans).toBe(1);
});

test('trip revision waits for confirmation, survives cancellation and retries without losing the original', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const calls: Array<{ budget: number; days: number }> = [];
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/ai/trip-plan', async route => {
    calls.push(route.request().postDataJSON());
    if (calls.length === 2) await blocked;
    else if (calls.length === 3) return route.fulfill({ status: 429, json: {} });
    await route.fulfill({ json: chiangMaiPlan });
  });
  await page.goto('/trip-planner');
  const chat = page.getByRole('textbox', { name: 'ข้อความถึง PaiNaiDee AI' });
  await chat.fill('อยากเที่ยวเชียงใหม่ 3 วัน งบ 6000 บาท');
  await chat.press('Enter');
  const edit = page.getByRole('button', { name: 'ปรับเงื่อนไขทริป' });
  await edit.click();
  const budget = page.getByLabel('งบประมาณ (บาท)', { exact: true });
  await expect(budget).toHaveValue('6000');
  await expect(page.getByLabel('จำนวนวัน')).toHaveValue('3');
  await chat.fill('ขอเพิ่มร้านกาแฟ');
  await budget.fill('7500');
  const review = page.getByRole('button', { name: 'ตรวจเงื่อนไขก่อนสร้างใหม่' });
  await review.click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'ยืนยันและสร้างแผนใหม่' });
  await expect(dialog.getByText(/งบรวมทั้งกลุ่ม.*7,500/)).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByText('กลับไปแก้ไข').click();
  await expect(budget).toHaveValue('7500');
  expect(calls).toHaveLength(1);
  await review.click();
  await confirm.click();
  await expect.poll(() => calls.length).toBe(2);
  await dialog.getByText('ยกเลิกการสร้างแผน').click();
  release();
  await expect(chat).toHaveValue('ขอเพิ่มร้านกาแฟ');
  await review.click();
  await confirm.click();
  await expect(dialog.getByRole('alert')).toContainText('คำขอมากเกินไป');
  await expect(page.locator('[role="log"] h2')).toHaveCount(1);
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'แผนเที่ยวรายวัน' })).toHaveCount(2);
  await expect(edit).toHaveCount(1);
  await expect(chat).toHaveValue('ขอเพิ่มร้านกาแฟ');
  expect(calls.map(call => call.budget)).toEqual([6000, 7500, 7500, 7500]);
});

test('Khao Sok fallback keeps the requested park and refuses an unrelated replacement without consent',async({page})=>{
 let calls=0;
 await page.route('**/api/ai/trip-plan',r=>r.fulfill({status:422,json:{code:'NO_VERIFIED_ITINERARY'}}));
 await page.route('**/api/trips/basic-road-plan',r=>{
  const {waypoints}=r.request().postDataJSON();
  calls++;
  expect(waypoints).toEqual(calls===3?[]:[{name:'เขาสก'}]);
  const place=calls===1?park:{...park,id:'beach',name:'Beach',nameLocal:'ชายหาด'};
  return r.fulfill({json:{status:'partial',stops:[{day:1,place}],legs:[]}});
 });
 await page.goto('/trip-planner');
 const chat=page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'});
 await chat.fill('อยู่ระยอง อยากไปเที่ยวเขาสก 2 วัน งบ 5000 บาท');
 await chat.press('Enter');
 await expect(page.getByText('แผนเที่ยวรายวัน')).toBeVisible();
 await page.getByText('ปรับเงื่อนไขทริป').click();
 await page.getByLabel('งบประมาณ (บาท)',{exact:true}).fill('6500');
 const review=page.getByText('ตรวจเงื่อนไขก่อนสร้างใหม่');
 await review.click();
 const dialog=page.getByRole('dialog');
 await dialog.getByText('ยืนยันและสร้างแผนใหม่').click();
 await expect(dialog.getByRole('alert')).toContainText('เขาสก');
 await expect(page.locator('[role=log] h2')).toHaveCount(1);
 await dialog.getByText('กลับไปแก้ไข').click();
 await page.getByRole('checkbox',{name:/ยอมรับแผนอื่น/}).check();
 await review.click();
 expect(calls).toBe(2);
 await dialog.getByText('ยืนยันและสร้างแผนใหม่').click();
 await expect(page.getByText('แผนเที่ยวรายวัน')).toHaveCount(2);
 expect(calls).toBe(3);
});

test('public fallback shows the van and boat without charging or inventing a timetable', async ({page})=>{
  const calls: number[]=[];
  await page.route('**/api/ai/trip-plan',r=>r.fulfill({status:422,json:{code:'NO_VERIFIED_ITINERARY'}}));
  await page.route('**/api/trips/basic-road-plan',r=>{
    const request=r.request().postDataJSON();
    expect(request.transport).toBe('public');
    calls.push(request.days);
    const pier={...park,id:'cms:ebd7ca99-01cc-4935-a6a6-aa9d62eb913f',nameLocal:'ท่าเรือเทศบาลเขื่อนเชี่ยวหลาน'};
    const lake={...park,id:'cms:340df81f-9454-423a-8416-59bd5258a554',nameLocal:'เขาสามเกลอ'};
    return r.fulfill({json:{status:'partial',stops:[{day:1,place:park},{day:2,place:pier},{day:2,place:lake}],legs:[]}});
  });
  await page.goto('/trip-planner');
  const chat=page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'});
  const send=page.getByRole('button',{name:'ส่งข้อความ'});
  await chat.fill('อยู่ระยอง อยากไปเที่ยวเขาสก งบ 5,000 บาท ไป 2 คน');
  await send.click();
  await page.getByRole('button',{name:'รถสาธารณะ',exact:true}).click();
  const ticket=page.getByRole('article',{name:'รถทัวร์ตั๋วเดียวถึงเขาสก'});
  await expect(ticket.getByRole('link',{name:/BusX/})).toHaveCount(0);
  await ticket.getByRole('button',{name:'เลือกเส้นทางนี้',exact:true}).click();
  await expect(page).toHaveURL(/\/trip-planner$/);
  const budget=page.getByRole('region',{name:'งบหลังเลือกเส้นทาง'});
  await expect(budget.getByLabel('งบรวมของทริป (บาท)')).toHaveValue('5000');
  await expect(budget.getByText(/งบคงเหลือ:/)).toHaveCount(0);
  expect(calls).toHaveLength(0);
  await budget.getByLabel('ค่าเดินทางขาไปรวมทุกคน (บาท)').fill('1,250');
  await budget.getByRole('button',{name:'บันทึกแล้วคำนวณงบ'}).click();
  await expect(budget.getByText('หักค่าเดินทางขาไป: 1,250 บาท')).toBeVisible();
  await expect(budget.getByText('งบคงเหลือ: 3,750 บาท')).toBeVisible();
  await expect(budget.getByText('พอถึงสุราษฎร์ฯแล้วจะเที่ยวต่อยังไง?')).toBeVisible();
  await budget.getByRole('button',{name:'จัดแผนต่อด้วยงบที่เหลือ'}).click();
  await expect(page.getByText('อยากเที่ยวกี่วันครับ? (1–5 วัน)').last()).toBeVisible();
  expect(calls).toHaveLength(0);
  await chat.fill('อยากเที่ยวธรรมชาติ 2 วัน');
  await send.click();
  const panel=page.getByRole('region',{name:'การเดินทางรายวัน'});
  await expect(panel.getByText('วันที่ 2')).toBeVisible();
  await expect(panel.getByRole('link',{name:/SiamTickets/})).toHaveAttribute('href',/^https:\/\/siamtickets\.com\//);
  await expect(panel.getByRole('link',{name:/Khao Sok Travel/})).toHaveAttribute('href',/^https:\/\/www\.khaosoktravel\.com\//);
  await expect(panel).toContainText('ยังไม่ได้ยืนยันรอบ');
  await expect(page.getByText('ตารางเวลาเที่ยว',{exact:true})).toHaveCount(0);
  await expect(budget.getByText('งบคงเหลือ: 3,750 บาท')).toBeVisible();
  const connection=page.getByRole('region',{name:'เส้นทางจากต้นทางถึงจุดเที่ยว'});
  await expect(connection).toContainText('บขส. ระยอง');
  await expect(connection).toContainText('ศาลาปากทางเข้าเขาสก');
  await expect(connection.getByRole('link',{name:/Google Maps/})).toHaveAttribute('href',/^https:\/\/www.google.com\/maps\/dir\//);
  await connection.getByText('คำนวณค่าต่อรถทีละช่วง').click();
  const fares=connection.getByRole('textbox');
  await expect(fares).toHaveCount(3);
  const apply=connection.getByRole('button',{name:'ใช้ยอดนี้ในงบทริป'});
  await fares.nth(0).fill('0');
  await fares.nth(1).fill('250');
  await expect(apply).toBeDisabled();
  await fares.nth(2).fill('500');
  await apply.click();
  await expect(connection).toContainText('รวมขาไปและในพื้นที่ · 2,000 บาท');
  await expect(apply).toBeDisabled();
  await expect(connection).toContainText('เหลือหลังหักยอดที่ทราบ · 3,000 บาท');
  await fares.nth(2).fill('400');
  await apply.click();
  await expect(page.getByRole('region',{name:'งบทริปตามรายการ'})).toContainText('ยอดที่ทราบแล้ว: 1,900 บาท');
  expect(await connection.evaluate(p=>p.scrollWidth<=p.clientWidth+1)).toBe(true);
  const back=page.getByRole('region',{name:'แผนเดินทางขากลับ'});
  await expect(back).toContainText('เขาสามเกลอ');
  await expect(back).toContainText('ยืนยันเรือกลับท่า');
  await expect(back).toContainText('อภิวัฒน์');
  await expect(back).toContainText('ระยอง');
  await expect(back).toContainText('ยังไม่หักจากงบ');
  const input=back.getByRole('textbox');
  const saveReturn=back.getByRole('button',{name:'บันทึกค่าขากลับ'});
  await input.fill('-1');
  await expect(saveReturn).toBeDisabled();
  await input.fill('3,200');
  await saveReturn.click();
  await expect(back).toContainText('เกินงบ · 100 บาท');
  await input.fill('๑๐๐๐');
  await saveReturn.click();
  await expect(back).toContainText('รวมเดินทางทุกช่วง · 2,900 บาท');
  await expect(back).toContainText('คงเหลือก่อนรายการที่ยังไม่ทราบ · 2,100 บาท');
  expect(await back.evaluate(p=>p.scrollWidth<=p.clientWidth+1)).toBe(true);
  await back.getByRole('button',{name:'ล้างค่าขากลับ'}).click();
  await expect(back).toContainText('ยังไม่หักจากงบ');
  await expect(page.getByRole('region',{name:'งบทริปตามรายการ'})).toContainText('ยอดที่ทราบแล้ว: 1,900 บาท');
  await back.getByText('เทียบราคาขากลับ',{exact:true}).click();
  const travelDate=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  await back.getByLabel(/วันเดินทาง/).fill(travelDate);
  await back.getByRole('button',{name:'ดูราคา',exact:true}).click();
  const faresBack=back.getByLabel('ราคา A',{exact:true});
  await expect(faresBack).toHaveCount(5);
  for(const [i,amount] of ['0','800','100','300','0'].entries())await faresBack.nth(i).fill(amount);
  const applyReturn=back.getByRole('button',{name:'ใช้ยอดนี้แทนยอดเดิม'});
  await applyReturn.click();
  await applyReturn.click();
  await expect(back).toContainText('รวมเดินทางทุกช่วง · 3,100 บาท');
  await expect(back).toContainText('คงเหลือก่อนรายการที่ยังไม่ทราบ · 1,900 บาท');
  expect(calls).toEqual([2]);
});

test('dated comparison checks the exact Seatran leg and replaces the outbound group expense once',async({page})=>{
  const now=Date.parse('2026-12-30T14:00:00+07:00');
  await page.clock.setFixedTime(new Date(now));
  const requests:unknown[]=[];
  await page.route('**/api/travel/fare-check',route=>{
    const body=route.request().postDataJSON();
    requests.push(body);
    return route.fulfill({json:{...body,status:'quoted',seller:'12Go',totalSatang:55000,currency:'THB',
      checkedAt:new Date(now).toISOString(),expiresAt:new Date(now+300000).toISOString()}});
  });
  await page.goto('/trip-planner');
  await page.getByRole('textbox',{name:'ข้อความถึง PaiNaiDee AI'}).fill('ตอนนี้อยู่ระยอง อยากไปเที่ยวท่าเรือดอนสัก สุราษฎร์ธานี 2 คน งบ 5000 บาท');
  await page.getByRole('button',{name:'ส่งข้อความ'}).click();
  const section=page.getByRole('region',{name:'เดินทางไปท่าเรือซีทราน ดอนสักยังไง?'});
  await section.getByRole('button',{name:'รถสาธารณะ'}).click();
  await section.getByRole('article',{name:'รถทัวร์ + รถต่อ'}).getByRole('button',{name:'เลือกเส้นทางนี้',exact:true}).click();
  const card=page.getByRole('region',{name:'งบหลังเลือกเส้นทาง'});
  await card.getByText('เทียบราคาขาไป',{exact:true}).click();
  await card.getByLabel(/วันเดินทาง/).fill('2026-12-31');
  await card.getByRole('button',{name:'ดูราคา',exact:true}).click();
  await expect(card).toContainText('Bangkok Bus Lines');
  expect(requests).toHaveLength(0);
  await card.getByLabel('วันออกเดินทางช่วงนี้').last().fill('2027-01-01');
  await expect(card).toContainText('12Go รวมทั้งกลุ่ม');
  expect(requests).toEqual([{routeId:'surat-town-seatran',date:'2027-01-01',travelers:2}]);
  const apply=card.getByRole('button',{name:'ใช้ยอดนี้แทนยอดเดิม'});
  await expect(apply).toBeDisabled();
  await card.getByLabel('หน่วยราคา').nth(1).selectOption('person');
  const a=card.getByLabel('ราคา A',{exact:true});
  await a.nth(0).fill('400');
  await a.nth(1).fill('725');
  await card.getByLabel('ราคา B (ถ้ามี)').nth(1).fill('621');
  await a.nth(2).fill('100');
  await expect(card).toContainText('ประหยัด 208 บาท');
  await expect(card).toContainText('ยอดที่เลือกทั้งกลุ่ม · 2,292 บาท');
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await apply.click();
  await expect(card).toContainText('งบคงเหลือ: 2,708 บาท');
});
