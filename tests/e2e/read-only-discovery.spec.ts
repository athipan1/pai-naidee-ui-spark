import { test, expect } from '@playwright/test';
import { mockDiscovery } from './fixtures/mock-discovery';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const userProvidedMedia = JSON.parse(readFileSync(
  join(process.cwd(), 'api', 'user-provided-place-media.json'), 'utf8',
)) as { url: string; filename: string }[];

const place = {
  id: 'railway-test-1', name: 'Doi Inthanon', nameLocal: 'ดอยอินทนนท์',
  province: 'เชียงใหม่', provinceEn: 'Chiang Mai', category: 'Nature', rating: 4.7, reviewCount: 12,
  description: 'สถานที่ท่องเที่ยวในจังหวัดเชียงใหม่',
  descriptionEn: 'A scenic mountain destination in Chiang Mai province.',
  tags: ['Mountain'],
  image: '', images: [], coordinates: { lat: 18.59, lng: 98.49 },
  source: { name: 'Wikipedia: Doi Inthanon', url: 'https://en.wikipedia.org/wiki/Doi_Inthanon' },
};

test.beforeEach(async ({ page }, testInfo) => {
  await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, route => route.fulfill({ contentType: 'text/css', body: '' }));
  // Historical discovery assertions cover the English UI. Simulate a user
  // who explicitly selected English; the language test below covers a new
  // visitor without that preference, ensuring Thai remains the default.
  if (!testInfo.title.startsWith('language choice')) {
    await page.addInitScript(() => window.localStorage.setItem('painaidee.language', 'en'));
  }
  await page.route('**/api/places**', async route => {
    if (await mockDiscovery(route, [place])) return;
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/railway-test-1')) {
      await route.fulfill({ json: place });
    } else {
      const match = !url.searchParams.get('search') || 'เชียงใหม่'.includes(url.searchParams.get('search')!);
      await route.fulfill({ json: { attractions: match ? [place] : [], total: match ? 1 : 0, page: 1, limit: 100, sort: url.searchParams.get('sort') || undefined } });
    }
  });
});

