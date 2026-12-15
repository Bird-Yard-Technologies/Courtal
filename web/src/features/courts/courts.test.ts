import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";

import {
  bookingAction,
  bookingBadge,
  emptyTitle,
  filterVenues,
  fold,
  organiseSport,
  parseVenueParam,
  sportsLine,
  venueCount,
  venueEntry,
  venueImageSport,
  venueSubline,
  type Venue,
} from "./courts";

const en = messagesFor("en").courts;
const ro = messagesFor("ro").courts;
const labels = { tennis: "Tennis", football: "Football", padel: "Padel" };

const venue = (changes: Partial<Venue>): Venue => ({
  id: "clujana",
  cityId: "cluj",
  place: null,
  name: "Terenuri tenis Clujana",
  shortName: "Clujana",
  sportIds: ["tennis"],
  bookingMethod: "online",
  bookingNote: "Online, card payment",
  address: null,
  location: null,
  locationSource: null,
  distanceKm: null,
  bookingUrl: null,
  phone: null,
  photos: [],
  ...changes,
});

const CLUJANA = venue({});
const UNIREA = venue({
  id: "unirea",
  name: "Baza Sportivă Unirea",
  shortName: "Unirea",
  sportIds: ["tennis", "football"],
  bookingMethod: "mixed",
});
const FAGET = venue({
  id: "faget",
  name: "Făget Sport Arena",
  shortName: "Făget Sport Arena",
  sportIds: ["football"],
  bookingMethod: "phone",
});
const PORUMB = venue({
  id: "porumb",
  name: "Tenis Club „Ciprian Porumb”",
  shortName: "Ciprian Porumb",
  bookingMethod: "phone",
});
const ALL = [CLUJANA, UNIREA, FAGET, PORUMB];

describe("filterVenues", () => {
  it("keeps every venue, in order, with no search and All", () => {
    expect(filterVenues(ALL, "", "all")).toEqual(ALL);
    expect(filterVenues(ALL, "   ", "all")).toEqual(ALL);
  });

  it("keeps the venues that host the sport", () => {
    expect(filterVenues(ALL, "", "football").map((v) => v.id)).toEqual(["unirea", "faget"]);
    expect(filterVenues(ALL, "", "basketball")).toEqual([]);
  });

  it("searches the name and the short name, ignoring case and accents, as the API does", () => {
    expect(filterVenues(ALL, "faget", "all").map((v) => v.id)).toEqual(["faget"]);
    expect(filterVenues(ALL, "SPORTIVA", "all").map((v) => v.id)).toEqual(["unirea"]);
    expect(filterVenues(ALL, " ciprian ", "all").map((v) => v.id)).toEqual(["porumb"]);
    expect(filterVenues(ALL, "tenis", "football")).toEqual([]);
    expect(filterVenues(ALL, "padel", "all")).toEqual([]);
  });

  it("folds Romanian letters", () => {
    expect(fold("Șțăâî ȘȚĂÂÎ")).toBe("staai staai");
  });
});

describe("the venue card", () => {
  it("names the booking method, as the prototype's badges", () => {
    expect(bookingBadge(CLUJANA, en)).toBe("Book online");
    expect(bookingBadge(UNIREA, en)).toBe("Online and phone");
    expect(bookingBadge(FAGET, en)).toBe("Phone only");
    expect(bookingBadge(FAGET, ro)).toBe("Doar telefonic");
  });

  it("lists the sports, then the address when it is known", () => {
    expect(sportsLine(["tennis", "football", "padel"], labels, en)).toBe("Tennis, Football and Padel");
    expect(venueSubline(UNIREA, labels, en)).toBe("Tennis and Football");
    expect(venueSubline({ ...PORUMB, address: "Str. Augustin Bunea 1" }, labels, en)).toBe(
      "Tennis, Str. Augustin Bunea 1",
    );
  });

  it("shows the filter's court when the venue hosts that sport", () => {
    expect(venueImageSport(UNIREA, "football")).toBe("football");
    expect(venueImageSport(UNIREA, "all")).toBe("tennis");
    expect(venueImageSport(UNIREA, null)).toBe("tennis");
    expect(venueImageSport(venue({ sportIds: ["squash"] }), null)).toBe("tennis");
  });
});

