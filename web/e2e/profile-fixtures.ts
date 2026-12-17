import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, type Route } from "@playwright/test";

import { setUpLevels, type Level, type LevelServer } from "./level-fixtures";

/*
 * The Profile tab's test data (COURTAL-90): the kit's sample profile from the prototype and screenshot
 * 19-profile. Prism always answers with its examples, so the tests answer every profile request themselves.
 * The time is fixed at Thursday 10 December 2026, 15:00 in Cluj.
 */

const seed = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "kit", "data", "seed.json"), "utf8"),
) as { BADGES: Array<{ id: string; title: string; title_ro: string; target: number; icon: string }> };

/** A sport on the profile; `level` is there once its survey is taken (D24). */
type Sport = {
  sportId: string;
  levelId: string | null;
  level?: number | null;
  preferredPositionId: string | null;
};

export const ME = {
  id: "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63",
  email: "iarina@example.com",
  firstName: "Iarina",
  lastName: null,
  cityId: "cluj",
  mainSport: "all",
  language: "en",
  avatarUrl: null,
  sports: [
    { sportId: "tennis", levelId: "int", preferredPositionId: null },
    { sportId: "football", levelId: "beg", preferredPositionId: null },
    { sportId: "padel", levelId: "beg", preferredPositionId: null },
  ] as Sport[],
  signInMethods: ["email"],
  createdAt: "2026-11-01T10:00:00Z",
};

export const STATS = {
  gamesPlayed: 5,
  organised: 2,
  newPlayers: 9,
  sports: [
    { sportId: "tennis", levelId: "int", gamesPlayed: 3 },
    { sportId: "football", levelId: "beg", gamesPlayed: 1 },
    { sportId: "padel", levelId: "beg", gamesPlayed: 1 },
  ],
};

const EARNED: Record<string, string> = {
  first_game: "2026-11-14T19:30:00Z",
  first_organised: "2026-11-14T19:30:00Z",
  full_squad: "2026-11-26T20:30:00Z",
  three_sports: "2026-11-26T20:30:00Z",
};
const PROGRESS: Record<string, number> = { new_people_5: 4, weeks_in_row_4: 3 };

export function badges(language: "en" | "ro" = "en") {
  return seed.BADGES.map((badge) => ({
    id: badge.id,
    title: language === "ro" ? badge.title_ro : badge.title,
    iconPath: badge.icon,
    target: badge.target,
    progress: EARNED[badge.id] ? badge.target : (PROGRESS[badge.id] ?? 0),
    earnedAt: EARNED[badge.id] ?? null,
  }));
}

const venue = (id: string, name: string) => ({ id, name });
const CLUJANA = venue("clujana", "Terenuri tenis Clujana");
const UNIREA = venue("unirea", "Baza Sportivă Unirea");
const FAGET = venue("faget", "Făget Sport Arena");

/** The prototype's sample history, newest first. */
export const HISTORY = [
  {
    gameId: "5d7f9b1d-3f5b-4d7f-9b1d-3f5b7d9f1b3d",
    title: "Tennis doubles",
    sportId: "tennis",
    startsAt: "2026-11-28T08:00:00Z",
    venue: CLUJANA,
    players: 4,
    total: 4,
    newToYou: 2,
    organisedByMe: false,
  },
  {
    gameId: "6e8a0c2e-4a6c-4e8a-8c2e-4a6c8e0a2c4f",
    title: "Football 6v6",
    sportId: "football",
    startsAt: "2026-11-26T17:00:00Z",
    venue: FAGET,
    players: 12,
    total: 12,
    newToYou: 3,
    organisedByMe: true,
  },
  {
    gameId: "7f9b1d3f-5b7d-4f9b-9d3f-5b7d9f1b3d5f",
    title: "Tennis singles",
    sportId: "tennis",
    startsAt: "2026-11-22T09:00:00Z",
    venue: venue("porumb", "Tenis Club „Ciprian Porumb”"),
    players: 2,
    total: 2,
    newToYou: 1,
    organisedByMe: false,
  },
  {
    gameId: "8a0c2e4a-6c8e-4a0c-8e4a-6c8e0a2c4e6a",
    title: "Padel doubles",
    sportId: "padel",
    startsAt: "2026-11-18T17:00:00Z",
    venue: venue("casa-padel", "Casa de Padel"),
    players: 4,
    total: 4,
    newToYou: 3,
    organisedByMe: false,
  },
  {
    gameId: "9b1d3f5b-7d9f-4b1d-9f5b-7d9f1b3d5f7b",
    title: "Tennis doubles",
    sportId: "tennis",
    startsAt: "2026-11-14T17:00:00Z",
    venue: venue("enjoy", "Clubul de Tenis „Enjoy”"),
    players: 3,
    total: 4,
    newToYou: 0,
    organisedByMe: true,
  },
];

