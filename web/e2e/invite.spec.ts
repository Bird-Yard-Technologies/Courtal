import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { tabTo } from "./keyboard";
import { expectLayoutOk } from "./layout";
import { setUp } from "./session-backend";

/*
 * The public invite page, /g/{code} (COURTAL-63): what the organiser's friends open from WhatsApp.
 *
 * The page is rendered on the server from the mock server's one example: Fotbal 6v6 at Făget Sport Arena
 * on Saturday 12 December 2026 at 19:00, four positions, joined straight away. A signed-in browser reads
 * the invite again, and the tests answer that call to show other games. The browser's clock is set before
 * the example game, which the page would otherwise call over.
 */

const CODE = "7KQ2";
const BEFORE = new Date("2026-12-10T08:00:00Z");

const example = {
  code: CODE,
  status: "scheduled",
  title: "Football 6v6",
  sportId: "football",
  formatId: "6v6",
  organiserFirstName: "Andrei",
  venueName: "Făget Sport Arena",
  levelId: "int",
  court: "have",
  startsAt: "2026-12-12T17:00:00Z",
  lengthMinutes: 90,
  candidateDays: [] as string[],
  timeWindowIds: [] as string[],
  positionsEnabled: true,
  linkJoin: "instant",
  openPositions: [
    { positionId: "gk", open: 1 },
    { positionId: "def", open: 3 },
    { positionId: "mid", open: 2 },
    { positionId: "fwd", open: 3 },
  ] as { positionId: string | null; open: number }[],
  players: [{ firstName: "Andrei", positionId: "gk" as string | null }],
  myStatus: null as string | null,
  gameId: null as string | null,
  groupMember: false,
};
const GAME_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
type Invite = typeof example;

const later: Partial<Invite> = {
  title: "Tennis doubles",
  sportId: "tennis",
  formatId: "doubles",
  venueName: "",
  court: "find_later",
  startsAt: null as unknown as string,
  candidateDays: ["2026-12-12", "2026-12-13"],
  timeWindowIds: ["evening", "morning"],
  positionsEnabled: false,
  openPositions: [{ positionId: null, open: 3 }],
};

const problem = (type: string, status: number) => ({
  status,
  contentType: "application/problem+json",
  body: JSON.stringify({ type: `https://courtal.app/problems/${type}`, title: type, status }),
});

/** Marks the browser as signed in, as it is after signing in on this website. */
async function signedIn(page: Page, baseURL: string | undefined) {
  await page.context().addCookies([{ name: "courtal_signed_in", value: "1", url: baseURL! }]);
}

/** Answers the browser's own reading of the invite, the one a signed-in visitor makes. */
async function answerInvite(page: Page, invite: () => Partial<Invite>) {
  await page.route(`**/api/v1/public/invites/${CODE}`, (route) =>
    route.fulfill({ json: { ...example, ...invite() } }),
  );
}

type Join = { bodies: unknown[] };
type Fulfil = NonNullable<Parameters<Route["fulfill"]>[0]>;

/** Answers Join, and remembers what was sent. */
async function answerJoin(page: Page, answer: () => Fulfil): Promise<Join> {
  const join: Join = { bodies: [] };
  await page.route(`**/api/v1/invites/${CODE}/join`, async (route) => {
    join.bodies.push(route.request().postDataJSON());
    await route.fulfill(answer());
  });
  return join;
}

const joined = (status: "accepted" | "requested", positionId: string | null) => ({
  json: { gameId: GAME_ID, status, positionId },
});

async function openInvite(page: Page, path = `/g/${CODE}`) {
  await page.clock.install({ time: BEFORE });
  await page.goto(path);
}

const spots = (page: Page) => page.getByRole("group", { name: "Pick your spot" });
const joinButton = (page: Page) => page.getByRole("button", { name: "Join game" });
/** What went wrong with joining. Inside the page: Next has an alert of its own, for route changes. */
const problemLine = (page: Page) => page.getByRole("main").getByRole("alert");

