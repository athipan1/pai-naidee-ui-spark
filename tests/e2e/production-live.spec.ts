import { test, expect } from '@playwright/test';

// These exercises use the actual Production frontend + Railway backend.
// Only the browser geolocation is fixed for a reproducible Bangkok search.
test('visitor searches and opens a published place without mock APIs', async ({ page }) => {
  // The public site starts in Thai for new visitors. Verify the localized label,
  // not an English alias that is present in the database but not displayed.
  await page.addInitScript(() => localStorage.setItem('painaidee.language', 'th'));
  await page.goto('/discover?mode=search&q=Wat');
  await expect(page.getByRole('button', { name: /วัดอรุณราชวราราม/ }).first()).toBeVisible({ timeout: 20_000 });
  await page.goto('/attraction/curated-wat-arun');
  await expect(page.getByRole('heading', { level: 1, name: 'วัดอรุณราชวราราม' })).toBeVisible();
  await expect(page.getByText('เครดิตภาพและแหล่งข้อมูล')).toBeVisible();
  await expect(page.getByText(/Error: ไม่พบข้อมูล/)).toHaveCount(0);
});

test('real map and geolocation search return places from Railway', async ({ browser }) => {
  const context = await browser.newContext({
    geolocation: { latitude: 13.74361, longitude: 100.48889 },
    permissions: ['geolocation'],
  });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('painaidee.language', 'th'));
  const responses: number[] = [];
  page.on('response', response => {
    if (response.url().includes('/api/places/nearby')) responses.push(response.status());
  });
  try {
    await page.goto('/discover?mode=map');
    await expect(page.getByTestId('real-attractions-map')).toBeVisible();
    await page.getByRole('button', { name: /Find near me|ค้นหาใกล้ฉัน/ }).click();
    await expect(page.locator('[data-testid="real-attractions-map"] ul li a').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/พบ [1-9]\d* สถานที่ในฐานข้อมูลภายใน 25 กม\./)).toBeVisible();
    expect(responses).toContain(200);
  } finally {
    await context.close();
  }
});

test('mobile visitor can browse without horizontal overflow and see a loaded destination photo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(392);

  // Scope to a published destination card, not a transient image elsewhere on
  // the home page. Re-resolve the image on every poll because the live feed
  // can replace DOM nodes while data is loading (especially on WebKit).
  const firstPlacePhoto = page.getByTestId('attraction-card').first().locator('img[alt]').first();
  await expect(firstPlacePhoto).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => firstPlacePhoto.evaluateAll(images => {
    const img = images[0] as HTMLImageElement | undefined;
    if (!img || !img.isConnected) return false;
    img.scrollIntoView({ block: 'center', inline: 'nearest' });
    return img.complete && img.naturalWidth > 0;
  }), { timeout: 20_000 }).toBe(true);
  await expect(firstPlacePhoto).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(392);

  // Explicit catalogue mode works both before and after integrated discovery is deployed.
  await page.goto('/discover?mode=search&browse=all');
  await expect(page.getByRole('button', { name: /Map view|มุมมองแผนที่/ })).toBeVisible();
});


for (const viewport of [
  { label: 'desktop', width: 1280, height: 800 },
  { label: 'mobile', width: 390, height: 844 },
]) {
  test(`Chon Buri temple live UI shows exactly one card on ${viewport.label}`, async ({ page }, testInfo) => {
    const id = 'tat-2015120421550718075';
    const name = 'วัดเขาบ่อกวางทอง';
    const backend = 'painaidee-api-production.up.railway.app';
    const responseCodes: number[] = [];

    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.addInitScript(() => localStorage.setItem('painaidee.language', 'th'));
    page.on('response', response => {
      if (new URL(response.url()).hostname === backend &&
          new URL(response.url()).pathname === '/api/places') {
        responseCodes.push(response.status());
      }
    });
    await page.goto('/discover?mode=search&q=' + encodeURIComponent(name));
    const resultCards = page.locator('[data-testid="attraction-card"]');
    const templeCard = resultCards.filter({ has: page.getByRole('heading', { name, exact: true }) });

    await expect(templeCard).toHaveCount(1, { timeout: 30_000 });
    await expect(resultCards).toHaveCount(1);
    await expect(templeCard).toBeVisible();
    expect(responseCodes).toContain(200);

    await page.screenshot({
      path: `test-results/chonburi-temple-${testInfo.project.name.replaceAll(' ', '-')}-${viewport.label}.png`,
      fullPage: true,
    });

    await templeCard.getByRole('button', { name: 'ดูรายละเอียด', exact: true }).click();
    await expect(page).toHaveURL(new RegExp('/attraction/' + id + '$'));
    await expect(page.getByRole('heading', { level: 1, name, exact: true }))
      .toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Error: ไม่พบข้อมูล/)).toHaveCount(0);
  });
}
