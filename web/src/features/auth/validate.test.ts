import { describe, expect, it } from "vitest";

import { checkEmail, checkPassword } from "./validate";

describe("checkEmail", () => {
  it("accepts an ordinary address, with spaces around it", () => {
    expect(checkEmail("andrei.pop@example.com")).toBeNull();
    expect(checkEmail("  ana+tenis@mail.example.ro ")).toBeNull();
  });

  it("says when it is missing", () => {
    expect(checkEmail("")).toBe("missing");
    expect(checkEmail("   ")).toBe("missing");
  });

  it("refuses what is not an address", () => {
    for (const value of [
      "andrei",
      "andrei@",
      "@example.com",
      "andrei@example",
      "a b@example.com",
      "a@b..com",
    ]) {
      expect(checkEmail(value), value).toBe("invalid");
    }
  });

  it("refuses an address longer than the API takes", () => {
    expect(checkEmail(`${"a".repeat(250)}@example.com`)).toBe("invalid");
  });
});

describe("checkPassword", () => {
  it("needs at least 10 characters for a new password", () => {
    expect(checkPassword("123456789", true)).toBe("short");
    expect(checkPassword("1234567890", true)).toBeNull();
  });

  it("only needs something typed to sign in", () => {
    expect(checkPassword("short", false)).toBeNull();
    expect(checkPassword("", false)).toBe("missing");
    expect(checkPassword("", true)).toBe("missing");
  });
});
