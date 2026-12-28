"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { Avatar } from "@/components/cards";
import { showToast } from "@/components/chrome";
import { Button, SegmentedControl, Switch, buttonClassName } from "@/components/controls";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";

import { useBooking } from "../booking/use-bookings";
import {
  ATTENDANCE,
  MAX_DETAILS,
  MAX_PRICE,
  METHODS,
  detailsLabel,
  differs,
  draftOf,
  inputOf,
  methodLabel,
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
  type Attendance,
  type CostSplit,
  type Draft,
  type MyPayment,
  type PaymentMethod,
  wholeRon,
} from "./cost-split";
import type { GameDetail } from "./detail";
import { myGamesChanged } from "./my-games";
import styles from "./game.module.css";

/** Takes the focus off the price field on Enter, which saves it, as the prototype's `blurOnEnter`. */
function blurOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === "Enter") event.currentTarget.blur();
}

/**
 * "Split the cost" on the organiser sheet (prototype, under Players; decision D9): the court price, what each
 * player pays, the payment method, each player with Paid or Not paid, and Send payment requests, which then
 * becomes Send a reminder. Courtal never moves money: the organiser marks Paid by hand.
 *
 * A player who left after the late time is listed too, with "Left late". They are out of the split until the
 * organiser includes them (COURTAL-211, decision D29 Q6): then they count in it and get a request like a player.
 *
 * The price saves when the field loses the focus, the method when it is picked and the Revolut link or IBAN
 * when its field loses the focus. The split loads again when the players change, since the share does.
 */
