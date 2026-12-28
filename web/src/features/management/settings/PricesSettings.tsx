"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
  type SyntheticEvent,
} from "react";

import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { bucharestToday } from "@/lib/dates";

import {
  closing,
  Button,
  ChoiceRow,
  IconButton,
  ListField,
  Notice,
  TextField,
  type NoticeContent,
} from "../ui";
import { useChangeVenue, useVenue } from "../venue-context";
import { moved } from "./courts";
import { choicesFor, endsAfter, openHours, weekdayName } from "./hours";
import { MoveButtons } from "./MoveButtons";
import {
  daysText,
  draftOfPrice,
  extraOf,
  MOST,
  newDraft,
  ruleOf,
  season,
  WEEK,
  type Extra,
  type Field,
  type Price,
  type PriceDraft,
  type Prices,
} from "./prices";
import { loadVenue } from "../venue";
import { savePrices } from "./save";
import styles from "./settings.module.css";

type Kind = "prices" | "extras";
/** `index` is null for a new one. `id` is another for each form that opens, and stays when its row moves. */
type Editing = { kind: Kind; index: number | null; id: number };

/** What an hour costs by hour, day and season, and what is added, such as floodlights (COURTAL-335). */
export function PricesSettings() {
  const messages = useMessages();
  const t = messages.venueSettings;
  const venue = useVenue();
  const change = useChangeVenue();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const notices = useRef(0);
  const forms = useRef(0);
  const page = useRef<HTMLDivElement>(null);
  const form = useRef<FormHandle>(null);
  const { prices } = venue;

  function say(message: string, undo?: NoticeContent["undo"]) {
    notices.current += 1;
    setNotice({ id: notices.current, message, undo });
  }

  /** What was saved, or null when it was not, and then why shows. */
  async function save(next: Prices): Promise<Prices | null> {
    if (busy) return null;
    setBusy(true);
    setProblem("");
    const outcome = await savePrices(next);
    const newer = outcome.status === "changed" ? await loadVenue() : null;
    setBusy(false);
    if (newer?.status === "ready") {
      showNewer(newer.venue.prices);
      return null;
    }
    if (outcome.status !== "done") {
      setProblem(messages.management.actionFailed);
      return null;
    }
    change((now) => ({ ...now, prices: outcome.value }));
    return outcome.value;
  }

  /** A colleague changed the prices meanwhile (COURTAL-357). What is typed stays open, on its row or as a new one. */
  function showNewer(newer: Prices) {
    if (editing && editing.index !== null) {
      const row = JSON.stringify(prices[editing.kind][editing.index]);
      const index = newer[editing.kind].findIndex((rule) => JSON.stringify(rule) === row);
      setEditing({ ...editing, index: index < 0 ? null : index });
    }
    change((now) => ({ ...now, prices: newer }));
    setProblem(editing ? `${t.pricesChanged} ${t.saveAgain}` : t.pricesChanged);
  }

  /** The keyboard goes back to the row's pen, or to the button that adds one. */
  function close(focus: string) {
    setProblem("");
    setEditing(null);
    requestAnimationFrame(() => page.current?.querySelector<HTMLElement>(focus)?.focus());
  }

  /** Saves what is open first, so nothing that was typed is lost. */
  async function edit(next: Omit<Editing, "id">) {
    // A new one goes on top, so the rows under it move down.
    const adding = editing && editing.index === null && editing.kind === next.kind;
    if (form.current && !(await form.current.save())) return;
    setProblem("");
    forms.current += 1;
    const index = adding && next.index !== null ? next.index + 1 : next.index;
    setEditing({ ...next, index, id: forms.current });
  }

  const listOf = (kind: Kind): (Price | Extra)[] => prices[kind];
  const withList = (kind: Kind, list: (Price | Extra)[]): Prices =>
    kind === "prices"
      ? { ...prices, prices: list as Price[] }
      : { ...prices, extras: list.map((rule) => extraOf(rule as Price)) };

  async function saveRule(kind: Kind, index: number | null, rule: Price) {
    const list = listOf(kind);
    const next = index === null ? [rule, ...list] : list.map((one, i) => (i === index ? rule : one));
    const done = await save(withList(kind, next));
    if (done) say(messages.management.changesSaved);
    return done !== null;
  }

  async function remove(kind: Kind, index: number) {
    const before = prices;
    const list = listOf(kind).filter((_, i) => i !== index);
    const after = await save(withList(kind, list));
    if (!after) return;
    close(`[data-add="${kind}"]`);
    say(kind === "prices" ? t.priceRemoved : t.extraRemoved, {
      label: t.undo,
      onUndo: () => void save({ ...before, version: after.version }),
    });
  }

  const section = (kind: Kind) => {
    const list = listOf(kind);
    const open = editing?.kind === kind ? editing : null;
    const rows = [...(open?.index === null ? [null] : []), ...list.keys()];
    const editor = (index: number | null) => (
      <PriceForm
        ref={form}
        kind={kind}
        initial={index === null ? newDraft(openHours(venue.openingHours.days)) : draftOfPrice(list[index])}
        busy={busy}
        problem={problem}
        position={index === null ? undefined : { first: index === 0, last: index === list.length - 1 }}
        onMove={async (by) => {
          if (open && (await save(withList(kind, moved(list, index!, by)))))
            setEditing({ ...open, index: index! + by });
        }}
        onSave={(rule) => saveRule(kind, index, rule)}
        onClose={() =>
          close(index === null ? `[data-add="${kind}"]` : `[data-price="${kind} ${index}"] button`)
        }
        onSaved={() => close(`[data-price="${kind} ${index ?? 0}"] button`)}
        onRemove={index === null ? undefined : () => void remove(kind, index)}
      />
    );
    return (
      <>
        {(list.length > 0 || open) && (
          <ul className={styles.list}>
            {rows.map((index) =>
              open && open.index === index ? (
                // The same form after its row moves, so what was typed in it stays.
                <li key={`form ${open.id}`}>{editor(index)}</li>
              ) : (
                <PriceRow
                  key={index}
                  kind={kind}
                  index={index!}
                  rule={list[index!]}
                  onEdit={() => void edit({ kind, index })}
                />
              ),
            )}
          </ul>
        )}
        {list.length > 1 && <p className={styles.quiet}>{t.firstCounts}</p>}
        {!(open && open.index === null) && list.length < MOST && (
          <Button
            data-add={kind}
            variant={kind === "prices" ? "primary" : "plain"}
            icon="plus"
            className={styles.addPrice}
            onClick={() => void edit({ kind, index: null })}
          >
            {kind === "prices" ? t.addPrice : t.addExtra}
          </Button>
        )}
      </>
    );
  };

  return (
    <div ref={page} className={styles.prices}>
      <p className={styles.quiet}>{t.pricesText}</p>
      {section("prices")}
      <section className={styles.part2}>
        <h2>{t.extras}</h2>
        <p className={styles.quiet}>{t.extrasText}</p>
        {section("extras")}
      </section>
      <p role="alert" className={styles.problem}>
        {editing ? "" : problem}
      </p>
      <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
    </div>
  );
}

