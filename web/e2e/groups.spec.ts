import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * Groups (COURTAL-159, F1): "Your groups" on the Games tab, New group, and the group sheet with its members.
 * The tests play the backend's group endpoints with page.route and keep the groups and their members, so
 * creating, accepting, removing, leaving and deleting change what the next answer says.
 */

const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";
const GROUP_ID = "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f";
const NEW_ID = "7c2a1d3f-9b5e-4a4c-8d8f-3e6b9c2d5f7a";

type Person = { memberId: string; userId: string; firstName: string; initial: string; level: number | null };
type GroupState = {
  id: string;
  name: string;
  sportId: string;
  cityId: string;
  myRole: "organiser" | "member";
  members: (Person & { organiser: boolean })[];
  requests: Person[];
  /** What the Edit sheet saved (COURTAL-161); the defaults of `createGroup` until then. */
  noGame?: boolean;
  signUp?: Record<string, unknown>;
  subgroups?: Record<string, string>;
};

const person = (n: number, firstName: string, level: number | null): Person => ({
  memberId: `0000000${n}-3333-4333-8333-333333333333`,
  userId: `0000000${n}-4444-4444-8444-444444444444`,
  firstName,
  initial: firstName.charAt(0),
  level,
});

const ME = {
  id: ME_ID,
  email: "iarina@example.com",
  emailConfirmedAt: "2026-11-01T10:05:00Z",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  place: null,
  location: null,
  mainSport: "volleyball",
  language: "en",
  avatarUrl: null,
  sports: [{ sportId: "volleyball", levelId: "int", level: 3.6, preferredPositionId: null }],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

type Server = {
  groups: GroupState[];
  calls: string[];
  created: unknown[];
  saved: unknown[];
  subgroups: unknown[];
};

function volleyball(myRole: "organiser" | "member" = "organiser"): GroupState {
  const iarina = { ...person(1, "Iarina", 3.6), userId: ME_ID, organiser: myRole === "organiser" };
  const mircea = { ...person(2, "Mircea", 4.2), organiser: myRole === "member" };
  return {
    id: GROUP_ID,
    name: "Volei de joi",
    sportId: "volleyball",
    cityId: "cluj",
    myRole,
    members:
      myRole === "organiser"
        ? [
            iarina,
            { ...person(3, "Ana", null), organiser: false },
            { ...person(4, "Dan", 2.9), organiser: false },
          ]
        : [mircea, iarina],
    requests: myRole === "organiser" ? [person(5, "Sorin", 3.1)] : [],
  };
}

const groupJson = (g: GroupState) => ({
  id: g.id,
  name: g.name,
  sportId: g.sportId,
  cityId: g.cityId,
  organiserFirstName: g.members.find((m) => m.organiser)?.firstName ?? "Iarina",
  memberCount: g.members.length,
  myRole: g.myRole,
  linkJoin: "approval",
  signUp: g.signUp ?? {
    rule: "first_come",
    lastAfterLateCancel: false,
    opensAt: { daysBefore: 2, time: "18:00" },
    closesAt: { daysBefore: 1, time: "20:00" },
    lateAfter: { daysBefore: 1, time: "22:00" },
    waveMinutes: 60,
    lastWave: "nobody",
  },
  code: g.myRole === "organiser" ? "VJ7K2Q" : null,
  inviteLink: g.myRole === "organiser" ? "https://courtal.app/j/VJ7K2Q" : null,
  waitingRequests: g.myRole === "organiser" ? g.requests.length : 0,
  nextGame: g.noGame
    ? null
    : {
        gameId: "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c",
        startsAt: "2026-12-17T18:00:00Z",
        venue: { id: "unirea", name: "Baza Sportivă Unirea" },
      },
  createdAt: "2026-12-01T10:00:00Z",
});

async function setUp(page: Page, groups: GroupState[] = [volleyball()]): Promise<Server> {
  const server: Server = { groups, calls: [], created: [], saved: [], subgroups: [] };
  const find = (url: string) => server.groups.find((g) => url.includes(g.id));
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route("**/api/v1/me", (route: Route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route: Route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/open-games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/me/games?*", (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/v1/me/played-with", (route: Route) =>
    route.fulfill({
      json: [
        { userId: person(6, "Vlad", null).userId, firstName: "Vlad", initial: "V" },
        { userId: person(3, "Ana", null).userId, firstName: "Ana", initial: "A" },
      ],
    }),
  );
  await page.route("**/api/v1/me/groups", (route: Route) =>
    route.fulfill({
      json: server.groups.map((g) => ({
        id: g.id,
        name: g.name,
        sportId: g.sportId,
        cityId: g.cityId,
        memberCount: g.members.length,
        myRole: g.myRole,
        waitingRequests: g.myRole === "organiser" ? g.requests.length : 0,
      })),
    }),
  );
  await page.route("**/api/v1/groups", (route: Route) => {
    const body = route.request().postDataJSON() as { name: string; sportId: string; cityId: string };
    server.created.push(body);
    const made: GroupState = {
      id: NEW_ID,
      ...body,
      myRole: "organiser",
      members: [{ ...person(1, "Iarina", 3.6), userId: ME_ID, organiser: true }],
      requests: [],
    };
    server.groups.push(made);
    return route.fulfill({ status: 201, json: groupJson(made) });
  });
  await page.route("**/api/v1/groups/*", (route: Route) => {
    const g = find(route.request().url());
    if (!g) return route.fulfill({ status: 404, json: {} });
    if (route.request().method() === "DELETE") {
      server.calls.push("delete group");
      server.groups = server.groups.filter((one) => one !== g);
      return route.fulfill({ status: 204 });
    }
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      server.saved.push(body);
      Object.assign(g, body);
      server.calls.push("edit");
    }
    return route.fulfill({ json: groupJson(g) });
  });
  await page.route("**/api/v1/groups/*/members", (route: Route) => {
    const g = find(route.request().url())!;
    return route.fulfill({
      json: {
        members: g.members.map((m) => ({
          ...m,
          subgroup: g.subgroups?.[m.memberId] ?? null,
          joinedAt: "2026-12-01T10:00:00Z",
        })),
        requests:
          g.myRole === "organiser"
            ? g.requests.map((r) => ({ ...r, requestedAt: "2026-12-09T10:00:00Z" }))
            : null,
      },
    });
  });
  await page.route("**/api/v1/groups/*/members/*", (route: Route) => {
    const g = find(route.request().url())!;
    const memberId = new URL(route.request().url()).pathname.split("/").pop()!;
    server.calls.push(`remove ${memberId}`);
    g.members = g.members.filter((m) => m.memberId !== memberId);
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/groups/*/members/*/*", (route: Route) => {
    const g = find(route.request().url())!;
    const [memberId, action] = new URL(route.request().url()).pathname.split("/").slice(-2);
    server.calls.push(`${action} ${memberId}`);
    const request = g.requests.find((r) => r.memberId === memberId);
    g.requests = g.requests.filter((r) => r.memberId !== memberId);
    if (action === "accept" && request) g.members.push({ ...request, organiser: false });
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/v1/groups/*/subgroups", (route: Route) => {
    const g = find(route.request().url())!;
    const body = route.request().postDataJSON() as { members: { memberId: string; subgroup: string }[] };
    server.subgroups.push(body);
    g.subgroups = Object.fromEntries(body.members.map((m) => [m.memberId, m.subgroup]));
    return route.fulfill({ json: { members: [] } });
  });
  await page.route("**/api/v1/groups/*/my-membership", (route: Route) => {
    server.calls.push("leave");
    server.groups = server.groups.filter((g) => !route.request().url().includes(g.id));
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/groups/*/invitations", (route: Route) => {
    server.calls.push(`invite ${(route.request().postDataJSON() as { userId: string }).userId}`);
    return route.fulfill({ status: 204 });
  });
  return server;
}

const SHEET = 'dialog[data-sheet="group"]';
const FORM = 'dialog[data-sheet="group-form"]';
const sheet = (page: Page) => page.locator(SHEET);
const form = (page: Page) => page.locator(FORM);
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const yours = (page: Page) => page.getByRole("region", { name: "Your groups" });

async function openGroup(page: Page) {
  await page.goto("/games?view=list");
  await yours(page)
    .getByRole("button", { name: /^Volei de joi/ })
    .click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(sheet(page).getByRole("list", { name: "Members" })).toBeVisible();
}

test.describe("Groups", () => {
  test("lists your groups on the Games tab, with who wants to join", async ({ page }) => {
    await setUp(page);
    await page.goto("/games?view=list");
    const row = yours(page).getByRole("button", { name: /^Volei de joi/ });
    await expect(row).toContainText("Volleyball, 3 members");
    await expect(row).toContainText("1 wants to join");
    await expectLayoutOk(page);
  });

  test("says what a group is when you have none, and makes one", async ({ page }) => {
    const server = await setUp(page, []);
    await page.goto("/games?view=list");
    await expect(yours(page)).toContainText(
      "A group is for people who play together every week. Make one and share its link.",
    );
    await yours(page).getByRole("button", { name: "New group" }).click();
    await expect(form(page)).toHaveAttribute("data-state", "open");
    await expect(form(page).getByRole("heading", { name: "New group" })).toBeVisible();
    // Your sports come first, and your main sport is chosen.
    await expect(form(page).getByRole("button", { name: "Volleyball" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expectLayoutOk(page, { within: FORM });
    const results = await new AxeBuilder({ page }).include(FORM).analyze();
    expect(results.violations).toEqual([]);

    await form(page).getByRole("button", { name: "Create group" }).click();
    await expect(form(page).getByText("Give the group a name.")).toBeVisible();
    await expect(form(page).getByRole("textbox", { name: "Name" })).toBeFocused();
    expect(server.created).toEqual([]);

    await form(page).getByRole("textbox", { name: "Name" }).fill("  Volei de marți ");
    await form(page).getByRole("button", { name: "Create group" }).click();
    await expect(toast(page, "Group created")).toBeVisible();
    expect(server.created).toEqual([{ name: "Volei de marți", sportId: "volleyball", cityId: "cluj" }]);
    // The new group opens, with the line that asks you to share its link.
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(sheet(page).getByRole("heading", { name: "Volei de marți" })).toBeAttached();
    await expect(sheet(page)).toContainText(
      "No one has joined yet. Share the group's link to invite your players.",
    );
    await expect(sheet(page).getByRole("button", { name: "Share invite" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(yours(page).getByRole("button", { name: /^Volei de marți/ })).toContainText("1 member");
  });

  test("shows the group as in the story: next game, members with levels, and who wants to join", async ({
    page,
  }) => {
    await setUp(page);
    await openGroup(page);
    const s = sheet(page);
    await expect(s).toContainText("Volleyball, Cluj-Napoca");
    await expect(s.getByRole("button", { name: /^Thu 17 Dec, 20:00/ })).toContainText("Baza Sportivă Unirea");
    const members = s.getByRole("list", { name: "Members" }).getByRole("listitem");
    await expect(members).toHaveCount(3);
    await expect(members.nth(0)).toContainText("YouLevel 3.6, organiser");
    await expect(members.nth(1)).toContainText("AnaUnleveled");
    await expect(members.nth(2)).toContainText("DanLevel 2.9");
    await expect(s.getByRole("button", { name: "Remove Ana" })).toBeVisible();
    await expect(s.getByRole("list", { name: "Want to join" })).toContainText("SorinLevel 3.1");
    // People you played with who are not in the group yet.
    await expect(s.getByRole("button", { name: "+ Vlad" })).toBeVisible();
    await expect(s.getByRole("button", { name: "+ Ana" })).toHaveCount(0);
    await expectLayoutOk(page, { within: SHEET });
    const results = await new AxeBuilder({ page }).include(SHEET).analyze();
    expect(results.violations).toEqual([]);
  });

  test("plans a game for a group that has none, from its sheet (COURTAL-396)", async ({ page }) => {
    await setUp(page, [{ ...volleyball(), noGame: true }]);
    await openGroup(page);
    await expect(sheet(page)).toContainText("No game planned yet");
    await expectLayoutOk(page, { within: SHEET });
    await sheet(page).getByRole("button", { name: "Plan a game" }).click();
    const form = page.locator('dialog[data-sheet="organise"]');
    await expect(form).toHaveAttribute("data-state", "open");
    await expect(form.getByRole("button", { name: "Volei de joi" })).toHaveAttribute("aria-pressed", "true");
  });

  test("accepts a request, and removes a member after asking", async ({ page }) => {
    const server = await setUp(page);
    await openGroup(page);
    const s = sheet(page);
    await s.getByRole("button", { name: "Accept Sorin" }).click();
    await expect(toast(page, "Sorin is in the group")).toBeVisible();
    await expect(s.getByText("Want to join")).toHaveCount(0);
    await expect(s.getByRole("list", { name: "Members" }).getByRole("listitem")).toHaveCount(4);

    await s.getByRole("button", { name: "Remove Dan" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Remove Dan?" });
    await expect(confirm).toContainText("Dan leaves the group and gets no new sign-ups.");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    await s.getByRole("button", { name: "Remove Dan" }).click();
    await confirm.getByRole("button", { name: "Remove" }).click();
    await expect(toast(page, "Dan removed")).toBeVisible();
    await expect(s.getByRole("list", { name: "Members" })).not.toContainText("Dan");
    expect(server.calls).toEqual([
      `accept ${person(5, "", null).memberId}`,
      `remove ${person(4, "", null).memberId}`,
    ]);
  });

  test("invites someone you played with", async ({ page }) => {
    const server = await setUp(page);
    await openGroup(page);
    await sheet(page).getByRole("button", { name: "+ Vlad" }).click();
    await expect(toast(page, "Vlad invited")).toBeVisible();
    // Vlad's chip gives way to "Vlad invited".
    await expect(sheet(page).getByRole("button", { name: "+ Vlad" })).toHaveCount(0);
    await expect(sheet(page).locator("span", { hasText: /^Vlad invited$/ })).toBeVisible();
    expect(server.calls).toEqual([`invite ${person(6, "", null).userId}`]);
  });

  test("edits the name, and deletes the group after asking", async ({ page }) => {
    const server = await setUp(page);
    await openGroup(page);
    await sheet(page).getByRole("button", { name: "Edit", exact: true }).click();
    await expect(form(page).getByRole("heading", { name: "Edit group" })).toBeVisible();
    // The sport stays: the group's games are of that sport.
    await expect(form(page).getByRole("button", { name: "Volleyball" })).toHaveCount(0);
    const name = form(page).getByRole("textbox", { name: "Name" });
    await expect(name).toHaveValue("Volei de joi");
    await name.fill("Volei de joi seara");
    await form(page).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Group updated")).toBeVisible();
    await expect(form(page)).toBeHidden();
    expect(server.calls).toEqual(["edit"]);

    await sheet(page).getByRole("button", { name: "Delete group" }).click();
    await page
      .getByRole("alertdialog", { name: "Delete this group?" })
      .getByRole("button", { name: "Delete group" })
      .click();
    await expect(toast(page, "Group deleted")).toBeVisible();
    await expect(sheet(page)).toBeHidden();
    await expect(yours(page)).toContainText("A group is for people who play together every week.");
  });

  test("sets a minimum to play, and takes it away again (COURTAL-193)", async ({ page }) => {
    const server = await setUp(page);
    await openGroup(page);
    await sheet(page).getByRole("button", { name: "Edit", exact: true }).click();
    const f = form(page);
    const minimum = f.getByRole("combobox", { name: "Play with at least" });
    await expect(minimum).toHaveValue("");
    await minimum.selectOption({ label: "10 players" });
    await expectLayoutOk(page, { within: FORM });
    await f.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Group updated")).toBeVisible();
    expect((server.saved[0] as { signUp: { minPlayers?: number } }).signUp.minPlayers).toBe(10);

    await sheet(page).getByRole("button", { name: "Edit", exact: true }).click();
    await expect(f.getByRole("combobox", { name: "Play with at least" })).toHaveValue("10");
    await f.getByRole("combobox", { name: "Play with at least" }).selectOption({ label: "No minimum" });
    await f.getByRole("button", { name: "Save changes" }).click();
    await expect.poll(() => server.saved.length).toBe(2);
    expect("minPlayers" in (server.saved[1] as { signUp: object }).signUp).toBe(false);
  });

  test("sets who gets the spots, two groups that take turns, the three times and the waves (COURTAL-161)", async ({
    page,
  }) => {
    const server = await setUp(page);
    await openGroup(page);
    await sheet(page).getByRole("button", { name: "Edit", exact: true }).click();
    const f = form(page);
    const rules = f.getByRole("group", { name: "Who gets the spots" });
    await expect(rules.getByRole("radio", { name: /^First to sign up/ })).toBeChecked();
    // Each rule can be chosen, each with its line.
    for (const [name, note] of [
      ["Who sat out last time first", "Who signed up and did not play last time goes first."],
      ["Most reliable first", "Fewest late cancellations and no-shows in the last 90 days go first."],
      ["You pick", "Nobody gets a spot until you move them to playing."],
      ["Take turns by group", "The groups take turns having priority, one game each."],
    ]) {
      const radio = rules.getByRole("radio", { name: new RegExp(`^${name}`) });
      await radio.check();
      await expect(radio).toBeChecked();
      await expect(rules).toContainText(note);
    }
    // "You pick" leaves out "last on the list"; the others have it.
    await expect(f.getByRole("switch", { name: /last on the list/ })).toBeVisible();

    // Two groups take turns: Ana in A, Dan in B, Iarina in none.
    await expect(f.getByRole("radio", { name: "2", exact: true })).toBeChecked();
    await f.getByRole("combobox", { name: "Ana's group" }).selectOption({ label: "Group A" });
    await f.getByRole("combobox", { name: "Dan's group" }).selectOption({ label: "Group B" });
    await expect(f.getByText("Members without a group come last.")).toBeVisible();
    await f.getByRole("switch", { name: /last on the list/ }).click();

    // Times out of order are refused, and the sheet says why.
    await f.getByRole("combobox", { name: "Sign-up opens, day" }).selectOption({ label: "The day before" });
    await f.getByRole("combobox", { name: "Sign-up opens, time" }).selectOption("21:00");
    await expect(f.getByRole("alert")).toHaveText(
      "Sign-up has to open before it closes, and close before cancelling counts as late.",
    );
    await f.getByRole("button", { name: "Save changes" }).click();
    expect(server.saved).toEqual([]);
    await f.getByRole("combobox", { name: "Sign-up opens, time" }).selectOption("12:00");
    await f
      .getByRole("combobox", { name: "Cancelling is late after, day" })
      .selectOption({ label: "On the day" });
    await f.getByRole("combobox", { name: "Cancelling is late after, time" }).selectOption("10:00");
    await expect(f.getByRole("alert")).toHaveCount(0);

    // Waves: 2 hours, then open the spot to everyone. With no other volleyball group, that choice is off.
    await f.getByRole("radio", { name: "2 hours" }).click();
    await expect(f.getByRole("radio", { name: /^Ask another of your groups/ })).toBeDisabled();
    await f.getByRole("radio", { name: /^Open the spot to everyone/ }).check();
    await expectLayoutOk(page, { within: FORM });

    await f.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Group updated")).toBeVisible();
    expect(server.saved).toEqual([
      {
        name: "Volei de joi",
        cityId: "cluj",
        signUp: {
          rule: "rotation",
          subgroupCount: 2,
          lastAfterLateCancel: true,
          opensAt: { daysBefore: 1, time: "12:00" },
          closesAt: { daysBefore: 1, time: "20:00" },
          lateAfter: { daysBefore: 0, time: "10:00" },
          waveMinutes: 120,
          lastWave: "everyone",
        },
      },
    ]);
    expect(server.subgroups).toEqual([
      {
        members: [
          { memberId: person(3, "", null).memberId, subgroup: "a" },
          { memberId: person(4, "", null).memberId, subgroup: "b" },
        ],
      },
    ]);
  });

  test("lets a member leave, after asking, and shows no organiser's tools", async ({ page }) => {
    const server = await setUp(page, [volleyball("member")]);
    await openGroup(page);
    const s = sheet(page);
    await expect(s.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Share invite" })).toHaveCount(0);
    await expect(s.getByText("Add from people you played with")).toHaveCount(0);
    await s.getByRole("button", { name: "Leave group" }).click();
    await page
      .getByRole("alertdialog", { name: "Leave this group?" })
      .getByRole("button", { name: "Leave group" })
      .click();
    await expect(toast(page, "You left the group")).toBeVisible();
    expect(server.calls).toEqual(["leave"]);
  });

  test("works with the keyboard", async ({ page }) => {
    const server = await setUp(page);
    await page.goto("/games?view=list");
    await yours(page)
      .getByRole("button", { name: /^Volei de joi/ })
      .focus();
    await page.keyboard.press("Enter");
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await sheet(page).getByRole("button", { name: "Accept Sorin" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast(page, "Sorin is in the group")).toBeVisible();
    expect(server.calls).toEqual([`accept ${person(5, "", null).memberId}`]);
  });
});

test.describe("Groups in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the group in Romanian", async ({ page }) => {
    await setUp(page);
    await page.goto("/games?view=list");
    await expect(page.getByRole("region", { name: "Grupurile tale" })).toContainText("Volei, 3 membri");
    await page.getByRole("button", { name: /^Volei de joi/ }).click();
    await expect(sheet(page).getByRole("list", { name: "Membri" })).toContainText("AnaFără nivel");
    await expect(sheet(page).getByRole("button", { name: "Acceptă: Sorin" })).toBeVisible();
    await expectLayoutOk(page, { within: SHEET });
  });
});
