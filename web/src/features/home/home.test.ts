import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import { greeting, partOfDay } from "./home";

const en = { t: messagesFor("en").home };
const ro = { t: messagesFor("ro").home };

describe("greeting", () => {
  it("turns at 12:00 and 18:00, as in the prototype", () => {
    expect(partOfDay(0)).toBe("evening");
    expect(partOfDay(4)).toBe("evening");
    expect(partOfDay(5)).toBe("morning");
    expect(partOfDay(11)).toBe("morning");
    expect(partOfDay(12)).toBe("afternoon");
    expect(partOfDay(17)).toBe("afternoon");
    expect(partOfDay(18)).toBe("evening");
    expect(partOfDay(23)).toBe("evening");
  });

  it("greets by first name in both languages", () => {
    expect(greeting(15, "Iarina", en.t)).toBe("Good afternoon, Iarina");
    expect(greeting(8, "Iarina", ro.t)).toBe("Bună dimineața, Iarina");
    expect(greeting(20, "Iarina", ro.t)).toBe("Bună seara, Iarina");
  });

  it("leaves the name out while it is not known", () => {
    expect(greeting(15, undefined, en.t)).toBe("Good afternoon");
  });
});