function PriceRow({
  kind,
  index,
  rule,
  onEdit,
}: {
  kind: Kind;
  index: number;
  rule: Price | Extra;
  onEdit: () => void;
}) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const language = useLanguage();
  const venue = useVenue();
  const when = season(rule, language);
  const member = "memberPerHourRon" in rule ? rule.memberPerHourRon : null;
  const names = venue.courts.filter(({ id }) => rule.courtIds.includes(id)).map(({ name }) => name);
  // The extras are under a heading of their own.
  const Heading = kind === "prices" ? "h2" : "h3";
  const amount = format(messages.management.lei, { n: rule.perHourRon });
  const hours = `${rule.fromTime}-${rule.toTime}`;
  const days = daysText(rule.weekdays, t.allDays, language);
  return (
    <li data-price={`${kind} ${index}`} className={styles.price}>
      <div>
        <Heading>
          {kind === "extras" && "+"}
          {amount} {t.perHour}
        </Heading>
        {member !== null && (
          <span>{format(t.withMembership, { price: format(messages.management.lei, { n: member }) })}</span>
        )}
      </div>
      <div>
        {days}, {hours}
        <span>{when ? format(t.seasons[when.kind], when) : t.allYear}</span>
      </div>
      <div>
        {rule.courtIds.length === 0 ? t.allCourts : names.join(", ") || t.noCourtLeft}
        {rule.lastDay && rule.lastDay < bucharestToday() && <b>{t.ended}</b>}
      </div>
      <IconButton
        icon="pen"
        label={format(kind === "prices" ? t.editPrice : t.editExtra, {
          price: `${amount}, ${days}, ${hours}`,
        })}
        onClick={onEdit}
      />
    </li>
  );
}

/** Saves what was typed. False when it could not be, and the form says why. */
type FormHandle = { save: () => Promise<boolean> };

