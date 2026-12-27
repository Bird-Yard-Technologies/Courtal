"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { showToast } from "@/components/chrome";
import { Button, Chip, TextInput } from "@/components/controls";
import { closeSheet, replaceSheet, Sheet, useSheetParam } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { fieldErrors } from "@/lib/form-steps";
import { useMe } from "@/lib/me";
import type { OrganiseReference } from "@/lib/reference";
import { CityPicker } from "@/features/organise/OrganiseSheet";

import { groupsChanged, MAX_GROUP_NAME, useMyGroups, type Group, type GroupMember } from "./groups-api";
import { settingsToSave, subgroupsToSave, timesInOrder, type SignUpSettings, type Subgroup } from "./sign-up";
import { SignUpSettingsEditor } from "./SignUpSettingsEditor";
import { GROUP_FORM_SHEET, GROUP_SHEET } from "./GroupSheet";
import styles from "./groups.module.css";

type Form = {
  key: string;
  name: string;
  sportId: string;
  cityId: string;
  /** Editing only: the sign-up settings (COURTAL-161). */
  signUp?: SignUpSettings;
};

/**
 * New group and Edit group (COURTAL-159, F1): name, sport (your sports first) and city, in a sheet like
 * Organise. A new group opens its sheet once it is made. The sport cannot change once there are games, so
 * editing leaves it out (the API refuses it). The sign-up settings are COURTAL-161.
 */