test('language choice translates the Railway feed and details and persists across navigation and reload', async ({ page }) => {
  await page.goto('/discover?mode=feed');
  await expect(page.getByRole('heading', {name: 'ดอยอินทนนท์', exact: true})).toBeVisible();
  await expect(page.getByText('เชียงใหม่').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Switch to English' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'th');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to English' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'th');
  await page.goto('/attraction/railway-test-1');
  await expect(page.getByRole('heading', { name: 'ดอยอินทนนท์', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'เกี่ยวกับสถานที่นี้' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ข้อมูลการเข้าชม' })).toHaveCount(0);
  await expect(page.getByText('สถานที่ท่องเที่ยวในจังหวัดเชียงใหม่').first()).toBeVisible();
  await expect(page.getByText('เชียงใหม่').first()).toBeVisible();
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.getByRole('heading', { name: 'About this place' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plan your visit' })).toHaveCount(0);
  await expect(page.getByText('A scenic mountain destination in Chiang Mai province.').first()).toBeVisible();
  await expect(page.getByText('Chiang Mai').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Switch to ไทย' })).toBeVisible();
});

test('legacy feed opens integrated discovery and keeps detailed search available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/discover?mode=feed');
  await expect(page.getByRole('heading', { name: 'Discover', exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Where do you want to go/ })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Feed' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Search' })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/mode=search/);
  await expect(page.getByText('Doi Inthanon').first()).toBeVisible();
});

test('mobile home navigation exposes Discover and AI Trip Planner side by side', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const bottomNav = page.locator('nav.fixed.bottom-0');
  await expect(bottomNav.getByRole('link', { name: 'Home' })).toBeVisible();
  await expect(bottomNav.getByRole('link', { name: 'Discover' })).toBeVisible();
  const planner = bottomNav.getByRole('link', { name: 'AI Trip Planner' });
  await expect(planner).toBeVisible();
  await expect(planner).toHaveAttribute('href', '/trip-planner');
  await planner.click();
  await expect(page).toHaveURL(/\/trip-planner$/);
  await expect(page.getByRole('heading', { name: 'PaiNaiDee AI' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Message PaiNaiDee AI' })).toBeVisible();
});

test('search redirects and opens a Railway-backed place', async ({ page }) => {
  const wikiRequests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('wikipedia.org/api/rest_v1/page/summary')) wikiRequests.push(request.url());
  });
  await page.goto('/search?search=เชียงใหม่');
  await expect(page).toHaveURL(/\/discover\?.*mode=search/);
  await expect(page.getByText('Doi Inthanon').first()).toBeVisible();
  await page.goto('/attraction/railway-test-1');
  await expect(page.getByText('Doi Inthanon').first()).toBeVisible();
  await page.getByTestId('attribution-details').locator('summary').click();
  await expect(page.getByRole('link', { name: 'Wikipedia: Doi Inthanon' })).toBeVisible();
  expect(wikiRequests).toEqual([]);
  await expect(page.getByTitle('Admin Panel')).toHaveCount(0);
});

test('mobile search uses category chips and All instead of a filter toolbar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/discover?mode=search&q=%E0%B9%80%E0%B8%8A%E0%B8%B5%E0%B8%A2%E0%B8%87%E0%B9%83%E0%B8%AB%E0%B8%A1%E0%B9%88');
  await expect(page.getByRole('button', { name: 'Filters', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reset all', exact: true })).toHaveCount(0);
  await expect(page.getByText('Doi Inthanon').first()).toBeVisible();
  await expect(page.getByLabel('Filter province')).toHaveCount(0);
  await expect(page.getByLabel('Filter place type')).toHaveCount(0);
  await page.getByRole('button', { name: 'List view' }).click();
  await expect(page.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.getByTestId('discovery-highlights')).toBeVisible();
  await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('searchbox')).toHaveValue('');
  expect(new URL(page.url()).searchParams.has('view')).toBe(false);
});

test('mobile search shows one Wat Phu Manorom result for alternate Thai place names', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const temple = {
    ...place,
    id: 'curated-wat-phu-manorom',
    name: 'Wat Roi Phra Phutthabat Phu Manorom',
    nameLocal: 'วัดรอยพระพุทธบาทภูมโนรมย์',
    province: 'มุกดาหาร',
    category: 'Culture',
  };
  const queries = ['วัดภูมโนรมย์', 'ภูมโนรมย์', 'วัดพระพุทธบาท ภูมโนรมย์'];

  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => {
    const url = new URL(route.request().url());
    const query = url.searchParams.get('search');
    const matched = query !== null && queries.includes(query);
    return route.fulfill({ json: {
      attractions: matched ? [temple] : [], total: matched ? 1 : 0, page: 1, limit: 50,
    } });
  });

  for (const query of queries) {
    await page.goto(`/search?search=${encodeURIComponent(query)}`);
    await expect(page).toHaveURL(/\/discover\?.*mode=search/);
    await expect(page.getByTestId('attraction-card')).toHaveCount(1);
    await expect(page.getByText(/1 places found|พบ 1 สถานที่/).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('mobile homepage offers Railway place suggestions and opens selected detail', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const temple = { ...place, id: 'curated-wat-phu-manorom', name: 'Wat Roi Phra Phutthabat Phu Manorom',
    nameLocal: 'วัดรอยพระพุทธบาทภูมโนรมย์', province: 'มุกดาหาร', category: 'Culture' };
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/suggest')) {
      return route.fulfill({ json: { suggestions: [{ id: temple.id, name: temple.name,
        nameLocal: temple.nameLocal, province: temple.province, category: temple.category }] } });
    }
    return route.fulfill({ json: { attractions: [temple], total: 1, page: 1, limit: 10 } });
  });
  await page.goto('/');
  await page.getByRole('combobox', { name: /คุณอยากไปเที่ยวที่ไหน|Where do you want to go/ }).fill('ภูมโน');
  await expect(page.getByRole('option', { name: /Wat Roi Phra Phutthabat Phu Manorom|วัดรอยพระพุทธบาทภูมโนรมย์/ })).toBeVisible();
  await page.getByRole('option', { name: /Wat Roi Phra Phutthabat Phu Manorom|วัดรอยพระพุทธบาทภูมโนรมย์/ }).click();
  await expect(page).toHaveURL(/\/attraction\/curated-wat-phu-manorom/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('mobile search filters Railway results by province and category and keeps shareable URL', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const temple = { ...place, id: 'temple-1', name: 'Wat Example', nameLocal: 'วัดตัวอย่าง',
    province: 'มุกดาหาร', category: 'Culture' };
  const locations = [temple, place];
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/facets')) return route.fulfill({ json: {
      provinces: ['เชียงใหม่', 'มุกดาหาร'], categories: ['Culture', 'Nature'],
    } });
    const province = url.searchParams.get('province');
    const category = url.searchParams.get('category');
    const matches = locations.filter(item => (!province || item.province === province) &&
      (!category || item.category === category));
    return route.fulfill({ json: { attractions: matches, total: matches.length, page: 1, limit: 50 } });
  });
  // Existing shared province links still work without the filter disclosure.
  await page.goto('/discover?mode=search&q=วัด&prov='+encodeURIComponent('มุกดาหาร'));
  await page.getByRole('button', { name: 'Culture', exact: true }).click();
  await expect(page).toHaveURL(/prov=%E0%B8%A1%E0%B8%B8%E0%B8%81%E0%B8%94%E0%B8%B2%E0%B8%AB%E0%B8%B2%E0%B8%A3/);
  await expect(page).toHaveURL(/cat=Culture/);
  await expect(page.getByTestId('attraction-card')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Wat Example' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('search requests only one page at a time and navigates the catalogue without duplication', async ({ page }) => {
  const requestedPages: number[] = [];
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/facets')) return route.fulfill({ json: { provinces: ['เชียงใหม่'], categories: ['Nature'] } });
    const pageNumber = Number(url.searchParams.get('page') || 1);
    requestedPages.push(pageNumber);
    const start = (pageNumber - 1) * 20;
    const locations = Array.from({ length: Math.min(20, 45 - start) }, (_, index) => ({
      ...place, id: `item-${start + index}`, name: `Place ${start + index}`,
      nameLocal: `สถานที่ ${start + index}`,
    }));
    return route.fulfill({ json: { attractions: locations, total: 45, page: pageNumber, limit: 20 } });
  });
  await page.goto('/discover?mode=search&q=เชียงใหม่');
  await expect(page.getByTestId('attraction-card')).toHaveCount(20);
  await expect(page.getByRole('navigation', { name: 'Search result pages' })).toContainText('Page 1 of 3');
  expect(requestedPages).toEqual([1]);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { name: 'Place 20' })).toBeVisible();
  await expect(page.getByTestId('attraction-card')).toHaveCount(20);
  expect(requestedPages).toEqual([1, 2]);
});

