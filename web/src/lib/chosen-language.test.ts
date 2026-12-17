import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "./api/client";
import { chooseLanguage, followLanguage, keepLanguage, resetFollowing } from "./chosen-language";
import { currentMe, resetMe, setMe, type Me } from "./me";
import { forgetSession, navigation } from "./session";

vi.mock("./api/browser", () => {
  const client = createApiClient("http://localhost", (input) => globalThis.fetch(input));
  return { browserApi: () => client, csrfHeaders: async () => ({}) };
});

const me = (changes: Partial<Me> = {}) =>
  ({ id: "me", language: "en", languageSetByHand: false, ...changes }) as Me;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("the language picked by hand (COURTAL-196)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let reload: ReturnType<typeof vi.spyOn>;
  let go: ReturnType<typeof vi.spyOn>;
  const bodies = () => Promise.all(fetchMock.mock.calls.map(([input]) => (input as Request).clone().json()));

  beforeEach(() => {
    resetMe();
    resetFollowing();
    document.cookie = "courtal_language=; Max-Age=0; Path=/";
    window.history.replaceState(null, "", "/profile?sheet=account");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB"]);
    reload = vi.spyOn(navigation, "reload").mockImplementation(() => {});
    go = vi.spyOn(navigation, "go").mockImplementation(() => {});
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("is saved, kept in this browser, and the page loads again in it", async () => {
    setMe(me());
    fetchMock.mockImplementation(async () => json(me({ language: "ro", languageSetByHand: true })));
    expect(await chooseLanguage("ro")).toBe(true);
    expect(await bodies()).toEqual([{ language: "ro", languageSetByHand: true }]);
    expect(currentMe()).toMatchObject({ language: "ro", languageSetByHand: true });
    expect(document.cookie).toContain("courtal_language=ro");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("leaves an address that names another language", async () => {
    window.history.replaceState(null, "", "/en/profile?sheet=account");
    fetchMock.mockImplementation(async () => json(me({ language: "ro", languageSetByHand: true })));
    await chooseLanguage("ro");
    expect(go).toHaveBeenCalledWith("/profile?sheet=account");
  });

  it("changes nothing when it could not be saved", async () => {
    fetchMock.mockImplementation(async () => json({ status: 500 }, 500));
    expect(await chooseLanguage("ro")).toBe(false);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await chooseLanguage("ro")).toBe(false);
    expect(document.cookie).not.toContain("courtal_language");
    expect(reload).not.toHaveBeenCalled();
  });

  it("made on another device shows here too, and is never overwritten from the browser", async () => {
    await followLanguage(me({ language: "ro", languageSetByHand: true }), "en");
    expect(document.cookie).toContain("courtal_language=ro");
    expect(reload).toHaveBeenCalledOnce();
    // Shown in it: nothing more to do.
    await followLanguage(me({ language: "ro", languageSetByHand: true }), "ro");
    expect(reload).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is forgotten with the session, and when the account has none any more", () => {
    keepLanguage(me({ language: "ro", languageSetByHand: true }));
    forgetSession();
    expect(document.cookie).not.toContain("courtal_language");
    keepLanguage(me({ language: "ro", languageSetByHand: true }));
    keepLanguage(me({ language: "ro" }));
    expect(document.cookie).not.toContain("courtal_language");
  });

  it("without a choice, the account follows the browser, asked once", async () => {
    setMe(me({ language: "ro" }));
    fetchMock.mockImplementation(async () => json(me({ language: "en" })));
    await followLanguage(me({ language: "ro" }), "en");
    expect(await bodies()).toEqual([{ language: "en" }]);
    expect(currentMe()?.language).toBe("en");
    await followLanguage(me({ language: "ro" }), "en");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
  });
});
