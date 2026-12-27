import { describe, expect, it, vi } from "vitest";

import { createApiClient } from "@/lib/api/client";

import { resultLine } from "./BookingSearch";
import { findBookings } from "./schedule";

vi.mock("@/lib/api/browser", () => ({ browserApi: () => undefined, csrfHeaders: async () => ({}) }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("the booking search", () => {
  it("writes the day, the time and the court of a result, in Bucharest's time", () => {
    const booking = {
      startsAt: "2026-12-17T17:00:00Z",
      endsAt: "2026-12-17T18:30:00Z",
      courtName: "Teren 2",
    };
    expect(resultLine(booking, "ro")).toBe("Joi, 17 dec, 19:00-20:30, Teren 2");
    expect(resultLine(booking, "en")).toBe("Thursday, 17 Dec, 19:00-20:30, Teren 2");
  });

  it("sends what was typed in the body, never in the address", async () => {
    const fetched = vi.fn(async (request: Request) => {
      expect(request.url).not.toContain("0700");
      expect(await request.json()).toEqual({ text: "0700 000" });
      return json({ items: [{ id: "b" }], nextCursor: null });
    });
    const api = createApiClient("http://localhost", (input) => fetched(input as Request));
    expect(await findBookings("0700 000", api)).toEqual({ items: [{ id: "b" }], more: false });
    expect(fetched).toHaveBeenCalledOnce();
  });

  it("gives null when the bookings could not be asked for", async () => {
    expect(
      await findBookings(
        "ion",
        createApiClient("http://localhost", async () => json({}, 500)),
      ),
    ).toBeNull();
    const offline = createApiClient("http://localhost", async () => {
      throw new TypeError("offline");
    });
    expect(await findBookings("ion", offline)).toBeNull();
  });
});
