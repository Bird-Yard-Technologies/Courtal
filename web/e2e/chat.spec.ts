import AxeBuilder from "@axe-core/playwright";
import type { Page, WebSocketRoute } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";

/*
 * The chat sheet (COURTAL-76). The tests answer the chat's REST calls themselves and play the server's side
 * of the live connection with page.routeWebSocket: they answer CONNECT, note each SUBSCRIBE and push
 * messages, as the backend does over STOMP (api/CHAT.md). Two real browsers chatting through the backend
 * is checked by hand (see the pull request). The time is fixed at Thursday 10 December 2026, 15:00 in Cluj.
 */

const GAME_ID = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";
const CHAT_ID = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
/** The mock server's example game, which the Share sheet shows. */
const SHARE_GAME_ID = "3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a";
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

const CHAT = {
  id: CHAT_ID,
  gameId: GAME_ID,
  title: "Football 6v6",
  sportId: "football",
  startsAt: "2026-12-12T17:00:00Z",
  playerCount: 3,
  organiser: true,
  readOnly: false,
  closesAt: "2026-12-12T18:30:00Z",
  unread: true,
};

type Message = {
  id: string;
  chatId: string;
  kind: "text" | "system";
  systemKey: "chat_opened" | "payment_requested" | "payment_reminder" | null;
  sender: { userId: string | null; firstName: string; initial: string } | null;
  text: string | null;
  sentAt: string;
};

const VLAD = { userId: "7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a", firstName: "Vlad", initial: "V" };
const MARA = { userId: "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5", firstName: "Mara", initial: "M" };
const IARINA = { userId: ME_ID, firstName: "Iarina", initial: "I" };

let counter = 0;
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 10, 12, 0) + minutes * 60_000).toISOString();
const text = (sender: Message["sender"], body: string, minutes: number): Message => ({
  id: `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
  chatId: CHAT_ID,
  kind: "text",
  systemKey: null,
  sender,
  text: body,
  sentAt: at(minutes),
});
const OPENED: Message = {
  id: "00000000-0000-4000-8000-000000000000",
  chatId: CHAT_ID,
  kind: "system",
  systemKey: "chat_opened",
  sender: null,
  text: null,
  sentAt: "2026-12-08T09:00:00Z",
};

/** As in the screenshot: the system message, then Vlad and Mara. */
const SCREENSHOT = () => [
  OPENED,
  text(VLAD, "Eu aduc mingea.", 1),
  text(MARA, "Ajung cu 5 minute mai târziu.", 2),
];

type Server = {
  chat: typeof CHAT;
  /** Every message the server has, in any order. */
  messages: Message[];
  sent: string[];
  /** The key each message came with. */
  keys: string[];
  reads: number;
  cursors: (string | null)[];
  /** The status the next sends get instead of 201. */
  sendStatus: number | null;
  /** How many of the next loads of messages fail. */
  failLoads: number;
  /** The session has run out: the messages answer 401 until it is refreshed. */
  expired: boolean;
  refreshes: number;
  sockets: WebSocketRoute[];
  subscriptions: string[];
};

async function setUp(
  page: Page,
  baseURL: string | undefined,
  changes: { messages?: Message[]; chat?: Partial<typeof CHAT> } = {},
): Promise<Server> {
  const server: Server = {
    chat: { ...CHAT, ...changes.chat },
    messages: changes.messages ?? SCREENSHOT(),
    sent: [],
    keys: [],
    reads: 0,
    cursors: [],
    sendStatus: null,
    failLoads: 0,
    expired: false,
    refreshes: 0,
    sockets: [],
    subscriptions: [],
  };
  await page.clock.setFixedTime(new Date("2026-12-10T13:00:00Z"));
  await page.context().addCookies([{ name: "courtal_session", value: "e2e", url: baseURL! }]);
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/auth/csrf", (route) => route.fulfill({ status: 204 }));
  // No chats in the inbox, so Home follows none and the chat sheet's connection is the only one.
  await page.route(
    (url) => url.pathname === "/api/v1/chats",
    (route) => route.fulfill({ json: { items: [], nextCursor: null, unreadCount: 0 } }),
  );
  // Any game: the Share sheet opens the chat of the mock server's example game.
  await page.route("**/api/v1/games/*/chat", (route) => route.fulfill({ json: server.chat }));
  await page.route("**/api/v1/auth/refresh", async (route) => {
    server.refreshes += 1;
    server.expired = false;
    await route.fulfill({ status: 204 });
  });
  await page.route(`**/api/v1/chats/${CHAT_ID}/read`, async (route) => {
    server.reads += 1;
    await route.fulfill({ status: 204 });
  });
  await page.route(
    (url) => url.pathname === `/api/v1/chats/${CHAT_ID}/messages`,
    async (route) => {
      const request = route.request();
      const problem = (status: number, type: string) =>
        route.fulfill({
          status,
          contentType: "application/problem+json",
          body: JSON.stringify({ type: `https://courtal.app/problems/${type}`, title: type, status }),
        });
      if (server.expired) {
        await problem(401, "unauthorized");
        return;
      }
      if (request.method() === "GET" && server.failLoads > 0) {
        server.failLoads -= 1;
        await problem(500, "internal");
        return;
      }
      if (request.method() === "POST") {
        const body = request.postDataJSON() as { text: string; requestKey: string };
        server.sent.push(body.text);
        server.keys.push(body.requestKey);
        if (server.sendStatus) {
          const types: Record<number, string> = { 404: "chat-not-found", 409: "chat-closed" };
          await problem(server.sendStatus, types[server.sendStatus] ?? "internal");
          return;
        }
        const message = text(IARINA, body.text.trim(), 30 + server.sent.length);
        server.messages.push(message);
        await route.fulfill({ status: 201, json: message });
        return;
      }
      const url = new URL(request.url());
      const cursor = url.searchParams.get("cursor");
      const limit = Number(url.searchParams.get("limit") ?? 20);
      server.cursors.push(cursor);
      const newestFirst = [...server.messages].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
      const from = cursor ? Number(cursor) : 0;
      const items = newestFirst.slice(from, from + limit);
      const nextCursor = from + limit < newestFirst.length ? String(from + limit) : null;
      await route.fulfill({ json: { items, nextCursor } });
    },
  );
  // The live connection: a STOMP server that answers CONNECT and notes each SUBSCRIBE.
  await page.routeWebSocket(/\/ws$/, (ws) => {
    server.sockets.push(ws);
    ws.onMessage((data) => {
      const frame = String(data);
      if (frame.startsWith("CONNECT\n")) {
        ws.send("CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0");
      } else if (frame.startsWith("SUBSCRIBE\n")) {
        server.subscriptions.push(/destination:(.*)\n/.exec(frame)?.[1] ?? "");
      }
    });
  });
  return server;
}

