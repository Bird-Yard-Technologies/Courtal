import { describe, expect, it } from "vitest";

import { isManagementHost, isManagementPage, managementPage, needsAccountOn } from "./management-host";

describe("the venue calendar's address", () => {
  it("is known by its first word, on every environment", () => {
    for (const host of ["management.courtal.ro", "management.localhost:3000", "MANAGEMENT.courtal.ro"]) {
      expect(isManagementHost(host), host).toBe(true);
    }
    for (const host of ["courtal.ro", "www.courtal.ro", "localhost:3000", "my-management.ro", "", null]) {
      expect(isManagementHost(host), String(host)).toBe(false);
    }
  });

  it("leads to the pages in the management folder", () => {
    expect(managementPage("/")).toBe("/management");
    expect(managementPage("/settings")).toBe("/management/settings");
    expect(managementPage("/ro/settings")).toBe("/management/settings");
  });

  it("needs an account for every page but the few that open without one", () => {
    const host = "management.courtal.ro";
    for (const path of [
      "/",
      "/ro",
      "/settings",
      "/en/settings/",
      "/games",
      "/welcomes",
      "/reset-password/x",
    ]) {
      expect(needsAccountOn(host, path), path).toBe(true);
    }
    for (const path of ["/welcome", "/ro/welcome", "/reset-password", "/gallery/"]) {
      expect(needsAccountOn(host, path), path).toBe(false);
    }
    // Courtal's own address keeps its own list.
    expect(needsAccountOn("courtal.ro", "/games")).toBe(true);
    expect(needsAccountOn("courtal.ro", "/settings")).toBe(false);
  });

  it("recognises that folder however it is written", () => {
    for (const path of ["/management", "/en/management/settings", "//management", "/%6danagement"]) {
      expect(isManagementPage(path), path).toBe(true);
    }
    for (const path of ["/", "/managements", "/games/management", "/%E0%A4%A"]) {
      expect(isManagementPage(path), path).toBe(false);
    }
  });
});
