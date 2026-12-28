"use client";

import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";

import { Wordmark } from "@/components/chrome";
import { useMessages } from "@/i18n/client";
import { useMe } from "@/lib/me";
import { forgetSession, navigation } from "@/lib/session";
import { welcomeAddress } from "@/lib/session-paths";

import styles from "./frame.module.css";
import { forgetKept } from "./calendar/kept";
import { ManagementFrame } from "./ManagementFrame";
import { SignOutButton } from "./SignOutButton";
import { Button } from "./ui";
import { loadVenue, onLookAgain, type ManagedVenue, type VenueAnswer } from "./venue";
import { VenueContext } from "./venue-context";

/**
 * Loads the signed-in person's venue before any page of the calendar shows, and puts the frame around the
 * page. An account without a venue, such as a player's, reads so and can sign out.
 */
export function VenueGate({ children }: { children: ReactNode }) {
  const t = useMessages();
  const me = useMe();
  const [answer, setAnswer] = useState<VenueAnswer>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void loadVenue().then((next) => {
      if (!current) return;
      if (next.status === "signed-out") {
        const { pathname, search } = window.location;
        forgetSession();
        navigation.go(welcomeAddress(`${pathname}${search}`, { expired: true }));
      } else setAnswer(next);
    });
    return () => {
      current = false;
    };
  }, [attempt]);

  // Without an answer the page stays as it is: it asks again by itself.
  useEffect(
    () =>
      onLookAgain(() => {
        void loadVenue().then((next) => {
          if (next.status === "none") forgetKept();
          if (next.status === "ready" || next.status === "none") setAnswer(next);
        });
      }),
    [],
  );

  if (answer?.status === "none" || answer?.status === "failed") {
    const none = answer.status === "none";
    return (
      <main className={styles.alone}>
        <h1 aria-label="Courtal">
          <Wordmark width={168} height={60} onLight />
        </h1>
        <p role="status">{none ? t.management.noVenue : t.management.loadFailed}</p>
        {!none && (
          <Button
            variant="primary"
            size="large"
            onClick={() => {
              setAnswer(undefined);
              setAttempt(attempt + 1);
            }}
          >
            {t.management.tryAgain}
          </Button>
        )}
        <SignOutButton size="large" />
      </main>
    );
  }

  const venue = answer?.status === "ready" ? answer.venue : undefined;
  const change = (edit: (venue: ManagedVenue) => ManagedVenue) =>
    setAnswer((now) => (now?.status === "ready" ? { ...now, venue: edit(now.venue) } : now));
  const person = me.status === "loading" ? undefined : me.me?.firstName || t.management.account;
  return (
    <ManagementFrame venue={venue?.name} person={person}>
      {venue && (
        <VenueContext value={{ venue, change }}>
          <Suspense>
            <FirstCourt missing={venue.courts.length === 0}>{children}</FirstCourt>
          </Suspense>
        </VenueContext>
      )}
    </ManagementFrame>
  );
}

/** A venue with no courts has no calendar to show yet: Bookings leads to Settings, to add the first one. */
function FirstCourt({ missing, children }: { missing: boolean; children: ReactNode }) {
  const router = useRouter();
  // From the folders, not the address, which the proxy changes (src/proxy.ts). Bookings has none.
  const leave = useSelectedLayoutSegment() === null && missing;
  useEffect(() => {
    if (leave) router.replace("/settings");
  }, [leave, router]);
  return leave ? null : children;
}
