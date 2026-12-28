"use client";

import { useState } from "react";

import { ConfirmDialog } from "@/components/chrome";
import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import { bucharestDate, bucharestTime, spokenDate } from "@/lib/dates";
import type { Language } from "@/lib/language";

import { Button, SmallCard, TickBox } from "../ui";
import { Tiles } from "./Tiles";
import styles from "./calendar.module.css";
import {
  wholeDay,
  collectedFor,
  dueFor,
  momentOf,
  phoneText,
  toReturn,
  type CourtBlock,
  type CourtBooking,
} from "./day";
import { useWeeks } from "./weekly";
import { cancelBooking, changeBooking, gaveBack, markPaid, removeBlock, type Outcome } from "./schedule";

type CardProps = {
  anchor: HTMLElement;
  onClose: () => void;
  onEdit: () => void;
  /** Someone else changed it meanwhile: load the day again. */
  onStale: () => void;
};

const timesOf = (item: { startsAt: string; endsAt: string }) =>
  `${bucharestTime(item.startsAt)}-${bucharestTime(item.endsAt)}`;

/** Runs one change at a time, and keeps what went wrong for the card to say. */
function useChange(onStale: () => void) {
  const t = useMessages().management;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function run<T>(call: () => Promise<Outcome<T>>, done: (value: T) => void) {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    const outcome = await call();
    setBusy(false);
    if (outcome.status === "done") return done(outcome.value);
    setProblem(outcome.status === "changed" ? t.changedMeanwhile : t.actionFailed);
    if (outcome.status === "changed") onStale();
  }
  return { busy, problem, run };
}

function Problem({ text }: { text: string | undefined }) {
  return (
    <p role="alert" className={styles.problem}>
      {text}
    </p>
  );
}

/**
 * "Anulezi rezervarea?", and when the booking came through WhatsApp, that the player gets a message. What was
 * collected for it is said too. For one that repeats, the next weeks can go too, with what was collected for them.
 */
export function CancelQuestion({
  booking,
  open,
  onKeep,
  onConfirm,
}: {
  booking: CourtBooking;
  open: boolean;
  onKeep: () => void;
  onConfirm: (following: boolean) => void;
}) {
  const t = useMessages().management;
  const language = useLanguage();
  const [following, setFollowing] = useState(false);
  const name = booking.customerName ?? t.noName;
  const { weeks, failed } = useWeeks(
    open && following
      ? {
          bookingId: booking.id,
          courtId: booking.courtId,
          startsAt: booking.startsAt,
          lengthMinutes: booking.lengthMinutes,
        }
      : null,
  );
  const collected = collectedFor(booking);
  const collectedAll = weeks?.reduce((sum, week) => sum + week.collectedRon, 0) ?? 0;
  const cancelText =
    // Without a number nobody can write to them (COURTAL-405).
    booking.source === "whatsapp" && booking.customerPhone
      ? t.cancelWhatsApp
      : booking.source === "app"
        ? t.cancelApp
        : t.cancelBody;
  return (
    <ConfirmDialog
      open={open}
      title={t.cancelTitle}
      body={[
        format(cancelText, {
          name,
          day: spokenDate(bucharestDate(booking.startsAt), language),
          time: timesOf(booking),
          court: booking.courtName,
        }),
        // Known before, not only after (COURTAL-432).
        ...(cancelText === t.cancelBody ? [t.cancelUntold] : []),
        ...(collected > 0 && !following
          ? [format(t.cancelPaid, { sum: format(t.lei, { n: collected }) })]
          : []),
      ].join(" ")}
      cancelLabel={t.keep}
      confirmLabel={t.cancel}
      onCancel={() => {
        setFollowing(false);
        onKeep();
      }}
      onConfirm={() => onConfirm(following)}
    >
      {booking.seriesId && (
        <>
          <TickBox label={t.cancelFollowing} checked={following} onChange={setFollowing} />
          <p role="status" className={styles.collectedAll}>
            {weeks &&
              weeks.length > 1 &&
              `${format(
                plural(
                  weeks.length,
                  { one: t.cancelCount, other: t.cancelCount, many: t.cancelCountMany },
                  language,
                ),
                { day: spokenDate(weeks[weeks.length - 1].day, language) },
              )} `}
            {collectedAll > 0 && format(t.cancelPaidAll, { sum: format(t.lei, { n: collectedAll }) })}
          </p>
          <p role="alert" className={styles.collectedAll}>
            {failed && t.cancelPaidUnknown}
          </p>
        </>
      )}
    </ConfirmDialog>
  );
}

/**
 * Asked before money is marked as given back, since that cannot be taken back (COURTAL-410), and how: paid by card
 * and given back from the till, the cash is less (COURTAL-413).
 */