/** Pushes a chat event to the newest connection, as the backend does when someone writes. */
function push(server: Server, event: { type: "message"; message: Message } | { type: "closed" }) {
  const body = JSON.stringify({ chatId: CHAT_ID, message: null, ...event });
  server.sockets
    .at(-1)!
    .send(
      `MESSAGE\ndestination:/topic/chats/${CHAT_ID}\ncontent-type:application/json\nsubscription:sub-0\n\n${body}\0`,
    );
}

const sheet = (page: Page) => page.locator('dialog[data-sheet="chat"]');
const room = (page: Page) => sheet(page).locator("[data-live]");
const field = (page: Page) => sheet(page).getByRole("textbox", { name: "Message" });
const messages = (page: Page) => sheet(page).getByRole("region", { name: "Messages" });

/** Opens the chat on the Games tab, and waits until it is live. */
async function openChat(page: Page, server: Server) {
  await page.goto(`/games?sheet=chat:${GAME_ID}`);
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
  await expect(room(page)).toHaveAttribute("data-live", "live");
  await expect.poll(() => server.subscriptions).toEqual([`/topic/chats/${CHAT_ID}`]);
  // The catch-up after connecting.
  await expect.poll(() => server.cursors.length).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(300);
}

test.describe("Chat sheet", () => {
  test("shows the game, the system message and the messages, as in the screenshot", async ({
    page,
    baseURL,
  }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    const s = sheet(page);
    await expect(s.getByRole("heading", { name: "Football 6v6" })).toBeAttached();
    await expect(s.getByText("Football 6v6", { exact: true }).last()).toBeVisible();
    await expect(s.getByText("3 players, until the game ends")).toBeVisible();
    await expect(s.getByText("Group chat for your game. It closes when the game ends.")).toBeVisible();
    await expect(s.getByText("Vlad", { exact: true })).toBeVisible();
    await expect(s.getByText("Eu aduc mingea.")).toBeVisible();
    await expect(s.getByText("Mara", { exact: true })).toBeVisible();
    await expect(s.getByText("Ajung cu 5 minute mai târziu.")).toBeVisible();
    await expect(field(page)).toHaveAttribute("placeholder", "Message");
    await expect(s.getByRole("button", { name: "Send" })).toBeVisible();
    // Opening the chat marks it read.
    await expect.poll(() => server.reads).toBeGreaterThanOrEqual(1);
  });

  test("tells a player they joined", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, { chat: { organiser: false } });
    await openChat(page, server);
    await expect(
      sheet(page).getByText("You joined the group chat. It closes when the game ends."),
    ).toBeVisible();
  });

  test("sends with Enter and with the button, and shows yours on the right", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    await field(page).fill("  Eu vin cu mașina.  ");
    await field(page).press("Enter");
    const mine = sheet(page).getByText("Eu vin cu mașina.");
    await expect(mine).toBeVisible();
    await expect(field(page)).toHaveValue("");
    await expect.poll(() => server.sent).toEqual(["Eu vin cu mașina."]);

    await field(page).fill("Aduc și apă.");
    await sheet(page).getByRole("button", { name: "Send" }).click();
    await expect(sheet(page).getByText("Aduc și apă.")).toBeVisible();
    await expect.poll(() => server.sent).toEqual(["Eu vin cu mașina.", "Aduc și apă."]);
    await expect(sheet(page).locator("[data-pending]")).toHaveCount(0);

    // Yours sit on the right, others' on the left, and screen readers hear whose they are.
    const box = (await messages(page).boundingBox())!;
    const right = (await mine.boundingBox())!;
    const left = (await sheet(page).getByText("Eu aduc mingea.").boundingBox())!;
    expect(box.x + box.width - (right.x + right.width)).toBeLessThan(40);
    expect(left.x - box.x).toBeLessThan(40);
    await expect(sheet(page).getByRole("listitem").filter({ hasText: "Aduc și apă." })).toHaveText(
      /^You: Aduc și apă\.\d\d:\d\d$/,
    );

    // An empty message is not sent.
    await field(page).fill("   ");
    await field(page).press("Enter");
    await page.waitForTimeout(300);
    expect(server.sent).toHaveLength(2);
  });

  test("shows your message once when its live copy arrives too", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    await field(page).fill("Ne vedem acolo.");
    await field(page).press("Enter");
    await expect(sheet(page).getByText("Ne vedem acolo.")).toBeVisible();
    // Faded until the server has it.
    await expect(sheet(page).locator("[data-pending]")).toHaveCount(0);
    push(server, { type: "message", message: server.messages.at(-1)! });
    await page.waitForTimeout(300);
    await expect(sheet(page).getByText("Ne vedem acolo.")).toHaveCount(1);
  });

  test("shows other people's messages as they arrive, and marks them read", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    const readsBefore = server.reads;
    const message = text(MARA, "Am ajuns la teren.", 40);
    server.messages.push(message);
    push(server, { type: "message", message });
    await expect(messages(page).getByText("Am ajuns la teren.")).toBeVisible();
    // Screen readers hear who wrote it.
    await expect(sheet(page).locator("[aria-live=polite]")).toHaveText("Mara: Am ajuns la teren.");
    await expect.poll(() => server.reads).toBeGreaterThan(readsBefore);
  });

  test("reconnects after a drop and loads what it missed", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    await expect(room(page)).toHaveAttribute("data-live", "live");

    // A tunnel: the connection drops, and two messages are sent meanwhile.
    await server.sockets[0].close();
    await expect(room(page)).not.toHaveAttribute("data-live", "live");
    server.messages.push(text(VLAD, "Cine aduce tricourile?", 41), text(MARA, "Eu.", 42));

    await expect.poll(() => server.sockets.length, { timeout: 5_000 }).toBe(2);
    await expect(room(page)).toHaveAttribute("data-live", "live");
    await expect(sheet(page).getByText("Cine aduce tricourile?")).toBeVisible();
    await expect(sheet(page).getByText("Eu.", { exact: true })).toBeVisible();
    expect(server.subscriptions).toEqual([`/topic/chats/${CHAT_ID}`, `/topic/chats/${CHAT_ID}`]);
  });

  test("keeps the messages after a reload", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    await field(page).fill("Rămâne și după reîncărcare.");
    await field(page).press("Enter");
    await expect(sheet(page).getByText("Rămâne și după reîncărcare.")).toBeVisible();
    // Stored once it is no longer faded.
    await expect(sheet(page).locator("[data-pending]")).toHaveCount(0);
    await page.reload();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(sheet(page).getByText("Rămâne și după reîncărcare.")).toBeVisible();
    await expect(sheet(page).getByText("Eu aduc mingea.")).toBeVisible();
  });

  test("loads older messages when you scroll up, and keeps your place", async ({ page, baseURL }) => {
    const many = [
      OPENED,
      ...Array.from({ length: 44 }, (_, i) => text(i % 2 ? VLAD : MARA, `Mesajul ${i + 1}`, i)),
    ];
    const server = await setUp(page, baseURL, { messages: many });
    await openChat(page, server);
    // The newest page, scrolled to the bottom.
    await expect(sheet(page).getByText("Mesajul 44", { exact: true })).toBeInViewport();
    await expect(sheet(page).getByText("Mesajul 15", { exact: true })).toBeAttached();
    await expect(sheet(page).getByText("Mesajul 14", { exact: true })).toHaveCount(0);

    const older = page.waitForRequest((r) => r.url().includes("cursor=30"));
    await messages(page).evaluate((el) => el.scrollTo({ top: 0 }));
    await older;
    await expect(sheet(page).getByText("Mesajul 1", { exact: true })).toBeAttached();
    // What was at the top stays in view; the older messages are above it.
    await expect(sheet(page).getByText("Mesajul 15", { exact: true })).toBeInViewport();
    await expect(sheet(page).getByText("Mesajul 1", { exact: true })).not.toBeInViewport();

    await messages(page).evaluate((el) => el.scrollTo({ top: 0 }));
    await expect(
      sheet(page).getByText("Group chat for your game. It closes when the game ends."),
    ).toBeInViewport();
    await page.waitForTimeout(300);
    expect(server.cursors.filter((c) => c === "30")).toHaveLength(1);
  });

  test("starts over after a long drop, so no message is skipped", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    await server.sockets[0].close();
    await expect(room(page)).not.toHaveAttribute("data-live", "live");
    // More was sent meanwhile than the chat loads at once to catch up (five pages of 30).
    server.messages.push(
      ...Array.from({ length: 170 }, (_, i) => text(i % 2 ? VLAD : MARA, `Ratat ${i + 1}`, 50 + i)),
    );
    await expect.poll(() => server.sockets.length, { timeout: 5_000 }).toBe(2);
    await expect(sheet(page).getByText("Ratat 170", { exact: true })).toBeInViewport();
    // The newest 150 are there, and what was on screen before is not: between the two, 20 are missing.
    await expect(sheet(page).getByText("Ratat 21", { exact: true })).toBeAttached();
    await expect(sheet(page).getByText("Ratat 20", { exact: true })).toHaveCount(0);
    await expect(sheet(page).getByText("Eu aduc mingea.")).toHaveCount(0);

    // Scrolling up loads them, then the old messages: nothing is skipped.
    const older = page.waitForRequest((r) => r.url().includes("cursor=150"));
    await messages(page).evaluate((el) => el.scrollTo({ top: 0 }));
    await older;
    await expect(sheet(page).getByText("Ratat 1", { exact: true })).toBeAttached();
    await expect(sheet(page).getByText("Eu aduc mingea.")).toBeAttached();
    await expect(messages(page).locator("li:not([data-day])")).toHaveCount(173);
  });

  test("opens at the newest message when your account answers late", async ({ page, baseURL }) => {
    const many = [
      OPENED,
      ...Array.from({ length: 44 }, (_, i) => text(i % 2 ? VLAD : MARA, `Mesajul ${i + 1}`, i)),
    ];
    const server = await setUp(page, baseURL, { messages: many });
    await page.route("**/api/v1/me", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      await route.fulfill({ json: ME });
    });
    await openChat(page, server);
    await expect(sheet(page).getByText("Mesajul 44", { exact: true })).toBeInViewport();
    // Nothing older was loaded while the messages could not be drawn yet.
    expect(server.cursors.filter((c) => c !== null)).toEqual([]);
  });

  test("marks a message that arrived on a hidden page read when you come back", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    const setVisibility = (state: "hidden" | "visible") =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);
    // Let the reads of opening the chat pass.
    await page.waitForTimeout(1_500);
    const readsBefore = server.reads;

    await setVisibility("hidden");
    const message = text(MARA, "Am ajuns la teren.", 40);
    server.messages.push(message);
    push(server, { type: "message", message });
    await expect(messages(page).getByText("Am ajuns la teren.")).toBeAttached();
    await page.waitForTimeout(1_500);
    // Nobody has seen it yet.
    expect(server.reads).toBe(readsBefore);

    await setVisibility("visible");
    await expect.poll(() => server.reads).toBe(readsBefore + 1);
  });

  test("tries again by itself when the messages could not be loaded", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    server.failLoads = 3;
    await page.goto(`/games?sheet=chat:${GAME_ID}`);
    await expect(messages(page).getByText("This chat could not be loaded.")).toBeVisible();
    await expect(sheet(page).getByText("Eu aduc mingea.")).toBeVisible({ timeout: 10_000 });
    await expect(messages(page).getByText("This chat could not be loaded.")).toHaveCount(0);
    await expect(sheet(page).getByText("Ajung cu 5 minute mai târziu.")).toBeInViewport();
  });

  test("gets a new session when it ran out, and sends the message", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    server.expired = true;
    await field(page).fill("Sesiune nouă");
    await field(page).press("Enter");
    await expect(messages(page).getByText("Sesiune nouă")).toBeVisible();
    await expect(sheet(page).locator("[data-pending]")).toHaveCount(0);
    await expect(sheet(page).getByRole("alert")).toHaveCount(0);
    expect(server.refreshes).toBe(1);
    expect(server.sent).toEqual(["Sesiune nouă"]);
  });

  test("says so when you are no longer in the game", async ({ page, baseURL }) => {
    const gone = "You are no longer in this game, so you cannot see its chat.";
    const server = await setUp(page, baseURL, { chat: { organiser: false } });
    await openChat(page, server);
    // The organiser removed you: the server ends your subscription.
    server.sockets.at(-1)!.send("ERROR\nmessage:chat-not-found\n\n\0");
    await expect(sheet(page).getByText(gone)).toBeVisible();
    await expect(field(page)).toHaveCount(0);
    await expect(sheet(page).getByText("Eu aduc mingea.")).toHaveCount(0);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="chat"]' });

    // The same when a message is what finds out.
    await page.reload();
    await expect(room(page)).toHaveAttribute("data-live", "live");
    server.sendStatus = 404;
    await field(page).fill("Mai sunt aici?");
    await field(page).press("Enter");
    await expect(sheet(page).getByText(gone)).toBeVisible();
    await expect(field(page)).toHaveCount(0);
  });

  test("shows the payment messages in the middle, like the first one", async ({ page, baseURL }) => {
    const system = (systemKey: Message["systemKey"], minutes: number): Message => ({
      ...OPENED,
      id: `00000000-0000-4000-9000-${String(minutes).padStart(12, "0")}`,
      systemKey,
      sentAt: at(minutes),
    });
    const server = await setUp(page, baseURL, {
      messages: [...SCREENSHOT(), system("payment_requested", 5), system("payment_reminder", 6)],
    });
    await openChat(page, server);
    await expect(messages(page).getByText("Payment requests sent.")).toBeVisible();
    await expect(messages(page).getByText("Payment reminder sent to who has not paid.")).toBeVisible();
  });

  test("a closed chat can be read but not written to", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, { chat: { readOnly: true } });
    await openChat(page, server);
    const s = sheet(page);
    await expect(s.getByText("Eu aduc mingea.")).toBeVisible();
    await expect(s.getByText("This chat has closed. You can still read it.")).toBeVisible();
    await expect(s.getByText("3 players", { exact: true })).toBeVisible();
    await expect(field(page)).toHaveCount(0);
    await expect(s.getByRole("button", { name: "Send" })).toHaveCount(0);
  });

  test("closes when the game ends while you are in it", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    push(server, { type: "closed" });
    await expect(sheet(page).getByText("This chat has closed. You can still read it.")).toBeVisible();
    await expect(field(page)).toHaveCount(0);
  });

  test("shows the chat closed when a message comes too late", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    server.sendStatus = 409;
    await field(page).fill("Prea târziu");
    await field(page).press("Enter");
    await expect(sheet(page).getByText("This chat has closed. You can still read it.")).toBeVisible();
    await expect(sheet(page).getByText("Prea târziu")).toHaveCount(0);
  });

  test("puts a message that was not sent back in the field", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    server.sendStatus = 500;
    await field(page).fill("Nu a plecat");
    await field(page).press("Enter");
    await expect(sheet(page).getByRole("alert")).toHaveText("Your message was not sent. Try again.");
    await expect(field(page)).toHaveValue("Nu a plecat");
    await expect(field(page)).toBeFocused();
    await expect(messages(page).getByText("Nu a plecat")).toHaveCount(0);

    server.sendStatus = null;
    await field(page).press("Enter");
    await expect(messages(page).getByText("Nu a plecat")).toBeVisible();
    // It may have arrived the first time: the same key keeps it one message, and the next one has its own.
    await field(page).fill("Nu a plecat");
    await field(page).press("Enter");
    await expect.poll(() => server.keys.length).toBe(3);
    expect(server.keys[1]).toBe(server.keys[0]);
    expect(server.keys[2]).not.toBe(server.keys[0]);
    await expect(sheet(page).getByRole("alert")).toHaveCount(0);
  });

  test("says so when the chat cannot be opened", async ({ page, baseURL }) => {
    await setUp(page, baseURL);
    await page.route(`**/api/v1/games/${GAME_ID}/chat`, (route) =>
      route.fulfill({
        status: 404,
        contentType: "application/problem+json",
        body: JSON.stringify({
          type: "https://courtal.app/problems/chat-not-found",
          title: "x",
          status: 404,
        }),
      }),
    );
    await page.goto(`/games?sheet=chat:${GAME_ID}`);
    await expect(sheet(page).getByText("This chat could not be loaded.")).toBeVisible();
  });

  test("opens from the Share sheet and goes back to it when closed", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await page.route("**/api/v1/games/*/invite-message?*", (route) =>
      route.fulfill({ json: { language: "ro", link: "https://courtal.app/g/7KQ2", text: "Intră aici" } }),
    );
    await page.goto(`/?sheet=share:${SHARE_GAME_ID}`);
    const share = page.locator('dialog[data-sheet="share"]');
    await expect(share).toHaveAttribute("data-state", "open");
    await share.getByRole("button", { name: "Open the group chat" }).click();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(sheet(page).getByText("Eu aduc mingea.")).toBeVisible();
    expect(new URL(page.url()).search).toBe(`?sheet=share:${SHARE_GAME_ID}&sheet=chat:${SHARE_GAME_ID}`);
    await expect.poll(() => server.subscriptions.length).toBe(1);

    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(share).toHaveAttribute("data-state", "open");
    await expect(share).not.toHaveAttribute("data-covered");
    expect(new URL(page.url()).search).toBe(`?sheet=share:${SHARE_GAME_ID}`);
  });

  test("takes taps after a refresh, over the sheet it was opened from (COURTAL-365)", async ({
    page,
    baseURL,
  }) => {
    await setUp(page, baseURL);
    await page.goto(`/?sheet=chats&sheet=chat:${GAME_ID}`);
    for (const refreshed of [false, true]) {
      if (refreshed) await page.reload();
      await expect(sheet(page)).toHaveAttribute("data-state", "open");
      await expect(sheet(page).getByText("Eu aduc mingea.")).toBeVisible();
      await field(page).click({ timeout: 5_000 });
      await page.keyboard.type("Vin");
      await expect(field(page)).toHaveValue("Vin");
    }
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('dialog[data-sheet="chats"]')).not.toHaveAttribute("data-covered");
  });

  test("fits the screen and passes axe, open and closed", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="chat"]' });
    let results = await new AxeBuilder({ page }).include('dialog[data-sheet="chat"]').analyze();
    expect(results.violations).toEqual([]);

    push(server, { type: "closed" });
    await expect(sheet(page).getByText("This chat has closed. You can still read it.")).toBeVisible();
    await expectLayoutOk(page, { within: 'dialog[data-sheet="chat"]' });
    results = await new AxeBuilder({ page }).include('dialog[data-sheet="chat"]').analyze();
    expect(results.violations).toEqual([]);
  });

  test("keeps the field above the bottom of the screen", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    const viewport = page.viewportSize()!;
    const send = (await sheet(page).getByRole("button", { name: "Send" }).boundingBox())!;
    expect(send.y + send.height).toBeLessThanOrEqual(viewport.height - 8);
    const input = (await field(page).boundingBox())!;
    expect(input.height).toBeGreaterThanOrEqual(44);
  });

  test("works with the keyboard", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    // The messages can be scrolled with the keys.
    await messages(page).focus();
    await expect(messages(page)).toBeFocused();
    await field(page).focus();
    await page.keyboard.type("Scris de la tastatură");
    await page.keyboard.press("Enter");
    await expect(messages(page).getByText("Scris de la tastatură")).toBeVisible();
    await sheet(page).getByRole("button", { name: "Send" }).focus();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
  });
});