test.describe("The invite page, signed out", () => {
  test.use({ signedIn: false });

  test("shows who invited you, the game and the spots, as in the screenshot", async ({ page }) => {
    await openInvite(page);
    await expect(page.getByRole("img", { name: "Courtal" })).toBeVisible();
    await expect(page.getByText("Andrei invited you")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fotbal 6v6");
    await expect(page.getByText("Saturday 12 Dec, 19:00-20:30")).toBeVisible();
    await expect(page.getByText("Făget Sport Arena, Intermediate")).toBeVisible();

    await expect(spots(page).getByRole("radio")).toHaveCount(4);
    for (const name of ["Goalkeeper 1 open", "Defender 3 open", "Midfielder 2 open", "Forward 3 open"]) {
      await expect(spots(page).getByRole("radio", { name })).not.toBeChecked();
    }
    // No name to type: joining needs an account (decision D2).
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(joinButton(page)).toBeDisabled();

    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("is in Romanian for a Romanian browser", async ({ page }) => {
    await openInvite(page, `/ro/g/${CODE}`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ro");
    await expect(page.getByText("Andrei te-a invitat")).toBeVisible();
    await expect(page.getByText("Sâmbătă 12 dec, 19:00-20:30")).toBeVisible();
    await expect(page.getByText("Făget Sport Arena, Mediu")).toBeVisible();
    const group = page.getByRole("group", { name: "Alege-ți locul" });
    await expect(group.getByRole("radio", { name: "Portar 1 liber" })).toBeVisible();
    await expect(group.getByRole("radio", { name: "Fundaș 3 libere" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Intră în meci" })).toBeDisabled();
    await expectLayoutOk(page);
  });

  test("gives link previews a title, a description and the court image", async ({ request, baseURL }) => {
    // WhatsApp reads the page without running scripts: the tags must be in the head it is sent.
    const response = await request.get(`/g/${CODE}`, { headers: { "User-Agent": "WhatsApp/2.23.20.0" } });
    expect(response.status()).toBe(200);
    const html = await response.text();
    const head = html.slice(0, html.indexOf("</head>"));
    const tag = (property: string) =>
      head.match(new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)"`))?.[1];

    expect(head).toContain("<title>Fotbal 6v6, Saturday at 19:00. Who&#x27;s in?</title>");
    expect(tag("og:title")).toBe("Fotbal 6v6, Saturday at 19:00. Who&#x27;s in?");
    expect(tag("og:description")).toBe(
      "At Făget Sport Arena, intermediate level. Need 1 goalkeeper, 3 defenders, 2 midfielders and 3 forwards.",
    );
    expect(tag("description")).toBe(tag("og:description"));
    expect(tag("og:url")).toBe(`${baseURL}/g/${CODE}`);
    expect(tag("og:site_name")).toBe("Courtal");
    expect(tag("twitter:card")).toBe("summary_large_image");
    // Invite pages are private: search engines are told not to list them.
    expect(tag("robots")).toBe("noindex, nofollow");

    const image = tag("og:image");
    expect(image).toMatch(new RegExp(`^${baseURL}/_next/static/media/football\\..+\\.jpg$`));
    const picture = await request.get(image!);
    expect(picture.status()).toBe(200);
    expect(picture.headers()["content-type"]).toBe("image/jpeg");

    // The page itself is in the HTML too, for phones on slow connections.
    expect(html).toContain("Andrei invited you");
    expect(html).toContain("Pick your spot");
  });

  test("writes the link preview in Romanian for a Romanian reader", async ({ request }) => {
    const response = await request.get(`/g/${CODE}`, {
      headers: { "User-Agent": "WhatsApp/2.23.20.0", "Accept-Language": "ro-RO,ro;q=0.9" },
    });
    const html = await response.text();
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain('property="og:title" content="Fotbal 6v6, sâmbătă la 19:00. Cine vine?"');
    expect(head).toContain('property="og:locale" content="ro_RO"');
  });

  test("sends you to create an account, then back, and joins with the spot you picked", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    const join = await answerJoin(page, () => joined("accepted", "def"));
    await openInvite(page);

    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    await expect(joinButton(page)).toBeEnabled();
    await joinButton(page).click();

    // Create account opens at once, and remembers the page and the spot.
    await expect(page).toHaveURL(`/welcome?next=${encodeURIComponent(`/g/${CODE}?spot=def`)}&sheet=signup`);
    expect(join.bodies).toEqual([]);
    const sheet = page.locator('dialog[data-sheet="signup"]');
    await expect(sheet).toHaveAttribute("data-state", "open");
    await sheet.getByRole("textbox", { name: "First name" }).fill("Ana");
    await sheet.getByRole("textbox", { name: "Email" }).fill("ana.pop@example.com");
    await sheet.getByRole("textbox", { name: "Password" }).fill("correct-horse-battery");
    await sheet.getByRole("button", { name: "Continue", exact: true }).click();

    // They asked to join before signing up, so it goes on by itself (COURTAL-422).
    await expect(page).toHaveURL(`/g/${CODE}?spot=def`);
    await expect(page.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
    await expect(page.getByText("Saturday 12 Dec, 19:00-20:30")).toHaveCount(2);
    expect(join.bodies).toEqual([{ positionId: "def" }]);
    await expect(spots(page)).toHaveCount(0);
    await expect(joinButton(page)).toHaveCount(0);

    const calendar = page.getByRole("link", { name: "Add to calendar" });
    await expect(calendar).toHaveAttribute("href", `/api/v1/public/invites/${CODE}/calendar.ics`);
    await expect(calendar).toHaveAttribute("download", "");
    await expect(page.getByRole("link", { name: "Open in Google Maps" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=F%C4%83get%20Sport%20Arena%2C%20Cluj-Napoca",
    );

    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("does not join somebody who signed in without tapping Join", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    const join = await answerJoin(page, () => joined("accepted", "def"));
    await signedIn(page, baseURL);
    const read = page.waitForResponse(`**/api/v1/public/invites/${CODE}`);
    await openInvite(page, `/g/${CODE}?spot=def`);
    await read;
    await expect(spots(page).getByRole("radio", { name: /^Defender/ })).toBeChecked();
    await expect(joinButton(page)).toBeEnabled();
    expect(join.bodies).toEqual([]);
  });

  test("goes back to the invite with the Back button, from Welcome", async ({ page }) => {
    await openInvite(page);
    await spots(page)
      .getByRole("radio", { name: /^Goalkeeper/ })
      .check();
    await joinButton(page).click();
    await expect(page).toHaveURL(/\/welcome\?next=/);
    await page.goBack();
    await expect(page).toHaveURL(`/g/${CODE}`);
    await expect(page.getByText("Andrei invited you")).toBeVisible();
  });

  test("keeps the language on the way to Welcome and back", async ({ page }) => {
    await openInvite(page, `/ro/g/${CODE}`);
    await page.getByRole("radio", { name: /^Portar/ }).check();
    await page.getByRole("button", { name: "Intră în meci" }).click();
    await expect(page).toHaveURL(
      `/ro/welcome?next=${encodeURIComponent(`/ro/g/${CODE}?spot=gk`)}&sheet=signup`,
    );
  });

  test("leads a player to the game also once it has started", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "courtal_signed_in", value: "1", url: baseURL! }]);
    await answerInvite(page, () => ({
      myStatus: "accepted",
      gameId: "11111111-2222-4222-8222-222222222222",
    }));
    await page.clock.install({ time: new Date("2026-12-12T17:05:00Z") });
    await page.goto(`/g/${CODE}`);
    await expect(page.getByText("This game has started.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the game" })).toHaveAttribute(
      "href",
      "/games?sheet=game:11111111-2222-4222-8222-222222222222",
    );
    await expectLayoutOk(page);
  });

  test("says so once the game has started", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-12T17:05:00Z") });
    await page.goto(`/g/${CODE}`);
    await expect(page.getByText("This game has started.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fotbal 6v6");
    await expect(spots(page)).toHaveCount(0);
    await expect(joinButton(page)).toHaveCount(0);
    await expectLayoutOk(page);
  });

  test("says so when the link leads to no game", async ({ page }) => {
    // Not a code the API could have made: the page answers without asking it.
    for (const path of ["/g/zz", "/g/not-a-code"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Game not found" }), path).toBeVisible();
      await expect(
        page.getByText("This link does not lead to a game. Check it with the person who sent it."),
      ).toBeVisible();
      await expect(joinButton(page)).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Open Courtal" })).toHaveAttribute("href", "/");
    }
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe("The invite page, signed in", () => {
  test("shows the organiser's notes before you join, wrapped at any width (COURTAL-214)", async ({
    page,
  }) => {
    const notes = `No slide tackles.\nBring a light and a dark shirt. ${"w".repeat(150)}`;
    await answerInvite(page, () => ({ notes }) as Partial<Invite>);
    await openInvite(page);
    const shown = page.getByRole("region", { name: "Notes for players" });
    await expect(shown.locator("p")).toHaveText(notes, { useInnerText: true });
    await expect(shown.getByRole("link")).toHaveCount(0);
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test.beforeEach(async ({ page, baseURL }) => {
    await signedIn(page, baseURL);
  });

  test("joins straight away with the spot you pick", async ({ page }) => {
    let players = [{ firstName: "Andrei" }, { firstName: "Vlad" }] as Invite["players"];
    await answerInvite(page, () => ({ players }));
    const join = await answerJoin(page, () => {
      players = [...players, { firstName: "Ioana" }] as Invite["players"];
      return joined("accepted", "fwd");
    });
    await openInvite(page);
    await expect(page.getByText("Andrei, Vlad", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Football 6v6");

    await spots(page)
      .getByRole("radio", { name: /^Forward/ })
      .check();
    await joinButton(page).click();
    await expect(page.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
    expect(join.bodies).toEqual([{ positionId: "fwd" }]);
    // The names, now with yours (COURTAL-346).
    await expect(page.getByText("Andrei, Vlad, Ioana", { exact: true })).toBeVisible();
  });

  test("what a new account must confirm is not under the buttons after joining (COURTAL-430)", async ({
    page,
  }) => {
    await page.route("**/api/v1/me", async (route) => {
      const response = await route.fetch();
      // Read after the join is shown, as on a slow phone.
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fulfill({ response, json: { ...(await response.json()), emailConfirmedAt: null } });
    });
    await answerInvite(page, () => ({}));
    await answerJoin(page, () => joined("accepted", "def"));
    await openInvite(page);
    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    await joinButton(page).click();
    await expect(page.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
    const again = page.getByRole("button", { name: "Send the link again" });
    await expect(again).toBeVisible();
    await expect
      .poll(() =>
        again.evaluate((button) => {
          const box = button.getBoundingClientRect();
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return button.contains(hit);
        }),
      )
      .toBe(true);
  });

  test("joins with the keyboard alone (COURTAL-105)", async ({ page }) => {
    await answerInvite(page, () => ({}));
    const join = await answerJoin(page, () => joined("accepted", "def"));
    await openInvite(page);
    const goalkeeper = spots(page).getByRole("radio", { name: /^Goalkeeper/ });
    await tabTo(page, goalkeeper);
    await page.keyboard.press("Space");
    await expect(goalkeeper).toBeChecked();
    await page.keyboard.press("ArrowDown");
    await expect(spots(page).getByRole("radio", { name: /^Defender/ })).toBeChecked();
    await tabTo(page, joinButton(page));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
    expect(join.bodies).toEqual([{ positionId: "def" }]);
  });

  test("asks to join when the organiser accepts each person", async ({ page }) => {
    await answerInvite(page, () => ({ linkJoin: "approval" }));
    const join = await answerJoin(page, () => joined("requested", "mid"));
    await openInvite(page);

    const ask = page.getByRole("button", { name: "Ask to join" });
    await expect(ask).toBeDisabled();
    await expect(joinButton(page)).toHaveCount(0);
    await spots(page)
      .getByRole("radio", { name: /^Midfielder/ })
      .check();
    await ask.click();

    await expect(page.getByRole("heading", { level: 2, name: "You asked to join." })).toBeVisible();
    await expect(page.getByText("Waiting for Andrei to accept you")).toBeVisible();
    expect(join.bodies).toEqual([{ positionId: "mid" }]);
    // Not in yet: nothing to add to a calendar.
    await expect(page.getByRole("link", { name: "Add to calendar" })).toHaveCount(0);
    await expectLayoutOk(page);
  });

  test("asks when you can play, for a game with no court yet", async ({ page }) => {
    await answerInvite(page, () => later);
    const join = await answerJoin(page, () => joined("accepted", null));
    await openInvite(page);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tennis doubles");
    await expect(page.getByText("Sat and Sun, evening or morning")).toBeVisible();
    await expect(page.getByText("No court yet, Intermediate")).toBeVisible();
    await expect(spots(page)).toHaveCount(0);

    const times = page.getByRole("group", { name: "When can you play?" });
    await expect(times.getByRole("button")).toHaveCount(4);
    await expect(joinButton(page)).toBeDisabled();
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await times.getByRole("button", { name: "Sat 12 Evening, 19-23" }).click();
    await times.getByRole("button", { name: "Sun 13 Morning, 08-12" }).click();
    await times.getByRole("button", { name: "Sun 13 Evening, 19-23" }).click();
    await times.getByRole("button", { name: "Sun 13 Evening, 19-23" }).click();
    await expect(times.getByRole("button", { name: "Sat 12 Evening, 19-23" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(times.getByRole("button", { name: "Sun 13 Evening, 19-23" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await joinButton(page).click();

    await expect(page.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
    await expect(page.getByText("Andrei will confirm the time.")).toBeVisible();
    expect(join.bodies).toEqual([
      {
        positionId: null,
        availableTimes: [
          { day: "2026-12-12", timeWindowId: "evening" },
          { day: "2026-12-13", timeWindowId: "morning" },
        ],
      },
    ]);
    // No time and no court yet: nothing for a calendar or a map.
    await expect(page.getByRole("link")).toHaveText(["Open the game"]);
  });

  test("shows You're in when you already are, and that you asked when you wait", async ({ page }) => {
    let myStatus = "accepted";
    await answerInvite(page, () => ({ myStatus, gameId: GAME_ID }));
    await openInvite(page);
    await expect(page.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
    const open = page.getByRole("link", { name: "Open the game" });
    await expect(open).toHaveAttribute("href", `/games?sheet=game:${GAME_ID}`);
    await expectLayoutOk(page);
    await expect(page.getByRole("link", { name: "Add to calendar" })).toBeVisible();
    await expect(spots(page)).toHaveCount(0);
    await expect(joinButton(page)).toHaveCount(0);

    myStatus = "requested";
    await page.reload();
    await expect(page.getByRole("heading", { level: 2, name: "You asked to join." })).toBeVisible();
    await expect(page.getByText("Waiting for Andrei to accept you")).toBeVisible();
    await expect(open).toBeVisible();
  });

  test("leads a member of the game's group to the game, where they sign up (COURTAL-383)", async ({
    page,
  }) => {
    let member = true;
    await answerInvite(page, () => ({
      groupMember: member,
      gameId: member ? GAME_ID : null,
      linkJoin: "approval",
    }));
    await openInvite(page);
    await expect(
      page.getByText("You are in this game's group. Answer in the game if you are coming."),
    ).toBeVisible();
    const open = page.getByRole("link", { name: "Open the game" });
    await expect(open).toHaveAttribute("href", `/games?sheet=game:${GAME_ID}`);
    await expect(spots(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ask to join" })).toHaveCount(0);
    await expectLayoutOk(page);

    // They joined the group while the page was open: asking shows the way to the game, not an error.
    member = false;
    await page.reload();
    await answerJoin(page, () => problem("already-member", 409));
    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    member = true;
    await page.getByRole("button", { name: "Ask to join" }).click();
    await expect(open).toBeVisible();
    await expect(problemLine(page)).toHaveCount(0);
  });

  test("leads from joining to the game and its chat (COURTAL-316)", async ({ page }) => {
    await answerInvite(page, () => ({}));
    await answerJoin(page, () => joined("accepted", "def"));
    await openInvite(page);
    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    await joinButton(page).click();
    await page.getByRole("link", { name: "Open the game" }).click();
    const game = page.locator('dialog[data-sheet="game"]');
    await expect(game).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(new RegExp(`/games\\?sheet=game(:|%3A)${GAME_ID}`));
  });

  test("shows the organiser what the players see, without Join", async ({ page }) => {
    await answerInvite(page, () => ({ myStatus: "organiser" }));
    await openInvite(page);
    await expect(page.getByText("This is your game. Your players see this page.")).toBeVisible();
    await expect(spots(page).getByRole("radio")).toHaveCount(4);
    await expect(joinButton(page)).toHaveCount(0);
    await expectLayoutOk(page);
  });

  for (const [name, invite, sentence] of [
    ["cancelled", { status: "cancelled" }, "This game was cancelled."],
    ["over", { status: "finished" }, "This game has already happened."],
    [
      "full",
      { openPositions: example.openPositions.map((position) => ({ ...position, open: 0 })) },
      "This game is full.",
    ],
  ] as const) {
    test(`says so when the game is ${name}`, async ({ page }) => {
      await answerInvite(page, () => invite as Partial<Invite>);
      await openInvite(page);
      await expect(page.getByText(sentence)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Football 6v6");
      await expect(spots(page)).toHaveCount(0);
      await expect(joinButton(page)).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Open Courtal" })).toHaveAttribute("href", "/games");
      await expectLayoutOk(page);
    });
  }

  test("waits for a spot of a full game, and stops waiting (COURTAL-424)", async ({ page }) => {
    let place: number | null = null;
    let offered = false;
    const asked: unknown[] = [];
    await answerInvite(page, () => ({
      openPositions: example.openPositions.map((position) => ({ ...position, open: 0 })),
      waitingList: true,
      myWaitingPlace: place,
      spotOffered: offered,
      gameId: place ? GAME_ID : null,
    }));
    await page.route(`**/api/v1/invites/${CODE}/waiting-list`, (route) => {
      asked.push(route.request().postDataJSON());
      place = 2;
      return route.fulfill({ json: { gameId: GAME_ID, positionId: "def", place } });
    });
    await page.route(`**/api/v1/games/${GAME_ID}/my-spot`, (route) => {
      place = null;
      return route.fulfill({ status: 204 });
    });
    await openInvite(page);
    await expect(page.getByText("This game is full. You can wait for a spot")).toBeVisible();
    const wait = page.getByRole("button", { name: "Wait for a spot" });
    await expect(wait).toBeDisabled();
    await spots(page).getByRole("radio", { name: "Defender Full" }).check();
    await expectLayoutOk(page);
    await wait.click();
    await expect(page.getByText("You're waiting for a spot, number 2")).toBeVisible();
    expect(asked).toEqual([{ positionId: "def" }]);
    await expect(spots(page)).toHaveCount(0);
    await expect(joinButton(page)).toHaveCount(0);
    await expectLayoutOk(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    // Somebody left: the page says so and leads to the game, where the spot is taken.
    offered = true;
    await page.reload();
    await expect(page.getByText("A spot is free for you")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the game" })).toHaveAttribute(
      "href",
      `/games?sheet=game:${GAME_ID}`,
    );
    await expectLayoutOk(page);

    offered = false;
    await page.getByRole("button", { name: "Stop waiting" }).click();
    await expect(page.getByText("A spot is free for you")).toHaveCount(0);
    await expect(wait).toBeVisible();
  });

  test("asks for another position when yours just filled up", async ({ page }) => {
    let taken = false;
    await answerInvite(page, () =>
      taken
        ? { openPositions: example.openPositions.map((p) => (p.positionId === "gk" ? { ...p, open: 0 } : p)) }
        : {},
    );
    const join = await answerJoin(page, () => {
      taken = true;
      return problem("position-full", 409);
    });
    await openInvite(page);

    await spots(page)
      .getByRole("radio", { name: /^Goalkeeper/ })
      .check();
    await joinButton(page).click();
    await expect(problemLine(page)).toHaveText("That position just filled up. Pick another one.");
    await expect(spots(page).getByRole("radio", { name: "Goalkeeper Full" })).toBeDisabled();
    await expect(joinButton(page)).toBeDisabled();
    expect(join.bodies).toEqual([{ positionId: "gk" }]);
    await expectLayoutOk(page);

    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    await expect(problemLine(page)).toHaveCount(0);
    await expect(joinButton(page)).toBeEnabled();
  });

  test("says so when the game filled up or was cancelled while the page was open", async ({ page }) => {
    await answerInvite(page, () => ({}));
    await answerJoin(page, () => problem("game-cancelled", 409));
    await openInvite(page);
    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    await joinButton(page).click();
    await expect(page.getByText("This game was cancelled.")).toBeVisible();
    await expect(joinButton(page)).toHaveCount(0);
  });

  test("lets you try again when joining did not work", async ({ page }) => {
    await answerInvite(page, () => ({}));
    let fail = true;
    await answerJoin(page, () => (fail ? problem("internal", 500) : joined("accepted", "def")));
    await openInvite(page);
    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    await joinButton(page).click();
    await expect(problemLine(page)).toHaveText("You could not join the game. Try again.");

    fail = false;
    await joinButton(page).click();
    await expect(page.getByRole("heading", { level: 2, name: "You're in." })).toBeVisible();
  });

  test("opens Welcome back when the session has ended, and returns to the invite", async ({
    page,
    baseURL,
  }) => {
    const backend = await setUp(page, baseURL);
    backend.refreshable = false;
    await answerInvite(page, () => ({}));
    await answerJoin(page, () => problem("unauthorized", 401));
    await openInvite(page);

    await spots(page)
      .getByRole("radio", { name: /^Defender/ })
      .check();
    await joinButton(page).click();
    await expect(page).toHaveURL(
      `/welcome?session=expired&next=${encodeURIComponent(`/g/${CODE}?spot=def`)}&sheet=signin`,
    );
    await expect(page.getByText("Your session ended. Sign in again.")).toBeVisible();
  });
});
