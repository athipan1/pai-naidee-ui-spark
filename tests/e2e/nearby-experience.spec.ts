import { test, expect, type Page } from "@playwright/test";

const path = "/discover?mode=map";
const destinations = Array.from({ length: 6 }, (_, i) => ({
  id: "near-" + i,
  name: "Place " + i,
  nameLocal: "สถานที่ " + i,
  province: "กาญจนบุรี",
  provinceEn: "Kanchanaburi",
  category: "History",
  rating: 0,
  reviewCount: 0,
  tags: [],
  description: "สถานที่ตัวอย่าง",
  descriptionEn: "Example",
  image: "",
  images: [],
  distanceKm: 0.1 + i / 10,
  coordinates: { lat: 14.041, lng: 99.504 + (i < 2 ? 0 : i * 0.002) },
}));
async function setup(page: Page, lang = "en") {
  const calls: URL[] = [];
  await page.addInitScript((language) => {
    localStorage.setItem("painaidee.language", language);
    let requests = 0;
    Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
      configurable: true,
      value: (done: PositionCallback) => {
        document.documentElement.dataset.gps = String(++requests);
        done({
          coords: { latitude: 14.04121, longitude: 99.50391 },
        } as GeolocationPosition);
      },
    });
  }, lang);
  await page.route("**/api/places**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/nearby")) {
      if (!url.searchParams.has("excludeId")) calls.push(url);
      return route.fulfill({
        json: {
          attractions: destinations,
          center: { lat: 14.041, lng: 99.504 },
          radiusKm: Number(url.searchParams.get("radiusKm")),
          hasMore: true,
        },
      });
    }
    const match = destinations.find((p) => url.pathname.endsWith("/" + p.id));
    return route.fulfill({
      json: match ?? { attractions: [], page: 1, limit: 20, total: 0 },
    });
  });
  await page.route(/https:\/\/(?:\w+\.)?tile\.openstreetmap\.org\//, (route) =>
    route.abort()
  );
  return calls;
}

test("Nearby shows cards before Leaflet and restores selection and camera on return", async ({
  page,
}) => {
  const calls = await setup(page);
  await page.goto(path);
  await expect(page.getByLabel("Radius", { exact: true })).toHaveValue("25");
  await expect(page.locator("html")).not.toHaveAttribute("data-gps");
  await page.selectOption("#nearby-radius", "10");
  await expect(page.getByText("First 6 places")).toBeVisible();
  const leaflet = page.getByTestId("nearby-results-map");
  await expect(leaflet).toHaveCount(0);
  await page
    .getByRole("button", { name: "Show on map Place 2", exact: true })
    .click();
  await expect(leaflet).toBeVisible();
  await expect(page.getByText(/Map tiles unavailable/)).toBeVisible();
  await expect(leaflet.locator(".is-active")).toHaveAttribute(
    "title",
    /Place 2/
  );
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  const selected = leaflet.locator(".is-active");
  const coords = await selected.boundingBox();
  await page
    .getByRole("link", { name: /Place 2.*0\.3 km.*View details/ })
    .click();
  await expect(page).toHaveURL(/attraction\/near-2$/);
  await expect(
    page.getByRole("heading", { name: "Place 2", exact: true, level: 1 })
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/discover\?mode=map$/);
  await expect(page.locator("#nearby-radius")).toHaveValue("10");
  await expect(selected).toHaveAttribute("title", /Place 2/);
  await expect
    .poll(async () => Math.abs((await selected.boundingBox())!.x - coords!.x))
    .toBeLessThan(5);
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /Place 2.*0\.3 km.*View details/ })
  ).toBeInViewport();
  await expect(leaflet).toHaveCount(0);
  expect(calls.map((c) => c.searchParams.get("radiusKm"))).toEqual(["10"]);
  await expect(page.locator("html")).toHaveAttribute("data-gps", "1");
});

test("Overlapping pins have a chooser and mobile swipe has button alternatives", async ({
  page,
}) => {
  const calls = await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  await page.getByRole("button", { name: "Find near me" }).click();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  const group = page.locator(".group-pin").first();
  await expect(group).toHaveAttribute("title", "2 nearby places");
  await group.click();
  await group.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Place 1", exact: true }).click();
  await expect(dialog).toBeHidden();
  const card = page.locator(".near-rail");
  await expect(card.getByRole("heading")).toHaveText("Place 1");
  await card.getByRole("button", { name: "Next place" }).click();
  await expect(card.getByRole("heading")).toHaveText("Place 2");
  if (
    await page.evaluate(
      () => typeof Touch === "function" && typeof TouchEvent === "function"
    )
  ) {
    await card.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 300, clientY: 300 }],
    });
    await card.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: 100, clientY: 300 }],
    });
  } else {
    // Desktop Firefox does not expose a Touch constructor. Exercise the same
    // React handlers with synthetic events containing the two coordinates.
    await card.evaluate((el) => {
      el.dispatchEvent(
        Object.assign(new Event("touchstart", { bubbles: true }), {
          touches: [{ clientX: 300, clientY: 300 }],
        })
      );
      el.dispatchEvent(
        Object.assign(new Event("touchend", { bubbles: true }), {
          changedTouches: [{ clientX: 100, clientY: 300 }],
        })
      );
    });
  }
  await expect(card.getByRole("heading")).toHaveText("Place 3");
  await page.getByRole("button", { name: "Fit all results" }).click();
  await page
    .getByRole("button", { name: "Recenter on approximate location" })
    .click();
  await page.selectOption("#nearby-radius", "50");
  await expect.poll(() => calls.length).toBe(2);
  await expect(page.locator("html")).toHaveAttribute("data-gps", "1");
  expect(calls[0].searchParams.get("lat")).toBe("14.041");
  expect(calls[0].searchParams.get("lng")).toBe("99.504");
  expect(page.url()).not.toContain("14.041");
});

