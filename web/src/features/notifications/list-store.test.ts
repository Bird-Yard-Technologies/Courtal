import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";

import type { AppNotification } from "./list";
import {
  listClosed,
  markAllRead,
  moreNotifications,
  notificationList,
  refreshNotifications,
  reloadNotifications,
  resetNotificationList,
} from "./list-store";

// The browser client, with an address Node can fetch and whatever `fetch` the test stubs.
vi.mock("@/lib/api/browser", () => {
  const client = createApiClient("http://localhost", (input) => globalThis.fetch(input));
  return { browserApi: () => client, csrfHeaders: async () => ({}) };
});
vi.mock("@/components/sheet", () => ({ useSheetStack: () => [] }));

const item = (id: string, read = false) => ({ id, read }) as AppNotification;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("the notification list's store", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    resetNotificationList();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const first = () => json({ items: [item("a"), item("b", true)], nextCursor: "next", unreadCount: 4 });

  it("loads the first page once for calls at the same moment", async () => {
    fetchMock.mockImplementation(async () => first());
    await Promise.all([reloadNotifications(), refreshNotifications()]);
    await refreshNotifications();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(notificationList()).toMatchObject({ status: "ready", unreadCount: 4, nextCursor: "next" });
  });

  it("says when it could not load, and keeps what is there when a later load fails", async () => {
    fetchMock.mockImplementation(async () => json({ status: 500 }, 500));
    await reloadNotifications();
    expect(notificationList().status).toBe("failed");
    fetchMock.mockImplementation(async () => first());
    await reloadNotifications();
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await reloadNotifications();
    expect(notificationList()).toMatchObject({ status: "ready", unreadCount: 4 });
  });

  it("adds the next page, and says when it could not", async () => {
    fetchMock.mockImplementationOnce(async () => first());
    await reloadNotifications();
    fetchMock.mockImplementationOnce(async () => json({ status: 500 }, 500));
    expect(await moreNotifications()).toBe(false);
    fetchMock.mockImplementationOnce(async () =>
      json({ items: [item("b", true), item("c")], nextCursor: null, unreadCount: 4 }),
    );
    expect(await moreNotifications()).toBe(true);
    expect(new URL((fetchMock.mock.calls[2][0] as Request).url).searchParams.get("cursor")).toBe("next");
    expect(notificationList().items.map((one) => one.id)).toEqual(["a", "b", "c"]);
    expect(notificationList().nextCursor).toBeNull();
  });

  it("marks everything read at once, and puts the count back when that fails", async () => {
    fetchMock.mockImplementationOnce(async () => first());
    await reloadNotifications();
    fetchMock.mockImplementationOnce(async () => json({ status: 500 }, 500));
    await markAllRead();
    expect(notificationList().unreadCount).toBe(4);
    listClosed();
    expect(notificationList().items[0].read).toBe(false);

    fetchMock.mockImplementationOnce(async () => new Response(null, { status: 204 }));
    const marking = markAllRead();
    expect(notificationList().unreadCount).toBe(0);
    await marking;
    expect(notificationList().unreadCount).toBe(0);
    const request = fetchMock.mock.calls[2][0] as Request;
    expect(`${request.method} ${new URL(request.url).pathname}`).toBe("POST /api/v1/me/notifications/read");
    expect(await request.json()).toEqual({});
    // The rows still say what was new.
    expect(notificationList().items[0].read).toBe(false);
    // Until the list closes.
    listClosed();
    expect(notificationList().items.every((one) => one.read)).toBe(true);

    await markAllRead();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
