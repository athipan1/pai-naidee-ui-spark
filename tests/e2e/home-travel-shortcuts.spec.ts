import { expect, test } from '@playwright/test';

const tripPath = '/trips/kanchanaburi-2-days';

test.beforeEach(async ({ page }) => {
  await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, route =>
    route.fulfill({ contentType: 'text/css', body: '' }),
  );
  await page.route('**/api/places**', route =>
    route.fulfill({ json: { attractions: [], total: 0, page: 1, limit: 10 } }),
  );
});

test('Thai mobile home links to the local trip and existing nearby flow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('painaidee.language', 'th');
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
      configurable: true,
      value: () => document.documentElement.setAttribute('data-test-location-requested', 'true'),
    });
  });

  await page.goto('/');
  await expect(page.getByRole('combobox', { name: 'คุณอยากไปเที่ยวที่ไหน?' })).toBeVisible();
  const shortcuts = page.getByRole('navigation', { name: 'ทางลัดวางแผนเที่ยว' });
  await expect(shortcuts.getByRole('link', { name: 'ดูแพลนเที่ยว' })).toHaveAttribute('href', tripPath);
  await expect(shortcuts.getByRole('link', { name: 'AI วางแผนเที่ยว' })).toHaveAttribute('href', '/trip-planner');
  await expect(page.getByRole('link', { name: /เที่ยวกาญจนบุรี 2 วัน 1 คืน ขับรถเอง/ })).toHaveAttribute('href', tripPath);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

  await shortcuts.getByRole('link', { name: 'เที่ยวใกล้ฉัน' }).click();
  await expect(page).toHaveURL(/\/discover\?mode=map$/);
  await expect(page.getByRole('tab', { name: 'ใกล้ฉัน' })).toHaveAttribute('aria-selected', 'true');
  const findNearby = page.getByRole('button', { name: 'ค้นหาใกล้ฉัน' });
  await expect(findNearby).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-test-location-requested');
  await findNearby.click();
  await expect(page.locator('html')).toHaveAttribute('data-test-location-requested', 'true');
  await page.getByRole('button', { name: 'กลับหน้าหลัก' }).click();
  await expect(shortcuts.getByRole('link', { name: 'ดูแพลนเที่ยว' })).toBeVisible();
});

test('English shortcuts and trip recommendation remain available', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('painaidee.language', 'en'));
  await page.goto('/');
  const shortcuts = page.getByRole('navigation', { name: 'Travel planning shortcuts' });
  await expect(shortcuts.getByRole('link', { name: 'See trip plans' })).toHaveAttribute('href', tripPath);
  await expect(shortcuts.getByRole('link', { name: 'Explore nearby' })).toHaveAttribute('href', '/discover?mode=map');
  await expect(page.getByRole('link', { name: /Kanchanaburi in 2 days/ })).toHaveAttribute('hreflang', 'th');
});