test("Keyboard opens a group and can select an overlapping location", async ({
  page,
}) => {
  await setup(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Find near me" }).press("Enter");
  await page.getByRole("button", { name: "Map", exact: true }).press("Space");
  const group = page
    .getByRole("button", { name: "2 nearby places", exact: true })
    .first();
  await group.press("Enter");
  await group.press("Space");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Place 1", exact: true })
    .press("Enter");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    page.locator(".near-card[data-active=true]:visible h3")
  ).toHaveText("Place 1");
});

test("Thai dark mode and responsive layout survive map resize and exit during zoom", async ({
  page,
}) => {
  await setup(page, "th");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(path);
  await page.getByRole("button", { name: "ค้นหาใกล้ฉัน" }).click();
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  for (const w of [320, 375, 390, 412, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width: w, height: 844 });
    for (const name of ["รายการ", "แผนที่"]) {
      await page.getByRole("button", { name, exact: true }).click();
      if (name === "แผนที่")
        await expect(page.locator(".near-marker").first()).toBeAttached();
      await expect
        .poll(() =>
          page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        )
        .toBe(0);
    }
  }
  await page.getByRole("button", { name: "ขยายแผนที่", exact: true }).click();
  await page.getByRole("tab", { name: "ค้นหา", exact: true }).click();
  await expect(page.locator(".near-marker")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Empty results expand one step and recover from a server error without more GPS calls", async ({
  page,
}) => {
  await setup(page);
  let recover = false;
  await page.route("**/api/places/nearby?**", (route) => {
    const r = new URL(route.request().url()).searchParams.get("radiusKm");
    if (r === "5")
      return route.fulfill({ json: { attractions: [], radiusKm: 5 } });
    if (!recover)
      return route.fulfill({ status: 400, json: { error: "test" } });
    return route.fallback();
  });
  await page.goto(path);
  await page.selectOption("#nearby-radius", "5");
  await page.getByRole("button", { name: /Expand search radius/ }).click();
  await expect(page.locator("#nearby-radius")).toHaveValue("10");
  await expect(page.getByRole("alert")).toContainText("Could not load");
  recover = true;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".near-items li")).toHaveCount(6);
  await expect(page.locator("html")).toHaveAttribute("data-gps", "1");
});

test("Missing or invalid linked locations never request GPS or load the catalogue", async ({
  page,
}) => {
  await setup(page);
  let all = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/places") all++;
  });
  await page.route("**/api/places/missing", (route) =>
    route.fulfill({ status: 404, json: {} })
  );
  await page.route("**/api/places/no-point", (route) =>
    route.fulfill({
      json: { ...destinations[0], id: "no-point", coordinates: null },
    })
  );
  await page.goto(path + "&id=missing");
  await expect(page.getByRole("alert")).toContainText("Place not found");
  await page.goto(path + "&id=no-point");
  await expect(page.getByText("No places with map coordinates.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Place 0" })).toBeVisible();
  await expect(page.locator(".leaflet-container")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-gps");
  expect(all).toBe(0);
});

test("All five radii share one location request without persistent coordinates", async ({
  page,
}) => {
  const calls = await setup(page);
  const radii = ["5", "10", "25", "50", "100"];
  await page.goto(path);
  for (const radius of radii) {
    await page.selectOption("#nearby-radius", radius);
    await expect(page.locator(".near-items li")).toHaveCount(6);
    await expect(
      page.getByText(new RegExp("within " + radius + " km"))
    ).toBeAttached();
  }
  expect(calls.map((url) => url.searchParams.get("radiusKm"))).toEqual(radii);
  await expect(page.locator("html")).toHaveAttribute("data-gps", "1");
  const stored = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage, location.href, history.state])
  );
  expect(stored).not.toMatch(/14\.041|99\.50[34]/);
});

test("Distant first result stays inside a small map on opening", async ({
  page,
}) => {
  await setup(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("**/api/places/nearby?**", (route) =>
    route.fulfill({
      json: {
        attractions: [
          {
            ...destinations[0],
            distanceKm: 76,
            coordinates: { lat: 14.041, lng: 100.2 },
          },
        ],
        radiusKm: 100,
        center: { lat: 14.041, lng: 99.504 },
      },
    })
  );
  await page.goto(path);
  await page.selectOption("#nearby-radius", "100");
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.locator(".near-marker")).toBeInViewport({ ratio: 0.95 });
});
