import { expect, test } from '@playwright/test';

const tripPath = '/trips/kanchanaburi-2-days';
const publicUrl = 'https://pai-naidee-ui-spark.vercel.app' + tripPath;

test('trip is a complete HTML result with canonical and share preview; sitemap is XML', async ({ request }) => {
  const trip = await request.get(tripPath);
  expect(trip.ok()).toBe(true);
  expect(trip.headers()['content-type']).toContain('text/html');
  const html = await trip.text();
  expect(html).toContain('<title>เที่ยวกาญจนบุรี 2 วัน 1 คืน ขับรถเอง | ไปไหนดี</title>');
  expect(html).toContain(`rel="canonical" href="${publicUrl}"`);
  expect(html).toMatch(/property="og:image" content="https:\/\/[^"]+\.jpg"/);
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.headers()['content-type']).toMatch(/\b(?:application|text)\/xml\b/);
  expect(await sitemap.text()).toContain(`<loc>${publicUrl}</loc>`);
});

test('trip shows both days, four catalog links and working images without signing in', async ({ page }) => {
  await page.goto(tripPath);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('เที่ยวกาญจนบุรี');
  await expect(page.locator('#day-1')).toBeVisible();
  await expect(page.locator('#day-2')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const directions = page.locator('a[data-trip-action="directions"]');
  await expect(directions).toHaveCount(2);
  for (const anchor of await directions.all()) {
    expect(new URL((await anchor.getAttribute('href'))!).hostname).toBe('www.google.com');
  }
  const places = page.locator('a[data-trip-action="place"]');
  await expect(places).toHaveCount(4);
  for (const anchor of await places.all()) {
    expect(await anchor.getAttribute('href')).toMatch(/^\/attraction\//);
  }
  for (const img of await page.locator('main img').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
});
