import { format, type Messages } from "@/i18n/messages";
import { bucharestDate, bucharestTime, weekdayIndex } from "@/lib/dates";
import type { InvitePreviewReference, InviteReference } from "@/lib/reference";
import { listJoin } from "@/features/share/summary";

import { inviteState, type Invite } from "./invite";

/** "Intermediate" from "intermediate", for the start of a sentence. */
function capitalised(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/**
 * Who is still needed, as the invite message says it: "Need 1 goalkeeper, 3 defenders, 2 midfielders and
 * 3 forwards", "3 spots left" when the spots have no named positions, or "Full".
 */
export function needLine(invite: Invite, ref: InviteReference, preview: InvitePreviewReference): string {
  const open = invite.openPositions.filter((position) => position.open > 0);
  const total = open.reduce((sum, position) => sum + position.open, 0);
  if (total === 0) return preview.need.full;
  const named =
    invite.positionsEnabled &&
    open.every(
      ({ positionId }) =>
        positionId !== null && ref.positions[positionId] && !ref.positions[positionId].generic,
    );
  if (!named) return total === 1 ? preview.need.one_spot : format(preview.need.spots, { n: total });
  const parts = open.map(({ positionId, open: left }) => {
    const position = ref.positions[positionId as string];
    return `${left} ${left === 1 ? position.one : position.other}`;
  });
  return format(preview.need.positions, { list: listJoin(parts, preview.and) });
}

/**
 * The link preview of an invite, the card WhatsApp and Messages show under the link. It is written with
 * the invite message's own first lines: "Football 6v6, Saturday at 19:00. Who's in?", then "At Făget
 * Sport Arena, intermediate level. Need 1 goalkeeper and 3 defenders."
 *
 * The day is always the weekday, never "today": apps keep a preview for days.
 */
export function previewTexts(
  invite: Invite,
  ref: InviteReference,
  preview: InvitePreviewReference,
  t: Messages["invite"],
): { title: string; description: string } {
  const state = inviteState(invite);
  if (state === "cancelled") return { title: invite.title, description: t.cancelled };
  if (state === "past") return { title: invite.title, description: t.past };

  const level = preview.levels[invite.levelId];
  const need = `${needLine(invite, ref, preview)}.`;
  if (invite.court === "find_later" || !invite.startsAt) {
    return {
      title: format(preview.laterTitle, { format: invite.title }),
      description: `${format(preview.laterLevel, { level, Level: capitalised(level) })} ${need}`,
    };
  }
  return {
    title: format(preview.fixedTitle, {
      format: invite.title,
      when: preview.weekdays[weekdayIndex(bucharestDate(invite.startsAt))],
      time: bucharestTime(invite.startsAt),
    }),
    description: `${format(preview.fixedPlace, { venue: invite.venueName, level })} ${need}`,
  };
}
