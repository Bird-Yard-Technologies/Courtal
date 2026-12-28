import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n";

import { checkForm, errorsFor } from "./errors";

const t = messagesFor("en").auth;

describe("checkForm", () => {
  it("finds nothing wrong with a full form", () => {
    expect(checkForm("ana@example.com", "correct-horse-battery", "signup", t)).toEqual({});
    expect(checkForm("ana@example.com", "short", "signin", t)).toEqual({});
  });

  it("names each field that is empty or wrong", () => {
    expect(checkForm("", "", "signin", t)).toEqual({
      email: "Enter your email.",
      password: "Enter your password.",
    });
    expect(checkForm("ana", "short", "signup", t)).toEqual({
      email: "Enter a valid email address.",
      password: "Use at least 10 characters.",
    });
  });

  it("asks a new person for a first name (COURTAL-393)", () => {
    const good = ["ana@example.com", "correct-horse-battery", "signup", t] as const;
    expect(checkForm(...good, "  ")).toEqual({ firstName: "Enter your first name." });
    expect(checkForm(...good, "Ana")).toEqual({});
  });

  it("tells a new person the length even when the password is empty", () => {
    expect(checkForm("ana@example.com", "", "signup", t).password).toBe("Use at least 10 characters.");
  });

  it("speaks Romanian on a Romanian page", () => {
    const ro = messagesFor("ro").auth;
    expect(checkForm("", "abc", "signup", ro)).toEqual({
      email: "Scrie adresa ta de email.",
      password: "Folosește cel puțin 10 caractere.",
    });
  });
});

describe("errorsFor", () => {
  it("puts an email that is taken next to the email", () => {
    expect(errorsFor({ why: "email-taken" }, "signup", t)).toEqual({
      taken: true,
      email: "An account with this email already exists.",
    });
  });

  it("puts a wrong email or password next to the password", () => {
    expect(errorsFor({ why: "wrong" }, "signin", t)).toEqual({ password: "Wrong email or password." });
  });

  it("uses its own texts for the fields the backend refuses", () => {
    expect(errorsFor({ why: "fields", fields: { email: true, password: true } }, "signup", t)).toEqual({
      email: "Enter a valid email address.",
      password: "This password is too easy to guess. Choose another one.",
    });
    expect(errorsFor({ why: "fields", fields: { email: false, password: true } }, "signin", t)).toEqual({
      password: "Wrong email or password.",
    });
  });

  it("shows the rest under the form", () => {
    expect(errorsFor({ why: "too-many" }, "signin", t)).toEqual({
      form: "Too many attempts. Wait a minute and try again.",
    });
    expect(errorsFor({ why: "failed" }, "signup", t)).toEqual({ form: "That did not work. Try again." });
    expect(errorsFor({ why: "unavailable" }, "signup", t)).toEqual({ form: "That did not work. Try again." });
  });
});
