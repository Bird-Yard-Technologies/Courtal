"use client";

import { useId } from "react";

import { RadioGroup, SegmentedControl, SwitchRow } from "@/components/controls";
import { format } from "@/i18n";
import { useMessages } from "@/i18n/client";

import type { GroupMember, GroupSummary } from "./groups-api";
import styles from "./groups.module.css";
import {
  CLOCK,
  DAYS_BEFORE,
  LAST_WAVES,
  MIN_PLAYERS,
  withMinPlayers,
  RULES,
  SUBGROUP_COUNTS,
  SUBGROUPS,
  TIMES,
  timesInOrder,
  WAVES,
  type SignUpSettings,
  type Subgroup,
  type TimeKey,
} from "./sign-up";

/**
 * "Sign-up" in the group's Edit sheet (COURTAL-161, F2 to F4): who gets the spots, the subgroups that take
 * turns, last on the list after a late cancellation, the three times, and what happens when nobody takes a
 * free spot. Times out of order say so under them; the form does not save them.
 */
export function SignUpSettingsEditor({
  value,
  onChange,
  members,
  subgroups,
  onSubgroup,
  otherGroups,
}: {
  value: SignUpSettings;
  onChange: (next: SignUpSettings) => void;
  members: GroupMember[];
  subgroups: Record<string, Subgroup | null>;
  onSubgroup: (memberId: string, subgroup: Subgroup | null) => void;
  /** My other groups of the same sport, for the last wave. */
  otherGroups: GroupSummary[];
}) {
  const t = useMessages().groups;
  const id = useId();
  const count = value.subgroupCount ?? 2;
  const ordered = timesInOrder(value);

  function setTime(key: TimeKey, part: "daysBefore" | "time", raw: string) {
    const before = value[key];
    onChange({ ...value, [key]: { ...before, [part]: part === "daysBefore" ? Number(raw) : raw } });
  }

  return (
    <section aria-labelledby={`${id}-title`} className={styles.signUp}>
      <h2 id={`${id}-title`} className={`text-section-title ${styles.signUpTitle}`}>
        {t.signUp}
      </h2>

      <RadioGroup
        legend={t.rule}
        name={`${id}-rule`}
        options={RULES.map((rule) => ({ value: rule, label: t.rules[rule], detail: t.ruleNotes[rule] }))}
        value={value.rule}
        onChange={(rule) =>
          onChange({ ...value, rule, ...(rule === "rotation" ? { subgroupCount: count } : {}) })
        }
      />

      {value.rule === "rotation" ? (
        <div className={styles.subgroups}>
          <h3 id={`${id}-count`} className={styles.label}>
            {t.subgroupCount}
          </h3>
          <SegmentedControl
            labelledBy={`${id}-count`}
            options={SUBGROUP_COUNTS.map((n) => ({ value: String(n), label: String(n) }))}
            value={String(count)}
            onChange={(n) => onChange({ ...value, subgroupCount: Number(n) })}
          />
          <ul className={styles.list} aria-label={t.members}>
            {members.map((member) => {
              const current = subgroups[member.memberId] ?? null;
              const shown = current && SUBGROUPS.indexOf(current) < count ? current : "";
              return (
                <li key={member.memberId} className={styles.row}>
                  <label htmlFor={`${id}-sub-${member.memberId}`} className={styles.subgroupName}>
                    {member.firstName}
                  </label>
                  <select
                    id={`${id}-sub-${member.memberId}`}
                    className={styles.select}
                    aria-label={format(t.subgroupOf, { name: member.firstName })}
                    value={shown}
                    onChange={(event) =>
                      onSubgroup(member.memberId, (event.target.value || null) as Subgroup | null)
                    }
                  >
                    <option value="">{t.noSubgroup}</option>
                    {SUBGROUPS.slice(0, count).map((letter) => (
                      <option key={letter} value={letter}>
                        {format(t.subgroupLetter, { letter: letter.toUpperCase() })}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
          <p className={styles.note}>{t.subgroupNote}</p>
        </div>
      ) : null}

      {value.rule === "organiser_picks" ? null : (
        <SwitchRow
          className={styles.switchRow}
          title={t.lastAfterLate}
          checked={value.lastAfterLateCancel}
          onChange={(on) => onChange({ ...value, lastAfterLateCancel: on })}
        />
      )}

      <h3 className={styles.label}>{t.times}</h3>
      <div className={styles.times} aria-describedby={ordered ? undefined : `${id}-order`}>
        {TIMES.map((key) => (
          <div key={key} className={styles.timeRow} role="group" aria-labelledby={`${id}-${key}`}>
            <span id={`${id}-${key}`} className={styles.timeName}>
              {t.timeNames[key]}
            </span>
            <div className={styles.timeFields}>
              <select
                className={styles.select}
                aria-label={format(t.dayOf, { what: t.timeNames[key] })}
                aria-invalid={!ordered || undefined}
                value={String(value[key].daysBefore)}
                onChange={(event) => setTime(key, "daysBefore", event.target.value)}
              >
                {DAYS_BEFORE.map((days) => (
                  <option key={days} value={days}>
                    {t.daysBefore[String(days) as "0" | "1" | "2"]}
                  </option>
                ))}
              </select>
              <select
                className={styles.select}
                aria-label={format(t.timeOf, { what: t.timeNames[key] })}
                aria-invalid={!ordered || undefined}
                value={value[key].time}
                onChange={(event) => setTime(key, "time", event.target.value)}
              >
                {CLOCK.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>
      {ordered ? null : (
        <p id={`${id}-order`} className={styles.error} role="alert">
          {t.timesOrder}
        </p>
      )}

      <h3 className={styles.label}>{t.minPlayers}</h3>
      <label className={styles.otherGroup}>
        <span className={styles.subLabel}>{t.minPlayersNote}</span>
        <select
          className={styles.select}
          aria-label={t.minPlayers}
          value={value.minPlayers === undefined ? "" : String(value.minPlayers)}
          onChange={(event) =>
            onChange(withMinPlayers(value, event.target.value ? Number(event.target.value) : null))
          }
        >
          <option value="">{t.minNone}</option>
          {MIN_PLAYERS.map((n) => (
            <option key={n} value={n}>
              {format(t.minCount, { n })}
            </option>
          ))}
        </select>
      </label>

      <h3 id={`${id}-waves`} className={styles.label}>
        {t.waves}
      </h3>
      <p id={`${id}-wait`} className={styles.subLabel}>
        {t.waveWait}
      </p>
      <SegmentedControl
        labelledBy={`${id}-wait`}
        options={WAVES.map((minutes) => ({
          value: String(minutes),
          label: t.waveMinutes[String(minutes) as "30" | "60" | "120"],
        }))}
        value={String(value.waveMinutes)}
        onChange={(minutes) =>
          onChange({ ...value, waveMinutes: Number(minutes) as SignUpSettings["waveMinutes"] })
        }
      />
      <RadioGroup
        className={styles.lastWave}
        legend={t.lastWave}
        name={`${id}-last`}
        options={LAST_WAVES.map((wave) => ({
          value: wave,
          label: t.lastWaves[wave],
          detail: wave === "other_group" && otherGroups.length === 0 ? t.noOtherGroup : undefined,
          disabled: wave === "other_group" && otherGroups.length === 0,
        }))}
        value={value.lastWave}
        onChange={(lastWave) =>
          onChange({
            ...value,
            lastWave,
            ...(lastWave === "other_group"
              ? { lastWaveGroupId: value.lastWaveGroupId ?? otherGroups[0]?.id }
              : {}),
          })
        }
      />
      {value.lastWave === "other_group" && otherGroups.length ? (
        <label className={styles.otherGroup}>
          <span className={styles.subLabel}>{t.otherGroup}</span>
          <select
            className={styles.select}
            value={value.lastWaveGroupId ?? otherGroups[0].id}
            onChange={(event) => onChange({ ...value, lastWaveGroupId: event.target.value })}
          >
            {otherGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </section>
  );
}
