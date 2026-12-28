import { describe, expect, it } from "vitest";

import en from "@/i18n/en.json";
import ro from "@/i18n/ro.json";

import {
  ATTENDANCE,
  differs,
  draftOf,
  inputOf,
  myPaidLine,
  paidLine,
  paidList,
  payToLine,
  priceOf,
  priceText,
  requestsSentText,
  revolutLink,
  shareOf,
  showsAttendance,
  someoneOwes,
  splitLine,
  type CostSplit,
  type MyPayment,
} from "./cost-split";

const split = (changes: Partial<CostSplit> = {}): CostSplit => ({
  priceRon: null,
  method: null,
  paymentDetails: null,
  filledSpots: 7,
  shareRon: null,
  requestsSentAt: null,
  players: [],
  ...changes,
});

const payment = (changes: Partial<MyPayment> = {}): MyPayment => ({
  gameId: "9c2e4f6a-8b0d-4e1f-a3c5-7d9e1f3a5b7c",
  title: "Football 6v6",
  organiserFirstName: "Andrei",
  amountRon: 29,
  method: "revolut",
  paymentDetails: "https://revolut.me/andreipop",
  paid: false,
  requestedAt: "2026-12-10T21:00:00Z",
  ...changes,
});

describe("the share", () => {
  it("rounds up to the whole RON, as the backend: 200 RON for 7 players is 29 RON", () => {
    expect(shareOf("200", 7)).toBe(29);
    expect(shareOf("210", 7)).toBe(30);
    expect(shareOf("1", 12)).toBe(1);
  });

  it("is 0 with no price, as in the prototype", () => {
    expect(shareOf("", 7)).toBe(0);
  });

  it("says how many players pay, in both languages", () => {
    expect(splitLine(7, en.gameSheet, "en")).toBe("Each of 7 players pays");
    expect(splitLine(1, en.gameSheet, "en")).toBe("Each of 1 player pays");
    expect(splitLine(7, ro.gameSheet, "ro")).toBe("Fiecare dintre cei 7 jucători plătește");
    expect(splitLine(22, ro.gameSheet, "ro")).toBe("Fiecare dintre cei 22 de jucători plătește");
  });
});

describe("the price field", () => {
  it("keeps only digits, without leading zeros", () => {
    expect(priceText("2a00 RON")).toBe("200");
    expect(priceText("0050")).toBe("50");
    expect(priceText("0")).toBe("0");
  });

  it("never makes another number of a comma or a dot (COURTAL-381)", () => {
    const priceFor = (typed: string) => priceOf({ ...draftOf(split()), price: priceText(typed) });
    expect(priceFor("85,50")).toBe(86);
    expect(priceFor("85.50")).toBe(86);
    expect(priceFor("85,00")).toBe(85);
    expect(priceFor("85,")).toBe(85);
    expect(priceFor("1.200")).toBe(1200);
    expect(priceFor("1.200,50")).toBe(1201);
    expect(priceFor("0,00")).toBeNull();
    expect(priceFor(",")).toBeNull();
    expect(shareOf("85,50", 2)).toBe(43);
  });
});

describe("the draft", () => {
  it("starts from what is saved, with Revolut until the organiser picks", () => {
    expect(draftOf(split())).toEqual({
      price: "",
      method: "revolut",
      details: { revolut: "", transfer: "" },
    });
    expect(
      draftOf(split({ priceRon: 120, method: "transfer", paymentDetails: "RO49AAAA1B31007593840000" })),
    ).toEqual({
      price: "120",
      method: "transfer",
      details: { revolut: "", transfer: "RO49AAAA1B31007593840000" },
    });
  });

  it("starts at the booked court's price until one is saved", () => {
    expect(draftOf(split(), 150).price).toBe("150");
    expect(draftOf(split({ priceRon: 120 }), 150).price).toBe("120");
    expect(draftOf(split(), 0).price).toBe("");
    expect(draftOf(split(), undefined).price).toBe("");
  });

  it("saves only a price the API takes, from 1 to 10000 RON", () => {
    const draft = draftOf(split());
    expect(inputOf({ ...draft, price: "" })).toBeNull();
    expect(inputOf({ ...draft, price: "0" })).toBeNull();
    expect(inputOf({ ...draft, price: "10001" })).toBeNull();
    expect(inputOf({ ...draft, price: "10000" })).toEqual({
      priceRon: 10000,
      method: "revolut",
      paymentDetails: null,
    });
  });

  it("sends the details of the chosen method, and none for cash", () => {
    const draft = {
      price: "200",
      method: "revolut" as const,
      details: { revolut: " https://revolut.me/a ", transfer: "RO49" },
    };
    expect(inputOf(draft)).toEqual({
      priceRon: 200,
      method: "revolut",
      paymentDetails: "https://revolut.me/a",
    });
    expect(inputOf({ ...draft, method: "transfer" })?.paymentDetails).toBe("RO49");
    expect(inputOf({ ...draft, method: "cash" })?.paymentDetails).toBeNull();
  });

  it("knows when it has to be saved", () => {
    const saved = split({ priceRon: 200, method: "revolut", paymentDetails: null });
    expect(differs({ priceRon: 200, method: "revolut", paymentDetails: null }, saved)).toBe(false);
    expect(differs({ priceRon: 210, method: "revolut", paymentDetails: null }, saved)).toBe(true);
    expect(differs({ priceRon: 200, method: "cash", paymentDetails: null }, saved)).toBe(true);
    expect(differs({ priceRon: 200, method: "revolut", paymentDetails: "x" }, saved)).toBe(true);
  });
});

