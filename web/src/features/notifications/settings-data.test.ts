// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";

import type { NotificationSettings } from "./push-support";

// The browser client, with an address Node can fetch and whatever `fetch` the test stubs.
vi.mock("@/lib/api/browser", () => {
  const client = createApiClient("http://localhost", (input) => globalThis.fetch(input));
  return { browserApi: () => client, csrfHeaders: async () => ({}) };
});

const USER = "3f2b8c1e-6d4a-4e9b-a7c2-1b5d9e0f4a63";

const SETTINGS: NotificationSettings = {
  pushPublicKey: "AQID",
  items: [
    { type: "join_request", email: true, push: true },
    { type: "chat_message", email: false, push: true },
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("notification settings", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let data: typeof import("./settings-data");

  beforeEach(async () => {
    vi.resetModules();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    data = await import("./settings-data");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function loaded() {
    fetchMock.mockResolvedValueOnce(json(SETTINGS));
    const hook = renderHook(() => data.useNotificationSettings(USER));
    await waitFor(() => expect(hook.result.current).toEqual(SETTINGS));
    fetchMock.mockClear();
    return hook;
  }

  const push = (hook: { result: { current: NotificationSettings | null | undefined } }, type: string) =>
    hook.result.current?.items.find((item) => item.type === type)?.push;

  it("loads nothing without an account, and once with one", async () => {
    const none = renderHook(() => data.useNotificationSettings(undefined));
    expect(none.result.current).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(json(SETTINGS));
    const first = renderHook(() => data.useNotificationSettings(USER));
    const second = renderHook(() => data.useNotificationSettings(USER));
    await waitFor(() => expect(first.result.current).toEqual(SETTINGS));
    expect(second.result.current).toEqual(SETTINGS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("waits until they are wanted, and then keeps showing them", async () => {
    fetchMock.mockResolvedValueOnce(json(SETTINGS));
    const hook = renderHook(({ wanted }) => data.useNotificationSettings(USER, wanted), {
      initialProps: { wanted: false },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    hook.rerender({ wanted: true });
    await waitFor(() => expect(hook.result.current).toEqual(SETTINGS));
    // The sheet closes: what was loaded stays while it slides away.
    hook.rerender({ wanted: false });
    expect(hook.result.current).toEqual(SETTINGS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says when they could not be loaded, and loads them again when asked", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 500 }, 500));
    const hook = renderHook(() => data.useNotificationSettings(USER));
    await waitFor(() => expect(hook.result.current).toBeNull());

    fetchMock.mockResolvedValueOnce(json(SETTINGS));
    act(() => data.reloadNotificationSettings(USER));
    await waitFor(() => expect(hook.result.current).toEqual(SETTINGS));
  });

  it("shows a change at once and sends only that type", async () => {
    const hook = await loaded();
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));

    let saved!: Promise<boolean>;
    act(() => {
      saved = data.saveSetting("chat_message", "push", false);
    });
    expect(push(hook, "chat_message")).toBe(false);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.method).toBe("PATCH");
    expect(new URL(request.url).pathname).toBe("/api/v1/me/notification-settings");
    expect(await request.json()).toEqual({ items: [{ type: "chat_message", email: false, push: false }] });

    answer(json(SETTINGS));
    await act(async () => expect(await saved).toBe(true));
    expect(push(hook, "chat_message")).toBe(false);
  });

  it("puts the switch back when saving fails", async () => {
    const hook = await loaded();
    fetchMock.mockResolvedValueOnce(json({ status: 500 }, 500));
    await act(async () => expect(await data.saveSetting("join_request", "push", false)).toBe(false));
    expect(push(hook, "join_request")).toBe(true);
  });

  it("puts the switch back when the network fails", async () => {
    const hook = await loaded();
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await act(async () => expect(await data.saveSetting("join_request", "push", false)).toBe(false));
    expect(push(hook, "join_request")).toBe(true);
  });

  it("sends two quick changes in order, each with how things are then", async () => {
    const hook = await loaded();
    fetchMock.mockImplementation(async () => json(SETTINGS));
    await act(async () => {
      const first = data.saveSetting("join_request", "push", false);
      const second = data.saveSetting("join_request", "email", false);
      await Promise.all([first, second]);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const last = (await (fetchMock.mock.calls[1][0] as Request).json()) as unknown;
    expect(last).toEqual({ items: [{ type: "join_request", email: false, push: false }] });
    expect(hook.result.current?.items[0]).toEqual({ type: "join_request", email: false, push: false });
  });

  it("saves nothing before the settings are loaded", async () => {
    expect(await data.saveSetting("join_request", "push", false)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
