// @vitest-environment node
import vm from "node:vm";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { OPEN_SHEET_MESSAGE } from "./push-support";
import { serviceWorkerSource } from "./service-worker";

/*
 * The service worker's script, run here with a stand-in for the browser's service worker scope: what it shows for a push
 * and where a tap on the notification goes.
 */

const SOURCE = serviceWorkerSource({ icon: "/icon-192.png", badge: "/badge-96.png" });
const GAME = "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c";

type Listener = (event: Record<string, unknown>) => void;
type Client = { url: string; focus: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> };

function worker(pages: Client[] = []) {
  const listeners: Record<string, Listener> = {};
  const scope = {
    location: { origin: "https://courtal.ro" },
    addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
    skipWaiting: vi.fn(),
    registration: { showNotification: vi.fn(async () => undefined) },
    clients: {
      claim: vi.fn(async () => undefined),
      matchAll: vi.fn(async () => pages),
      openWindow: vi.fn(async () => null),
    },
  };
  vm.runInNewContext(SOURCE, { self: scope, URL });

  /** Sends an event and waits for what the worker asked the browser to wait for. */
  async function send(type: string, event: Record<string, unknown>) {
    const waits: Promise<unknown>[] = [];
    listeners[type]({ ...event, waitUntil: (wait: Promise<unknown>) => waits.push(wait) });
    await Promise.all(waits);
  }
  const push = (message: unknown) =>
    send("push", {
      data:
        message === undefined
          ? null
          : { json: () => (typeof message === "string" ? JSON.parse(message) : message) },
    });
  async function tap() {
    const [, options] = scope.registration.showNotification.mock.calls.at(-1) as unknown as [
      string,
      { data: unknown },
    ];
    const close = vi.fn();
    await send("notificationclick", { notification: { close, data: options.data } });
    return close;
  }
  return { scope, send, push, tap };
}

const page = (url: string): Client => {
  const client: Client = { url, focus: vi.fn(), postMessage: vi.fn() };
  client.focus.mockResolvedValue(client);
  return client;
};

const message = (changes: Record<string, unknown> = {}) => ({
  notificationId: "4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8",
  type: "join_request",
  text: "Mara asked to join Football 6v6",
  count: 1,
  gameId: GAME,
  chatId: null,
  groupId: null,
  courtBookingId: null,
  url: "https://courtal.ro/g/EVKA9M",
  tag: "n-4e5f6a7b",
  ...changes,
});

describe("the service worker", () => {
  let sw: ReturnType<typeof worker>;

  beforeEach(() => {
    sw = worker();
  });

  it("shows a push with its text, and its tag so an update replaces the earlier one", async () => {
    await sw.push(message());
    expect(sw.scope.registration.showNotification).toHaveBeenCalledWith("Courtal", {
      body: "Mara asked to join Football 6v6",
      tag: "n-4e5f6a7b",
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      data: { sheet: `game:${GAME}`, url: "https://courtal.ro/g/EVKA9M" },
    });
  });

  it("shows nothing for a push it cannot read", async () => {
    await sw.push(undefined);
    await sw.push("not json");
    await sw.push({ type: "join_request" });
    expect(sw.scope.registration.showNotification).not.toHaveBeenCalled();
  });

  it("opens the game's sheet for a join request, in a new page when Courtal is not open", async () => {
    await sw.push(message());
    const close = await sw.tap();
    expect(close).toHaveBeenCalled();
    expect(sw.scope.clients.openWindow).toHaveBeenCalledWith(`/?sheet=game:${GAME}`);
  });

  it("opens the chat for a chat message", async () => {
    await sw.push(message({ type: "chat_message", chatId: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4" }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenCalledWith(`/?sheet=chat:${GAME}`);
  });

  it("opens the court booking for one the venue moved", async () => {
    const id = "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4";
    await sw.push(message({ type: "court_booking_moved", gameId: null, courtBookingId: id }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenCalledWith(`/?sheet=booking:${id}`);
  });

  it("opens the venue's times at an hour that became free, and nothing that is not one", async () => {
    const free = { type: "court_free", gameId: null, url: "https://courtal.ro/courts" };
    await sw.push(message({ ...free, courtSheet: "enjoy:tennis:60:1798561800" }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenCalledWith("/?sheet=court:enjoy:tennis:60:1798561800");
    await sw.push(message({ ...free, courtSheet: "enjoy&next=//evil" }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenLastCalledWith("https://courtal.ro/courts");
  });

  it("opens the sheet in a Courtal page that is already open, on top of where the person is", async () => {
    const games = page("https://courtal.ro/ro/games?sheet=chats");
    sw = worker([page("https://courtal.ro/g/EVKA9M"), games]);
    await sw.push(message());
    await sw.tap();
    expect(games.focus).toHaveBeenCalled();
    expect(games.postMessage).toHaveBeenCalledWith({ type: OPEN_SHEET_MESSAGE, sheet: `game:${GAME}` });
    expect(sw.scope.clients.openWindow).not.toHaveBeenCalled();
  });

  it("does not use a page that has no sheets, or another site's page", async () => {
    sw = worker([page("https://courtal.ro/en/welcome"), page("https://example.com/")]);
    await sw.push(message());
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenCalledWith(`/?sheet=game:${GAME}`);
  });

  it("opens a new page when the open one cannot be brought forward", async () => {
    const home = page("https://courtal.ro/");
    home.focus.mockRejectedValue(new Error("not allowed"));
    sw = worker([home]);
    await sw.push(message());
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenCalledWith(`/?sheet=game:${GAME}`);
  });

  it("opens the address from the backend when there is no game, and Home when that is no web address", async () => {
    await sw.push(message({ gameId: null, url: "https://courtal.ro" }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenLastCalledWith("https://courtal.ro");

    await sw.push(message({ gameId: null, url: "javascript:alert(1)" }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenLastCalledWith("/");
  });

  it("opens the group sheet for the group types (COURTAL-177)", async () => {
    const group = "6b1f0c2e-8a4d-4f3b-9c7e-2d5a8b1c4e6f";
    for (const type of ["group_join_request", "group_invitation", "group_request_accepted"]) {
      await sw.push(
        message({ type, gameId: null, groupId: group, url: `https://courtal.app/groups/${group}` }),
      );
      await sw.tap();
      expect(sw.scope.clients.openWindow).toHaveBeenLastCalledWith(`/?sheet=group:${group}`);
    }
  });

  it("opens the game sheet for spot_filled, which carries a game", async () => {
    await sw.push(message({ type: "spot_filled" }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenLastCalledWith(`/?sheet=game:${GAME}`);
  });

  it("does not take a group id that is not one", async () => {
    await sw.push(message({ gameId: null, groupId: "x:y", url: "https://courtal.ro" }));
    await sw.tap();
    expect(sw.scope.clients.openWindow).toHaveBeenLastCalledWith("https://courtal.ro");
  });

  it("takes over as soon as it is installed, so a new version shows the next push", async () => {
    await sw.send("install", {});
    expect(sw.scope.skipWaiting).toHaveBeenCalled();
    await sw.send("activate", {});
    expect(sw.scope.clients.claim).toHaveBeenCalled();
  });
});
