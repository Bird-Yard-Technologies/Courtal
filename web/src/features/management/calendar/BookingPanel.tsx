"use client";

import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";

import { ConfirmDialog } from "@/components/chrome/ConfirmDialog";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestDate, bucharestTime, shortDate } from "@/lib/dates";

import { Button, ChoiceRow, ListField, SidePanel, TextArea, TextField, TickBox } from "../ui";
import { dayText, memberWith, offersFor } from "../members/members";
import { loadVenue } from "../venue";
import { useChangeVenue, useVenue } from "../venue-context";
import { CancelQuestion } from "./cards";
import type { Kept } from "./kept";
import {
  DAY,
  collectedFor,
  dayChoices,
  dayTitle,
  instantOf,
  isOpen,
  isMember,
  leavesHole,
  minutesIn,
  phoneNumber,
  phoneText,
  priceOf,
  spotTitle,
  startOptions,
  takenOn,
  timeOf,
  type CourtBlock,
  type CourtBooking,
  type CourtMember,
  type Schedule,
  type Span,
  sentences,
  toldBy,
} from "./day";
import { BlockRepeats, lastFits, useBlockTimes, usualLast, type Every } from "./blocks";
import styles from "./panel.module.css";
import {
  addBlock,
  addBlockSeries,
  addBooking,
  addWeekly,
  POLL_MS,
  cancelBooking,
  changeBlock,
  changeBooking,
  loadBooking,
  loadMembers,
  removeBlock,
  type BlockPatch,
  type BlockSeriesInput,
  type BookingPatch,
  type Outcome,
} from "./schedule";
import { Tiles } from "./Tiles";
import { closedWeeks, Repeats, TakenWeeks, takenWeeks, untilFits, useWeeks, usualUntil } from "./weekly";

/** The day on the screen, when a new booking did not fit on it, and why. */
export type Instead = { day: string; why: "past" | "closed" | "full" };

/** What the panel is open for. */
export type PanelFor =
  | {
      mode: "new";
      courtId: string;
      date: string;
      from: number;
      length: number;
      instead?: Instead;
      /** What was typed before, to go on with. */
      kept?: Kept;
    }
  | { mode: "booking"; booking: CourtBooking }
  | { mode: "block"; block: CourtBlock };

/** The time the panel is choosing, for the calendar to show while it changes. */
/** The time being chosen. `around`: what is booked in it stays, as in a block on every court (`all`) or in a series. */
export type Chosen = Span & {
  courtId: string;
  date: string;
  taken: boolean;
  around?: boolean;
  all?: boolean;
};

/** Not paid, or how; "paid" when nobody said how. */
type Pay = "due" | "cash" | "card" | "paid";

/** For the check of a series, which is about its times: any id will do. */
const OTHER = "other";
const NO_ID = "00000000-0000-4000-8000-000000000000";

/** More choices than this go in a list, so they still fit in the panel. */
const IN_A_ROW = 4;

/** Staff can choose a start this often, also when players start on the hour. */
const STAFF_STEP = 30;

/** Every length a booking can have. */
const LENGTHS = [30, 60, 90, 120, 150, 180, 210, 240];

type Reason = CourtBlock["reason"];
export type PanelHandle = {
  /** Moves what the panel is about to a free spot, and keeps the rest. False when it does not take it. */
  take: (spot: Span & { courtId: string; date: string }) => boolean;
};

export type Draft = {
  kind: "booking" | "block";
  name: string;
  phone: string;
  courtId: string;
  date: string;
  from: number;
  length: number;
  pay: Pay;
  /** The staff's own price as it is typed; empty for the venue's. */
  price: string;
  note: string;
  reason: Reason;
  /** The booking takes the members' price it did not have, because its customer is a member now. */
  asMember: boolean;
};

function draftOf(open: PanelFor, firstLength: number): Draft {
  const blank = {
    name: "",
    phone: "",
    pay: "due" as Pay,
    price: "",
    note: "",
    reason: "maintenance" as Reason,
    asMember: false,
  };
  if (open.mode === "new") {
    const { courtId, date, from, length } = open;
    return { kind: "booking", ...blank, courtId, date, from, length };
  }
  const item = open.mode === "booking" ? open.booking : open.block;
  const at = {
    courtId: item.courtId,
    date: bucharestDate(item.startsAt),
    from: (([h, m]) => h * 60 + m)(bucharestTime(item.startsAt).split(":").map(Number)),
    length: item.lengthMinutes || firstLength,
  };
  if (open.mode === "block") {
    // A whole day stays one when the clocks change on it.
    const whole = at.from === 0 && at.length === minutesIn(at.date);
    return { kind: "block", ...blank, ...at, ...(whole && { length: DAY }), reason: open.block.reason };
  }
  const { customerName, customerPhone, paid, paidWith, ownPrice, priceRon, note } = open.booking;
  return {
    kind: "booking",
    ...blank,
    ...at,
    name: customerName ?? "",
    phone: customerPhone ? phoneText(customerPhone) : "",
    pay: paid ? (paidWith ?? "paid") : "due",
    price: ownPrice ? String(priceRon) : "",
    note: note ?? "",
  };
}

