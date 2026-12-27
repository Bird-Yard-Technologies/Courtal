import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The Courts tab and the venue sheet (COURTAL-87). Prism always answers with its one example venue, so the
 * tests answer /me and the venues themselves: the seed's seven venues, whose addresses, links and phones are
 * still being collected (COURTAL-85). The booking details some tests add are made up for the test and use
 * example addresses. Until sign-in exists on the website (COURTAL-54 and 55), the tests set the session
 * cookie.
 */

const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

type Venue = {
  id: string;
  name: string;
  shortName: string;
  sportIds: string[];
  bookingMethod: "online" | "phone" | "mixed";
  bookingNote: string;
  address: string | null;
  bookingUrl: string | null;
  phone: string | null;
};

const venue = (
  id: string,
  name: string,
  shortName: string,
  sportIds: string[],
  bookingMethod: Venue["bookingMethod"],
  bookingNote: string,
): Venue => ({
  id,
  name,
  shortName,
  sportIds,
  bookingMethod,
  bookingNote,
  address: null,
  bookingUrl: null,
  phone: null,
});

/** The seed's venues, sorted by name as the API sorts them. */
const VENUES: Venue[] = [
  venue(
    "unirea",
    "Baza Sportivă Unirea",
    "Unirea",
    ["tennis", "football"],
    "mixed",
    "Tennis online, football by phone",
  ),
  venue("casapadel", "Casa de Padel", "Casa de Padel", ["padel"], "online", "Online, via Playtomic"),
  venue("enjoy", "Clubul de Tenis „Enjoy”", "Enjoy", ["tennis"], "phone", "By phone"),
  venue("cmc", "CMC, teren sintetic", "CMC", ["football"], "phone", "By phone"),
  venue("faget", "Făget Sport Arena", "Făget Sport Arena", ["football"], "phone", "By phone"),
  venue("porumb", "Tenis Club „Ciprian Porumb”", "Ciprian Porumb", ["tennis"], "phone", "By phone"),
  venue("clujana", "Terenuri tenis Clujana", "Clujana", ["tennis"], "online", "Online, card payment"),
];

const full = (v: Venue) => ({
  cityId: "cluj",
  place: null,
  location: null,
  locationSource: null,
  distanceKm: null,
  photos: [],
  courtBooking: null,
  ...v,
});
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

type Server = { listQueries: URLSearchParams[]; venues: Venue[]; failList: boolean };

async function setUp(
  page: Page,
  baseURL: string | undefined,
  changes: { mainSport?: string; venues?: Venue[]; failList?: boolean } = {},
) {
  const server: Server = {
    listQueries: [],
    venues: changes.venues ?? VENUES,
    failList: changes.failList ?? false,
  };
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) =>
    route.fulfill({ json: { ...ME, mainSport: changes.mainSport ?? "all" } }),
  );
  await page.route("**/api/v1/venues?*", async (route: Route) => {
    server.listQueries.push(new URL(route.request().url()).searchParams);
    if (server.failList) return route.fulfill({ status: 500, json: { status: 500, title: "Error" } });
    const query = server.listQueries.at(-1)!;
    const sportId = query.get("sportId") ?? "all";
    const q = fold(query.get("q") ?? "");
    const found = server.venues
      .filter((v) => sportId === "all" || v.sportIds.includes(sportId))
      .filter((v) => fold(v.name).includes(q) || fold(v.shortName).includes(q));
    const from = Number(query.get("cursor") ?? 0);
    const to = from + Number(query.get("limit") ?? 20);
    return route.fulfill({
      json: {
        items: found.slice(from, to).map(full),
        nextCursor: to < found.length ? String(to) : null,
        total: found.length,
      },
    });
  });
  await page.route(/\/api\/v1\/venues\/[^/?]+$/, (route: Route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop()!);
    const found = server.venues.find((v) => v.id === id);
    return found
      ? route.fulfill({ json: full(found) })
      : route.fulfill({ status: 404, json: { status: 404, title: "Venue not found" } });
  });
  return server;
}

const chip = (page: Page, name: string) =>
  page.getByRole("group", { name: "Sport" }).getByRole("button", { name, exact: true });
