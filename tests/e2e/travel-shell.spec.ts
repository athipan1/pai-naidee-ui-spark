import { test, expect } from "@playwright/test";
import { mockDiscovery } from "./fixtures/mock-discovery";

const places = Array.from({ length: 6 }, (_, i) => ({
  id: "falls-" + i,
  name: "Waterfall " + i,
  nameLocal: "น้ำตกแห่งที่ " + (i + 1),
  province: "กาญจนบุรี",
  provinceEn: "Kanchanaburi",
  category: "Nature",
  image: "/placeholder-attraction.svg",
  rating: 0,
  reviewCount: 0,
  description: "สถานที่ท่องเที่ยว",
  tags: [],
  images: [],
  coordinates: { lat: 14, lng: 99 },
}));
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://fonts.googleapis.com/**", (r) => r.abort());
  await page.route("**/api/media/**", (r) => r.abort());
  await page.route("**/api/places**", async (r) => {
    if (await mockDiscovery(r, places)) return;
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("/facets"))
      return r.fulfill({
        json: {
          categories: ["Beach", "Temple", "Nature", "attraction"],
          provinces: ["กาญจนบุรี"],
        },
      });
    if (path.endsWith("/suggest"))
      return r.fulfill({ json: { suggestions: places } });
    const place = places.find((p) => path.endsWith("/" + p.id));
    return r.fulfill({
      json: place || {
        attractions: places,
        total: places.length,
        page: 1,
        limit: 10,
      },
    });
  });
});

test("all six suggestions stay reachable, including the last item with the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 568 });
  await page.goto("/");
  const input = page.getByRole("combobox");
  await input.fill("น้ำตก");
  const options = page.getByRole("option");
  await expect(options).toHaveCount(6);
  await input.press("ArrowUp");
  await expect(options.last()).toHaveAttribute("aria-selected", "true");
  await expect(options.last()).toBeInViewport({ ratio: 0.95 });
  await input.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await input.fill("น้ำตกแ");
  await expect(options).toHaveCount(6);
  for (let i = 0; i < 6; i++) await input.press("ArrowDown");
  await expect(options.last()).toBeInViewport({ ratio: 0.95 });
  await input.press("Enter");
  await expect(page).toHaveURL(/attraction\/falls-5$/);
});

test("touch or click selects a result below the previous hero boundary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("combobox").fill("น้ำตก");
  const option = page.getByRole("option").last();
  await expect(option).toBeInViewport({ ratio: 0.95 });
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await option.tap();
  else await option.click();
  await expect(page).toHaveURL(/attraction\/falls-5$/);
});

test("all categories, theme and history retain the selected province", async ({
  page,
}) => {
  await page.goto("/discover?prov=" + encodeURIComponent("กาญจนบุรี"));
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "ทุกหมวด" }).click();
  const category = page.getByRole("button", {
    name: "สถานที่ท่องเที่ยว",
    exact: true,
  });
  await category.click();
  await expect(category).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/cat=attraction/);
  expect(new URL(page.url()).searchParams.get("prov")).toBe("กาญจนบุรี");
  await page.goBack();
  await expect(category).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(
    page.getByRole("searchbox", { name: "Search places" })
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("home and feed have one h1, readable results and an unambiguous navigation at every breakpoint", async ({
  page,
}) => {
  for (const path of ["/", "/discover"]) {
    await page.goto(path);
    await expect(page.getByTestId("attraction-card").first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    for (const width of [320, 360, 390, 412, 767, 768, 1023, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(width);
      await expect(page.locator("nav.fixed.bottom-0")).toBeVisible({
        visible: width < 1024,
      });
      await expect(page.locator(".travel-links")).toBeVisible({
        visible: width >= 1024,
      });
      if (width === 390) {
        const title = page.getByTestId("attraction-card").first().locator("h3");
        const rect = await title.boundingBox();
        expect(rect!.y + rect!.height).toBeLessThan(844 - 72);
      }
    }
    expect(
      await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (a) =>
                a instanceof CSSAnimation &&
                ["bounce", "pulse", "float"].includes(a.animationName)
            ).length
      )
    ).toBe(0);
  }
});

test("English menu fits a small screen, dismisses with Escape and opens Discover", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to English" }).click();
  const trigger = page.getByRole("button", { name: "Open menu" });
  await expect(trigger).toBeInViewport({ ratio: 1 });
  await trigger.focus();
  await trigger.press("Enter");
  const menu = page.getByRole("navigation", { name: "Main menu" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await menu.getByRole("link", { name: "Discover", exact: true }).click();
  await expect(page).toHaveURL(/\/discover$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Discover" })
  ).toBeVisible();
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "Open menu" })).toBeInViewport({
    ratio: 1,
  });
});
