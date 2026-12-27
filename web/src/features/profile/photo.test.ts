// @vitest-environment node
// Node's own FormData: a request made in Node does not take the one of the simulated browser (jsdom 31).
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";
import { currentMe, resetMe, setMe, type Me } from "@/lib/me";

import { fitWithin, PHOTO_MAX_BYTES, removePhoto, savePhoto } from "./photo";

vi.mock("@/lib/api/browser", () => ({ browserApi: () => undefined, csrfHeaders: async () => ({}) }));

const ADDRESS = "/api/v1/players/me/photo?v=1";
const photo = (type = "image/jpeg", size = 100) =>
  new File([new Uint8Array(size)], "IMG_at_home.jpg", { type });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("your photo (COURTAL-206)", () => {
  let requests: Request[];
  const answering = (response: () => Response) =>
    createApiClient("http://localhost", async (input) => {
      requests.push(input as Request);
      return response();
    });
  beforeEach(() => {
    requests = [];
    resetMe();
    setMe({ id: "me", avatarUrl: null } as Me);
  });

  it("is sent as a form, under a name of ours, and shows everywhere", async () => {
    const api = answering(() => json({ id: "me", avatarUrl: ADDRESS }));
    const append = vi.spyOn(FormData.prototype, "append");
    expect(await savePhoto(photo(), { api })).toBe("saved");
    expect(`${requests[0].method} ${new URL(requests[0].url).pathname}`).toBe("PUT /api/v1/me/photo");
    expect(append).toHaveBeenCalledWith("photo", expect.any(File), "photo.jpg");
    expect(currentMe()?.avatarUrl).toBe(ADDRESS);
    append.mockRestore();
  });

  it("is made smaller first when it is over the API's limit", async () => {
    const shrink = vi.fn(async () => new Blob(["small"], { type: "image/jpeg" }));
    const api = answering(() => json({ id: "me", avatarUrl: ADDRESS }));
    expect(await savePhoto(photo("image/png", PHOTO_MAX_BYTES), { api, shrink })).toBe("saved");
    expect(shrink).not.toHaveBeenCalled();
    expect(await savePhoto(photo("image/png", PHOTO_MAX_BYTES + 1), { api, shrink })).toBe("saved");
    expect(shrink).toHaveBeenCalledOnce();
    // One the browser cannot read is not sent.
    expect(await savePhoto(photo("image/png", PHOTO_MAX_BYTES + 1), { api, shrink: async () => null })).toBe(
      "unusable",
    );
    expect(requests).toHaveLength(2);
  });

  it("says why it was not saved", async () => {
    const save = (status: number) => savePhoto(photo(), { api: answering(() => json({ status }, status)) });
    expect(await savePhoto(photo("image/webp"), { api: answering(() => json({})) })).toBe("unusable");
    expect(await savePhoto(photo("image/jpeg", 0), { api: answering(() => json({})) })).toBe("unusable");
    expect(requests).toEqual([]);
    expect(await save(400)).toBe("unusable");
    expect(await save(429)).toBe("too-many");
    expect(await save(500)).toBe("failed");
    expect(currentMe()?.avatarUrl).toBeNull();
  });

  it("can be removed", async () => {
    setMe({ id: "me", avatarUrl: ADDRESS } as Me);
    expect(await removePhoto(answering(() => json({ status: 500 }, 500)))).toBe(false);
    expect(currentMe()?.avatarUrl).toBe(ADDRESS);
    expect(await removePhoto(answering(() => new Response(null, { status: 204 })))).toBe(true);
    expect(currentMe()?.avatarUrl).toBeNull();
  });

  it("keeps its shape when it is made smaller, and never grows", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});