test('detail page recommends only real nearby places and never itself', async ({ page }) => {
  const neighbor = { ...place, id: 'nearby-2', name: 'Nearby Scenic Place',
    nameLocal: 'สถานที่ใกล้เคียง', distanceKm: 12.4 };
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/nearby')) return route.fulfill({ json: {
      attractions: [{ ...place, distanceKm: 0 }, neighbor], center: { lat: 18.59, lng: 98.49 }, radiusKm: Number(url.searchParams.get("radiusKm")),
    } });
    return route.fulfill({ json: place });
  });
  await page.goto('/attraction/railway-test-1');
  const section = page.getByTestId('real-nearby-places');
  await expect(section.getByRole('link', { name: /Nearby Scenic Place/ })).toHaveCount(0);
  await page.getByRole('button', { name: '20 km', exact: true }).click();
  await expect(section.getByRole('link', { name: /Nearby Scenic Place/ })).toHaveCount(1);
  await expect(section).toContainText('12.4 km');
  await expect(section.getByRole('link', { name: /Doi Inthanon/ })).toHaveCount(0);
});

test('unified discovery shows every destination once even with duplicated API entries', async ({ page }) => {
  const destinations = Array.from({ length: 12 }, (_, index) => ({
    ...place, id: `destination-${index}`,
    name: index === 1 ? 'Amphawa Floating Market' : `Destination ${index}`,
    nameLocal: `Destination ${index}`,
  }));
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', async route => {
    if (await mockDiscovery(route, [...destinations, destinations[1]])) return;
    return route.fulfill({json:{provinces:['เชียงใหม่'], categories:['Nature']}});
  });
  await page.goto('/discover?mode=feed');
  await expect(page.getByRole('heading', { name: 'Discover more places', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recently added places', exact: true })).toHaveCount(0);
  await expect(page.getByTestId('discovery-grid').getByTestId('attraction-card')).toHaveCount(12);
  await expect(page.locator('img[alt="Amphawa Floating Market"]')).toHaveCount(1);
  for (const destination of destinations) {
    await expect(page.getByRole('heading', { name: destination.name, exact: true })).toHaveCount(1);
  }
});

test('detail page displays Railway photo attribution, license, and sourced additional details', async ({ page }) => {
  const photoUrl = 'https://images.painaidee.test/test-photo.png';
  await page.route('**/test-photo.png', route => route.fulfill({
    status: 200, contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRLcAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.unroute('**/api/places**');
  await page.route('**/api/places/railway-test-1', route => route.fulfill({ json: {
    ...place,
    images: [photoUrl],
    mediaCredits: [{
      url: photoUrl,
      photographer: 'Test Photographer', licenseName: 'CC BY-SA 4.0',
      sourcePage: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    }],
    detailedDescription: { text: 'Documented history and geography of the mountain.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Doi_Inthanon' },
  } }));
  await page.goto('/attraction/railway-test-1');
  await page.getByTestId('attribution-details').locator('summary').click();
  await expect(page.getByTestId('photo-attribution')).toContainText('Test Photographer');
  const licenceLinks=page.getByRole('link', { name: 'CC BY-SA 4.0' });
  await expect(licenceLinks).toHaveCount(2); // Gallery caption and full attribution panel.
  for(const link of await licenceLinks.all())await expect(link).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0');
  await expect(page.getByTestId('verified-place-details')).toContainText('Documented history and geography');
  await expect.poll(() => page.getByAltText('Doi Inthanon · Photo 1').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test('published Ko Chang photo is not silently replaced by a frontend correction', async ({ page }) => {
  const wrongPhoto = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Mu_Ko_Ang_Thong%2C_Islands_in_the_sea_2%2C_Thailand.jpg/960px-Mu_Ko_Ang_Thong%2C_Islands_in_the_sea_2%2C_Thailand.jpg';
  await page.unroute('**/api/places**');
  await page.route('**/api/places/curated-ko-chang', route => route.fulfill({ json: {
    ...place, id: 'curated-ko-chang', name: 'Ko Chang', nameLocal: 'เกาะช้าง',
    image: wrongPhoto, images: [wrongPhoto],
    mediaCredits: [{ url: wrongPhoto, photographer: 'Incorrect location', licenseName: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0', sourcePage: 'https://example.org/wrong' }],
  } }));
  await page.route(wrongPhoto, route => route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>'}));
  await page.goto('/attraction/curated-ko-chang');
  await page.getByTestId('attribution-details').locator('summary').click();
  await expect(page.getByTestId('photo-attribution')).toContainText('Incorrect location');
  await expect(page.getByTestId('photo-attribution')).not.toContainText('Nina R');
  await expect(page.getByAltText('Ko Chang · Photo 1')).toHaveAttribute('src', wrongPhoto);

});

test('admin routes require authentication and public upload routes remain closed', async ({ page }) => {
  for (const path of ['/upload', '/community/instagram']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/discover$/);
  }
  await page.goto('/admin');
  await expect(page.getByRole('link', { name: 'เข้าสู่ระบบแอดมิน' })).toBeVisible();
  await expect(page.getByText('บันทึกสถานที่เป็นฉบับร่าง')).toHaveCount(0);
});

test('API failure never substitutes sample places', async ({ page }) => {
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => route.fulfill({ status: 503, json: { error: 'unavailable' } }));
  await page.goto('/');
  await expect(page.getByText('Phi Phi Islands')).toHaveCount(0);
  await expect(page.getByText('Floating Market')).toHaveCount(0);
});

test('mobile homepage renders loaded photos and honest missing-review and missing-photo states', async ({ page }) => {
  const photoUrl = 'https://images.painaidee.test/actual-place.png';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/actual-place.png', route => route.fulfill({
    status: 200, contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRLcAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => route.fulfill({ json: {
    attractions: [
      { ...place, id: 'real-photo', image: photoUrl, images:[photoUrl], mediaCredits:[{url:photoUrl,photographer:'Test owner',licenseName:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourcePage:'https://example.test/photo'}], nameLocal: 'ดอยอินทนนท์', rating: 0, reviewCount: 0 },
      { ...place, id: 'no-photo', name: 'No Photo Place', nameLocal: 'สถานที่ยังไม่มีรูป', image: null, rating: 0, reviewCount: 0 },
    ],
    total: 2, page: 1, limit: 10,
  } }));
  await page.goto('/');
  // With only two destinations, both belong in the Featured section and should
  // not be repeated in Recommended cards.
  const featuredCards = page.getByRole('region', {name:'Places to explore'}).getByRole('article');
  await expect(featuredCards).toHaveCount(2);
  await expect(page.getByRole('region', {name:'Recommended places'}).getByRole('article')).toHaveCount(0);
  await expect(page.getByTestId('attraction-card')).toHaveCount(2);
  const actualImage = featuredCards.first().getByRole('img', { name: /Doi Inthanon|ดอยอินทนนท์/ });
  await actualImage.scrollIntoViewIfNeeded();
  await expect.poll(() => actualImage.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(featuredCards.nth(1).locator('img[src="/placeholder-attraction.svg"]')).toHaveCount(1);
  await expect(page.getByText(/ยังไม่มีคะแนนรีวิวที่ยืนยันได้|No verified reviews yet/).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('mobile Phra That Na Dun gallery loads all three submitted photos without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.unroute('**/api/places**');
  await page.route('**/api/places/curated-phra-that-na-dun', route => route.fulfill({ json: {
    ...place, id: 'curated-phra-that-na-dun', name: 'Phra That Na Dun',
    nameLocal: 'พระธาตุนาดูน', province: 'มหาสารคาม',
    images: userProvidedMedia.filter((photo: { placeId: string }) => photo.placeId === 'curated-phra-that-na-dun').map(photo => photo.url),
    image: userProvidedMedia.find((photo: { placeId: string }) => photo.placeId === 'curated-phra-that-na-dun')?.url,
    mediaCredits: userProvidedMedia.filter((photo: { placeId: string }) => photo.placeId === 'curated-phra-that-na-dun').map(photo => ({url:photo.url,photographer:'PaiNaiDee user',licenseName:'User-provided photo for PaiNaiDee',licenseUrl:'',sourcePage:'',kind:'user-provided'})),
  } }));
  await page.route('https://pai-naidee-ui-spark.vercel.app/place-photos/*.jpg', route => {
    const filename = new URL(route.request().url()).pathname.split('/').at(-1)!;
    return route.fulfill({ status: 200, contentType: 'image/jpeg',
      path: join(process.cwd(), 'public', 'place-photos', filename) });
  });

  await page.goto('/attraction/curated-phra-that-na-dun');
  await expect(page.getByRole('heading', { name: 'Phra That Na Dun', exact: true })).toBeVisible();
  await expect(page.getByTestId('photo-attribution')).toContainText('PaiNaiDee user');
  await expect(page.getByTestId('photo-attribution').getByRole('link')).toHaveCount(0);
  const gallery = page.getByRole('region', { name: 'Destination photos', exact: true }).locator('img[alt^="Phra That Na Dun · Photo"]');
  await expect(gallery).toHaveCount(3);
  const photos = userProvidedMedia.filter((photo: { placeId: string }) => photo.placeId === 'curated-phra-that-na-dun');
  for (let index = 0; index < photos.length; index++) {
    await expect(gallery.nth(index)).toHaveAttribute('src', photos[index].url);
    await expect.poll(() => gallery.nth(index).evaluate(image =>
      (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
    if (index < photos.length - 1) {
      await page.getByRole('button', { name: 'Next photo' }).click();
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('mobile Wat Phu Manorom gallery loads all three confirmed user photos without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.unroute('**/api/places**');
  await page.route('**/api/places/curated-wat-phu-manorom', route => route.fulfill({ json: {
    ...place, id: 'curated-wat-phu-manorom', name: 'Wat Roi Phra Phutthabat Phu Manorom',
    nameLocal: 'วัดรอยพระพุทธบาทภูมโนรมย์', province: 'มุกดาหาร',
    images: userProvidedMedia.filter((photo: { placeId: string }) => photo.placeId === 'curated-wat-phu-manorom').map(photo => photo.url),
    image: userProvidedMedia.find((photo: { placeId: string }) => photo.placeId === 'curated-wat-phu-manorom')?.url,
    mediaCredits: userProvidedMedia.filter((photo: { placeId: string }) => photo.placeId === 'curated-wat-phu-manorom').map(photo => ({url:photo.url,photographer:'PaiNaiDee user',licenseName:'User-provided photo for PaiNaiDee',licenseUrl:'',sourcePage:'',kind:'user-provided'})),
  } }));
  await page.route('https://pai-naidee-ui-spark.vercel.app/place-photos/*.jpg', route => {
    const filename = new URL(route.request().url()).pathname.split('/').at(-1)!;
    return route.fulfill({ status: 200, contentType: 'image/jpeg',
      path: join(process.cwd(), 'public', 'place-photos', filename) });
  });

  await page.goto('/attraction/curated-wat-phu-manorom');
  await expect(page.getByRole('heading', { name: 'Wat Roi Phra Phutthabat Phu Manorom', exact: true })).toBeVisible();
  await expect(page.getByTestId('photo-attribution')).toContainText('PaiNaiDee user');
  const gallery = page.getByRole('region', { name: 'Destination photos', exact: true }).locator('img[alt^="Wat Roi Phra Phutthabat Phu Manorom · Photo"]');
  const photos = userProvidedMedia.filter((photo: { placeId: string }) => photo.placeId === 'curated-wat-phu-manorom');
  await expect(gallery).toHaveCount(3);
  for (let index = 0; index < photos.length; index++) {
    await expect(gallery.nth(index)).toHaveAttribute('src', photos[index].url);
    await expect.poll(() => gallery.nth(index).evaluate(image =>
      (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
    if (index < photos.length - 1) await page.getByRole('button', { name: 'Next photo' }).click();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('legacy Explore route navigates to Discover and preserves query', async ({ page }) => {
  await page.goto('/explore?mode=search&q=เชียงใหม่');
  await expect(page).toHaveURL(/\/discover\?.*mode=search.*q=/);
  await expect(page.getByText('Doi Inthanon').first()).toBeVisible();
});

test('nearby results show photo cards only after location consent', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 18.590321, longitude: 98.48978 });
  await page.addInitScript(() => {
    const getPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    let calls = 0;
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
      value: (...args: Parameters<Geolocation['getCurrentPosition']>) => {
        document.documentElement.dataset.locationRequests = String(++calls);
        getPosition(...args);
      },
    });
  });
  const photo = 'https://images.example.test/verified-nearby-photo.jpg';
  const credit = {
    url: photo, photographer: 'Fixture photographer', licenseName: 'CC BY 4.0',
    sourcePage: 'https://images.example.test/source', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  };
  await page.route(photo, route => route.fulfill({
    path: join(process.cwd(), 'public/trips/kanchanaburi-bridge.jpg'), contentType: 'image/jpeg',
  }));
  const nearbyRequests: URL[] = [];
  await page.route('**/api/places/nearby?**', route => {
    const requestUrl = new URL(route.request().url());
    if (!requestUrl.searchParams.has('excludeId')) nearbyRequests.push(requestUrl);
    return route.fulfill({ json: {
      attractions: [
        { ...place, image: photo, images: [photo], mediaCredits: [credit], distanceKm: 0.02 },
        { ...place, id: 'next-place', name: 'Next closest place', image: '', distanceKm: 1.2 },
      ],
      center: { lat: 18.59, lng: 98.49 }, radiusKm: Number(requestUrl.searchParams.get('radiusKm')),
    } });
  });
  await page.goto('/discover?mode=map');
  const nearbyPanel = page.getByTestId('real-attractions-map');
  await expect(nearbyPanel).toBeVisible();
  await expect(nearbyPanel.getByRole('heading', { name: 'Explore nearby places' })).toBeVisible();
  await expect(nearbyPanel.getByLabel('Radius')).toHaveValue('25');
  await expect(nearbyPanel.getByText('Find near me and allow location access to see places within your chosen radius.')).toHaveCount(0);
  await expect(page.getByText('Doi Inthanon')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Browse full map' })).toHaveCount(0);
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  expect(nearbyRequests).toHaveLength(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-location-requests', /.+/);
  await nearbyPanel.getByLabel('Radius').selectOption('5');
  const cards = page.getByTestId('nearby-photo-cards');
  await expect(cards.getByRole('heading')).toHaveText(['Doi Inthanon', 'Next closest place']);
  for (const copy of [/2 catalogued places within/, 'Nearest first • Approximate straight-line distance']) {
    await expect(page.getByText(copy)).toHaveClass('sr-only');
    await expect(page.getByText(copy)).toHaveCSS('width', '1px');
  }
  const image = cards.getByRole('img', { name: 'Doi Inthanon' });
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('src', photo);
  const photoCredit = cards.getByRole('link', { name: /Fixture photographer.*CC BY 4.0/ });
  await expect(photoCredit).toBeVisible();
  await expect(photoCredit).toHaveAttribute('href', credit.sourcePage);
  // The credit belongs to the card, but must not obscure any part of its photo.
  await expect.poll(async () => {
    const [imageBox, creditBox] = await Promise.all([image.boundingBox(), photoCredit.boundingBox()]);
    return Boolean(imageBox && creditBox && creditBox.y >= imageBox.y + imageBox.height);
  }).toBe(true);
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(cards.getByText("< 0.1 km", {exact:true})).toBeVisible();
  const missingPhotoCard = cards.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Next closest place' }) });
  await expect(missingPhotoCard.getByText('Image unavailable')).toBeVisible();
  await expect(cards.getByRole('link', { name: 'Doi Inthanon' })).toHaveAttribute('href', '/attraction/railway-test-1');
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  await expect(page.getByText('Phi Phi Islands')).toHaveCount(0);
  expect(nearbyRequests).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  expect(nearbyRequests[0].searchParams.get('lat')).toBe('18.59');
  expect(nearbyRequests[0].searchParams.get('lng')).toBe('98.49');
  expect(nearbyRequests[0].searchParams.get('radiusKm')).toBe('5');
  await expect(page.locator('html')).toHaveAttribute('data-location-requests', '1');

  await nearbyPanel.getByLabel('Radius').selectOption('10');
  await expect.poll(() => nearbyRequests.map(url => url.searchParams.get('radiusKm'))).toEqual(['5', '10']);
  await expect(page.getByText(/2 catalogued places within 10 km/)).toHaveCount(1);
  await expect(page.locator('html')).toHaveAttribute('data-location-requests', '1');

  await image.click();
  await expect(page).toHaveURL(/\/attraction\/railway-test-1$/);
  await expect(page.getByRole('heading', { name: 'Doi Inthanon', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/discover\?mode=map$/);
  await expect(nearbyPanel.getByLabel('Radius')).toHaveValue('10');
  await expect(cards.getByRole('heading')).toHaveText(['Doi Inthanon', 'Next closest place']);
  await expect(page.locator('html')).toHaveAttribute('data-location-requests', '1');
  expect(nearbyRequests.map(url => url.searchParams.get('radiusKm'))).toEqual(['5', '10']);

  await page.reload();
  await expect(nearbyPanel.getByLabel('Radius')).toHaveValue('25');
  await expect(cards).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-location-requests', /.+/);
  expect(nearbyRequests).toHaveLength(2);
});

test('denied nearby permission does not send coordinates or show the nationwide map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let nearbyRequests = 0;
  let catalogueRequests = 0;
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/api/places/nearby')) nearbyRequests++;
    if (path.endsWith('/api/places')) catalogueRequests++;
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
      configurable: true,
      value: (_success: PositionCallback, failure: PositionErrorCallback) => failure({
        code: 1, message: 'Denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3,
      }),
    });
  });
  await page.goto('/discover?mode=map');
  await page.getByLabel('Radius').selectOption('5');
  await expect(page.getByRole('alert')).toHaveText('Location permission was denied.');
  await expect(page.getByRole('button', { name: 'Find near me' })).toBeEnabled();
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  expect(catalogueRequests).toBe(0);
  expect(nearbyRequests).toBe(0);
  await expect(page.getByRole('button', { name: 'Browse full map' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Search', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(nearbyRequests).toBe(0);
});

test('linked map loads one place first and all pages on request while search and categories use explicit pagination', async ({ page }) => {
  const places = Array.from({ length: 125 }, (_, index) => ({
    ...place,
    id: `railway-page-${index + 1}`,
    name: `Destination ${index + 1}`,
    nameLocal: `สถานที่ ${index + 1}`,
    coordinates: { lat: 12 + index * 0.01, lng: 100 + index * 0.01 },
  }));
  const requestedPages: number[] = [];
  await page.unroute('**/api/places**');
  await page.route('**/api/places**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/railway-page-125')) return route.fulfill({json: places[124]});
    const currentPage = Number(url.searchParams.get('page') || 1);
    const requestedLimit = Number(url.searchParams.get('limit') || 50);
    requestedPages.push(currentPage);
    const matching = url.searchParams.has('search') && url.searchParams.get('search') !== 'Destination'
      ? [] : places;
    const start = (currentPage - 1) * requestedLimit;
    return route.fulfill({ json: {
      attractions: matching.slice(start, start + requestedLimit), total: matching.length,
      page: currentPage, limit: requestedLimit,
    } });
  });
  await page.goto('/discover?mode=map&id=railway-page-125');
  const panel = page.getByTestId('real-attractions-map');
  await expect(panel.locator('li')).toHaveCount(1);
  await expect(panel.getByRole('link', {name:'Destination 125'})).toBeVisible();
  await expect(panel.locator('[data-marker-count]')).toHaveAttribute('data-marker-count','1');
  expect(requestedPages).toEqual([]);
  await panel.getByRole('button',{name:'Show all matching places'}).click();
  await expect(page.locator('[data-testid="real-attractions-map"] li')).toHaveCount(125);
  expect(requestedPages).toContain(2);
  expect(requestedPages).toContain(3);
  await page.goto('/discover?mode=search&q=Destination');
  await expect(page.getByTestId('attraction-card')).toHaveCount(20);
  for (let index = 0; index < 6; index++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Destination 125').first()).toBeVisible();
  await page.goto('/discover?mode=category&category=Nature');
  await expect(page.getByTestId('attraction-card')).toHaveCount(20);
  for (let index = 0; index < 6; index++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Destination 125').first()).toBeVisible();
});

test('production page never loads the missing external registerSW.js script', async ({ page }) => {
  const missingRegistrationRequests: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/registerSW.js') {
      missingRegistrationRequests.push(request.url());
    }
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Discover Your Dream Destination/i })).toBeVisible();
  expect(missingRegistrationRequests).toEqual([]);
});


test('unified discovery automatically appends the next batch, preserves cards and hides on filters', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.unroute('**/api/places**');
  const entries = Array.from({length: 41}, (_,i)=>({...place,id:'item-'+i,name:'Place '+i,nameLocal:'Place '+i,
    publishedAt:i===0?new Date().toISOString():'2020-01-01T00:00:00Z'}));
  const requested: string[][] = [];
  await page.route('**/api/places**', async route => {
    const path = new URL(route.request().url()).pathname;
    if(path.endsWith('/discovery-batch')) requested.push(new URL(route.request().url()).searchParams.getAll('id'));
    if(await mockDiscovery(route, entries)) return;
    if(path.endsWith('/facets'))return route.fulfill({json:{provinces:['เชียงใหม่'],categories:['Nature']}});
    return route.fulfill({json:{attractions:[{...place,id:'filtered',name:'Filtered place'}],total:1,page:1,limit:20}});
  });
  await page.goto('/discover');
  const highlights = page.getByTestId('discovery-highlights');
  const cards = highlights.getByTestId('attraction-card');
  await expect(cards).toHaveCount(20);
  await expect(highlights.getByText('New', {exact:true})).toHaveCount(1);
  await expect(page.getByRole('button', {name:'Show another set'})).toHaveCount(0);
  const initial = await cards.locator('h3').allTextContents();
  await page.getByTestId('discovery-sentinel').scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(40);
  expect((await cards.locator('h3').allTextContents()).slice(0,20)).toEqual(initial);
  expect(new Set(requested.flat()).size).toBe(40);
  expect(requested.every(ids=>ids.length===20)).toBe(true);
  await page.getByRole('checkbox', {name:'Personalize my recommendations'}).check();
  await page.getByRole('button', {name:'Nature',exact:true}).click();
  await expect(highlights).toHaveCount(0);
  await expect(page.getByRole('heading', {name:'Filtered place',exact:true})).toBeVisible();
  const preference = await page.evaluate(()=>JSON.parse(localStorage.getItem('painaidee.discovery.preferences.v1')||'{}'));
  expect(preference.scores['category:Nature']).toBeGreaterThan(0);
  await page.getByRole('button', {name:'All',exact:true}).click();
  await expect(highlights).toBeVisible();
  await page.getByRole('checkbox', {name:'Personalize my recommendations'}).uncheck();
  expect(await page.evaluate(()=>localStorage.getItem('painaidee.discovery.preferences.v1'))).toBeNull();
  await page.getByRole('button', {name:'Browse all places'}).click();
  await expect(highlights).toHaveCount(0);
  await expect(page.getByRole('heading', {name:'Filtered place',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('direct Nearby links have a deterministic English home action', async ({ page }) => {
  await page.goto('/discover?mode=map');
  await expect(page.getByRole('tab', {name:'Nearby',exact:true})).toHaveAttribute('aria-selected','true');
  await page.locator('header').getByRole('button', {name:'Back to home',exact:true}).click();
  await expect(page).toHaveURL('/');
});