export const ACCEPTED_ID = "1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d";
export const REQUESTED_ID = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
export const ORGANISED_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
export const LATER_ID = "7e9a1c3b-5d7f-4b2c-8e0a-2c4e6a8b0d1f";

export const JOINED = [
  {
    id: ACCEPTED_ID,
    title: "Tennis doubles",
    sportId: "tennis",
    venue: CLUJANA,
    startsAt: "2026-12-11T17:00:00Z",
    status: "scheduled",
    myStatus: "accepted",
    organiserFirstName: "Mara",
    filled: 3,
    total: 4,
    waitingRequests: 0,
  },
  {
    id: REQUESTED_ID,
    title: "Tennis singles",
    sportId: "tennis",
    venue: UNIREA,
    startsAt: "2026-12-12T08:00:00Z",
    status: "scheduled",
    myStatus: "requested",
    organiserFirstName: "Andrei",
    filled: 1,
    total: 2,
    waitingRequests: 0,
  },
];

export const ORGANISED = [
  {
    id: ORGANISED_ID,
    title: "Football 6v6",
    sportId: "football",
    venue: FAGET,
    startsAt: "2026-12-12T17:00:00Z",
    status: "scheduled",
    myStatus: "organiser",
    organiserFirstName: "Iarina",
    filled: 3,
    total: 12,
    waitingRequests: 2,
  },
  {
    // "Find one later": no time or court yet.
    id: LATER_ID,
    title: "Volleyball 6v6",
    sportId: "volleyball",
    venue: { id: null, name: "" },
    startsAt: null,
    status: "scheduled",
    myStatus: "organiser",
    organiserFirstName: "Iarina",
    filled: 2,
    total: 12,
    waitingRequests: 0,
  },
];

/**
 * Waits until the Profile tab has everything: the games, the history, the badges and the levels. Before
 * that, parts of the page may not answer a tap yet.
 */
export async function profileLoaded(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "Profile" })).toBeAttached();
  await expect(page.getByRole("region", { name: "Your games" }).getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "History" }).getByRole("listitem").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Badges" }).getByRole("listitem")).toHaveCount(6);
  await expect(
    page.getByRole("region", { name: "Level" }).getByRole("button", { name: /^Tennis/ }),
  ).toBeVisible();
  await expect(page.locator("main ul").first()).not.toHaveAttribute("aria-busy");
}

export type ProfileServer = {
  me: typeof ME;
  joined: typeof JOINED;
  organised: typeof ORGANISED;
  history: typeof HISTORY;
  /** Your levels from the surveys (level-fixtures.ts). */
  levels: Level[];
  /** The requests that changed something, as "METHOD path" with their body. */
  writes: { method: string; path: string; body: unknown }[];
  /** Answer requests that change something with this status, to test failures. */
  failWrites: boolean;
  /** Answer the request for a survey's questions with an error. */
  failSurvey: boolean;
  /** The sports whose position was chosen by hand, as the backend keeps it (COURTAL-195). */
  positionsByHand: string[];
  /** Surveys in the new shape in place of version 1, and a survey that changes while answered (COURTAL-181). */
  surveys?: LevelServer["surveys"];
  changeSurvey?: LevelServer["changeSurvey"];
};