describe("venueCount", () => {
  it("counts the venues in the city", () => {
    expect(venueCount(7, "Cluj-Napoca", en, "en")).toBe("7 venues in Cluj-Napoca");
    expect(venueCount(1, "Cluj-Napoca", en, "en")).toBe("1 venue in Cluj-Napoca");
    expect(venueCount(0, "Cluj-Napoca", en, "en")).toBe("0 venues in Cluj-Napoca");
  });

  it("uses the Romanian forms", () => {
    expect(venueCount(1, "Cluj-Napoca", ro, "ro")).toBe("1 bază sportivă în Cluj-Napoca");
    expect(venueCount(7, "Cluj-Napoca", ro, "ro")).toBe("7 baze sportive în Cluj-Napoca");
    expect(venueCount(21, "Cluj-Napoca", ro, "ro")).toBe("21 de baze sportive în Cluj-Napoca");
  });
});

describe("emptyTitle", () => {
  it("says no venue was found, or that the sport has none yet", () => {
    expect(emptyTitle("all", labels, en, "en")).toBe("No venue found");
    expect(emptyTitle("padel", labels, en, "en")).toBe("No padel venues yet");
  });
});

describe("the venue sheet's address", () => {
  it("keeps the filter's sport when the venue hosts it", () => {
    expect(venueEntry(UNIREA, "football")).toBe("venue:unirea:football");
    expect(venueEntry(UNIREA, "all")).toBe("venue:unirea");
    expect(venueEntry(CLUJANA, "football")).toBe("venue:clujana");
  });

  it("reads the venue and the sport back", () => {
    expect(parseVenueParam("unirea:football")).toEqual({ venueId: "unirea", sport: "football" });
    expect(parseVenueParam("clujana")).toEqual({ venueId: "clujana", sport: null });
    expect(parseVenueParam("")).toBeNull();
    expect(parseVenueParam(undefined)).toBeNull();
  });
});

describe("bookingAction", () => {
  const url = "https://example.com/book";

  it("opens the booking page of an online venue", () => {
    expect(bookingAction({ ...CLUJANA, bookingUrl: url })).toEqual({ kind: "page", href: url });
  });

  it("calls a phone venue", () => {
    expect(bookingAction({ ...FAGET, phone: "0264 123 456" })).toEqual({
      kind: "call",
      href: "tel:0264123456",
    });
    expect(bookingAction({ ...FAGET, phone: "+40 (264) 123-456" })).toEqual({
      kind: "call",
      href: "tel:+40264123456",
    });
  });

  it("hides the button when the link or the phone is not known yet", () => {
    expect(bookingAction(CLUJANA)).toBeNull();
    expect(bookingAction(FAGET)).toBeNull();
    expect(bookingAction({ ...CLUJANA, phone: "0264 123 456" })).toBeNull();
    expect(bookingAction({ ...FAGET, bookingUrl: url })).toBeNull();
    expect(bookingAction({ ...FAGET, phone: "  " })).toBeNull();
  });

  it("opens the page of a venue that takes both, or calls it when only the phone is known", () => {
    expect(bookingAction({ ...UNIREA, bookingUrl: url, phone: "0264 1" })).toEqual({
      kind: "page",
      href: url,
    });
    expect(bookingAction({ ...UNIREA, phone: "0264 1" })).toEqual({ kind: "call", href: "tel:02641" });
    expect(bookingAction(UNIREA)).toBeNull();
  });

  it("never opens an address that is not a web page", () => {
    expect(bookingAction({ ...CLUJANA, bookingUrl: "javascript:alert(1)" })).toBeNull();
    expect(bookingAction({ ...CLUJANA, bookingUrl: "not a url" })).toBeNull();
  });
});

describe("organiseSport", () => {
  it("starts Organise on the filter's sport when the venue hosts it, otherwise on its first", () => {
    expect(organiseSport(UNIREA, "football")).toBe("football");
    expect(organiseSport(UNIREA, null)).toBe("tennis");
    expect(organiseSport(FAGET, "tennis")).toBe("football");
  });
});