const search = (page: Page) => page.getByRole("searchbox", { name: "Search a venue" });
const cards = (page: Page) => page.locator("main ul > li");
const venueSheet = (page: Page) => page.locator('dialog[data-sheet="venue"]');
const organiseSheet = (page: Page) => page.locator('dialog[data-sheet="organise"]');

async function openCourts(page: Page, path = "/courts") {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The venues have arrived once the count shows under the title.
  await expect(page.locator("main h1 + p")).toHaveText(/\d/);
}

async function openVenue(page: Page, name: string) {
  await cards(page)
    .getByRole("button", { name: new RegExp(`^${name}`) })
    .click();
  await expect(venueSheet(page)).toHaveAttribute("data-state", "open");
  // Let the sheet finish sliding up.
  await page.waitForTimeout(500);
}

test.describe("Courts tab", () => {
  test("lists the venues in your city, as in the screenshot", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openCourts(page);

    await expect(page.getByRole("heading", { level: 1, name: "Courts" })).toBeVisible();
    await expect(page.getByText("7 venues in Cluj-Napoca")).toBeVisible();
    await expect(search(page)).toHaveAttribute("placeholder", "Search a venue");
    await expect(chip(page, "All")).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(7);

    const clujana = cards(page).nth(6).getByRole("button");
    await expect(clujana).toHaveAccessibleName(/^Terenuri tenis Clujana ?, ?Tennis ?, ?Book online$/);
    await expect(cards(page).nth(0).getByRole("button")).toHaveAccessibleName(
      /^Baza Sportivă Unirea ?, ?Tennis and Football ?, ?Online and phone$/,
    );
    await expect(cards(page).nth(2)).toContainText("Phone only");

    // By name: this player shared no location.
    expect(server.listQueries).toHaveLength(1);
    expect(Object.fromEntries(server.listQueries[0])).toMatchObject({ cityId: "cluj", sort: "name" });

    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("filters by search and sport, ignoring accents", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page);
    await expect(cards(page)).toHaveCount(7);

    await search(page).fill("faget");
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Făget Sport Arena");

    await search(page).fill("");
    await chip(page, "Tennis").click();
    await expect(chip(page, "Tennis")).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(4);
    await search(page).fill("enjoy");
    await expect(cards(page)).toHaveCount(1);

    await chip(page, "Padel").click();
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "No venue found" })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "No padel venues yet" })).toBeVisible();
    await search(page).fill("");
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Casa de Padel");

    // The total stays the city's.
    await expect(page.getByText("7 venues in Cluj-Napoca")).toBeVisible();
  });

  test("draws no clear button of the browser's own in the search box", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page);
    await search(page).fill("stadion");

    // Chrome's clear button is blue and Safari's grey, at the right end of the field. With a short word typed,
    // that end of the field must be plain white.
    const png = (await search(page).screenshot()).toString("base64");
    const stray = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data: pixels, width, height } = context.getImageData(0, 0, image.width, image.height);
      let count = 0;
      // The middle of the right quarter, where a clear button sits, clear of the box's edges.
      for (let y = Math.floor(height * 0.25); y < height * 0.75; y++) {
        for (let x = Math.floor(width * 0.75); x < width; x++) {
          const i = (y * width + x) * 4;
          const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
          if (r < 235 || g < 235 || b < 235) count++;
        }
      }
      return count;
    }, png);
    expect(stray).toBe(0);
  });

  test("says when nothing matches and offers to organise a game", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page);

    await search(page).fill("stadion");
    await expect(page.getByRole("heading", { level: 2, name: "No venue found" })).toBeVisible();
    await expect(page.getByText("Start a game and pick the place with your players.")).toBeVisible();
    await expectLayoutOk(page);

    await chip(page, "Basketball").click();
    await expect(page.getByRole("heading", { level: 2, name: "No basketball venues yet" })).toBeVisible();
    await page.getByRole("button", { name: "Organise a game" }).click();

    // As the prototype: Organise opens on the sport, to find a court later.
    await expect(organiseSheet(page)).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(/\?sheet=organise:find_later:basketball$/);
    const s = organiseSheet(page);
    await expect(
      s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Basketball" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      s.getByRole("radiogroup", { name: "Court" }).getByRole("radio", { name: "Find one later" }),
    ).toBeChecked();
  });

  test("starts the chips on your main sport", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { mainSport: "football" });
    await openCourts(page);
    await expect(chip(page, "Football")).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(3);
  });

  test("says when the venues could not be loaded", async ({ page, baseURL }) => {
    await setUp(page, baseURL, { failList: true });
    await page.goto("/courts");
    await expect(page.getByText("The venues could not be loaded.")).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Organise a game" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expectLayoutOk(page);
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page);

    await search(page).focus();
    await page.keyboard.type("clujana");
    await page.keyboard.press("Enter");
    await expect(cards(page)).toHaveCount(1);

    await chip(page, "Tennis").focus();
    await page.keyboard.press("Enter");
    await expect(chip(page, "Tennis")).toHaveAttribute("aria-pressed", "true");

    await cards(page).getByRole("button").focus();
    await page.keyboard.press("Enter");
    await expect(venueSheet(page)).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(venueSheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/courts$/);
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("shows the tab in Romanian", async ({ page, baseURL }) => {
      await setUp(page, baseURL);
      await openCourts(page);
      await expect(page.getByRole("heading", { level: 1, name: "Terenuri" })).toBeVisible();
      await expect(page.getByText("7 baze sportive în Cluj-Napoca")).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "Caută o bază sportivă" })).toBeVisible();
      await expect(
        page.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Toate" }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(cards(page).nth(0)).toContainText("Tenis și Fotbal");
      await expect(cards(page).nth(0)).toContainText("Online și telefonic");
      await expect(cards(page).nth(6)).toContainText("Rezervare online");
      await expectLayoutOk(page);
    });
  });
});