/** The court and the time, as the API takes them. */
const whereOf = ({ courtId, date, from, length }: Draft) => ({
  courtId,
  startsAt: instantOf(date, from),
  lengthMinutes: from === 0 && length === DAY ? minutesIn(date) : length,
});

/** How it was paid, as the API takes it. */
const paymentOf = ({ pay }: Draft) => ({
  paid: pay !== "due",
  paidWith: pay === "cash" || pay === "card" ? pay : undefined,
});

/** Only what changed, for a PATCH. */
function changes<T extends object>(before: T, after: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(after).filter(([key, value]) => before[key as keyof T] !== value),
  ) as Partial<T>;
}

/**
 * The side panel (designs 2, 6 and 7): a new booking, a booking or a blocked time to change, and a new
 * blocked time with the "Blocare" switch at the top.
 *
 * @param schedule the days the calendar shows, which follow the date chosen here. Used to say when the time
 *   is taken before saving.
 * @param latest the booking or blocked time as the calendar has it now. When someone else changed it, the panel
 *   shows it as it is now and says so, before anything is saved over it (COURTAL-324).
 * @param ref for a click on a free spot of the calendar while the panel is open.
 *   When it is on another day by then, the panel follows it there with what was typed (COURTAL-377).
 * @param keeps whether a new booking that is left half-typed is kept, so nothing is asked.
 * @param onTyped a new booking as it is typed, or `null` when there is nothing to keep.
 * @param onGone it was cancelled or removed meanwhile, or moved away with nothing typed here.
 */
