// @vitest-environment node
import { describe, expect, it } from "vitest";

import { messagesFor } from "@/i18n/messages";
import { invitePreviewReference, inviteReference } from "@/lib/reference/seed";

import { footballInvite, laterInvite } from "./fixtures";
import { needLine, previewTexts } from "./preview";

const preview = (language: "en" | "ro", invite = footballInvite()) =>
  previewTexts(
    invite,
    inviteReference(language),
    invitePreviewReference(language),
    messagesFor(language).invite,
  );

describe("the link preview", () => {
  it("reads like the invite message, in English", () => {
    expect(preview("en")).toEqual({
      title: "Football 6v6, Saturday at 19:00. Who's in?",
      description:
        "At Făget Sport Arena, intermediate level. Need 1 goalkeeper, 3 defenders, 2 midfielders and 3 forwards.",
    });
  });

  it("reads like the invite message, in Romanian", () => {
    expect(preview("ro", footballInvite({ title: "Fotbal 6v6" }))).toEqual({
      title: "Fotbal 6v6, sâmbătă la 19:00. Cine vine?",
      description:
        "La Făget Sport Arena, nivel mediu. Lipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți.",
    });
  });

  it("says this week for a Find one later game", () => {
    expect(preview("en", laterInvite())).toEqual({
      title: "Tennis doubles this week. Who's in?",
      description: "Intermediate level. 3 spots left.",
    });
    expect(preview("ro", laterInvite({ title: "Tenis dublu" }))).toEqual({
      title: "Tenis dublu săptămâna asta. Cine vine?",
      description: "Nivel mediu. Mai sunt 3 locuri libere.",
    });
  });

  it("says when the game was cancelled or has happened", () => {
    expect(preview("en", footballInvite({ status: "cancelled" }))).toEqual({
      title: "Football 6v6",
      description: "This game was cancelled.",
    });
    expect(preview("en", footballInvite({ status: "finished" })).description).toBe(
      "This game has already happened.",
    );
  });

  it("has no middle dot or long dash", () => {
    for (const language of ["en", "ro"] as const) {
      for (const invite of [footballInvite(), laterInvite()]) {
        const { title, description } = preview(language, invite);
        expect(`${title} ${description}`).not.toMatch(/[·–—!]/);
      }
    }
  });
});

describe("who is still needed", () => {
  const en = [inviteReference("en"), invitePreviewReference("en")] as const;

  it("counts spots when the positions have no names", () => {
    expect(needLine(laterInvite({ openPositions: [{ positionId: null, open: 1 }] }), ...en)).toBe(
      "1 spot left",
    );
    const generic = footballInvite({ openPositions: [{ positionId: "player", open: 2 }] });
    expect(needLine(generic, ...en)).toBe("2 spots left");
  });

  it("leaves out the positions that are full, and says Full when all are", () => {
    const invite = footballInvite({
      openPositions: [
        { positionId: "gk", open: 0 },
        { positionId: "def", open: 1 },
      ],
    });
    expect(needLine(invite, ...en)).toBe("Need 1 defender");
    expect(needLine(footballInvite({ openPositions: [{ positionId: "gk", open: 0 }] }), ...en)).toBe("Full");
  });
});