test.describe("Venue sheet", () => {
  test("shows the venue and how it takes bookings, as in the screenshot", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page);
    await openVenue(page, "Terenuri tenis Clujana");

    const s = venueSheet(page);
    await expect(page).toHaveURL(/\?sheet=venue:clujana$/);
    await expect(s).toHaveAccessibleName("Terenuri tenis Clujana");
    await expect(s.locator("p", { hasText: "Terenuri tenis Clujana" })).toBeVisible();
    await expect(s.getByText("Book online")).toBeVisible();
    await expect(s.getByRole("list", { name: "Sport" }).getByRole("listitem")).toHaveText(["Tennis"]);
    await expect(s.getByRole("term")).toHaveText(["Booking"]);
    await expect(s.getByRole("definition")).toHaveText(["Online, card payment"]);
    // The booking page is not known yet: no button rather than a broken one.
    await expect(s.getByRole("link")).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Organise a game here" })).toBeVisible();

    await expectLayoutOk(page, { within: "dialog[open]" });
    const results = await new AxeBuilder({ page }).exclude('nav[aria-label="Main"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("opens the booking page in a new tab when it is known", async ({ page, baseURL }) => {
    const venues = VENUES.map((v) =>
      v.id === "clujana" ? { ...v, bookingUrl: "https://example.com/clujana", address: "Str. Exemplu 1" } : v,
    );
    await setUp(page, baseURL, { venues });
    await openCourts(page);
    await expect(cards(page).nth(6)).toContainText("Tennis, Str. Exemplu 1");
    await openVenue(page, "Terenuri tenis Clujana");

    const s = venueSheet(page);
    await expect(s.getByRole("term")).toHaveText(["Booking", "Address"]);
    await expect(s.getByRole("definition")).toHaveText(["Online, card payment", "Str. Exemplu 1"]);
    const link = s.getByRole("link", { name: /^Open booking page ?, opens in a new tab$/ });
    await expect(link).toHaveAttribute("href", "https://example.com/clujana");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(s.getByRole("link", { name: "Call venue" })).toHaveCount(0);
    await expectLayoutOk(page, { within: "dialog[open]" });
  });

  test("calls a phone venue when its number is known", async ({ page, baseURL }) => {
    const venues = VENUES.map((v) => (v.id === "faget" ? { ...v, phone: "0264 000 000" } : v));
    await setUp(page, baseURL, { venues });
    await openCourts(page);
    await openVenue(page, "Făget Sport Arena");

    const s = venueSheet(page);
    await expect(s.getByText("Phone only")).toBeVisible();
    await expect(s.getByRole("link", { name: "Call venue" })).toHaveAttribute("href", "tel:0264000000");
    await expect(s.getByRole("link", { name: /Open booking page/ })).toHaveCount(0);

    // Without the number, there is no button.
    await page.keyboard.press("Escape");
    await expect(venueSheet(page)).toHaveCount(0);
    await openVenue(page, "CMC, teren sintetic");
    await expect(venueSheet(page).getByRole("link")).toHaveCount(0);
  });

  test("Organise a game here opens Organise with the venue picked", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page);
    await chip(page, "Football").click();
    await openVenue(page, "Baza Sportivă Unirea");
    await expect(page).toHaveURL(/\?sheet=venue:unirea:football$/);
    // The filter's court image and sport.
    await venueSheet(page).getByRole("button", { name: "Organise a game here" }).click();

    // Organise takes the venue sheet's place, on the filter's sport, with a court.
    await expect(organiseSheet(page)).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(/\?sheet=organise:have:football:unirea$/);
    await expect(venueSheet(page)).toHaveCount(0);
    const s = organiseSheet(page);
    await expect(
      s.getByRole("group", { name: "Sport" }).getByRole("button", { name: "Football" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      s.getByRole("radiogroup", { name: "Court" }).getByRole("radio", { name: "I have a court" }),
    ).toBeChecked();
    await expect(s.getByRole("combobox", { name: "Venue" })).toHaveValue("Baza Sportivă Unirea");

    // Closing Organise goes back to the tab, not to the venue sheet.
    await page.keyboard.press("Escape");
    await expect(organiseSheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/courts$/);
  });

  test("starts Organise on the venue's first sport without a filter", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page);
    await openVenue(page, "Baza Sportivă Unirea");
    await venueSheet(page).getByRole("button", { name: "Organise a game here" }).click();
    await expect(page).toHaveURL(/\?sheet=organise:have:tennis:unirea$/);
    await expect(organiseSheet(page).getByRole("combobox", { name: "Venue" })).toHaveValue(
      "Baza Sportivă Unirea",
    );
  });

  test("opens from a link, and says when the venue does not exist", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await openCourts(page, "/courts?sheet=venue:faget");
    await expect(venueSheet(page)).toHaveAttribute("data-state", "open");
    await expect(venueSheet(page)).toHaveAccessibleName("Făget Sport Arena");
    await expect(venueSheet(page).getByRole("definition")).toHaveText(["By phone"]);

    await openCourts(page, "/courts?sheet=venue:nowhere");
    await expect(venueSheet(page)).toHaveAttribute("data-state", "open");
    await expect(venueSheet(page).getByText("This venue could not be loaded.")).toBeVisible();
    await expect(venueSheet(page).getByRole("button", { name: "Organise a game here" })).toHaveCount(0);
  });

  test.describe("in a Romanian browser", () => {
    test.use({ locale: "ro-RO" });

    test("shows the sheet in Romanian", async ({ page, baseURL }) => {
      const venues = VENUES.map((v) =>
        v.id === "clujana" ? { ...v, bookingUrl: "https://example.com/c" } : v,
      );
      await setUp(page, baseURL, { venues });
      await openCourts(page);
      await cards(page).nth(6).getByRole("button").click();
      const s = venueSheet(page);
      await expect(s).toHaveAttribute("data-state", "open");
      await expect(s.getByRole("term")).toHaveText(["Rezervare"]);
      await expect(
        s.getByRole("link", { name: /^Deschide pagina de rezervare ?, se deschide într-o filă nouă$/ }),
      ).toBeVisible();
      await expect(s.getByRole("button", { name: "Organizează un meci aici" })).toBeVisible();
      await expectLayoutOk(page, { within: "dialog[open]" });
    });
  });
});