export function CostSplitBlock({ game }: { game: GameDetail }) {
  const t = useMessages().gameSheet;
  const language = useLanguage();
  const titleId = useId();
  const methodId = useId();
  const [split, setSplit] = useState<{ gameId: string; split: CostSplit }>();
  // What the organiser typed, for the game it was typed in.
  const [typed, setTyped] = useState<{ gameId: string; draft: Draft }>();
  const [busy, setBusy] = useState(false);
  // The split as last answered, and the save on its way: a save waits for the one before it, so leaving a
  // field by tapping Send payment requests saves it once, not twice.
  const latest = useRef<{ gameId: string; split: CostSplit }>(undefined);
  const saving = useRef<Promise<unknown>>(Promise.resolve());

  const keep = useCallback(
    (data: CostSplit) => {
      latest.current = { gameId: game.id, split: data };
      setSplit({ gameId: game.id, split: data });
    },
    [game.id],
  );

  // The players in the game: when one joins or goes, the share changes.
  const roster = game.players.map((p) => p.membershipId).join(",");

  const load = useCallback(
    (isCurrent: () => boolean = () => true) =>
      browserApi()
        .GET("/api/v1/games/{gameId}/cost-split", { params: { path: { gameId: game.id } } })
        .then(({ data }) => {
          if (data && isCurrent()) keep(data);
        })
        // Not loaded: the sheet shows the game without its split.
        .catch(() => {}),
    [game.id, keep],
  );

  useEffect(() => {
    let current = true;
    load(() => current);
    return () => {
      current = false;
    };
  }, [load, roster]);

  const court = useBooking(game.courtBooking?.bookingId ?? undefined);
  const saved = split && split.gameId === game.id ? split.split : undefined;
  if (!saved) return null;
  const current: CostSplit = saved;
  // Until the organiser types, the split as it is saved.
  const shown: Draft = typed && typed.gameId === game.id ? typed.draft : draftOf(saved, court?.priceRon);
  const setDraft = (draft: Draft) => setTyped({ gameId: game.id, draft });

  /** Saves the draft when it says something new. Returns the split as it is now, or null when that failed. */
  function save(next: Draft): Promise<CostSplit | null> {
    const run = saving.current.then(() => saveNow(next));
    saving.current = run.catch(() => {});
    return run;
  }

  async function saveNow(next: Draft): Promise<CostSplit | null> {
    const now = latest.current?.gameId === game.id ? latest.current.split : current;
    const input = inputOf(next);
    if (!input) {
      if (wholeRon(next.price) > MAX_PRICE) showToast(t.priceTooHigh);
      return now;
    }
    if (!differs(input, now)) return now;
    try {
      const api = browserApi();
      const { data } = await api.PUT("/api/v1/games/{gameId}/cost-split", {
        params: { path: { gameId: game.id } },
        body: input,
        headers: await csrfHeaders(api),
      });
      if (data) {
        keep(data);
        if (now.requestsSentAt && data.shareRon !== now.shareRon) showToast(t.shareUpdated);
        return data;
      }
    } catch {
      // Said below.
    }
    showToast(t.costFailed);
    return null;
  }

  function pickMethod(method: PaymentMethod) {
    const next = { ...shown, method };
    setDraft(next);
    void save(next);
  }

  async function togglePaid(membershipId: string, paid: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.PUT("/api/v1/games/{gameId}/cost-split/players/{membershipId}", {
        params: { path: { gameId: game.id, membershipId } },
        body: { paid },
        headers: await csrfHeaders(api),
      });
      if (data) keep(data);
      else {
        showToast(t.costFailed);
        await load();
      }
    } catch {
      showToast(t.costFailed);
    } finally {
      setBusy(false);
    }
  }

  /** Came, Did not come or Cancelled late, from the game's start (COURTAL-165, F5). */
  async function setAttendance(membershipId: string, attendance: Attendance) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.PUT("/api/v1/games/{gameId}/attendance/{membershipId}", {
        params: { path: { gameId: game.id, membershipId } },
        body: { attendance },
        headers: await csrfHeaders(api),
      });
      if (data) keep(data);
      else {
        showToast(t.attendanceFailed);
        await load();
      }
    } catch {
      showToast(t.attendanceFailed);
    } finally {
      setBusy(false);
    }
  }

  /** Counts a late leaver in the split, or leaves them out again. The answer has everyone's new share. */
  async function includeLeaver(membershipId: string, inSplit: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.PUT("/api/v1/games/{gameId}/cost-split/late-leavers/{membershipId}", {
        params: { path: { gameId: game.id, membershipId } },
        body: { inSplit },
        headers: await csrfHeaders(api),
      });
      if (data) keep(data);
      else {
        showToast(t.costFailed);
        await load();
      }
    } catch {
      showToast(t.costFailed);
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (busy) return;
    if (!inputOf(shown)) {
      showToast(wholeRon(shown.price) > MAX_PRICE ? t.priceTooHigh : t.noPrice);
      return;
    }
    setBusy(true);
    const reminder = current.requestsSentAt !== null;
    try {
      // What was typed last goes first, so the requests carry it.
      const now = await save(shown);
      if (!now) return;
      if (reminder && !someoneOwes(now)) {
        showToast(t.nobodyOwes);
        return;
      }
      const api = browserApi();
      const headers = await csrfHeaders(api);
      const params = { path: { gameId: game.id } };
      const { data } = reminder
        ? await api.POST("/api/v1/games/{gameId}/payment-reminders", { params, headers })
        : await api.POST("/api/v1/games/{gameId}/payment-requests", { params, headers });
      if (data) {
        keep(data);
        showToast(reminder ? t.reminderSent : requestsSentText(data.method ?? shown.method, t));
      } else {
        showToast(reminder ? t.reminderFailed : t.requestsFailed);
        // Sent from another device in the meantime, for example: the button then says what comes next.
        await load();
      }
    } catch {
      showToast(reminder ? t.reminderFailed : t.requestsFailed);
    } finally {
      setBusy(false);
    }
  }

  const attendance = showsAttendance(current);
  const details = detailsLabel(shown.method, t);
  const detailsKey = shown.method === "cash" ? null : shown.method;

  return (
    <>
      <h3 id={titleId} className={styles.orgLine}>
        {t.costSplit}
      </h3>
      <div className={styles.cost} role="group" aria-labelledby={titleId}>
        <div className={styles.priceRow}>
          <label htmlFor={`${titleId}-price`} className={styles.priceLabel}>
            {t.courtPrice}
          </label>
          <input
            id={`${titleId}-price`}
            className={styles.priceInput}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            maxLength={9}
            value={shown.price}
            onChange={(event) => setDraft({ ...shown, price: priceText(event.target.value) })}
            onKeyDown={blurOnEnter}
            onBlur={() => {
              // In whole RON, as everybody is asked for it.
              const next = { ...shown, price: String(priceOf(shown) ?? shown.price) };
              if (next.price !== shown.price) setDraft(next);
              void save(next);
            }}
          />
          <span className={styles.priceUnit} aria-hidden="true">
            {t.ron}
          </span>
        </div>
        <div className={styles.splitLine} aria-live="polite">
          <span className={styles.splitText}>{splitLine(current.filledSpots, t, language)}</span>
          <span className={styles.splitAmount}>
            {format(t.amountRon, { amount: shareOf(shown.price, current.filledSpots) })}
          </span>
        </div>
        <SegmentedControl
          className={styles.payMethods}
          label={t.paymentMethod}
          options={METHODS.map((method) => ({ value: method, label: methodLabel(method, t) }))}
          value={shown.method}
          onChange={pickMethod}
        />
        {details && detailsKey ? (
          <div className={styles.payDetails}>
            <label htmlFor={`${methodId}-details`} className={styles.payDetailsLabel}>
              {details}
            </label>
            <input
              id={`${methodId}-details`}
              className={styles.payDetailsInput}
              type={detailsKey === "revolut" ? "url" : "text"}
              inputMode={detailsKey === "revolut" ? "url" : "text"}
              autoComplete="off"
              autoCapitalize={detailsKey === "transfer" ? "characters" : "none"}
              spellCheck={false}
              maxLength={MAX_DETAILS}
              aria-describedby={`${methodId}-note`}
              value={shown.details[detailsKey]}
              onChange={(event) =>
                setDraft({ ...shown, details: { ...shown.details, [detailsKey]: event.target.value } })
              }
              onKeyDown={blurOnEnter}
              onBlur={() => void save(shown)}
            />
            <p id={`${methodId}-note`} className={styles.payDetailsNote}>
              {t.detailsNote}
            </p>
          </div>
        ) : null}
        {current.players.length ? (
          <ul className={styles.payers} aria-label={attendance ? t.attendanceList : t.costSplit}>
            {current.players.map((player) => {
              const difference = paidLine(player, t);
              // They paid and went: the only thing left is to give the money back.
              const toGiveBack = !!player.left && !player.lateLeaver;
              return (
                <li key={player.membershipId} className={styles.payer}>
                  <Avatar name={player.firstName} size="small" />
                  <span className={styles.payerName}>
                    {player.firstName}
                    {player.left || player.lateLeaver ? (
                      <span className={styles.payerLate}>{player.lateLeaver ? t.leftLate : t.leftGame}</span>
                    ) : null}
                    {difference ? <span className={styles.payerLate}>{difference}</span> : null}
                  </span>
                  <span className={styles.payerActions}>
                    {player.attendance ? (
                      <select
                        className={`${styles.attendance} ${player.attendance === "came" ? "" : styles.attendanceOff}`}
                        aria-label={format(t.attendanceLabel, { name: player.firstName })}
                        value={player.attendance}
                        disabled={busy}
                        onChange={(event) =>
                          void setAttendance(player.membershipId, event.target.value as Attendance)
                        }
                      >
                        {ATTENDANCE.map((value) => (
                          <option key={value} value={value}>
                            {t.attendance[value]}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {difference && player.inSplit ? (
                      <button
                        type="button"
                        className={styles.memberButton}
                        aria-label={format(t.settledLabel, { name: player.firstName })}
                        disabled={busy}
                        // Paid again: what they paid is the share as it is now.
                        onClick={() => void togglePaid(player.membershipId, true)}
                      >
                        {t.settled}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={`${styles.memberButton} ${player.paid && !toGiveBack ? styles.paidOn : ""}`}
                      aria-label={format(
                        toGiveBack ? t.gaveBackLabel : player.paid ? t.paidLabel : t.notPaidLabel,
                        {
                          name: player.firstName,
                        },
                      )}
                      disabled={busy}
                      onClick={() => void togglePaid(player.membershipId, !player.paid)}
                    >
                      {toGiveBack ? t.gaveBack : player.paid ? t.paid : t.notPaid}
                    </button>
                  </span>
                  {player.lateLeaver ? (
                    <label className={styles.include}>
                      <span className={styles.includeText} aria-hidden="true">
                        {t.include}
                        <span id={`${titleId}-${player.membershipId}`} className={styles.includeNote}>
                          {t.includeNote}
                        </span>
                      </span>
                      <Switch
                        label={format(t.includeLabel, { name: player.firstName })}
                        describedBy={`${titleId}-${player.membershipId}`}
                        checked={player.inSplit}
                        disabled={busy}
                        onChange={(inSplit) => void includeLeaver(player.membershipId, inSplit)}
                      />
                    </label>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        <Button
          variant="dark"
          size="medium"
          fullWidth
          className={styles.sendPay}
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={() => void send()}
        >
          {current.requestsSentAt ? t.sendReminder : t.sendRequests}
        </Button>
        <p className={styles.payDetailsNote}>{t.costNote}</p>
      </div>
    </>
  );
}

/** Before taking out a player who has paid: how much, so that the organiser gives it back (COURTAL-402). */
export function PaidBeforeRemoving({ game, membershipId }: { game: GameDetail; membershipId: string }) {
  const t = useMessages().gameSheet;
  const [text, setText] = useState("");

  useEffect(() => {
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}/cost-split", { params: { path: { gameId: game.id } } })
      .then(({ data }) => {
        const player = data?.players.find((p) => p.membershipId === membershipId);
        const amount = player?.paidRon ?? data?.shareRon;
        if (!current || !player?.paid || !amount) return;
        setText(format(t.removePaid, { name: player.firstName, amount }));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [game.id, membershipId, t]);

  return text ? (
    <p className={styles.leavePaid} role="status">
      {text}
    </p>
  ) : null;
}

/** Before cancelling a game: who has paid, so that the organiser gives the money back (COURTAL-416). */
export function PaidBeforeCancelling({ game }: { game: GameDetail }) {
  const t = useMessages().gameSheet;
  const [list, setList] = useState("");

  useEffect(() => {
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}/cost-split", { params: { path: { gameId: game.id } } })
      .then(({ data }) => {
        if (current && data) setList(paidList(data, t));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [game.id, t]);

  return list ? (
    <p className={styles.leavePaid} role="status">
      {format(t.cancelPaid, { list })}
    </p>
  ) : null;
}

/** On a cancelled game: who had paid, until the organiser gives the money back (COURTAL-416). */
export function MoneyToGiveBack({ game }: { game: GameDetail }) {
  const t = useMessages().gameSheet;
  const titleId = useId();
  const [split, setSplit] = useState<{ gameId: string; split: CostSplit }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}/cost-split", { params: { path: { gameId: game.id } } })
      .then(({ data }) => {
        if (current && data) setSplit({ gameId: game.id, split: data });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [game.id]);

  async function gaveBack(membershipId: string) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.PUT("/api/v1/games/{gameId}/cost-split/players/{membershipId}", {
        params: { path: { gameId: game.id, membershipId } },
        body: { paid: false },
        headers: await csrfHeaders(api),
      });
      if (data) {
        setSplit({ gameId: game.id, split: data });
        // The last one: the game leaves the Games tab.
        if (!data.players.some((player) => player.paid)) myGamesChanged();
      } else showToast(t.costFailed);
    } catch {
      showToast(t.costFailed);
    } finally {
      setBusy(false);
    }
  }

  const players = split?.gameId === game.id ? split.split.players.filter((player) => player.paid) : [];
  if (!players.length) return null;
  return (
    <>
      <h3 id={titleId} className={styles.orgLine}>
        {t.toGiveBack}
      </h3>
      <div className={styles.cost} role="group" aria-labelledby={titleId}>
        <ul className={styles.payers} aria-labelledby={titleId}>
          {players.map((player) => (
            <li key={player.membershipId} className={styles.payer}>
              <Avatar name={player.firstName} size="small" />
              <span className={styles.payerName}>
                {player.firstName}
                {player.paidRon ? (
                  <span className={styles.payerLate}>{format(t.hasPaid, { amount: player.paidRon })}</span>
                ) : null}
              </span>
              <span className={styles.payerActions}>
                <button
                  type="button"
                  className={styles.memberButton}
                  aria-label={format(t.gaveBackLabel, { name: player.firstName })}
                  disabled={busy}
                  onClick={() => void gaveBack(player.membershipId)}
                >
                  {t.gaveBack}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <p className={styles.payDetailsNote}>{t.toGiveBackNote}</p>
      </div>
    </>
  );
}

/**
 * Before leaving a game you have paid for: how much, and whom to ask about it. Courtal moves no money, and once out you
 * no longer see the game (COURTAL-395).
 */
export function PaidBeforeLeaving({ game }: { game: GameDetail }) {
  const t = useMessages().gameSheet;
  const [payment, setPayment] = useState<MyPayment | null>(null);

  useEffect(() => {
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}/my-payment", { params: { path: { gameId: game.id } } })
      .then(({ data }) => {
        if (current) setPayment(data ?? null);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [game.id]);

  if (!payment?.paid) return null;
  return (
    <p className={styles.leavePaid} role="status">
      {format(t.leavePaid, {
        amount: payment.paidRon ?? payment.amountRon,
        name: payment.organiserFirstName,
      })}
    </p>
  );
}

/**
 * The player's side of the cost split, on the game sheet: what they owe, to whom and how, with the
 * organiser's Revolut link or IBAN, and whether the organiser marked them as paid. The details come only
 * from `GET /my-payment`, which answers 204 when there is no request for them: then nothing shows.
 */
export function MyPaymentBlock({ game, onTop }: { game: GameDetail; onTop: boolean }) {
  const t = useMessages().gameSheet;
  const titleId = useId();
  const [payment, setPayment] = useState<{ gameId: string; payment: MyPayment | null }>();
  // One who left late may be in the split too, when the organiser included them (COURTAL-211).
  const asks = game.myStatus === "accepted" || game.myLeftLate === true;

  useEffect(() => {
    // Each time the sheet is on top: the organiser may have marked you as paid since.
    if (!asks || !onTop) return;
    let current = true;
    browserApi()
      .GET("/api/v1/games/{gameId}/my-payment", { params: { path: { gameId: game.id } } })
      .then(({ data }) => {
        if (current) setPayment({ gameId: game.id, payment: data ?? null });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [asks, onTop, game.id]);

  const mine = asks && payment && payment.gameId === game.id ? payment.payment : null;
  const cancelled = game.status === "cancelled";
  if (!mine || (cancelled && !mine.paid)) return null;
  if (cancelled) {
    // Nothing to pay any more: only what comes back (COURTAL-416).
    return (
      <>
        <h3 id={titleId} className={styles.orgLine}>
          {t.yourShare}
        </h3>
        <div className={styles.cost} role="group" aria-labelledby={titleId}>
          <p className={`${styles.oweStatus} ${styles.oweStatusPaid}`}>
            {myPaidLine(mine, t) ?? format(t.markedPaid, { name: mine.organiserFirstName })}
          </p>
        </div>
      </>
    );
  }
  const link = revolutLink(mine);
  const iban = mine.method === "transfer" ? mine.paymentDetails : null;

  return (
    <>
      <h3 id={titleId} className={styles.orgLine}>
        {t.yourShare}
      </h3>
      <div className={styles.cost} role="group" aria-labelledby={titleId}>
        <p className={styles.oweAmount}>{format(t.amountRon, { amount: mine.amountRon })}</p>
        <p className={styles.oweTo}>{payToLine(mine, t)}</p>
        <p className={`${styles.oweStatus} ${mine.paid ? styles.oweStatusPaid : ""}`}>
          {mine.paid
            ? (myPaidLine(mine, t) ?? format(t.markedPaid, { name: mine.organiserFirstName }))
            : t.notPaidYet}
        </p>
        {iban ? (
          <dl className={styles.ibanRow}>
            <dt className={styles.payDetailsLabel}>{t.ibanTitle}</dt>
            <dd className={styles.ibanValue}>{iban}</dd>
          </dl>
        ) : null}
        {link ? (
          <a
            className={`${buttonClassName({ variant: "dark", size: "medium", fullWidth: true })} ${styles.sendPay}`}
            href={link}
            target="_blank"
            rel="noopener noreferrer nofollow"
          >
            {t.payWithRevolut}
          </a>
        ) : mine.method === "revolut" && mine.paymentDetails ? (
          <p className={styles.ibanValue}>{mine.paymentDetails}</p>
        ) : null}
      </div>
    </>
  );
}