test.describe("Chat sheet in Romanian", () => {
  test.use({ locale: "ro-RO" });

  test("shows the header, the system message and the field in Romanian", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    await openChat(page, server);
    const s = sheet(page);
    await expect(s.getByText("3 jucători, până se termină meciul")).toBeVisible();
    await expect(
      s.getByText("Chatul de grup al meciului tău. Se închide când se termină meciul."),
    ).toBeVisible();
    await expect(s.getByRole("textbox", { name: "Mesaj" })).toHaveAttribute("placeholder", "Mesaj");
    await expect(s.getByRole("button", { name: "Trimite" })).toBeVisible();
  });

  test("says the chat has closed in Romanian", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL, { chat: { readOnly: true } });
    await openChat(page, server);
    await expect(sheet(page).getByText("Chatul s-a închis. Îl poți citi în continuare.")).toBeVisible();
  });
});

test.describe("Reporting a message (COURTAL-171)", () => {
  test("reports another person's message from its menu, and never your own", async ({ page, baseURL }) => {
    const server = await setUp(page, baseURL);
    const reports: unknown[] = [];
    await page.route("**/api/v1/reports", (route) => {
      reports.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        json: { id: "2e4a6c8e-0a2c-4e6a-8c0e-2a4c6e8a0c2e", createdAt: "2026-12-10T13:00:00Z" },
      });
    });
    await openChat(page, server);
    const s = sheet(page);
    // Only other people's messages have a menu.
    await expect(s.getByRole("button", { name: /^Options for the message from/ })).toHaveCount(2);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="chat"]' });

    const options = s.getByRole("button", { name: "Options for the message from Vlad" });
    await options.click();
    await expect(options).toHaveAttribute("aria-expanded", "true");
    const item = page.getByRole("menuitem", { name: "Report" });
    await expect(item).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(item).toHaveCount(0);
    await expect(options).toBeFocused();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");

    await options.click();
    await item.click();
    const report = page.locator('dialog[data-sheet="report"]');
    await expect(report).toHaveAttribute("data-state", "open");
    await expect(report.getByRole("heading", { name: "Report a message from Vlad" })).toBeVisible();
    await expect(report.getByText("Eu aduc mingea.")).toBeVisible();
    await report.getByRole("radio", { name: "Spam, scams or advertising" }).check();
    await report.getByRole("button", { name: "Send report" }).click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Report sent. The team reads every report, and Vlad is not told." }),
    ).toBeVisible();
    await expect(report).toBeHidden();
    expect(reports).toEqual([{ messageId: server.messages[1].id, reason: "spam" }]);
  });
});

test.describe("Who left and who joined (COURTAL-176)", () => {
  test("shows a player who left and one who joined, in the viewer's language", async ({ page, baseURL }) => {
    const system = (id: string, systemKey: string, about: typeof VLAD, minutes: number): Message =>
      ({ ...OPENED, id, systemKey, about, sentAt: at(minutes) }) as Message;
    const server = await setUp(page, baseURL, {
      messages: [
        ...SCREENSHOT(),
        system("00000000-0000-4000-8000-0000000000a1", "player_left", VLAD, 3),
        system("00000000-0000-4000-8000-0000000000a2", "player_joined", MARA, 4),
      ],
    });
    await openChat(page, server);
    await expect(sheet(page).getByText("Vlad left", { exact: true })).toBeVisible();
    await expect(sheet(page).getByText("Mara joined", { exact: true })).toBeVisible();
    // A system line has no menu to report it.
    await expect(sheet(page).getByRole("button", { name: /^Options for the message from/ })).toHaveCount(2);
    await expectLayoutOk(page, { within: 'dialog[data-sheet="chat"]' });
  });
});