describe("the texts", () => {
  it("say how the requests went, as the prototype's toast", () => {
    expect(requestsSentText("revolut", en.gameSheet)).toBe("Requests sent, Revolut");
    expect(requestsSentText("transfer", en.gameSheet)).toBe("Requests sent, bank transfer");
    expect(requestsSentText("cash", en.gameSheet)).toBe("Requests sent, cash");
    expect(requestsSentText("transfer", ro.gameSheet)).toBe("Cereri trimise, transfer bancar");
  });

  it("tell the player whom to pay and how", () => {
    expect(payToLine(payment(), en.gameSheet)).toBe("To Andrei by Revolut");
    expect(payToLine(payment({ method: "transfer" }), en.gameSheet)).toBe("To Andrei by bank transfer");
    expect(payToLine(payment({ method: "cash" }), ro.gameSheet)).toBe("Către Andrei, în numerar");
  });
});

describe("the Revolut link", () => {
  it("opens only an https link", () => {
    expect(revolutLink(payment())).toBe("https://revolut.me/andreipop");
    expect(revolutLink(payment({ paymentDetails: "javascript:alert(1)" }))).toBeNull();
    expect(revolutLink(payment({ paymentDetails: "http://revolut.me/a" }))).toBeNull();
    expect(revolutLink(payment({ paymentDetails: "@andreipop" }))).toBeNull();
  });

  it("is only there for Revolut", () => {
    expect(revolutLink(payment({ method: "transfer" }))).toBeNull();
    expect(revolutLink(payment({ paymentDetails: null }))).toBeNull();
  });
});

describe("the attendance list (COURTAL-165)", () => {
  const player = (attendance: "came" | "no_show" | "late_cancel" | null) => ({
    membershipId: "m",
    userId: "u",
    firstName: "Ana",
    paid: false,
    requested: false,
    attendance,
    lateLeaver: attendance === "late_cancel",
    inSplit: attendance !== "late_cancel",
  });

  it("is there from the game's start, when players have an attendance", () => {
    expect(showsAttendance({ players: [player(null)] })).toBe(false);
    expect(showsAttendance({ players: [] })).toBe(false);
    expect(showsAttendance({ players: [player("came"), player("late_cancel")] })).toBe(true);
  });

  it("offers came, did not come and cancelled late, in both languages", () => {
    expect(ATTENDANCE).toEqual(["came", "no_show", "late_cancel"]);
    for (const value of ATTENDANCE) {
      expect(en.gameSheet.attendance[value]).toBeTruthy();
      expect(ro.gameSheet.attendance[value]).toBeTruthy();
    }
  });
});

describe("what someone paid when the share changed (COURTAL-395)", () => {
  it("says what to give back or what is still to pay, to both", () => {
    expect(paidLine({ paidRon: 150, differenceRon: 50 }, ro.gameSheet)).toBe(
      "A plătit 150 RON, îi dai înapoi 50 RON",
    );
    expect(paidLine({ paidRon: 100, differenceRon: -50 }, en.gameSheet)).toBe(
      "Paid 100 RON, 50 RON still to pay",
    );
    const more = payment({ paid: true, paidRon: 150, differenceRon: 50 });
    expect(myPaidLine(more, en.gameSheet)).toBe("You paid 150 RON. Andrei gives you back 50 RON.");
    const less = payment({ paid: true, paidRon: 100, differenceRon: -50 });
    expect(myPaidLine(less, ro.gameSheet)).toBe("Ai plătit 100 RON. Mai ai de dat 50 RON.");
  });

  it("lists who has paid, and knows whether anybody still owes something", () => {
    const player = (changes: Partial<CostSplit["players"][number]>) =>
      ({
        firstName: "Elena",
        userId: "u1",
        inSplit: true,
        paid: false,
        ...changes,
      }) as CostSplit["players"][number];
    const players = [
      player({ paid: true, paidRon: 60, differenceRon: 0 }),
      player({ firstName: "Ana", paid: true }),
      player({ firstName: "Radu", userId: null }),
    ];
    expect(paidList({ players }, ro.gameSheet)).toBe("Elena 60 RON, Ana");
    expect(someoneOwes({ players })).toBe(false);
    expect(someoneOwes({ players: [...players, player({})] })).toBe(true);
    expect(someoneOwes({ players: [player({ paid: true, paidRon: 50, differenceRon: -30 })] })).toBe(true);
  });

  it("says nothing when it matches, or when what they paid is not known", () => {
    expect(paidLine({ paidRon: 150, differenceRon: 0 }, en.gameSheet)).toBeNull();
    expect(paidLine({}, en.gameSheet)).toBeNull();
    expect(myPaidLine(payment({ paid: true }), en.gameSheet)).toBeNull();
  });
});
