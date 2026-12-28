"use client";

import { useRef, useState, type SyntheticEvent } from "react";

import { ConfirmDialog } from "@/components/chrome/ConfirmDialog";
import { plural } from "@/features/games/card";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";

import { phoneNumber, phoneText, type CourtMember } from "../calendar/day";
import { merged } from "../merge";
import { Button, SidePanel, TextField } from "../ui";
import { dayText, lastDayOf, monthsFor, standingOf, type MemberInput } from "./members";
import styles from "./members.module.css";
import { deleteMember, loadAllMembers, saveMember } from "./save";

/** Usual lengths, in months. Any other last day can be chosen. */
const MONTHS = [1, 3, 6, 12];

const inputOf = ({ name, phone, firstDay, lastDay, version }: CourtMember): MemberInput => ({
  name,
  phone: phoneText(phone),
  firstDay,
  lastDay,
  version,
});

type Errors = { name?: string; phone?: string; dates?: string; all?: string };

/** Adding a member, or changing one: other dates renew the membership or end it early. */
export function MemberPanel({
  member: opened,
  today,
  onClose,
  onNewer,
  onSaved,
  onDeleted,
}: {
  /** Null for a new one. */
  member: CourtMember | null;
  today: string;
  onClose: () => void;
  /** All the members, read again because a colleague changed this one meanwhile. */
  onNewer: (members: CourtMember[]) => void;
  onSaved: (member: CourtMember) => void;
  onDeleted: () => void;
}) {
  const messages = useMessages();
  const m = messages.management;
  const t = messages.members;
  const language = useLanguage();
  /** As it was last read. Null for a new one, and for one a colleague deleted meanwhile. */
  const [member, setMember] = useState(opened);
  const [initial, setInitial] = useState<MemberInput>(() =>
    member ? inputOf(member) : { name: "", phone: "", firstDay: today, lastDay: lastDayOf(today, 1) },
  );
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<"delete" | "leave" | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const unsaved = JSON.stringify(draft) !== JSON.stringify(initial);
  const set = (next: Partial<MemberInput>) => {
    setDraft((now) => ({ ...now, ...next }));
    setErrors({});
  };
  const runs = member && ["active", "ending"].includes(standingOf(member, today));
  const canEnd = runs && member.lastDay > today;

  function wrong(next: Errors, field: string) {
    setErrors(next);
    form.current?.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus();
  }

  async function save(body: MemberInput) {
    if (busy) return;
    if (!body.name.trim()) return wrong({ name: t.nameMissing }, "name");
    // A member is known by the number, so it is needed here.
    if (!phoneNumber(body.phone)) {
      return wrong({ phone: body.phone.trim() ? m.phoneInvalid : t.phoneMissing }, "phone");
    }
    if (!body.firstDay || !body.lastDay)
      return wrong({ dates: t.datesMissing }, body.firstDay ? "lastDay" : "firstDay");
    if (body.lastDay < body.firstDay) return wrong({ dates: t.datesWrong }, "lastDay");
    setBusy(true);
    setErrors({});
    const outcome = await saveMember(member?.id ?? null, { ...body, name: body.name.trim() });
    const newer = member && outcome.status === "changed" ? await loadAllMembers() : null;
    setBusy(false);
    if (newer) {
      // What was typed stays, on the member as it is now (COURTAL-376).
      const now = newer.find(({ id }) => id === member?.id) ?? null;
      onNewer(newer);
      setMember(now);
      if (now) {
        setInitial(inputOf(now));
        setDraft(merged(initial, body, inputOf(now)));
      }
      return setErrors({ all: now ? m.savedMeanwhile : t.deletedMeanwhile });
    }
    if (outcome.status === "done") return onSaved(outcome.value);
    if (outcome.status === "already") return wrong({ phone: t.already }, "phone");
    if (outcome.status === "invalid" && outcome.fields.includes("phone")) {
      return wrong({ phone: m.phoneInvalid }, "phone");
    }
    setErrors({ all: m.actionFailed });
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    void save(draft);
  }

  const footer = (
    <>
      <p role="alert" className={styles.problem}>
        {errors.all}
      </p>
      <Button
        variant="primary"
        size="large"
        fullWidth
        aria-busy={busy || undefined}
        onClick={() => void save(draft)}
      >
        {m.save}
      </Button>
      {member && (
        <div className={styles.pair}>
          {canEnd && <Button onClick={() => void save({ ...initial, lastDay: today })}>{t.endToday}</Button>}
          <Button variant="danger" onClick={() => setAsking("delete")}>
            {t.delete}
          </Button>
        </div>
      )}
    </>
  );

  return (
    <SidePanel
      title={member ? t.change : t.addTitle}
      unsaved={unsaved}
      footer={footer}
      onClose={() => (unsaved ? setAsking("leave") : onClose())}
    >
      <ConfirmDialog
        open={asking === "leave"}
        title={m.discardTitle}
        body={m.discardBody}
        cancelLabel={m.keepEditing}
        confirmLabel={m.discard}
        onCancel={() => setAsking(null)}
        onConfirm={onClose}
      />
      {member && (
        <ConfirmDialog
          open={asking === "delete"}
          title={format(t.deleteTitle, { name: member.name })}
          body={t.deleteBody}
          cancelLabel={m.keep}
          confirmLabel={t.delete}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            setAsking(null);
            void (async () => {
              setBusy(true);
              const outcome = await deleteMember(member.id);
              setBusy(false);
              if (outcome.status === "done" || outcome.status === "changed") onDeleted();
              else setErrors({ all: m.actionFailed });
            })();
          }}
        />
      )}
      <form ref={form} noValidate className={styles.form} onSubmit={submit}>
        <TextField
          name="name"
          label={m.name}
          value={draft.name}
          maxLength={60}
          autoComplete="off"
          autoFocus={!member}
          error={errors.name}
          onChange={(event) => set({ name: event.target.value })}
        />
        <TextField
          name="phone"
          type="tel"
          label={m.phone}
          value={draft.phone}
          maxLength={24}
          autoComplete="off"
          error={errors.phone}
          onChange={(event) => set({ phone: event.target.value })}
        />
        <TextField
          name="firstDay"
          type="date"
          label={t.firstDay}
          value={draft.firstDay}
          onChange={(event) => set({ firstDay: event.target.value })}
        />
        <TextField
          name="lastDay"
          type="date"
          label={t.lastDay}
          value={draft.lastDay}
          min={draft.firstDay}
          error={errors.dates}
          onChange={(event) => set({ lastDay: event.target.value })}
        />
        <div role="group" aria-label={t.length} className={styles.pair}>
          {MONTHS.map((months) => {
            const days = draft.firstDay ? monthsFor(member, draft.firstDay, months, today) : null;
            return (
              <Button
                key={months}
                aria-pressed={days?.firstDay === draft.firstDay && days.lastDay === draft.lastDay}
                disabled={!days}
                onClick={() => days && set(days)}
              >
                {plural(months, { one: t.monthOne, other: t.monthOther, many: t.monthMany }, language)}
              </Button>
            );
          })}
        </div>
        {runs && draft.firstDay === member.firstDay && (
          <p className={styles.hint}>{format(t.monthsAfter, { day: dayText(member.lastDay, language) })}</p>
        )}
        {/* Enter saves from any field. */}
        <button type="submit" hidden />
      </form>
    </SidePanel>
  );
}