export function GaveBackQuestion({
  booking,
  open,
  onCancel,
  onConfirm,
}: {
  booking: CourtBooking;
  open: boolean;
  onCancel: () => void;
  onConfirm: (how: "cash" | "card" | "same") => void;
}) {
  const t = useMessages().management;
  const { cashRon, cardRon } = booking.collected;
  // All of it goes back, and it came in both ways: each part can go back the way it came (COURTAL-432).
  const both = cashRon > 0 && cardRon > 0 && toReturn(booking) === cashRon + cardRon;
  // The way it came, until they say otherwise.
  const [chosen, setChosen] = useState<"cash" | "card" | "same">();
  const how = chosen ?? (both ? "same" : cardRon > cashRon ? "card" : "cash");
  const sum = format(t.lei, { n: toReturn(booking) });
  return (
    <ConfirmDialog
      open={open}
      title={format(t.gaveBackTitle, { sum })}
      body={format(t.gaveBackBody, { name: booking.customerName ?? t.noName })}
      cancelLabel={t.notYet}
      confirmLabel={t.gaveBackYes}
      onCancel={onCancel}
      onConfirm={() => onConfirm(how)}
    >
      <div className={styles.how}>
        <Tiles
          legend={t.gaveBackHow}
          options={[
            ...(both
              ? [
                  {
                    value: "same" as const,
                    label: format(t.gaveBackSame, {
                      cash: format(t.lei, { n: cashRon }),
                      card: format(t.lei, { n: cardRon }),
                    }),
                  },
                ]
              : []),
            { value: "cash" as const, label: both ? t.allCash : t.cash },
            { value: "card" as const, label: both ? t.allCard : t.card },
          ]}
          value={how}
          onChange={setChosen}
        />
      </div>
    </ConfirmDialog>
  );
}

/** Who took or gave back the money of a booking, how and when, oldest first (COURTAL-427). */
export function moneyMoves(booking: CourtBooking, t: Messages["management"], language: Language): string[] {
  return (booking.money ?? []).flatMap(({ at, by, cashRon, cardRon, otherRon }) =>
    (
      [
        [cashRon, t.tookCash, t.gaveCash],
        [cardRon, t.tookCard, t.gaveCard],
        [otherRon, t.tookOther, t.gaveOther],
      ] as const
    )
      .filter(([sum]) => sum !== 0)
      .map(([sum, took, gave]) => {
        const what = format(sum > 0 ? took : gave, { sum: format(t.lei, { n: Math.abs(sum) }) });
        return `${by ? format(t.moneyBy, { what, name: by }) : what}: ${momentOf(at, language)}`;
      }),
  );
}

/** Who made a booking and who changed it last, and when (COURTAL-332). */
function History({ booking }: { booking: CourtBooking }) {
  const t = useMessages().management;
  const language = useLanguage();
  const { source, addedBy, addedAt, changedAt, changedBy, changedByPlayer } = booking;
  const money = moneyMoves(booking, t, language);
  const added =
    source === "whatsapp"
      ? t.addedWhatsApp
      : source === "app"
        ? t.addedApp
        : addedBy
          ? format(t.addedBy, { name: addedBy })
          : t.added;
  const changed = changedByPlayer
    ? t.changedPlayer
    : changedBy
      ? format(t.changedBy, { name: changedBy })
      : t.changed;
  return (
    <div className={styles.history}>
      <p>
        {added}: {momentOf(addedAt, language)}
      </p>
      {changedAt && (
        <p>
          {changed}: {momentOf(changedAt, language)}
        </p>
      )}
      {money.map((one, i) => (
        <p key={i}>{one}</p>
      ))}
    </div>
  );
}

