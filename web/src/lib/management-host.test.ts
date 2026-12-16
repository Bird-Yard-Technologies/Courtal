import { describe, expect, it } from "vitest";

import { isManagementHost, isManagementPage, managementPage } from "./management-host";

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

  it("recognises that folder however it is written", () => {
    for (const path of ["/management", "/en/management/settings", "//management", "/%6danagement"]) {
      expect(isManagementPage(path), path).toBe(true);
    }
    for (const path of ["/", "/managements", "/games/management", "/%E0%A4%A"]) {
      expect(isManagementPage(path), path).toBe(false);
    }
  });
});
