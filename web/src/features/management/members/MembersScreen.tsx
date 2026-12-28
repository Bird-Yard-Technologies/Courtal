"use client";

import { useEffect, useRef, useState } from "react";

import { ConfirmDialog } from "@/components/chrome/ConfirmDialog";
import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestToday } from "@/lib/dates";

import { phoneText, type CourtMember } from "../calendar/day";
import { Page } from "../ManagementFrame";
import { closing, Button, ChoiceRow, Notice, TextField, type NoticeContent } from "../ui";
import { MemberPanel } from "./MemberPanel";
import { dayText, daysBetween, shownOf, standingOf, type Shown } from "./members";
import styles from "./members.module.css";
import { loadAllMembers, memberPrices } from "./save";

type OldPrices = { name: string; phones: string[]; bookings: number; nowRon: number; newRon: number };

/** The customers with an "abonament", who pay the members' price (COURTAL-299). */
export function MembersScreen() {
  const messages = useMessages();
  const t = messages.members;
  const language = useLanguage();
  const [members, setMembers] = useState<CourtMember[] | null>();
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Shown>("all");
  const [text, setText] = useState("");
  const [panel, setPanel] = useState<{ member: CourtMember | null; key: number } | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const notices = useRef(0);
  /** Bookings already made at a price that the membership changed. */
  const [old, setOld] = useState<OldPrices | null>(null);
  const today = bucharestToday();

  useEffect(() => {
    let current = true;
    void loadAllMembers().then((loaded) => current && setMembers(loaded));
    return () => {
      current = false;
    };
  }, [attempt]);

  const open = (member: CourtMember | null) => setPanel({ member, key: (panel?.key ?? 0) + 1 });

  function done(message: string, edit: (members: CourtMember[]) => CourtMember[]) {
    setMembers((now) => now && edit(now));
    setPanel(null);
    say(message);
  }

  function say(message: string, bad = false) {
    notices.current += 1;
    setNotice({ id: notices.current, message, bad });
  }

  /** Asks whether the bookings this customer already has get the price of the membership as it is now. */
  async function askPrices(name: string, numbers: (string | undefined)[]) {
    const phones = [...new Set(numbers.filter((number) => number !== undefined))];
    const outcome = await memberPrices(phones);
    if (outcome.status === "done" && outcome.value.bookings > 0) setOld({ name, phones, ...outcome.value });
  }

  async function changePrices({ phones }: OldPrices) {
    setOld(null);
    const outcome = await memberPrices(phones, true);
    if (outcome.status === "done") say(t.pricesChanged);
    else say(messages.management.actionFailed, true);
  }

  const list = members ? shownOf(members, { shown, text, today, language }) : [];
  const count = (which: Shown) =>
    members ? shownOf(members, { shown: which, text: "", today, language }).length : 0;

  return (
    <>
      <Page title={t.title}>
        <p className={styles.lead}>{t.lead}</p>
        {members === null ? (
          <div role="alert" className={styles.failed}>
            <p>{t.loadFailed}</p>
            <Button
              onClick={() => {
                setMembers(undefined);
                setAttempt(attempt + 1);
              }}
            >
              {messages.management.tryAgain}
            </Button>
          </div>
        ) : (
          <>
            <div className={styles.bar}>
              <Button
                variant="primary"
                size="large"
                icon="plus"
                aria-haspopup="dialog"
                onClick={() => open(null)}
              >
                {t.add}
              </Button>
              {members && members.length > 0 && (
                <>
                  <ChoiceRow
                    label={messages.management.view}
                    hideLabel
                    options={[
                      { value: "all", label: format(t.all, { n: count("all") }) },
                      { value: "ending", label: format(t.ending, { n: count("ending") }) },
                      { value: "ended", label: format(t.ended, { n: count("ended") }) },
                    ]}
                    value={shown}
                    onChange={setShown}
                  />
                  <div className={styles.search}>
                    <TextField
                      type="search"
                      label={t.search}
                      value={text}
                      maxLength={60}
                      autoComplete="off"
                      onChange={(event) => setText(event.target.value)}
                    />
                  </div>
                </>
              )}
            </div>
            {members && list.length === 0 && (
              <p role="status" className={styles.none}>
                {members.length === 0 ? t.nobody : t.noneFound}
              </p>
            )}
            <ul className={styles.list} aria-busy={members === undefined || undefined}>
              {list.map((member) => (
                <li key={member.id}>
                  <button type="button" aria-haspopup="dialog" onClick={() => open(member)}>
                    <b>{member.name}</b>
                    <span>{phoneText(member.phone)}</span>
                    <span>
                      {dayText(member.firstDay, language)} - {dayText(member.lastDay, language)}
                    </span>
                    <Standing member={member} today={today} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
      </Page>
      {panel && (
        <MemberPanel
          key={panel.key}
          member={panel.member}
          today={today}
          onClose={() => setPanel(null)}
          onNewer={setMembers}
          onSaved={(saved) => {
            const before = members?.find(({ id }) => id === saved.id);
            done(
              members?.some(({ id }) => id === saved.id) ? messages.management.changesSaved : t.added,
              (now) => [...now.filter(({ id }) => id !== saved.id), saved],
            );
            void askPrices(saved.name, [saved.phone, before?.phone]);
          }}
          onDeleted={() => {
            done(t.deleted, (now) => now.filter(({ id }) => id !== panel.member?.id));
            if (panel.member) void askPrices(panel.member.name, [panel.member.phone]);
          }}
        />
      )}
      <ConfirmDialog
        open={old !== null}
        title={t.oldPricesTitle}
        body={
          old
            ? format(
                plural(
                  old.bookings,
                  { one: t.oldPricesOne, other: t.oldPricesOther, many: t.oldPricesMany },
                  language,
                ),
                {
                  name: old.name,
                  now: format(messages.management.lei, { n: old.nowRon }),
                  then: format(messages.management.lei, { n: old.newRon }),
                },
              )
            : ""
        }
        cancelLabel={t.keepPrices}
        confirmLabel={t.changePrices}
        onCancel={() => setOld(null)}
        onConfirm={() => old && void changePrices(old)}
      />
    </>
  );
}

function Standing({ member, today }: { member: CourtMember; today: string }) {
  const t = useMessages().members;
  const language = useLanguage();
  const standing = standingOf(member, today);
  const left = daysBetween(today, member.lastDay);
  const words = {
    active: t.isActive,
    ended: t.isEnded,
    coming: t.isComing,
    ending:
      left === 0
        ? t.endsToday
        : plural(left, { one: t.endsOne, other: t.endsOther, many: t.endsMany }, language),
  };
  return (
    <span className={styles.standing} data-standing={standing}>
      {words[standing]}
    </span>
  );
}
