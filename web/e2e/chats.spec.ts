import AxeBuilder from "@axe-core/playwright";
import type { Page, WebSocketRoute } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The Chats inbox and the unread badge on Home (COURTAL-77). The tests answer the REST calls themselves
 * and play the server's side of the live connection with page.routeWebSocket, as the chat sheet's tests do
 * (chat.spec.ts). A message arriving from a second real browser, through the backend, is checked by hand
 * (see the pull request). The time is fixed at Thursday 10 December 2026, 15:00 in Cluj.
 */

const ME_ID = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";

const ME = {
  id: ME_ID,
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

type Message = {
  id: string;
  chatId: string;
  kind: "text" | "system";
  systemKey: "chat_opened" | "payment_requested" | null;
  sender: { userId: string | null; firstName: string; initial: string } | null;
  text: string | null;
  sentAt: string;
};

type Summary = {
  id: string;
  gameId: string;
  title: string;
  sportId: string;
  startsAt: string | null;
  lastMessage: Message | null;
  unread: boolean;
  readOnly: boolean;
};

const MARA = { userId: "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5", firstName: "Mara", initial: "M" };
const IOANA = { userId: "8e9f0a1b-2c3d-4e4f-9a5b-6c7d8e9f0a1b", firstName: "Ioana", initial: "I" };
const VLAD = { userId: "7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a", firstName: "Vlad", initial: "V" };
const IARINA = { userId: ME_ID, firstName: "Iarina", initial: "I" };

const FOOTBALL = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const TENNIS = "3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f";
const PADEL = "4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a";
const gameOf = (chatId: string) => chatId.replace(/^./, "9");

let counter = 0;
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 10, 12, 0) + minutes * 60_000).toISOString();
const text = (chatId: string, sender: Message["sender"], body: string, minutes: number): Message => ({
  id: `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
  chatId,
  kind: "text",
  systemKey: null,
  sender,
  text: body,
  sentAt: at(minutes),
});
const opened = (chatId: string): Message => ({
  id: `11111111-0000-4000-8000-${chatId.slice(0, 8)}0000`,
  chatId,
  kind: "system",
  systemKey: "chat_opened",
  sender: null,
  text: null,
  sentAt: "2026-12-08T09:00:00Z",
});

const summary = (
  id: string,
  title: string,
  sportId: string,
  startsAt: string | null,
  lastMessage: Message | null,
  unread: boolean,
): Summary => ({ id, gameId: gameOf(id), title, sportId, startsAt, lastMessage, unread, readOnly: false });

/** As in screenshot 18-chats: two chats with something new, one read. */
const SCREENSHOT = (): Summary[] => [
  summary(
    FOOTBALL,
    "Football 6v6",
    "football",
    "2026-12-12T17:00:00Z",
    text(FOOTBALL, MARA, "Ajung cu 5 minute mai târziu.", 3),
    true,
  ),
  summary(
    TENNIS,
    "Tennis doubles",
    "tennis",
    "2026-12-11T16:00:00Z",
    text(TENNIS, MARA, "Am mingi noi, nu mai aduceți.", 2),
    true,
  ),
  summary(
    PADEL,
    "Padel doubles",
    "padel",
    "2026-12-13T09:00:00Z",
    text(PADEL, IOANA, "Am o rachetă în plus dacă are cineva nevoie.", 1),
    false,
  ),
];

type Socket = { ws: WebSocketRoute; topics: string[]; open: boolean };

type Server = {
  /** The inbox, latest activity first. */
  chats: Summary[];
  /** Whether Iarina organises each game, by game id. Not listed: she does. */
  organises: Record<string, boolean>;
  /** How many times the inbox was asked for. */
  loads: number;
  /** The inbox answers 500 while this is set. */
  down: boolean;
  /** The chats marked read, in order. */
  reads: string[];
  sockets: Socket[];
};

async function setUp(page: Page, baseURL: string | undefined, chats: Summary[] = SCREENSHOT()) {
  const server: Server = { chats, organises: {}, loads: 0, down: false, reads: [], sockets: [] };
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/open-games?*", (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(
    (url) => url.pathname === "/api/v1/chats",
    async (route) => {
      server.loads += 1;
      if (server.down) {
        await route.fulfill({ status: 500, json: { status: 500, title: "Error" } });
        return;
      }
      const unreadCount = server.chats.filter((chat) => chat.unread).length;
      await route.fulfill({ json: { items: server.chats, nextCursor: null, unreadCount } });
    },
  );
  const byPath = (url: URL, index: number) => url.pathname.split("/")[index];
  // The chat's header, for the chat sheet and for who organises a chat nobody wrote in yet.
  await page.route("**/api/v1/games/*/chat", async (route) => {
    const gameId = byPath(new URL(route.request().url()), 4);
    const chat = server.chats.find((c) => c.gameId === gameId)!;
    await route.fulfill({
      json: {
        id: chat.id,
        gameId,
        title: chat.title,
        sportId: chat.sportId,
        startsAt: chat.startsAt,
        playerCount: 3,
        organiser: server.organises[gameId] ?? true,
        readOnly: chat.readOnly,
        closesAt: null,
        unread: chat.unread,
      },
    });
  });
  await page.route("**/api/v1/chats/*/read", async (route) => {
    const chatId = byPath(new URL(route.request().url()), 4);
    server.reads.push(chatId);
    const chat = server.chats.find((c) => c.id === chatId);
    if (chat) chat.unread = false;
    await route.fulfill({ status: 204 });
  });
  await page.route(
    (url) => /^\/api\/v1\/chats\/[^/]+\/messages$/.test(url.pathname),
    async (route) => {
      const request = route.request();
      const chatId = byPath(new URL(request.url()), 4);
      const chat = server.chats.find((c) => c.id === chatId)!;
      if (request.method() === "POST") {
        const body = request.postDataJSON() as { text: string };
        const message = text(chatId, IARINA, body.text.trim(), 40);
        chat.lastMessage = message;
        await route.fulfill({ status: 201, json: message });
        push(server, message);
        return;
      }
      const items = chat.lastMessage?.kind === "text" ? [chat.lastMessage, opened(chatId)] : [opened(chatId)];
      await route.fulfill({ json: { items, nextCursor: null } });
    },
  );
  // The live connection: a STOMP server that answers CONNECT and notes each SUBSCRIBE.
  await page.routeWebSocket(/\/ws$/, (ws) => {
    const socket: Socket = { ws, topics: [], open: true };
    server.sockets.push(socket);
    ws.onClose(() => {
      socket.open = false;
    });
    ws.onMessage((data) => {
      const frame = String(data);
      if (frame.startsWith("CONNECT\n")) {
        ws.send("CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0");
      } else if (frame.startsWith("SUBSCRIBE\n")) {
        socket.topics.push(/destination:(.*)\n/.exec(frame)?.[1] ?? "");
      } else if (frame.startsWith("DISCONNECT\n")) {
        socket.open = false;
      }
    });
  });
  return server;
}

/** Pushes a new message to every connection subscribed to its chat, as the backend does. */
function push(server: Server, message: Message) {
  const topic = `/topic/chats/${message.chatId}`;
  const body = JSON.stringify({ type: "message", chatId: message.chatId, message });
  for (const socket of server.sockets) {
    if (!socket.open || !socket.topics.includes(topic)) continue;
    socket.ws.send(`MESSAGE\ndestination:${topic}\ncontent-type:application/json\n\n${body}\0`);
  }
}

/** Someone writes in a chat: the server has the message, and pushes it. */
function arrives(server: Server, message: Message) {
  const chat = server.chats.find((c) => c.id === message.chatId)!;
  chat.lastMessage = message;
  chat.unread = true;
  server.chats = [chat, ...server.chats.filter((c) => c !== chat)];
  push(server, message);
}

const topicsOf = (...chatIds: string[]) => chatIds.map((id) => `/topic/chats/${id}`).sort();
/** The topics of the connections that are open now, one list per connection. */
const following = (server: Server) => server.sockets.filter((s) => s.open).map((s) => [...s.topics].sort());

const inbox = (page: Page) => page.locator('dialog[data-sheet="chats"]');
const chatSheet = (page: Page) => page.locator('dialog[data-sheet="chat"]');
const rows = (page: Page) => inbox(page).getByRole("listitem");
const chatButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Opens Home and waits until the inbox is loaded and followed. */
async function openHome(page: Page, server: Server, path = "/") {
  await page.goto(path);
  await expect(page.getByRole("button", { name: /^(Chats|Chaturi)/ })).toBeVisible();
  const open = server.chats.filter((chat) => !chat.readOnly).map((chat) => chat.id);
  if (open.length) await expect.poll(() => following(server)).toEqual([topicsOf(...open)]);
}

async function openInbox(page: Page) {
  await page.getByRole("button", { name: /^(Chats|Chaturi)/ }).click();
  await expect(inbox(page)).toHaveAttribute("data-state", "open");
}

test.describe("Chats inbox", () => {
  test("shows the unread badge on Home and one row per chat, as in the screenshot", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    const button = chatButton(page, "Chats, 2 unread");
    await expect(button).toBeVisible();
    await expect(button).toHaveText("2");

    await openInbox(page);
    await expect(page).toHaveURL(/\?sheet=chats$/);
    const sheet = inbox(page);
    await expect(sheet.getByRole("heading", { name: "Chats" })).toBeVisible();
    await expect(sheet.getByText("Every game gets one. It closes when the game ends.")).toBeVisible();
    await expect(rows(page)).toHaveCount(3);
    await expect(rows(page).nth(0)).toContainText("Football 6v6");
    await expect(rows(page).nth(0)).toContainText("Sat 12 Dec");
    await expect(rows(page).nth(0)).toContainText("Mara: Ajung cu 5 minute mai târziu.");
    await expect(rows(page).nth(0).getByText("Unread")).toBeAttached();
    await expect(rows(page).nth(1)).toContainText("Tennis doubles");
    await expect(rows(page).nth(1)).toContainText("Tomorrow");
    await expect(rows(page).nth(1).getByText("Unread")).toBeAttached();
    await expect(rows(page).nth(2)).toContainText("Padel doubles");
    await expect(rows(page).nth(2)).toContainText("Sun 13 Dec");
    await expect(rows(page).nth(2)).toContainText("Ioana: Am o rachetă în plus");
    await expect(rows(page).nth(2).getByText("Unread")).toHaveCount(0);

    await expectLayoutOk(page, { within: 'dialog[data-sheet="chats"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="chats"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("is in Romanian for a Romanian browser", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server, "/ro");
    await expect(chatButton(page, "Chaturi, 2 necitite")).toBeVisible();
    await openInbox(page);
    await expect(inbox(page).getByRole("heading", { name: "Chaturi" })).toBeVisible();
    await expect(
      inbox(page).getByText("Fiecare meci are unul. Se închide când se termină meciul."),
    ).toBeVisible();
    await expect(rows(page).nth(0)).toContainText("Sâm 12 dec");
    await expect(rows(page).nth(1)).toContainText("Mâine");
    await expect(rows(page).nth(0).getByText("Necitit")).toBeAttached();
  });

  test("updates the badge and the rows when a message arrives", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await expect(chatButton(page, "Chats, 2 unread")).toBeVisible();

    // On Home, with no sheet open.
    arrives(server, text(PADEL, VLAD, "Aduc eu mingile.", 20));
    await expect(chatButton(page, "Chats, 3 unread")).toHaveText("3");

    // With the inbox open.
    await openInbox(page);
    await expect(rows(page).nth(0)).toContainText("Padel doubles");
    await expect(rows(page).nth(0)).toContainText("Vlad: Aduc eu mingile.");
    await expect(rows(page).nth(0).getByText("Unread")).toBeAttached();
    arrives(server, text(TENNIS, MARA, "Ne vedem la 18.", 21));
    await expect(rows(page).nth(0)).toContainText("Tennis doubles");
    await expect(rows(page).nth(0)).toContainText("Mara: Ne vedem la 18.");
    // The list was not asked for again: the messages came over the live connection.
    expect(server.loads).toBeLessThanOrEqual(2);
  });

  test("clears the dot and the badge when a chat is opened, and comes back to the inbox when it closes", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await openInbox(page);

    await rows(page).nth(0).getByRole("button").click();
    await expect(chatSheet(page)).toHaveAttribute("data-state", "open");
    await expect(chatSheet(page).getByText("Ajung cu 5 minute mai târziu.")).toBeVisible();
    await expect.poll(() => server.reads).toContain(FOOTBALL);

    // A message in the open chat is read at once; one in another chat is not.
    arrives(server, text(FOOTBALL, MARA, "Am ajuns.", 22));
    await expect(chatSheet(page).getByText("Am ajuns.", { exact: true })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(chatSheet(page)).toHaveCount(0);
    await expect(inbox(page)).toHaveAttribute("data-state", "open");
    await expect(page).toHaveURL(/\?sheet=chats$/);
    const football = rows(page).filter({ hasText: "Football 6v6" });
    await expect(football).toContainText("Mara: Am ajuns.");
    await expect(football.getByText("Unread")).toHaveCount(0);
    await expect(rows(page).filter({ hasText: "Tennis doubles" }).getByText("Unread")).toBeAttached();

    await page.keyboard.press("Escape");
    await expect(inbox(page)).toHaveCount(0);
    await expect(chatButton(page, "Chats, 1 unread")).toHaveText("1");
  });

  test("shows your own message as yours, without a dot", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await openInbox(page);
    await rows(page).filter({ hasText: "Padel doubles" }).getByRole("button").click();
    const field = chatSheet(page).getByRole("textbox", { name: "Message" });
    await field.fill("O iau eu.");
    await field.press("Enter");
    await expect(chatSheet(page).getByText("O iau eu.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(chatSheet(page)).toHaveCount(0);

    await expect(rows(page).nth(0)).toContainText("Padel doubles");
    await expect(rows(page).nth(0)).toContainText("You: O iau eu.");
    await expect(rows(page).nth(0).getByText("Unread")).toHaveCount(0);
  });

  test("opens a chat with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await openInbox(page);
    const first = rows(page).nth(0).getByRole("button");
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(chatSheet(page)).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    await expect(chatSheet(page)).toHaveCount(0);
    // Focus is back on the row that opened the chat.
    await expect(first).toBeFocused();
  });

  test("shows the first message of a chat nobody wrote in, for the organiser and for a player", async ({
    page,
    baseURL,
  }) => {
    const chats = [
      summary(FOOTBALL, "Football 6v6", "football", "2026-12-12T17:00:00Z", opened(FOOTBALL), false),
      summary(TENNIS, "Tennis doubles", "tennis", null, opened(TENNIS), true),
    ];
    const server = await setUp(page, baseURL, chats);
    server.organises[gameOf(TENNIS)] = false;
    await openHome(page, server);
    await openInbox(page);
    await expect(rows(page).nth(0)).toContainText("Group chat for your game. It closes when the game ends.");
    await expect(rows(page).nth(1)).toContainText("You joined the group chat. It closes when the game ends.");
    // Find one later: the game has no day yet.
    await expect(rows(page).nth(1)).not.toContainText(/Dec|Today|Tomorrow/);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="chats"]' });
  });

  test("keeps the chats that have closed under Past chats, greyed, and they can still be read", async ({
    page,
    baseURL,
  }) => {
    // The closed chat has the latest activity: it still goes under the open ones.
    const chats = SCREENSHOT();
    chats[0].readOnly = true;
    chats[0].unread = false;
    const server = await setUp(page, baseURL, [chats[0], chats[1], chats[2]]);
    await openHome(page, server);
    await openInbox(page);

    const sheet = inbox(page);
    await expect(sheet.getByRole("heading", { name: "Past chats", level: 3 })).toBeVisible();
    const current = sheet.getByRole("list", { name: "Chats", exact: true }).getByRole("listitem");
    const past = sheet.getByRole("list", { name: "Past chats" }).getByRole("listitem");
    await expect(current).toHaveCount(2);
    await expect(current.nth(0)).toContainText("Tennis doubles");
    await expect(current.nth(1)).toContainText("Padel doubles");
    await expect(past).toHaveCount(1);
    await expect(past.nth(0)).toContainText("Football 6v6");
    // The title sits between the two lists, in the sheet's own title style. Read in one go: the sheet may
    // still be sliding up.
    const tops = await sheet.evaluate((el) => {
      const top = (node: Element | null | undefined) => node!.getBoundingClientRect().top;
      const lists = el.querySelectorAll("ul");
      return [top(lists[0].lastElementChild), top(el.querySelector("h3")), top(lists[1].firstElementChild)];
    });
    expect(tops[1]).toBeGreaterThan(tops[0]);
    expect(tops[2]).toBeGreaterThan(tops[1]);
    const size = (name: string) =>
      sheet.getByRole("heading", { name, exact: true }).evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size("Past chats")).toBe(await size("Chats"));

    const closedRow = past.nth(0).getByRole("button");
    await expect(closedRow).toHaveAttribute("data-closed", "true");
    await expect(closedRow.getByText("Closed")).toBeAttached();
    await expect(current.nth(0).getByRole("button")).not.toHaveAttribute("data-closed");
    // Grey, and still readable.
    await expectLayoutOk(page, { within: 'dialog[data-sheet="chats"]' });
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="chats"]').analyze();
    expect(results.violations).toEqual([]);

    await closedRow.click();
    await expect(chatSheet(page).getByText("This chat has closed. You can still read it.")).toBeVisible();
    await expect(chatSheet(page).getByText("Ajung cu 5 minute mai târziu.", { exact: true })).toBeVisible();
  });

  test("shows no Past chats title while no chat has closed, and only that part when all have", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await openInbox(page);
    await expect(rows(page)).toHaveCount(3);
    await expect(inbox(page).getByRole("heading", { name: "Past chats" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(inbox(page)).toHaveCount(0);

    for (const chat of server.chats) chat.readOnly = true;
    await page.clock.setFixedTime(new Date("2026-12-10T13:01:00Z"));
    await openInbox(page);
    await expect(inbox(page).getByRole("heading", { name: "Past chats" })).toBeVisible();
    await expect(inbox(page).getByRole("list", { name: "Past chats" }).getByRole("listitem")).toHaveCount(3);
    await expect(inbox(page).getByRole("list", { name: "Chats", exact: true })).toHaveCount(0);
    await expect(inbox(page).getByText("No chats yet.")).toHaveCount(0);
  });

  test("moves a chat under Past chats when it closes while the inbox is open", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await openInbox(page);
    const football = rows(page).filter({ hasText: "Football 6v6" }).getByRole("button");
    await expect(football).not.toHaveAttribute("data-closed");
    await expect(inbox(page).getByRole("heading", { name: "Past chats" })).toHaveCount(0);
    const body = JSON.stringify({ type: "closed", chatId: FOOTBALL, message: null });
    server.sockets[0].ws.send(
      `MESSAGE\ndestination:/topic/chats/${FOOTBALL}\ncontent-type:application/json\n\n${body}\0`,
    );
    await expect(football).toHaveAttribute("data-closed", "true");
    const past = inbox(page).getByRole("list", { name: "Past chats" }).getByRole("listitem");
    await expect(past).toHaveCount(1);
    await expect(past).toContainText("Football 6v6");
  });

  test("counts a system message as unread, like any other", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await expect(chatButton(page, "Chats, 2 unread")).toBeVisible();
    arrives(server, {
      id: "22222222-0000-4000-8000-000000000001",
      chatId: PADEL,
      kind: "system",
      systemKey: "payment_requested",
      sender: null,
      text: null,
      sentAt: at(30),
    });
    await expect(chatButton(page, "Chats, 3 unread")).toBeVisible();
    await openInbox(page);
    await expect(rows(page).nth(0)).toContainText("Padel doubles");
    await expect(rows(page).nth(0)).toContainText("Payment requests sent.");
    await expect(rows(page).nth(0).getByText("Unread")).toBeAttached();
  });

  test("says so when there are no chats", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, []);
    await openHome(page, server);
    const button = chatButton(page, "Chats");
    await expect(button).toBeVisible();
    await expect(button).toHaveText("");
    await openInbox(page);
    await expect(
      inbox(page).getByText("No chats yet. Join or organise a game and its chat shows up here."),
    ).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    // Nothing to follow: no live connection is opened.
    expect(server.sockets).toHaveLength(0);
    const results = await new AxeBuilder({ page }).include('dialog[data-sheet="chats"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("says so when the chats could not be loaded, and shows them once they can", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    server.down = true;
    await page.goto("/");
    await expect(chatButton(page, "Chats")).toBeVisible();
    await openInbox(page);
    await expect(inbox(page).getByText("Your chats could not be loaded.")).toBeVisible();
    server.down = false;
    // The next try comes by itself.
    await expect(rows(page)).toHaveCount(3, { timeout: 15_000 });
    await expect(inbox(page).getByText("Your chats could not be loaded.")).toHaveCount(0);
  });

  test("catches up after the connection drops", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openHome(page, server);
    await expect(chatButton(page, "Chats, 2 unread")).toBeVisible();

    // The connection drops, and a message is sent while it is down.
    const before = server.sockets[0];
    await before.ws.close();
    before.open = false;
    const padel = server.chats.find((c) => c.id === PADEL)!;
    padel.lastMessage = text(PADEL, VLAD, "Mai e un loc.", 25);
    padel.unread = true;
    await page.clock.setFixedTime(new Date("2026-12-10T13:01:00Z"));

    await expect
      .poll(() => following(server), { timeout: 15_000 })
      .toEqual([topicsOf(FOOTBALL, TENNIS, PADEL)]);
    await expect(chatButton(page, "Chats, 3 unread")).toBeVisible();
  });

  test("opens from its address on another tab, and follows the chats only while it is open", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await page.goto("/games?sheet=chats");
    await expect(inbox(page)).toHaveAttribute("data-state", "open");
    await expect(rows(page)).toHaveCount(3);
    await expect.poll(() => following(server)).toEqual([topicsOf(FOOTBALL, TENNIS, PADEL)]);
    await page.keyboard.press("Escape");
    await expect(inbox(page)).toHaveCount(0);
    await expect.poll(() => following(server)).toEqual([]);
  });
});