/** The quick check (designs 4 and 5): who, when, and two for the money: cash or card. */
export function BookingCard({
  booking,
  now,
  anchor,
  onClose,
  onEdit,
  onStale,
  onChanged,
  onCancelled,
}: CardProps & {
  booking: CourtBooking;
  now: Date;
  onChanged: (booking: CourtBooking) => void;
  onCancelled: (booking: CourtBooking, following: boolean) => void;
}) {
  const t = useMessages().management;
  const { busy, problem, run } = useChange(onStale);
  const [asking, setAsking] = useState(false);
  // A phone or a tablet can call the number. A computer would only ask which app to open.
  const [canCall] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const name = booking.customerName ?? t.noName;
  const time = timesOf(booking);
  const phone = booking.customerPhone;
  const lei = (n: number) => format(t.lei, { n });
  const collected = collectedFor(booking);
  const back = toReturn(booking);
  const nothingDue = !booking.paid && dueFor(booking) === 0;
  // Nobody can miss a booking that has not started.
  const started = booking.noShow || Date.parse(booking.startsAt) <= now.getTime();

  /** The button goes away once it is saved, so the keyboard moves to the card it was in. */
  /** The button of "Am dat înapoi", while its question is open. */
  const [giving, setGiving] = useState<HTMLElement | null>(null);
  function settle(button: HTMLElement, call: () => Promise<Outcome<CourtBooking>>) {
    const card = button.closest<HTMLElement>('[role="dialog"]');
    void run(call, (settled) => {
      card?.focus();
      onChanged(settled);
    });
  }

  return (
    <SmallCard
      anchor={anchor}
      label={name}
      tone={booking.paid ? "paid" : "due"}
      icon={booking.paid ? "check" : "cash"}
      band={
        nothingDue ? (
          <b>{t.nothingToCollect}</b>
        ) : booking.paid ? (
          <b>
            {booking.paidWith === "cash" ? t.paidCash : booking.paidWith === "card" ? t.paidCard : t.paid}
          </b>
        ) : (
          <>
            <b>{lei(dueFor(booking))}</b>
            {t.toCollect}
          </>
        )
      }
      onClose={onClose}
    >
      <div>
        <p className={styles.who}>
          <b>{name}</b>
          {phone &&
            (canCall ? <a href={`tel:${phone}`}>{phoneText(phone)}</a> : <span>{phoneText(phone)}</span>)}
        </p>
        <p className={styles.when}>{time}</p>
        {booking.noShow && <p className={styles.noShow}>{t.noShow}</p>}
        {booking.seriesId && <p className={styles.repeats}>{t.repeats}</p>}
        {booking.ownPrice ? <p>{t.ownPrice}</p> : booking.member && <p>{t.memberPrice}</p>}
        {!booking.paid && collected > 0 && (
          <p>{format(t.collectedPart, { sum: lei(collected), price: lei(booking.priceRon) })}</p>
        )}
        {back > 0 && <p>{format(t.costsLess, { price: lei(booking.priceRon), sum: lei(back) })}</p>}
        {booking.note && <p className={styles.staffNote}>{booking.note}</p>}
        <History booking={booking} />
      </div>
      {!booking.paid && booking.priceRon > 0 && (
        <div className={styles.pair}>
          {(["cash", "card"] as const).map((paidWith) => (
            <Button
              key={paidWith}
              variant="primary"
              aria-busy={busy || undefined}
              onClick={(event) => settle(event.currentTarget, () => markPaid(booking, paidWith))}
            >
              {paidWith === "cash" ? t.collectedCash : t.collectedCard}
            </Button>
          ))}
        </div>
      )}
      {back > 0 && (
        <Button
          variant="primary"
          aria-busy={busy || undefined}
          onClick={(event) => setGiving(event.currentTarget)}
        >
          {format(t.gaveBack, { sum: lei(back) })}
        </Button>
      )}
      {started && (
        <Button
          aria-pressed={booking.noShow}
          icon={booking.noShow ? "check" : undefined}
          aria-busy={busy || undefined}
          onClick={() =>
            void run(
              () => changeBooking(booking.id, { version: booking.version, noShow: !booking.noShow }),
              onChanged,
            )
          }
        >
          {t.noShow}
        </Button>
      )}
      <div className={styles.pair}>
        <Button icon="pen" onClick={onEdit}>
          {t.edit}
        </Button>
        <Button variant="danger" icon="close" onClick={() => setAsking(true)}>
          {t.cancel}
        </Button>
      </div>
      <Problem text={problem} />
      {/* Inside the card, so a click in the question does not close it. */}
      <GaveBackQuestion
        booking={booking}
        open={giving !== null}
        onCancel={() => setGiving(null)}
        onConfirm={(how) => {
          if (giving) settle(giving, () => gaveBack(booking, how));
          setGiving(null);
        }}
      />
      <CancelQuestion
        booking={booking}
        open={asking}
        onKeep={() => setAsking(false)}
        onConfirm={(following) => {
          setAsking(false);
          void run(
            () => cancelBooking(booking, following),
            (cancelled) => onCancelled(cancelled, following),
          );
        }}
      />
    </SmallCard>
  );
}

/** The same card for a blocked time, with its reason. */
export function BlockCard({
  block,
  anchor,
  onClose,
  onEdit,
  onStale,
  onRemoved,
}: CardProps & { block: CourtBlock; onRemoved: (following: boolean) => void }) {
  const t = useMessages().management;
  const { busy, problem, run } = useChange(onStale);
  const reason = t[block.reason];
  const [following, setFollowing] = useState(false);

  return (
    <SmallCard
      anchor={anchor}
      label={`${t.blocked}, ${reason}`}
      tone="blocked"
      icon="lock"
      band={<b>{reason}</b>}
      onClose={onClose}
    >
      <p className={styles.when}>{wholeDay(block) ? t.allDay : timesOf(block)}</p>
      {block.seriesId && <TickBox label={t.unblockFollowing} checked={following} onChange={setFollowing} />}
      <div className={styles.pair}>
        <Button icon="pen" onClick={onEdit}>
          {t.edit}
        </Button>
        <Button
          aria-busy={busy || undefined}
          onClick={() =>
            void run(
              () => removeBlock(block, following),
              () => onRemoved(following),
            )
          }
        >
          {t.unblock}
        </Button>
      </div>
      <Problem text={problem} />
    </SmallCard>
  );
}
