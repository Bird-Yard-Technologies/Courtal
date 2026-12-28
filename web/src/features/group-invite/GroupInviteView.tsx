"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { SPORT_IMAGES, type SportId } from "@/components/cards/sport-images";
import { Wordmark } from "@/components/chrome/Wordmark";
import { Button, buttonClassName } from "@/components/controls";
import { format } from "@/i18n/messages";
import { useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import { rememberJoin, takeJoin } from "@/lib/join-later";
import { isLanguage } from "@/lib/language";
import { navigation, signedInHint } from "@/lib/session";
import { welcomeAddress } from "@/lib/session-paths";
import { ConfirmEmailToHear } from "@/features/auth/ConfirmEmailLine";
import { SIGN_UP_SHEET } from "@/features/auth/sheet-names";
import { InviteNotice } from "@/features/invite/InviteView";
import styles from "@/features/invite/invite.module.css";

import {
  answerInvitation,
  joinGroup,
  loadGroupInvite,
  type GroupAnswer,
  type GroupInvite,
} from "./group-invite-api";

type Place = NonNullable<GroupInvite["myStatus"]> | "declined-invitation";

/**
 * The group link's page, courtal.app/j/{code} (COURTAL-160, F1 and D2): the group's name, sport and city
 * and its organiser's first name, never its members. A signed-out visitor creates an account or signs in
 * first and comes back here. Then "Ask to join" (the organiser accepts) or "Join group" (straight away),
 * and the page says where they stand. Someone the organiser invited gets Accept and Decline; someone
 * declined or removed gets a plain line and no button.
 */
export function GroupInviteView({
  code,
  invite: initial,
  sports,
  cities,
}: {
  code: string;
  invite: GroupInvite;
  sports: Record<string, string>;
  cities: Record<string, string>;
}) {
  const texts = useMessages();
  const t = texts.groupInvite;
  const [invite, setInvite] = useState(initial);
  const [place, setPlace] = useState<Place | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const doneTitle = useRef<HTMLHeadingElement>(null);

  const mine: Place | null = place ?? invite.myStatus;

  function toWelcome(expired: boolean) {
    const { pathname } = window.location;
    const first = pathname.split("/")[1];
    let address = welcomeAddress(pathname, { expired, ...(isLanguage(first) ? { language: first } : {}) });
    if (!expired) address += `${address.includes("?") ? "&" : "?"}sheet=${SIGN_UP_SHEET}`;
    navigation.open(address);
  }

  async function settle(answer: GroupAnswer) {
    if (answer.kind === "member") setPlace("member");
    else if (answer.kind === "requested") setPlace("requested");
    else if (answer.kind === "declined") setPlace(mine === "invited" ? "declined-invitation" : "declined");
    else if (answer.kind === "sign-in") toWelcome(true);
    else if (answer.kind === "gone") setGone(true);
    else if (answer.kind === "already") {
      // A member or a request already: show how things are.
      const loaded = await loadGroupInvite(browserApi(), code);
      if (loaded.kind === "ok") setInvite(loaded.invite);
    } else setProblem(answer.kind === "too-many" ? t.tooMany : t.failed);
  }

  async function send() {
    setBusy(true);
    setProblem(null);
    await settle(await joinGroup(browserApi(), code));
    setBusy(false);
  }

  /** Back from signing up or in after tapping Join: it goes on (COURTAL-422). */
  const goOn = useEffectEvent((latest: GroupInvite) => {
    if (takeJoin(`j/${code}`) && !latest.myStatus) void send();
  });

  // The server read the link as a signed-out visitor; a signed-in one reads it again to see where they stand.
  useEffect(() => {
    let current = true;
    const read = () => {
      if (!signedInHint()) return;
      void loadGroupInvite(browserApi(), code).then((loaded) => {
        if (!current) return;
        if (loaded.kind === "ok") {
          setInvite(loaded.invite);
          goOn(loaded.invite);
        }
        if (loaded.kind === "missing") setGone(true);
      });
    };
    read();
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) read();
    };
    window.addEventListener("pageshow", restored);
    return () => {
      current = false;
      window.removeEventListener("pageshow", restored);
    };
  }, [code]);

  useEffect(() => {
    if (place) doneTitle.current?.focus();
  }, [place]);

  if (gone) return <InviteNotice title={t.notFoundTitle} body={t.notFound} />;

  async function join() {
    if (busy) return;
    if (!signedInHint()) {
      rememberJoin(`j/${code}`);
      toWelcome(false);
      return;
    }
    await send();
  }

  async function answer(accept: boolean) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    await settle(await answerInvitation(browserApi(), invite.groupId, accept));
    setBusy(false);
  }

  const groupHref = `/games?sheet=group:${invite.groupId}`;
  const done =
    mine === "member" || mine === "organiser"
      ? { title: mine === "organiser" ? t.yours : t.youreIn, line: t.inLine }
      : mine === "requested"
        ? { title: t.asked, line: format(t.waiting, { name: invite.organiserFirstName }) }
        : null;

  return (
    <div className={styles.column}>
      <div className={styles.body}>
        <div className={styles.card}>
          <Image
            src={SPORT_IMAGES[invite.sportId as SportId] ?? SPORT_IMAGES.football}
            alt=""
            className={styles.cardImage}
            sizes="(min-width: 480px) 440px, 100vw"
            priority
          />
          <div className={styles.cardShade} />
          <div className={styles.cardText}>
            <Wordmark width={104} height={37} label="Courtal" />
            <p className={styles.invited}>{format(t.invited, { name: invite.organiserFirstName })}</p>
            <h1 className={styles.title}>{invite.name}</h1>
            <p className={styles.when}>
              {format(t.sportCity, {
                sport: sports[invite.sportId] ?? invite.sportId,
                city: cities[invite.cityId] ?? invite.cityId,
              })}
            </p>
          </div>
        </div>

        {mine === "declined" ? <p className={styles.notice}>{t.declined}</p> : null}
        {mine === "declined-invitation" ? <p className={styles.notice}>{t.invitationDeclined}</p> : null}
        {!mine && invite.linkJoin === "approval" ? (
          <p className={styles.notice}>{format(t.approvalNote, { name: invite.organiserFirstName })}</p>
        ) : null}
        {mine === "invited" ? (
          <p className={styles.notice}>{format(t.invitedNote, { name: invite.organiserFirstName })}</p>
        ) : null}

        <div aria-live="polite">
          {done ? (
            <div className={styles.done}>
              <div className={styles.check} aria-hidden="true">
                <svg width="30" height="30" viewBox="0 0 24 24">
                  <path
                    d="m5 12.5 4.5 4.5L19 7.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h2 ref={doneTitle} tabIndex={-1} className={styles.doneTitle}>
                {done.title}
              </h2>
              <p className={styles.doneLine}>{done.line}</p>
              {mine === "organiser" ? null : <ConfirmEmailToHear />}
            </div>
          ) : null}
        </div>
      </div>

      <div className={styles.footer}>
        {problem ? (
          <p role="alert" className={styles.problem}>
            {problem}
          </p>
        ) : null}
        {!mine ? (
          <Button fullWidth disabled={busy} aria-busy={busy || undefined} onClick={() => void join()}>
            {invite.linkJoin === "approval" ? t.ask : t.join}
          </Button>
        ) : null}
        {mine === "invited" ? (
          <div className={styles.answers}>
            <Button variant="white" disabled={busy} onClick={() => void answer(false)}>
              {t.decline}
            </Button>
            <Button disabled={busy} aria-busy={busy || undefined} onClick={() => void answer(true)}>
              {t.accept}
            </Button>
          </div>
        ) : null}
        {mine === "member" || mine === "organiser" ? (
          <a className={buttonClassName({ fullWidth: true })} href={groupHref}>
            {t.openGroup}
          </a>
        ) : mine && mine !== "invited" ? (
          <Link className={buttonClassName({ fullWidth: true })} href="/games">
            {texts.invite.openApp}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