/** Answers every request the Profile tab makes, from the data above, and records the changes. */
export async function setUpProfile(
  page: Page,
  baseURL: string | undefined,
  changes: Partial<
    Pick<ProfileServer, "me" | "joined" | "organised" | "history" | "levels" | "surveys" | "changeSurvey">
  > & {
    language?: "en" | "ro";
  } = {},
): Promise<ProfileServer> {
  const server: ProfileServer = {
    me: structuredClone(changes.me ?? ME),
    joined: changes.joined ?? JOINED,
    organised: changes.organised ?? ORGANISED,
    history: changes.history ?? HISTORY,
    levels: changes.levels ?? [],
    writes: [],
    failWrites: false,
    failSurvey: false,
    positionsByHand: [],
    surveys: changes.surveys,
    changeSurvey: changes.changeSurvey,
  };
  const record = (route: Route) => {
    const request = route.request();
    const body = request.postData();
    server.writes.push({
      method: request.method(),
      path: new URL(request.url()).pathname + new URL(request.url()).search,
      body: body ? JSON.parse(body) : null,
    });
  };
  const problem = { status: 500, contentType: "application/problem+json", json: { status: 500 } };

  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.route(/\/api\/v1\/me(\?.*)?$/, async (route) => {
    const method = route.request().method();
    if (method === "GET") return route.fulfill({ json: server.me });
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    if (method === "PATCH") {
      server.me = { ...server.me, ...route.request().postDataJSON() };
      return route.fulfill({ json: server.me });
    }
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/me/sports", async (route) => {
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    const { sports } = route.request().postDataJSON() as { sports: Sport[] };
    for (const sport of sports) {
      const before = server.me.sports.find((one) => one.sportId === sport.sportId);
      if ((before?.preferredPositionId ?? null) !== sport.preferredPositionId) {
        server.positionsByHand.push(sport.sportId);
      }
    }
    server.me = { ...server.me, sports };
    return route.fulfill({ json: server.me });
  });
  await setUpLevels(page, server, record, changes.language);
  await page.route("**/api/v1/me/stats", (route) => route.fulfill({ json: STATS }));
  await page.route("**/api/v1/me/badges", (route) =>
    route.fulfill({ json: { items: badges(changes.language) } }),
  );
  await page.route("**/api/v1/me/history?*", (route) =>
    route.fulfill({ json: { items: server.history, nextCursor: null } }),
  );
  await page.route("**/api/v1/me/games?*", (route) => {
    const role = new URL(route.request().url()).searchParams.get("role");
    return route.fulfill({
      json: { items: role === "organised" ? server.organised : server.joined, nextCursor: null },
    });
  });
  await page.route(/\/api\/v1\/games\/[0-9a-f-]+$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop()!;
    return route.fulfill({
      json: { id, levelId: "int", candidateDays: id === LATER_ID ? ["2026-12-15", "2026-12-13"] : [] },
    });
  });
  // The game sheet's data, which says what you are in a game now.
  await page.route(/\/api\/v1\/games\/[0-9a-f-]+\/detail$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[4];
    const game = server.joined.find((joined) => joined.id === id);
    return game
      ? route.fulfill({ json: { id, myStatus: game.myStatus } })
      : route.fulfill({ status: 404, contentType: "application/problem+json", json: { status: 404 } });
  });
  await page.route(/\/api\/v1\/games\/[0-9a-f-]+\/my-spot$/, (route) => {
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    const id = new URL(route.request().url()).pathname.split("/")[4];
    server.joined = server.joined.filter((game) => game.id !== id);
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/auth/sign-out", (route) => {
    record(route);
    if (server.failWrites) return route.fulfill(problem);
    return route.fulfill({ status: 204 });
  });
  return server;
}
