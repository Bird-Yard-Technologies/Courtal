"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { showToast } from "@/components/chrome";
import { Button, Chip, TextInput } from "@/components/controls";
import { closeSheet, replaceSheet, Sheet, useSheetParam } from "@/components/sheet";
import { useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import { useMe } from "@/lib/me";
import type { OrganiseReference } from "@/lib/reference";
import { CityPicker } from "@/features/organise/OrganiseSheet";

import { groupsChanged, MAX_GROUP_NAME, type Group } from "./groups-api";
import { GROUP_FORM_SHEET, GROUP_SHEET } from "./GroupSheet";
import styles from "./groups.module.css";

type Form = { key: string; name: string; sportId: string; cityId: string };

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
  const [form, setForm] = useState<Form>();
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  // The group to edit, each time the form opens for it.
  useEffect(() => {
    if (!open || !editing || !param) return;
    let current = true;
    browserApi()
      .GET("/api/v1/groups/{groupId}", { params: { path: { groupId: param } } })
      .then(({ data }) => current && setGroup({ id: param, group: data ?? null }))
      .catch(() => current && setGroup({ id: param, group: null }));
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
        ? { key: param, name: group.group.name, sportId: group.group.sportId, cityId: group.group.cityId }
        : undefined
      : {
          key: param,
          name: "",
          sportId: me?.mainSport && me.mainSport !== "all" ? me.mainSport : (sports[0]?.id ?? "football"),
          cityId: me?.cityId ?? "cluj",
        };
  const shown = form && form.key === param ? form : start;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!shown || busy) return;
    const name = shown.name.trim();
    if (!name) {
      setMissing(true);
      document.getElementById(`${id}-name`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const api = browserApi();
      const headers = await csrfHeaders(api);
      const { data } = editing
        ? await api.PATCH("/api/v1/groups/{groupId}", {
            params: { path: { groupId: param! } },
            body: { name, cityId: shown.cityId },
            headers,
          })
        : await api.POST("/api/v1/groups", {
            body: { name, sportId: shown.sportId, cityId: shown.cityId },
            headers,
          });
      if (data) {
        groupsChanged();
        setForm(undefined);
        showToast(editing ? t.saved : t.created);
        if (editing) closeSheet();
        else replaceSheet(`${GROUP_SHEET}:${data.id}`);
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
            aria-invalid={missing || undefined}
            aria-describedby={missing ? `${id}-missing` : undefined}
            onChange={(event) => {
              setForm({ ...shown, name: event.target.value });
              setMissing(false);
            }}
          />
          {missing ? (
            <p id={`${id}-missing`} className={styles.error}>
              {t.nameMissing}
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
        </form>
      ) : null}
    </Sheet>
  );
}
