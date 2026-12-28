"use client";

import { useSyncExternalStore } from "react";

import { useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";
import { browserApi } from "@/lib/api/browser";
import { signedInHint } from "@/lib/session";
import { must, useLoaded } from "@/lib/use-loaded";

import { planLine, type MyPlan } from "./booking";
import styles from "./booking.module.css";

type Props = {
  /** A day and an hour in Bucharest; without them there is nothing to say yet. */
  day: string | null | undefined;
  time: string | null | undefined;
  lengthMinutes: number;
  /** The game or the booking being changed or looked at. */
  exceptGameId?: string;
  exceptBookingId?: string;
  className?: string;
};

/** What I already have at that time, before I book, join or organise something else (COURTAL-421). I can go on. */
export function SameTime({ day, time, lengthMinutes, exceptGameId, exceptBookingId, className }: Props) {
  const t = useMessages().booking;
  const query = {
    day: day ?? "",
    startTime: time ?? "",
    lengthMinutes,
    ...(exceptGameId ? { exceptGameId } : {}),
    ...(exceptBookingId ? { exceptBookingId } : {}),
  };
  const signedIn = useSyncExternalStore(never, signedInHint, () => false);
  const plans = useLoaded<MyPlan[]>(signedIn && day && time ? JSON.stringify(query) : null, async () => {
    const { data } = await browserApi().GET("/api/v1/me/same-time", { params: { query } });
    return must(data);
  });
  if (!plans?.length) return null;
  return (
    <p className={`${styles.already} ${className ?? ""}`} aria-live="polite">
      {format(t.already, { what: plans.map((plan) => planLine(plan, t)).join("; ") })}
    </p>
  );
}

const never = () => () => {};