export function GroupFormSheet({ reference }: { reference: OrganiseReference }) {
  const messages = useMessages();
  const t = messages.groups;
  const id = useId();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  // "new", or the id of the group to edit.
  const { param, open } = useSheetParam(GROUP_FORM_SHEET);
  const editing = !!param && param !== "new";

  const [group, setGroup] = useState<{ id: string; group: Group | null }>();
  // Editing: the members, for the subgroups, and who is in which (changed here until saved).
  const [members, setMembers] = useState<{ id: string; members: GroupMember[] }>();
  const [subgroups, setSubgroups] = useState<{ id: string; map: Record<string, Subgroup | null> }>();
  const myGroups = useMyGroups(open && editing);
  const [form, setForm] = useState<Form>();
  const [missing, setMissing] = useState(false);
  /** The API refused the name: it has a phone number, an email address or a link. */
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);

  // The group to edit, each time the form opens for it.
  useEffect(() => {
    if (!open || !editing || !param) return;
    let current = true;
    browserApi()
      .GET("/api/v1/groups/{groupId}", { params: { path: { groupId: param } } })
      .then(({ data }) => current && setGroup({ id: param, group: data ?? null }))
      .catch(() => current && setGroup({ id: param, group: null }));
    browserApi()
      .GET("/api/v1/groups/{groupId}/members", { params: { path: { groupId: param } } })
      .then(({ data }) => {
        if (!current || !data) return;
        setMembers({ id: param, members: data.members });
        setSubgroups({
          id: param,
          map: Object.fromEntries(data.members.map((m) => [m.memberId, m.subgroup])),
        });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [open, editing, param]);

  const mine = me?.sports.map((s) => s.sportId) ?? [];
  const sports = [...reference.sports].sort(
    (a, b) => Number(!mine.includes(a.id)) - Number(!mine.includes(b.id)),
  );
  const start: Form | undefined = !param
    ? undefined
    : editing
      ? group?.id === param && group.group
        ? {
            key: param,
            name: group.group.name,
            sportId: group.group.sportId,
            cityId: group.group.cityId,
            signUp: group.group.signUp,
          }
        : undefined
      : {
          key: param,
          name: "",
          sportId: me?.mainSport && me.mainSport !== "all" ? me.mainSport : (sports[0]?.id ?? "football"),
          cityId: me?.cityId ?? "cluj",
        };
  const shown = form && form.key === param ? form : start;
  const subgroupMap = subgroups && subgroups.id === param ? subgroups.map : undefined;
  const memberList = members && members.id === param ? members.members : [];
  const otherGroups = (myGroups ?? []).filter(
    (g) => g.myRole === "organiser" && g.id !== param && g.sportId === shown?.sportId,
  );

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!shown || busy) return;
    const name = shown.name.trim();
    if (!name) {
      setMissing(true);
      document.getElementById(`${id}-name`)?.focus();
      return;
    }
    if (shown.signUp && !timesInOrder(shown.signUp)) return;
    setBusy(true);
    try {
      const api = browserApi();
      const headers = await csrfHeaders(api);
      const { data, error } = editing
        ? await api.PATCH("/api/v1/groups/{groupId}", {
            params: { path: { groupId: param! } },
            body: {
              name,
              cityId: shown.cityId,
              ...(shown.signUp ? { signUp: settingsToSave(shown.signUp) } : {}),
            },
            headers,
          })
        : await api.POST("/api/v1/groups", {
            body: { name, sportId: shown.sportId, cityId: shown.cityId },
            headers,
          });
      // Who is in which subgroup goes after the settings, which say how many there are.
      if (data && editing && shown.signUp?.rule === "rotation" && subgroupMap) {
        const { response } = await api.PUT("/api/v1/groups/{groupId}/subgroups", {
          params: { path: { groupId: param! } },
          body: { members: subgroupsToSave(subgroupMap, shown.signUp.subgroupCount ?? 2) },
          headers,
        });
        if (!response.ok) showToast(t.subgroupsFailed);
      }
      if (data) {
        groupsChanged();
        setForm(undefined);
        showToast(editing ? t.saved : t.created);
        if (editing) closeSheet();
        else replaceSheet(`${GROUP_SHEET}:${data.id}`);
      } else if (fieldErrors(error, (field) => (field === "name" ? "name" : null)).name) {
        setRefused(true);
        document.getElementById(`${id}-name`)?.focus();
      } else {
        showToast(t.saveFailed);
      }
    } catch {
      showToast(t.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      name={GROUP_FORM_SHEET}
      title={editing ? t.titleEdit : t.titleNew}
      closeLabel={messages.sheet.close}
      height={90}
      footer={
        shown ? (
          <Button type="submit" form={`${id}-form`} fullWidth disabled={busy} aria-busy={busy || undefined}>
            {editing ? t.save : t.create}
          </Button>
        ) : undefined
      }
    >
      {open && shown ? (
        <form id={`${id}-form`} className={styles.form} onSubmit={save} noValidate>
          <TextInput
            id={`${id}-name`}
            label={t.name}
            maxLength={MAX_GROUP_NAME}
            autoComplete="off"
            enterKeyHint="done"
            value={shown.name}
            aria-invalid={missing || refused || undefined}
            aria-describedby={missing || refused ? `${id}-missing` : undefined}
            onChange={(event) => {
              setForm({ ...shown, name: event.target.value });
              setMissing(false);
              setRefused(false);
            }}
          />
          {missing || refused ? (
            <p id={`${id}-missing`} role="alert" className={styles.error}>
              {missing ? t.nameMissing : t.nameContact}
            </p>
          ) : null}

          {editing ? null : (
            <div role="group" aria-labelledby={`${id}-sport`}>
              <h3 id={`${id}-sport`} className={styles.label}>
                {t.sport}
              </h3>
              <div className={styles.chips}>
                {sports.map((sport) => (
                  <Chip
                    key={sport.id}
                    pressed={sport.id === shown.sportId}
                    onClick={() => setForm({ ...shown, sportId: sport.id })}
                  >
                    {sport.label}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          <h3 id={`${id}-where`} className={styles.label}>
            {t.where}
          </h3>
          <CityPicker
            labelledBy={`${id}-where`}
            cities={reference.cities}
            cityId={shown.cityId}
            sub={
              shown.cityId === (me?.cityId ?? "cluj")
                ? messages.organise.nearYou
                : messages.organise.otherCity
            }
            onPick={(cityId) => setForm({ ...shown, cityId })}
          />

          {shown.signUp ? (
            <SignUpSettingsEditor
              value={shown.signUp}
              onChange={(signUp) => setForm({ ...shown, signUp })}
              members={memberList}
              subgroups={subgroupMap ?? {}}
              onSubgroup={(memberId, subgroup) =>
                setSubgroups({ id: param!, map: { ...(subgroupMap ?? {}), [memberId]: subgroup } })
              }
              otherGroups={otherGroups}
            />
          ) : null}
        </form>
      ) : null}
    </Sheet>
  );
}
