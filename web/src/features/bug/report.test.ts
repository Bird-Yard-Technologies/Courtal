import { describe, expect, it } from "vitest";

import {
  areaOf,
  BUG_AREAS,
  freshDraft,
  IMAGE_MAX_BYTES,
  imageName,
  imageOk,
  screenOf,
  toFormData,
} from "./report";

describe("areaOf", () => {
  it("is the tab with no sheet open", () => {
    expect(areaOf("home", [])).toBe("home");
    expect(areaOf("courts", [])).toBe("courts");
    expect(areaOf("games", [])).toBe("games");
    expect(areaOf("profile", [])).toBe("profile");
  });

  it("is the top sheet's area, as in the prototype", () => {
    expect(areaOf("home", ["find"])).toBe("find");
    expect(areaOf("home", ["organise"])).toBe("organise");
    expect(areaOf("games", ["edit:42"])).toBe("organise");
    expect(areaOf("home", ["share:42"])).toBe("organise");
    expect(areaOf("home", ["game:42"])).toBe("games");
    expect(areaOf("games", ["game:42", "chat:42"])).toBe("chat");
    expect(areaOf("home", ["chats"])).toBe("chat");
    expect(areaOf("games", ["venue:clujana"])).toBe("courts");
    expect(areaOf("games", ["game:42", "player:7:tennis"])).toBe("profile");
    expect(areaOf("home", ["notifications"])).toBe("profile");
  });

  it("looks under the bug report itself", () => {
    expect(areaOf("profile", ["game:42", "bug"])).toBe("games");
    expect(areaOf("courts", ["bug"])).toBe("courts");
  });

  it("is Something else for a sheet it does not know", () => {
    expect(areaOf("home", ["new-sheet"])).toBe("other");
  });

  it("is Find a match on a request's results", () => {
    expect(areaOf("home", [], true)).toBe("find");
    expect(areaOf("games", [], true)).toBe("games");
    expect(areaOf("home", ["game:42"], true)).toBe("games");
  });

  it("only gives areas the form shows", () => {
    for (const tab of ["home", "courts", "games", "profile"] as const) {
      expect(BUG_AREAS).toContain(areaOf(tab, []));
    }
  });
});

describe("screenOf", () => {
  it("is the tab's path", () => {
    expect(screenOf("home", [])).toBe("/");
    expect(screenOf("games", [])).toBe("/games");
  });

  it("adds the open sheets by name, without their ids", () => {
    expect(screenOf("games", ["game:42", "player:7:tennis"])).toBe("/games?sheet=game&sheet=player");
    expect(screenOf("home", ["game:42", "bug"])).toBe("/?sheet=game");
  });

  it("says when Home shows a request's results", () => {
    expect(screenOf("home", [], true)).toBe("/?request");
    expect(screenOf("home", ["level"], true)).toBe("/?request&sheet=level");
  });

  it("stays inside what the API takes", () => {
    expect(
      screenOf(
        "games",
        Array.from({ length: 40 }, () => "game:42"),
      ).length,
    ).toBe(200);
  });
});

describe("freshDraft", () => {
  it("starts on the screen's area, Annoying and the screenshot on, as in the prototype", () => {
    expect(freshDraft("games")).toEqual({ area: "games", text: "", severity: "annoying", screenshot: true });
  });
});

describe("imageOk", () => {
  it("takes PNG, JPEG and WebP up to 5 MB", () => {
    expect(imageOk({ type: "image/png", size: 1000 })).toBe(true);
    expect(imageOk({ type: "image/jpeg", size: IMAGE_MAX_BYTES })).toBe(true);
    expect(imageOk({ type: "image/webp", size: 1 })).toBe(true);
  });

  it("refuses other types, empty files and files over 5 MB", () => {
    expect(imageOk({ type: "image/gif", size: 1000 })).toBe(false);
    expect(imageOk({ type: "application/pdf", size: 1000 })).toBe(false);
    expect(imageOk({ type: "image/png", size: 0 })).toBe(false);
    expect(imageOk({ type: "image/png", size: IMAGE_MAX_BYTES + 1 })).toBe(false);
  });
});

describe("toFormData", () => {
  it("sends the fields that have a value", () => {
    const form = toFormData(
      {
        area: "games",
        text: "Nothing happened",
        severity: "blocks",
        device: undefined,
        os: "",
        browser: "Chrome 131",
      },
      null,
    );
    expect(Object.fromEntries(form.entries())).toEqual({
      area: "games",
      text: "Nothing happened",
      severity: "blocks",
      browser: "Chrome 131",
    });
  });

  it("sends the image under a name of ours, never the file's own", () => {
    const file = new File(["x"], "My holiday in Mamaia.png", { type: "image/png" });
    const sent = toFormData({ area: "home" }, file).get("screenshot") as File;
    expect(sent.name).toBe("screenshot.png");
    expect(sent.type).toBe("image/png");
  });

  it("names a JPEG and a WebP by their type", () => {
    expect(imageName("image/jpeg")).toBe("screenshot.jpg");
    expect(imageName("image/webp")).toBe("screenshot.webp");
  });
});