/** A price or an extra while it is changed. Enter saves and Escape leaves it as it was. */
function PriceForm({
  ref,
  kind,
  initial,
  busy,
  problem,
  position,
  onMove,
  onSave,
  onSaved,
  onClose,
  onRemove,
}: {
  ref?: Ref<FormHandle>;
  kind: Kind;
  initial: PriceDraft;
  busy: boolean;
  problem: string;
  position?: { first: boolean; last: boolean };
  onMove: (by: -1 | 1) => Promise<void>;
  onSave: (rule: Price) => Promise<boolean>;
  onSaved: () => void;
  onClose: () => void;
  onRemove?: () => void;
}) {
  const messages = useMessages();
  const t = messages.venueSettings;
  const language = useLanguage();
  const venue = useVenue();
  const [draft, setDraft] = useState(initial);
  const [some, setSome] = useState(initial.courtIds.length > 0);
  const [wrong, setWrong] = useState<Field[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const set = (next: Partial<PriceDraft>) => setDraft((now) => ({ ...now, ...next }));

  const focus = (name: string) =>
    form.current
      ?.querySelector<HTMLInputElement>(`[data-field="${name}"], [data-field="${name}"] input`)
      ?.focus();
  useEffect(() => {
    form.current?.querySelector<HTMLInputElement>('[data-field="price"]')?.focus();
  }, []);

  async function save(): Promise<boolean> {
    if (position && JSON.stringify(draft) === JSON.stringify(initial)) return true;
    const rule = ruleOf(draft, some);
    if ("wrong" in rule) {
      setWrong(rule.wrong);
      focus(rule.wrong[0]);
      return false;
    }
    setWrong([]);
    return onSave(rule);
  }
  useImperativeHandle(ref, () => ({ save }));

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (await save()) onSaved();
  }

  const hours = { opensAt: draft.fromTime, closesAt: draft.toTime };
  const { opens, closes } = choicesFor([hours], 0);
  const hoursId = useId();
  const badHours = !endsAfter(hours) && { "aria-invalid": true, "aria-describedby": hoursId };
  const options = (times: string[]) => times.map((time) => ({ value: time, label: time }));
  const toggle = <T,>(list: readonly T[], one: T) =>
    list.includes(one) ? list.filter((other) => other !== one) : [...list, one];

  return (
    <form
      ref={form}
      className={styles.form}
      noValidate
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) onClose();
      }}
    >
      <div className={styles.fields}>
        <TextField
          data-field="price"
          label={kind === "prices" ? t.price : t.extraPrice}
          value={draft.price}
          inputMode="numeric"
          autoComplete="off"
          error={wrong.includes("price") ? t.priceMissing : undefined}
          onChange={(event) => set({ price: event.target.value })}
        />
        {kind === "prices" && (
          <TextField
            data-field="member"
            label={t.memberPrice}
            placeholder={t.samePrice}
            value={draft.member}
            inputMode="numeric"
            autoComplete="off"
            error={wrong.includes("member") ? t.priceMissing : undefined}
            onChange={(event) => set({ member: event.target.value })}
          />
        )}
        <ListField
          label={t.fromHour}
          options={options(opens)}
          value={draft.fromTime}
          {...badHours}
          onChange={(event) => set({ fromTime: event.target.value })}
        />
        <ListField
          data-field="hours"
          label={t.toHour}
          options={options(closes)}
          value={draft.toTime}
          {...badHours}
          onChange={(event) => set({ toTime: event.target.value })}
        />
        <TextField
          type="date"
          label={t.firstDay}
          value={draft.firstDay}
          onChange={(event) => set({ firstDay: event.target.value })}
        />
        <TextField
          data-field="season"
          type="date"
          label={t.lastDay}
          value={draft.lastDay}
          min={draft.firstDay || undefined}
          error={wrong.includes("season") ? t.seasonWrong : undefined}
          onChange={(event) => set({ lastDay: event.target.value })}
        />
      </div>
      <p id={hoursId} role="alert" className={styles.problem}>
        {badHours ? t.priceHoursWrong : ""}
      </p>
      <p className={styles.quiet}>{t.seasonText}</p>
      <fieldset data-field="days" className={styles.lengths}>
        <legend>{t.whichDays}</legend>
        {WEEK.map((day) => (
          <label key={day} className={styles.tick}>
            <input
              type="checkbox"
              data-small-target-ok // The whole label is 44 px.
              checked={draft.weekdays.includes(day)}
              onChange={() => set({ weekdays: toggle(draft.weekdays, day) })}
            />
            {weekdayName(day, language)}
          </label>
        ))}
      </fieldset>
      <p role="alert" className={styles.problem}>
        {wrong.includes("days") ? t.daysMissing : ""}
      </p>
      {venue.courts.length > 1 && (
        <div className={styles.which}>
          <ChoiceRow
            label={t.whichCourts}
            options={[
              { value: "all", label: t.allCourts },
              { value: "some", label: t.someCourts },
            ]}
            value={some ? "some" : "all"}
            onChange={(next) => setSome(next === "some")}
          />
        </div>
      )}
      {some && (
        <fieldset data-field="courts" className={styles.lengths}>
          <legend className={styles.hiddenLegend}>{t.whichCourts}</legend>
          {venue.courts.map(({ id, name }) => (
            <label key={id} className={styles.tick}>
              <input
                type="checkbox"
                data-small-target-ok // The whole label is 44 px.
                checked={draft.courtIds.includes(id)}
                onChange={() => set({ courtIds: toggle(draft.courtIds, id) })}
              />
              {name}
            </label>
          ))}
        </fieldset>
      )}
      <p role="alert" className={styles.problem}>
        {wrong.includes("courts") ? t.courtsMissing : ""}
      </p>
      <p role="alert" className={styles.problem}>
        {problem}
      </p>
      <div className={styles.actions}>
        <Button type="submit" variant="primary" icon="check" aria-busy={busy || undefined}>
          {t.done}
        </Button>
        <Button onClick={onClose}>{t.cancel}</Button>
        {position && !(position.first && position.last) && (
          <MoveButtons
            up={t.higher}
            down={t.lower}
            first={position.first}
            last={position.last}
            onMove={onMove}
          />
        )}
        {onRemove && (
          <Button variant="danger" className={styles.remove} onClick={onRemove}>
            {kind === "prices" ? t.removePrice : t.removeExtra}
          </Button>
        )}
      </div>
    </form>
  );
}