export function BookingPanel({
  ref,
  open: opened,
  latest: shown,
  schedule,
  today,
  now,
  onChoose,
  onSaved,
  onRemoved,
  onStale,
  onGone,
  onTyped,
  onClose,
  keeps,
}: {
  ref?: Ref<PanelHandle>;
  open: PanelFor;
  latest?: CourtBooking | CourtBlock;
  schedule?: { dates: string[]; day: Schedule };
  keeps: boolean;
  today: string;
  now: Date;
  onChoose: (chosen: Chosen) => void;
  onSaved: (saved: { bookings: CourtBooking[] } | { blocks: CourtBlock[] }, message: string) => void;
  onRemoved: (removed: { booking: CourtBooking } | { block: CourtBlock }, message: string) => void;
  onStale: () => void;
  onGone: (message: string) => void;
  onTyped: (typed: Kept | null) => void;
  onClose: () => void;
}) {
  const messages = useMessages();
  const t = messages.management;
  const language = useLanguage();
  const venue = useVenue();
  const { slotStepMinutes, lengthsMinutes } = venue.bookingRules;
  // The rules are for players: staff can book at every half hour, and for any length (COURTAL-378).
  const step = Math.min(STAFF_STEP, slotStepMinutes);
  // What is being changed, as the form was filled from it, and the form.
  const [open, setOpen] = useState(opened);
  /** The booking on the day somebody else moved it to, until that day is on the screen. */
  const [elsewhere, setElsewhere] = useState<CourtBooking>();
  const latest = shown ?? elsewhere;
  const [initial, setInitial] = useState(() => draftOf(opened, lengthsMinutes[0]));
  /** Of the day it was opened on: the calendar follows the date that is chosen here. */
  const [blocksBefore] = useState(() => schedule?.day.blocks ?? []);
  const resumed = opened.mode === "new" ? opened.kept : undefined;
  const [draft, setDraft] = useState(resumed?.draft ?? initial);
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    time?: string;
    price?: string;
    all?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  /** Whether "not paid" was answered, for a booking something was collected for. */
  const [askingUnpaid, setAskingUnpaid] = useState(false);
  /** The place and time that were typed when a save met a colleague's change, until that change is here. */
  const [kept, setKept] = useState<Partial<Draft> | null>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const priceField = useRef<HTMLInputElement>(null);
  const timeField = useRef<HTMLSelectElement>(null);
  const timeError = useId();
  // A booking that repeats every week (COURTAL-249): a new one, or one that changes with the next ones.
  const [repeats, setRepeats] = useState(resumed?.repeats ?? false);
  const [chosenUntil, setChosenUntil] = useState(resumed?.until);
  const [following, setFollowing] = useState(false);
  /** The same series sent again keeps its id, so it is saved once. */
  const series = useRef<{ of: string; id: string }>(undefined);

  // A new blocked time on every court, every day or every week (COURTAL-333).
  const [every, setEvery] = useState<Every>("no");
  const [allCourts, setAllCourts] = useState(false);
  /** Whether every length is offered, and not only the ones players have. */
  const [anyLength, setAnyLength] = useState(false);
  const lengthList = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    // The keyboard was on "Alta", which the list takes the place of.
    if (anyLength) lengthList.current?.focus();
  }, [anyLength]);
  /** The time from before "all day", for when that is taken back. */
  const partOfDay = useRef<Span>(undefined);

  const isNew = open.mode === "new";
  const editing = open.mode === "booking" ? open.booking : open.mode === "block" ? open.block : undefined;
  const set = (change: Partial<Draft>) => {
    setDraft((before) => {
      const next = { ...before, ...change };
      // A blocked time ends with its day; a later start makes it shorter.
      if (next.kind === "block" && "from" in change && next.from + next.length > DAY) {
        next.length = Math.max(30, DAY - next.from);
      }
      return next;
    });
    if ("courtId" in change || "date" in change || "from" in change || "length" in change) {
      setErrors((before) => ({ ...before, time: undefined }));
    }
  };

  // Something that would be lost. A new booking's place and time are a click away, so those do not count.
  const unsaved = isNew
    ? Boolean(
        draft.name.trim() ||
        draft.phone.trim() ||
        draft.note.trim() ||
        draft.price.trim() ||
        draft.pay !== "due" ||
        repeats ||
        every !== "no" ||
        allCourts ||
        draft.reason !== initial.reason,
      )
    : Object.keys(changes(initial, draft)).length > 0;
  /** What was asked for with something unsaved, until the question is answered. */
  const [leaving, setLeaving] = useState<{ then: () => void } | null>(null);
  // A new booking is not lost: the calendar keeps it for later (COURTAL-411). There is room for one.
  const forLater = keeps && isNew && draft.kind === "booking" && unsaved;
  const asks = unsaved && !forLater;
  const askFirst = (then: () => void) => (asks ? setLeaving({ then }) : then());
  const typing = useRef(onTyped);
  useEffect(() => {
    typing.current = onTyped;
  });
  useEffect(() => {
    typing.current(forLater ? { draft, repeats, until: chosenUntil } : null);
  }, [forLater, draft, repeats, chosenUntil]);
  // A booking that is only being looked at does not move: the click starts a new one.
  const takesSpots = isNew || unsaved;
  useImperativeHandle(ref, () => ({
    take({ courtId, date, from, to }) {
      if (!takesSpots) return false;
      // A new booking gets the length there is room for, until another length is chosen.
      const length = isNew && draft.length === initial.length ? to - from : draft.length;
      if (!busy) set({ courtId, date, from, length });
      return true;
    },
  }));

  const span = { courtId: draft.courtId, from: draft.from, to: draft.from + draft.length };
  const known = schedule?.dates.includes(draft.date) ? schedule.day : undefined;
  // One that repeats or is on every court leaves the taken times out, and lists them.
  // So does one that takes the whole day of a court with bookings (COURTAL-378).
  const held = known ? takenOn(known, draft.date, span, editing?.id) : false;
  const allDay = draft.kind === "block" && draft.from === 0 && draft.length === DAY;
  const isSeries = isNew && draft.kind === "block" && (every !== "no" || allCourts || (allDay && held));
  const taken = !isSeries && held;
  const court = venue.courts.find(({ id }) => id === draft.courtId);
  const courtName = court?.name ?? (editing as CourtBooking | undefined)?.courtName ?? "";
  const timeProblem = errors.time ?? (taken ? format(t.taken, { court: courtName }) : undefined);

  const until =
    chosenUntil ?? (draft.kind === "block" ? usualLast(every, draft.date) : usualUntil(draft.date));
  const weekly = isNew && draft.kind === "booking" && repeats;
  const inSeries = open.mode === "booking" && open.booking.seriesId !== null;
  const allMove =
    inSeries &&
    following &&
    (["courtId", "date", "from", "length"] as const).some((key) => draft[key] !== initial[key]);
  const { weeks, failed, again } = useWeeks(
    weekly && untilFits(draft.date, until)
      ? { ...whereOf(draft), until }
      : allMove && open.mode === "booking"
        ? { ...whereOf(draft), bookingId: open.booking.id }
        : null,
  );
  const skip = takenWeeks(weeks);
  const blockSeries: Omit<BlockSeriesInput, "seriesId"> = {
    courtIds: allCourts ? venue.courts.map(({ id }) => id) : [draft.courtId],
    reason: draft.reason,
    startsAt: instantOf(draft.date, draft.from),
    lengthMinutes: draft.length,
    every: every === "week" ? "week" : "day",
    until: every === "no" ? draft.date : until,
  };
  const {
    answer: times,
    failed: timesFailed,
    again: timesAgain,
  } = useBlockTimes(
    isSeries && (every === "no" || lastFits(every, draft.date, until))
      ? { seriesId: NO_ID, ...blockSeries }
      : null,
  );

  // Allowed, but it should not be by mistake.
  const closed =
    draft.kind === "booking" && !timeProblem && known && !isOpen(known, { ...span, date: draft.date });
  const moved = (["courtId", "date", "from", "length"] as const).some((key) => draft[key] !== initial[key]);
  const source = open.mode === "booking" && moved ? open.booking.source : null;
  // Whoever booked it themself hears about it: on WhatsApp when there is a number, or in Courtal.
  const tellsPlayer =
    source === "whatsapp" && draft.phone.trim() !== "" ? t.moveWhatsApp : source === "app" ? t.moveApp : null;
  const instead = open.mode === "new" && !moved ? open.instead : undefined;
  // Only once it has started, or to take it back.
  const canMiss =
    open.mode === "booking" && (open.booking.noShow || Date.parse(open.booking.startsAt) <= now.getTime());

  // The calendar follows the date and shows the time being chosen.
  const report = useRef(onChoose);
  useEffect(() => {
    report.current = onChoose;
  });
  useEffect(() => {
    report.current({
      ...span,
      date: draft.date,
      taken: Boolean(timeProblem),
      around: isSeries,
      all: isSeries && allCourts,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `span` is made from these.
  }, [draft.courtId, draft.date, draft.from, draft.length, timeProblem, isSeries, allCourts]);

  /** What a colleague changed, with its new value: "Ora: 19:00". */
  function changedText(key: keyof Draft, now: Draft): string | null {
    const pays = { due: t.unpaid, paid: t.paid, cash: t.paidCash, card: t.paidCard };
    const [label, value] = {
      kind: ["", ""],
      name: [t.name, now.name],
      phone: [t.phone, now.phone],
      courtId: [t.court, venue.courts.find(({ id }) => id === now.courtId)?.name ?? ""],
      date: [t.date, shortDate(now.date, language)],
      from: [t.time, timeOf(now.from)],
      length: [t.length, format(t.minutes, { n: now.length })],
      pay: ["", pays[now.pay]],
      price: [t.otherPrice, now.price],
      note: [t.note, now.note],
      reason: [t.reason, t[now.reason]],
      asMember: ["", ""],
    }[key];
    return label && value ? `${label}: ${value}` : label || value || null;
  }

  // A colleague removed the chosen court: the one that is chosen now is the one that is sent (COURTAL-413).
  const otherCourt = editing ? initial.courtId : venue.courts[0]?.id;
  if (!busy && !court && otherCourt && draft.courtId !== otherCourt) {
    setDraft({ ...draft, courtId: otherCourt });
    if (!errors.all) setErrors({ ...errors, all: t.courtGoneOther });
  }

  // Someone else changed it meanwhile: show it as it is now. While saving, the new version may be this change.
  if (!busy && latest && editing && latest.version > editing.version) {
    const now: PanelFor =
      open.mode === "booking"
        ? { mode: "booking", booking: latest as CourtBooking }
        : { mode: "block", block: latest as CourtBlock };
    const fresh = draftOf(now, lengthsMinutes[0]);
    // What was typed stays, and what the colleague changed is said (COURTAL-359).
    const typed = { ...kept, ...changes(initial, draft) };
    const theirs = Object.keys(changes(initial, fresh)) as (keyof Draft)[];
    setOpen(now);
    setInitial(fresh);
    setDraft({ ...fresh, ...typed });
    setKept(null);
    const what = theirs.map((key) => changedText(key, fresh)).filter(Boolean);
    setErrors({
      all: [
        what.length > 0
          ? format(t.changedWhat, { what: what.join(", ") })
          : Object.keys(typed).length > 0
            ? t.changedNothing
            : t.changedMeanwhile,
        ...(Object.keys(typed).length > 0 ? [t.typedStays] : []),
      ].join(" "),
    });
  }

  // Someone else cancelled it, or moved it to another day: its day is here, and it is not in it.
  const gone = !busy && !shown && editing !== undefined && Boolean(schedule?.dates.includes(initial.date));
  async function whenGone() {
    const typed = unsaved || Object.keys(kept ?? {}).length > 0;
    const saying = (message: string) => onGone(typed ? `${message} ${t.nothingSaved}` : message);
    if (open.mode !== "booking") return saying(t.blockGone);
    const { id, version } = open.booking;
    const booking = await loadBooking(id);
    if (!booking || (booking.status !== "cancelled" && booking.version <= version))
      return saying(t.bookingGone);
    if (booking.status === "cancelled") return saying(t.bookingCancelled);
    // With something typed the panel goes along, so nothing is typed twice.
    if (typed) return setElsewhere(booking);
    const when = `${shortDate(bucharestDate(booking.startsAt), language)}, ${bucharestTime(booking.startsAt)}`;
    onGone(format(t.bookingMoved, { when, court: booking.courtName }));
  }

  const reportGone = useRef(whenGone);
  useEffect(() => {
    reportGone.current = whenGone;
  });
  useEffect(() => {
    if (gone) void reportGone.current();
  }, [gone]);

  // Members are offered while a name or a number is typed, and pay their own price where there is one.
  const [members, setMembers] = useState<CourtMember[]>([]);
  const changeVenue = useRef(useChangeVenue());
  useEffect(() => {
    let current = true;
    // The prices too: a colleague may have changed them since the calendar was opened (COURTAL-377).
    const load = () => {
      void loadMembers().then((loaded) => current && setMembers(loaded));
      void loadVenue().then((answer) => {
        if (current && answer.status === "ready") changeVenue.current(() => answer.venue);
      });
    };
    load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, []);

  // As the API does it: a booking keeps its price until it moves, or gets the number of someone who pays another.
  const booked = open.mode === "booking" ? open.booking : undefined;
  const collected = booked ? collectedFor(booked) : 0;
  const stays = booked !== undefined && !moved;
  const losesPayment = collected > 0 && draft.pay === "due" && initial.pay !== "due";
  const sameCustomer = booked && stays && phoneNumber(draft.phone) === phoneNumber(initial.phone);
  const memberNow = isMember(members, draft.phone, draft.date);
  const member = sameCustomer && !draft.asMember ? booked.member : memberNow;
  const found = memberWith(members, draft.phone);
  // Valid on the day of the booking, or why it is not.
  const memberText = !found
    ? null
    : draft.date > found.lastDay
      ? format(found.lastDay < today ? messages.members.endedOn : messages.members.endsOn, {
          day: dayText(found.lastDay, language),
        })
      : draft.date < found.firstDay
        ? format(messages.members.startsOn, { day: dayText(found.firstDay, language) })
        : format(messages.members.validUntil, { day: dayText(found.lastDay, language) });
  const offers = draft.kind === "booking" ? offersFor(members, draft.name, draft.phone) : [];
  const usualPrice =
    booked && stays && member === booked.member && !booked.ownPrice
      ? booked.priceRon
      : court
        ? priceOf(venue.prices, court, draft.date, span, member)
        : 0;
  // It was booked before the membership was added or renewed, and nothing says so by itself.
  const memberPrice = court ? priceOf(venue.prices, court, draft.date, span, true) : 0;
  const couldBeMember =
    sameCustomer && memberNow && !booked.member && !booked.ownPrice && memberPrice !== booked.priceRon;
  const typedPrice = draft.price.trim();
  const priceFits = /^\d{0,5}$/.test(typedPrice);
  const price = typedPrice && priceFits ? Number(typedPrice) : usualPrice;

  /** `several`: more than one week was sent, so another one than the first can be what is taken. */
  async function run<T>(call: () => Promise<Outcome<T>>, done: (value: T) => void, several = false) {
    if (busy) return;
    setBusy(true);
    setErrors({});
    const outcome = await call();
    setBusy(false);
    switch (outcome.status) {
      case "done":
        return done(outcome.value);
      case "taken":
        if (several) {
          setErrors({ all: t.weeksChanged });
          again();
          return onStale();
        }
        setErrors({ time: format(t.taken, { court: courtName }) });
        timeField.current?.focus();
        return onStale();
      case "court-gone":
        setErrors({ all: format(t.courtGone, { court: courtName }) });
        return onStale();
      case "invalid":
        if (outcome.fields.includes("customerPhone")) {
          setErrors({ phone: t.phoneInvalid });
          return;
        }
        return setErrors({ all: t.actionFailed });
      case "changed":
        setErrors({ all: t.changedMeanwhile });
        if (editing) {
          // Back to its own day, where the calendar has it as it is now, or no longer has it. The rest stays typed.
          const { courtId, date, from, length } = initial;
          const place = { courtId, date, from, length };
          setKept(
            changes(place, {
              courtId: draft.courtId,
              date: draft.date,
              from: draft.from,
              length: draft.length,
            }),
          );
          set(place);
        }
        return onStale();
      default:
        setErrors({ all: t.actionFailed });
    }
  }

  /** `sure`: that it goes back to not paid, although something was collected. */
  function save(sure = false) {
    if (draft.kind === "booking" && !draft.name.trim()) {
      setErrors({ name: t.nameMissing });
      nameField.current?.focus();
      return;
    }
    if (timeProblem) {
      timeField.current?.focus();
      return;
    }
    if (draft.kind === "booking" && !priceFits) {
      setErrors({ price: t.priceWrong });
      priceField.current?.focus();
      return;
    }
    if (isSeries) {
      // Not before the taken times were seen.
      if (!times) return timesFailed ? timesAgain() : undefined;
      if (!times.some(({ free }) => free)) return;
      const of = JSON.stringify(blockSeries);
      if (series.current?.of !== of) series.current = { of, id: crypto.randomUUID() };
      const seriesId = series.current.id;
      const seen = times.filter(({ free }) => !free).length;
      return void run(
        () => addBlockSeries({ seriesId, ...blockSeries }),
        (saved) =>
          onSaved({ blocks: saved.blocks }, saved.taken.length > seen ? t.blocksSavedLess : t.blocksSaved),
      );
    }
    if ((weekly || allMove) && !weeks) {
      // Not before the taken weeks were seen, nor with a last day that does not fit: the field says so.
      if (failed) again();
      return;
    }
    const where = whereOf(draft);
    const before = whereOf(initial);

    if (draft.kind === "block") {
      if (open.mode === "block") {
        const body = changes({ ...before, reason: initial.reason }, { ...where, reason: draft.reason });
        if (Object.keys(body).length === 0) return onClose();
        const patch: BlockPatch = { version: open.block.version, ...body };
        return void run(
          () => changeBlock(open.block.id, patch),
          (block) => onSaved({ blocks: [block] }, t.changesSaved),
        );
      }
      return void run(
        () => addBlock({ ...where, reason: draft.reason }),
        (block) => onSaved({ blocks: [block] }, t.blockSaved),
      );
    }

    if (losesPayment && !sure) return setAskingUnpaid(true);
    const who = {
      customerName: draft.name.trim(),
      customerPhone: draft.phone.trim(),
      ...paymentOf(draft),
      note: draft.note.trim(),
    };
    const ownPrice = typedPrice ? Number(typedPrice) : undefined;
    if (open.mode === "booking") {
      const body = changes(
        {
          ...before,
          customerName: initial.name,
          customerPhone: initial.phone,
          ...paymentOf(initial),
          note: initial.note,
        },
        { ...where, ...who },
      ) as Partial<BookingPatch>;
      if (typedPrice !== initial.price) {
        Object.assign(body, typedPrice ? { priceRon: Number(typedPrice) } : { usualPrice: true });
      } else if (couldBeMember && draft.asMember) {
        body.usualPrice = true;
      }
      if (Object.keys(body).length === 0) return onClose();
      const patch: BookingPatch = {
        version: open.booking.version,
        ...body,
        ...(inSeries && following && { following }),
        ...(allMove && skip.length > 0 && { skip }),
      };
      return void run(
        () => changeBooking(open.booking.id, patch),
        (booking) => {
          const saved = savedText(t.changesSaved, booking);
          // A move says the new price too; a price alone is not written to anyone.
          const untold = !moved && booking.source !== "manual" && booking.priceRon !== booked?.priceRon;
          onSaved(
            { bookings: [booking] },
            sentences(
              moved ? toldBy(saved, booking, t.callThem) : untold ? `${saved}. ${t.priceNotTold}` : saved,
              ...(moved && booked && booking.priceRon !== booked.priceRon
                ? [format(t.priceIsNow, { sum: format(t.lei, { n: booking.priceRon }) })]
                : []),
              ...(moved && booked && leavesHole(booked, blocksBefore) ? [t.holeLeft] : []),
            ),
          );
        },
        allMove,
      );
    }
    if (weekly) {
      const body = {
        ...where,
        ...who,
        customerPhone: who.customerPhone || undefined,
        note: who.note || undefined,
        priceRon: ownPrice,
        until,
        ...(skip.length > 0 && { skip }),
      };
      const of = JSON.stringify(body);
      if (series.current?.of !== of) series.current = { of, id: crypto.randomUUID() };
      const seriesId = series.current.id;
      return void run(
        () => addWeekly({ seriesId, ...body }),
        ({ bookings }) => onSaved({ bookings }, bookings.length === 1 ? t.bookingSaved : t.weeklySaved),
        true,
      );
    }
    void run(
      () =>
        addBooking({
          ...where,
          ...who,
          customerPhone: who.customerPhone || undefined,
          note: who.note || undefined,
          priceRon: ownPrice,
        }),
      (booking) => onSaved({ bookings: [booking] }, savedText(t.bookingSaved, booking)),
    );
  }

  /** With the price, when it is not the one that was on the screen: it changed in that very moment. */
  function savedText(saved: string, booking: CourtBooking) {
    return booking.priceRon === price
      ? saved
      : `${saved}. ${format(t.priceNow, { sum: format(t.lei, { n: booking.priceRon }) })}`;
  }

  // Not while a letter is still being put together, as with accents on some keyboards.
  function saveOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    save();
  }

  // The choices. A booking's own court, date, time and length are kept, even when they are not offered now.
  const courts = venue.courts.map(({ id, name }) => ({ value: id, label: name }));
  if (editing && !courts.some(({ value }) => value === initial.courtId)) {
    courts.push({ value: initial.courtId, label: courtName });
  }
  // Short, so the month is never cut off: "Mar 4 mai".
  const days = dayChoices(today, initial.date).map((date) => ({
    value: date,
    label: shortDate(date, language),
  }));
  const starts = startOptions(step, [initial.from]).map((from) => ({
    value: String(from),
    label: timeOf(from),
  }));
  const usual = [...new Set([...lengthsMinutes, initial.length])].sort((a, b) => a - b);
  const inARow = usual.length < IN_A_ROW && !anyLength;
  const lengths = (
    inARow ? usual : [...new Set([...LENGTHS, ...usual, draft.length])].sort((a, b) => a - b)
  ).map((length) => ({ value: String(length), label: format(t.minutes, { n: length }) }));

  // When a blocked time ends: up to midnight, or later for one that already does.
  const ends = startOptions(step, [draft.from + draft.length, DAY])
    .filter((to) => to >= draft.from + 30)
    .map((to) => ({ value: String(to - draft.from), label: timeOf(to > DAY ? to - DAY : to) }));

  const courtField =
    courts.length <= IN_A_ROW && courts.every(({ label }) => label.length <= 10) ? (
      <ChoiceRow
        label={t.court}
        options={courts}
        value={draft.courtId}
        onChange={(courtId) => set({ courtId })}
      />
    ) : (
      <ListField
        label={t.court}
        options={courts}
        value={draft.courtId}
        onChange={(event) => set({ courtId: event.target.value })}
      />
    );
  const lengthField = inARow ? (
    <ChoiceRow
      label={t.length}
      options={[...lengths, { value: OTHER, label: t.otherLength }]}
      value={String(draft.length)}
      onChange={(length) => (length === OTHER ? setAnyLength(true) : set({ length: Number(length) }))}
    />
  ) : (
    <ListField
      ref={lengthList}
      label={t.length}
      options={lengths}
      value={String(draft.length)}
      onChange={(event) => set({ length: Number(event.target.value) })}
    />
  );

  const title = isNew ? spotTitle(draft.date, draft.from, language) : t.edit;
  const footer = (
    <>
      <p role="alert" className={styles.problem}>
        {errors.all}
      </p>
      {tellsPlayer && (
        <p role="status" className={styles.note}>
          {tellsPlayer}
        </p>
      )}
      <Button
        variant="primary"
        size="large"
        fullWidth
        icon={draft.kind === "block" && isNew ? "lock" : undefined}
        aria-busy={busy || undefined}
        onClick={() => save()}
      >
        {draft.kind === "block" && isNew ? t.blockNow : t.save}
      </Button>
      {open.mode === "booking" && (
        <div className={styles.pair}>
          {canMiss && (
            <Button
              aria-pressed={open.booking.noShow}
              icon={open.booking.noShow ? "check" : undefined}
              onClick={() => {
                const { booking } = open;
                askFirst(
                  () =>
                    void run(
                      () => changeBooking(booking.id, { version: booking.version, noShow: !booking.noShow }),
                      (saved) => onSaved({ bookings: [saved] }, saved.noShow ? t.noShowSaved : t.cameSaved),
                    ),
                );
              }}
            >
              {t.noShow}
            </Button>
          )}
          <Button variant="danger" onClick={() => setAsking(true)}>
            {t.cancel}
          </Button>
          <CancelQuestion
            booking={open.booking}
            open={asking}
            onKeep={() => setAsking(false)}
            onConfirm={(all) => {
              setAsking(false);
              const { booking } = open;
              void run(
                () => cancelBooking(booking, all),
                (cancelled) =>
                  onRemoved(
                    { booking: cancelled },
                    toldBy(all ? t.cancelledFollowing : t.cancelled, cancelled, t.callThem),
                  ),
              );
            }}
          />
        </div>
      )}
      {open.mode === "block" && (
        <Button
          fullWidth
          onClick={() =>
            void run(
              () => removeBlock(open.block),
              () => onRemoved({ block: open.block }, t.unblocked),
            )
          }
        >
          {t.unblock}
        </Button>
      )}
    </>
  );

  return (
    <SidePanel
      title={title}
      onClose={() => askFirst(onClose)}
      footer={footer}
      unsaved={asks}
      stays={(clicked) => takesSpots && clicked.closest("[data-spots]") !== null}
    >
      {/* Inside the panel, so a click in the question is not one outside it. */}
      <ConfirmDialog
        open={leaving !== null}
        title={t.discardTitle}
        body={t.discardBody}
        cancelLabel={t.keepEditing}
        confirmLabel={t.discard}
        onCancel={() => setLeaving(null)}
        onConfirm={() => {
          setLeaving(null);
          leaving?.then();
        }}
      />
      <ConfirmDialog
        open={askingUnpaid}
        title={t.unpaidTitle}
        body={format(t.unpaidBody, { sum: format(t.lei, { n: collected }) })}
        cancelLabel={t.keepPaid}
        confirmLabel={t.makeUnpaid}
        onCancel={() => {
          setAskingUnpaid(false);
          set({ pay: initial.pay });
        }}
        onConfirm={() => {
          setAskingUnpaid(false);
          save(true);
        }}
      />
      {inSeries && (
        <div className={styles.repeats}>
          <ChoiceRow
            label={t.repeats}
            fit={false}
            options={[
              { value: "one", label: t.onlyThis },
              { value: "following", label: t.following },
            ]}
            value={following ? "following" : "one"}
            onChange={(which) => setFollowing(which === "following")}
          />
          {following && draft.pay !== initial.pay && (
            <p role="status" className={styles.note}>
              {t.paidOnlyThis}
            </p>
          )}
          {allMove && (
            <TakenWeeks
              days={skip}
              closed={closedWeeks(weeks)}
              court={courtName}
              failed={failed}
              text="weeksTakenChange"
            />
          )}
        </div>
      )}
      {isNew && (
        <ChoiceRow
          label={t.kind}
          hideLabel
          fit={false}
          options={[
            { value: "booking", label: t.booking },
            { value: "block", label: t.block },
          ]}
          value={draft.kind}
          onChange={(kind) => set({ kind })}
        />
      )}
      {draft.kind === "booking" ? (
        <>
          <TextField
            ref={nameField}
            label={t.name}
            placeholder={t.namePlaceholder}
            value={draft.name}
            maxLength={60}
            autoComplete="off"
            autoFocus={isNew}
            error={errors.name}
            onKeyDown={saveOnEnter}
            onChange={(event) => {
              set({ name: event.target.value });
              setErrors((before) => ({ ...before, name: undefined }));
            }}
          />
          <TextField
            label={t.phone}
            type="tel"
            placeholder={t.optional}
            value={draft.phone}
            maxLength={24}
            autoComplete="off"
            error={errors.phone}
            onKeyDown={saveOnEnter}
            onChange={(event) => {
              set({ phone: event.target.value });
              setErrors((before) => ({ ...before, phone: undefined }));
            }}
          />
          {offers.length > 0 && (
            <div role="group" aria-label={messages.members.title} className={styles.offers}>
              {offers.map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => {
                    set({ name: offer.name, phone: phoneText(offer.phone) });
                    setErrors((before) => ({ ...before, name: undefined, phone: undefined }));
                    nameField.current?.focus();
                  }}
                >
                  <b>{offer.name}</b> {phoneText(offer.phone)}
                </button>
              ))}
            </div>
          )}
          <p role="status" className={styles.note}>
            {memberText}
          </p>
        </>
      ) : (
        <Tiles
          legend={t.reason}
          options={(["maintenance", "rain", "other"] as const).map((reason) => ({
            value: reason,
            label: t[reason],
          }))}
          value={draft.reason}
          onChange={(reason) => set({ reason })}
        />
      )}
      {!(isSeries && allCourts) && courtField}
      <div className={styles.when}>
        <div className={styles.pair}>
          <ListField
            label={t.date}
            options={days}
            value={draft.date}
            aria-describedby={timeProblem ? timeError : undefined}
            onChange={(event) => set({ date: event.target.value })}
          />
          {!allDay && (
            <ListField
              ref={timeField}
              label={draft.kind === "block" ? t.fromTime : t.time}
              options={starts}
              value={String(draft.from)}
              aria-invalid={timeProblem ? true : undefined}
              aria-describedby={timeProblem ? timeError : undefined}
              onChange={(event) => set({ from: Number(event.target.value) })}
            />
          )}
        </div>
        {timeProblem && (
          <p id={timeError} role="alert" className={styles.problem}>
            {timeProblem}
          </p>
        )}
        {instead && (
          <p role="status" className={styles.note}>
            {format({ past: t.dayPast, closed: t.dayClosed, full: t.dayFull }[instead.why], {
              day: dayTitle(instead.day, language),
            })}
          </p>
        )}
        {closed && (
          <p role="status" className={styles.note}>
            {format(t.closedThen, { court: courtName })}
          </p>
        )}
      </div>
      {draft.kind === "booking" ? (
        lengthField
      ) : (
        <div className={styles.repeats}>
          {!allDay && (
            <ListField
              label={t.untilTime}
              options={ends}
              value={String(draft.length)}
              onChange={(event) => set({ length: Number(event.target.value) })}
            />
          )}
          <TickBox
            label={t.allDay}
            checked={allDay}
            onChange={(all) => {
              if (all) partOfDay.current = { from: draft.from, to: draft.from + draft.length };
              const { from, to } = partOfDay.current ?? { from: 9 * 60, to: 11 * 60 };
              set(all ? { from: 0, length: DAY } : { from, length: to - from });
            }}
          />
          {isNew && (
            <BlockRepeats
              every={every}
              until={until}
              date={draft.date}
              allCourts={allCourts}
              courts={venue.courts}
              times={isSeries ? times : undefined}
              failed={isSeries && timesFailed}
              onEvery={(next) => {
                setEvery(next);
                setChosenUntil(undefined);
              }}
              onUntil={setChosenUntil}
              onAllCourts={setAllCourts}
            />
          )}
        </div>
      )}
      {isNew && draft.kind === "booking" && (
        <Repeats
          repeats={repeats}
          until={until}
          date={draft.date}
          court={courtName}
          weeks={weekly ? weeks : undefined}
          failed={weekly && failed}
          onRepeats={setRepeats}
          onUntil={setChosenUntil}
        />
      )}
      {draft.kind === "booking" && (
        <Tiles
          big
          legend={format(member ? t.paymentMember : t.payment, { sum: format(t.lei, { n: price }) })}
          options={[
            { value: "due", label: t.unpaid, icon: "cash", tone: "due" },
            { value: "cash", label: t.cash, icon: "check", tone: "paid" },
            { value: "card", label: t.card, icon: "check", tone: "paid" },
            // From before the calendar asked how.
            ...(initial.pay === "paid"
              ? [{ value: "paid", label: t.paid, icon: "check", tone: "paid" } as const]
              : []),
          ]}
          value={draft.pay}
          onChange={(pay) => set({ pay })}
        />
      )}
      {weekly && draft.pay !== "due" && (
        <p role="status" className={styles.note}>
          {t.paidFirstWeek}
        </p>
      )}
      {couldBeMember && !typedPrice && (
        <div className={styles.repeats}>
          <TickBox
            label={format(t.asMember, { sum: format(t.lei, { n: memberPrice }) })}
            checked={draft.asMember}
            onChange={(asMember) => set({ asMember })}
          />
          <p role="status" className={styles.note}>
            {t.bookedBefore}
          </p>
        </div>
      )}
      {collected > 0 && draft.pay === initial.pay && price !== collected && (
        <p role="status" className={styles.note}>
          {format(price > collected ? t.paidMore : t.paidLess, { sum: format(t.lei, { n: collected }) })}
        </p>
      )}
      {draft.kind === "booking" && (
        <TextField
          ref={priceField}
          label={t.otherPrice}
          inputMode="numeric"
          placeholder={String(usualPrice)}
          value={draft.price}
          maxLength={6}
          autoComplete="off"
          error={errors.price}
          onKeyDown={saveOnEnter}
          onChange={(event) => {
            set({ price: event.target.value });
            setErrors((before) => ({ ...before, price: undefined }));
          }}
        />
      )}
      {draft.kind === "booking" && (
        <TextArea
          label={t.note}
          description={t.noteHelp}
          rows={2}
          maxLength={300}
          value={draft.note}
          onChange={(event) => set({ note: event.target.value })}
        />
      )}
    </SidePanel>
  );
}
