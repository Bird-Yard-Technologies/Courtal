import type { Page, Route } from "@playwright/test";

/*
 * A stand-in for the Find a match endpoints, for the tests of searching, results and Your requests
 * (COURTAL-84): it keeps the requests a test starts with, takes new ones, saves changes, cancels, and
 * answers each request's matches. Everything else still goes to the Prism mock server.
 */

export type RequestJson = {
  id: string;
  status: "open" | "cancelled";
  sportId: string;
  level: number | null;
  cityId: string;
  distanceKm: number;
  near: { lat: number; lng: number } | null;
  days: string[];
  perDay: boolean;
  timeWindowIds: string[];
  hoursByDay: Array<{ day: string; hours: number[] }>;
  matchCount: number;
  createdAt: string;
  updatedAt: string;
};

export type GameJson = Record<string, unknown> & { id: string; sportId: string };

export type RequestsServer = {
  requests: RequestJson[];
  /** The games that fit a request, by what it asks for now. */
  matchesFor: (request: RequestJson) => GameJson[];
  /** The player's level for a sport, as a new or saved request gets it. */
  levelFor: (sportId: string) => number | null;
  /** The id the next new request gets. */
  nextId: string;
  /** Bodies of the changes saved, oldest first, and the ids cancelled. */
  saved: Array<Record<string, unknown>>;
  cancelled: string[];
  /** Set to answer the next save or cancel with this status instead. */
  failNext: number | null;
  /** How often the list was asked for. */
  listed: number;
};

export const TENNIS_DOUBLES: GameJson = {
  id: "1f3a5b7c-9d1e-4f2a-b4c6-8e0f2a4b6c8d",
  title: "Tennis doubles",
  sportId: "tennis",
  formatId: "doubles",
  venue: { id: "clujana", name: "Terenuri tenis Clujana" },
  startsAt: "2026-12-10T17:30:00Z",
  lengthMinutes: 90,
  levelId: "int",
  filled: 3,
  total: 4,
  publicPositions: [{ positionId: null, open: 1 }],
  organiserFirstName: "Mara",
  myStatus: null,
};

export const TENNIS_SINGLES: GameJson = {
  id: "4b6d8f0a-2c4e-4a6b-8d0f-1a3c5e7a9b1d",
  title: "Tennis singles",
  sportId: "tennis",
  formatId: "singles",
  venue: { id: "unirea", name: "Baza Sportivă Unirea" },
  startsAt: "2026-12-12T17:30:00Z",
  lengthMinutes: 60,
  levelId: "int",
  filled: 1,
  total: 2,
  publicPositions: [{ positionId: null, open: 1 }],
  organiserFirstName: "Ioana",
  myStatus: null,
};

export const PADEL_DOUBLES: GameJson = {
  id: "7c9e1a3b-5d7f-4b9c-a1e3-2b4d6f8a0c2e",
  title: "Padel doubles",
  sportId: "padel",
  formatId: "doubles",
  venue: { id: "winners", name: "Winners Sports Club" },
  startsAt: "2026-12-12T08:00:00Z",
  lengthMinutes: 90,
  levelId: "beg",
  filled: 2,
  total: 4,
  publicPositions: [{ positionId: null, open: 2 }],
  organiserFirstName: "Radu",
  myStatus: null,
};

const NOW = "2026-12-10T13:00:00Z";

export function requestOf(id: string, fields: Partial<RequestJson> = {}): RequestJson {
  return {
    id,
    status: "open",
    sportId: "tennis",
    level: 4.6,
    cityId: "cluj",
    distanceKm: 5,
    near: { lat: 46.7712, lng: 23.6236 },
    days: ["2026-12-10", "2026-12-12"],
    perDay: false,
    timeWindowIds: ["evening"],
    hoursByDay: [],
    matchCount: 0,
    createdAt: "2026-12-09T10:00:00Z",
    updatedAt: "2026-12-09T10:00:00Z",
    ...fields,
  };
}

const problem = (route: Route, status: number) =>
  route.fulfill({
    status,
    contentType: "application/problem+json",
    json: { type: "about:blank", title: "Not done", status },
  });

export async function setUpRequests(
  page: Page,
  start: Partial<Pick<RequestsServer, "requests" | "matchesFor" | "levelFor" | "nextId">> = {},
): Promise<RequestsServer> {
  const server: RequestsServer = {
    requests: start.requests ?? [],
    // Tennis requests fit the two tennis games, padel ones the padel game.
    matchesFor:
      start.matchesFor ??
      ((request) =>
        request.sportId === "tennis"
          ? [TENNIS_DOUBLES, TENNIS_SINGLES]
          : request.sportId === "padel"
            ? [PADEL_DOUBLES]
            : []),
    levelFor: start.levelFor ?? ((sportId) => (sportId === "tennis" ? 4.6 : null)),
    nextId: start.nextId ?? "9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d",
    saved: [],
    cancelled: [],
    failNext: null,
    listed: 0,
  };
  let saves = 0;
  const counted = (request: RequestJson): RequestJson => ({
    ...request,
    matchCount: server.matchesFor(request).length,
  });
  const failing = () => {
    const status = server.failNext;
    server.failNext = null;
    return status;
  };

  await page.route(/\/api\/v1\/me\/match-requests(\/[^?]*)?(\?.*)?$/, async (route) => {
    const method = route.request().method();
    const [, id, action] =
      /\/match-requests(?:\/([^/?]+))?(?:\/([^/?]+))?/.exec(new URL(route.request().url()).pathname) ?? [];
    const found = server.requests.find((request) => request.id === id);

    if (!id && method === "GET") {
      server.listed += 1;
      const items = server.requests.filter((request) => request.status === "open").map(counted);
      return route.fulfill({ json: { items, nextCursor: null } });
    }
    if (!id && method === "POST") {
      const status = failing();
      if (status) return problem(route, status);
      const body = route.request().postDataJSON() as Partial<RequestJson>;
      server.saved.push(body);
      const created = requestOf(server.nextId, {
        ...body,
        level: server.levelFor(body.sportId ?? "tennis"),
        createdAt: NOW,
        updatedAt: NOW,
      });
      server.requests.unshift(created);
      return route.fulfill({ status: 201, json: counted(created) });
    }
    if (!found) return problem(route, 404);
    if (action === "matches" && method === "GET") {
      const items = server.matchesFor(found).map((game) => ({
        game,
        facts: { day: "2026-12-10", startHour: 19, timeWindowId: "evening", distanceKm: null },
      }));
      return route.fulfill({ json: { items, nextCursor: null, requestStatus: found.status } });
    }
    if (action === "cancel" && method === "POST") {
      const status = failing();
      if (status) return problem(route, status);
      found.status = "cancelled";
      server.cancelled.push(found.id);
      return route.fulfill({ json: counted(found) });
    }
    if (!action && method === "GET") return route.fulfill({ json: counted(found) });
    if (!action && method === "PUT") {
      const status = failing();
      if (status) return problem(route, status);
      if (found.status !== "open") return problem(route, 409);
      const body = route.request().postDataJSON() as Partial<RequestJson>;
      server.saved.push(body);
      saves += 1;
      Object.assign(found, body, {
        level: server.levelFor(body.sportId ?? found.sportId),
        // Each save is a new version of the request.
        updatedAt: `2026-12-10T13:00:${String(saves).padStart(2, "0")}Z`,
      });
      return route.fulfill({ json: counted(found) });
    }
    return route.fallback();
  });
  return server;
}
