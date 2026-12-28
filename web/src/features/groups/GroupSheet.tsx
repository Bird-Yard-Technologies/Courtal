"use client";

import { useCallback, useEffect, useState } from "react";

import { Avatar } from "@/components/cards";
import { ConfirmDialog, showToast } from "@/components/chrome";
import { Button, Chip } from "@/components/controls";
import { closeSheet, openSheet, Sheet, useSheetParam } from "@/components/sheet";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi } from "@/lib/api/browser";
import { bucharestDate, bucharestTime, shortDate } from "@/lib/dates";
import { useMe } from "@/lib/me";
import type { OrganiseReference } from "@/lib/reference";
import { GAME_SHEET } from "@/features/game/GameSheet";
import { PLAYER_SHEET } from "@/features/game/PlayerSheet";
import { levelText } from "@/features/level/level";

import { organiseEntry } from "@/features/organise/preset";
import { answerInvitation } from "@/features/group-invite/group-invite-api";

import { GroupUnpaidList } from "./GroupUnpaid";
import { act, groupsChanged, type Group, type GroupMembers } from "./groups-api";
import styles from "./groups.module.css";

/** The sheet's name in the URL: `?sheet=group:{groupId}`. */
export const GROUP_SHEET = "group";
/** The form's name in the URL: `?sheet=group-form:new` or `?sheet=group-form:{groupId}`. */
export const GROUP_FORM_SHEET = "group-form";

type Teammate = { userId: string; firstName: string };
type Person = { memberId: string; userId: string; firstName: string; initial: string; level: number | null };
type Asking = { kind: "remove"; person: Person } | { kind: "delete" } | { kind: "leave" };

/**
 * The group sheet (COURTAL-159, F1): the group's sport and city and its next game, then its members with
 * their level. Tapping a member opens their profile, as on the game sheet.
 * - The organiser also sees "Want to join" with Accept and Decline, Remove on each member, Share invite
 *   for the group's link, "Add from people you played with", Edit and Delete group.
 * - A member can leave the group.
 * - Someone the organiser invited, who opens it from the `group_invitation` notification, gets Accept and
 *   Decline instead of the members (COURTAL-177).
 * Each change that removes someone asks first.
 */
export function GroupSheet({ reference }: { reference: OrganiseReference }) {
  const messages = useMessages();
  const t = messages.groups;
  const language = useLanguage();
  const meState = useMe();
  const myId = meState.status === "ready" ? meState.me.id : undefined;
  const { param: groupId, open } = useSheetParam(GROUP_SHEET);

  const [loaded, setLoaded] = useState<{ id: string; group: Group | null; members: GroupMembers | null }>();
  const [teammates, setTeammates] = useState<Teammate[]>();
  const [invited, setInvited] = useState<string[]>([]);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((id: string, isCurrent: () => boolean = () => true) => {
    const api = browserApi();
    Promise.all([
      api.GET("/api/v1/groups/{groupId}", { params: { path: { groupId: id } } }),
      api.GET("/api/v1/groups/{groupId}/members", { params: { path: { groupId: id } } }),
    ])
      .then(([group, members]) => {
        if (isCurrent()) setLoaded({ id, group: group.data ?? null, members: members.data ?? null });
      })
      .catch(() => isCurrent() && setLoaded({ id, group: null, members: null }));
  }, []);

  useEffect(() => {
    if (!open || !groupId) return;
    let current = true;
    load(groupId, () => current);
    return () => {
      current = false;
    };
  }, [open, groupId, load]);

  const here = loaded && loaded.id === groupId ? loaded : undefined;
  const group = here?.group ?? undefined;
  const members = here?.members ?? undefined;
  const organiser = group?.myRole === "organiser";

  // The organiser's people they played with, for "Add from people you played with".
  useEffect(() => {
    if (!open || !organiser || teammates) return;
    browserApi()
      .GET("/api/v1/me/played-with")
      .then(({ data }) =>
        setTeammates((data ?? []).map((p) => ({ userId: p.userId, firstName: p.firstName }))),
      )
      .catch(() => setTeammates([]));
  }, [open, organiser, teammates]);

  async function run(work: () => Promise<boolean>, done: string, after?: () => void) {
    if (busy || !groupId) return;
    setBusy(true);
    const ok = await work();
    setBusy(false);
    showToast(ok ? done : t.actionFailed);
    if (ok && after) after();
    else load(groupId);
  }

  /** Accept or Decline the organiser's invitation (`myRole: invited`). */
  async function answerMine(accept: boolean) {
    if (busy || !groupId) return;
    setBusy(true);
    const answer = await answerInvitation(browserApi(), groupId, accept);
    setBusy(false);
    if (answer.kind === "member") {
      showToast(messages.groupInvite.youreIn);
      groupsChanged();
      load(groupId);
    } else if (answer.kind === "declined") {
      showToast(messages.groupInvite.invitationDeclined);
      groupsChanged();
      closeSheet();
    } else {
      showToast(messages.groupInvite.failed);
      load(groupId);
    }
  }

  function answer(person: Person, accept: boolean) {
    const path = { groupId: groupId!, memberId: person.memberId };
    void run(
      () =>
        act((api, headers) =>
          accept
            ? api.POST("/api/v1/groups/{groupId}/members/{memberId}/accept", { params: { path }, headers })
            : api.POST("/api/v1/groups/{groupId}/members/{memberId}/decline", { params: { path }, headers }),
        ),
      format(accept ? t.accepted : t.declined, { name: person.firstName }),
    );
  }

  function confirm(what: Asking) {
    setAsking(null);
    const id = groupId!;
    if (what.kind === "remove") {
      void run(
        () =>
          act((api, headers) =>
            api.DELETE("/api/v1/groups/{groupId}/members/{memberId}", {
              params: { path: { groupId: id, memberId: what.person.memberId } },
              headers,
            }),
          ),
        format(t.removed, { name: what.person.firstName }),
      );
    } else if (what.kind === "delete") {
      void run(
        () =>
          act((api, headers) =>
            api.DELETE("/api/v1/groups/{groupId}", { params: { path: { groupId: id } }, headers }),
          ),
        t.deleted,
        closeSheet,
      );
    } else {
      void run(
        () =>
          act((api, headers) =>
            api.DELETE("/api/v1/groups/{groupId}/my-membership", {
              params: { path: { groupId: id } },
              headers,
            }),
          ),
        t.left,
        closeSheet,
      );
    }
  }

  async function invite(person: Teammate) {
    if (busy || !groupId) return;
    setBusy(true);
    const ok = await act((api, headers) =>
      api.POST("/api/v1/groups/{groupId}/invitations", {
        params: { path: { groupId } },
        body: { userId: person.userId },
        headers,
      }),
    );
    setBusy(false);
    if (ok) setInvited((before) => [...before, person.userId]);
    showToast(format(ok ? t.invited : t.inviteFailed, { name: person.firstName }));
  }

  async function share() {
    if (!group?.inviteLink) return;
    const data = { title: group.name, url: group.inviteLink };
    if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data))) {
      try {
        await navigator.share(data);
        return;
      } catch {
        // Closed without sharing, or not allowed here: the link is copied instead.
      }
    }
    try {
      await navigator.clipboard.writeText(group.inviteLink);
      showToast(t.copied);
    } catch {
      showToast(t.actionFailed);
    }
  }

  const sports = Object.fromEntries(reference.sports.map((s) => [s.id, s.label]));
  const cities = Object.fromEntries(reference.cities.map((c) => [c.id, c.label]));
  const levelOf = (level: number | null) =>
    level === null ? t.unleveled : format(t.level, { level: levelText(level, language) });
  const openPerson = (person: { userId: string }) => {
    if (!group) return;
    openSheet(`${PLAYER_SHEET}:${person.userId}:${group.sportId}`);
  };

  const memberIds = new Set(members?.members.map((m) => m.userId) ?? []);
  const toAdd = (teammates ?? []).filter((p) => !memberIds.has(p.userId));
  const onlyMe = !!members && members.members.length <= 1 && !(members.requests?.length ?? 0);

  return (
    <Sheet
      name={GROUP_SHEET}
      title={group?.name ?? t.yourGroups}
      closeLabel={messages.sheet.close}
      height={90}
      footer={
        group && organiser ? (
          <div className={styles.footer}>
            <Button className={styles.footerButton} onClick={() => void share()}>
              {t.shareInvite}
            </Button>
            <Button
              variant="dark"
              className={styles.footerButton}
              onClick={() => openSheet(`${GROUP_FORM_SHEET}:${group.id}`)}
            >
              {t.edit}
            </Button>
          </div>
        ) : group?.myRole === "invited" ? (
          <div className={styles.footer}>
            <Button
              variant="white"
              className={styles.footerButton}
              disabled={busy}
              onClick={() => void answerMine(false)}
            >
              {messages.groupInvite.decline}
            </Button>
            <Button className={styles.footerButton} disabled={busy} onClick={() => void answerMine(true)}>
              {messages.groupInvite.accept}
            </Button>
          </div>
        ) : undefined
      }
    >
      {here && !group ? <p className={styles.note}>{t.failed}</p> : null}
      {group ? (
        <>
          <p className={styles.sub}>
            {format(t.sportCity, {
              sport: sports[group.sportId] ?? group.sportId,
              city: cities[group.cityId] ?? group.cityId,
            })}
          </p>

          {group.myRole === "invited" ? (
            <p className={styles.note}>
              {format(messages.groupInvite.invitedNote, { name: group.organiserFirstName })}
            </p>
          ) : null}

          <h3 className={styles.label}>{t.nextGame}</h3>
          {group.nextGame ? (
            <button
              type="button"
              className={styles.nextGame}
              onClick={() => openSheet(`${GAME_SHEET}:${group.nextGame!.gameId}`)}
            >
              <span className={styles.nextWhen}>
                {format(t.when, {
                  date: shortDate(bucharestDate(group.nextGame.startsAt), language),
                  time: bucharestTime(group.nextGame.startsAt),
                })}
              </span>
              <span className={styles.nextVenue}>{group.nextGame.venue.name}</span>
            </button>
          ) : (
            <>
              <p className={styles.note}>{t.noNextGame}</p>
              {organiser ? (
                <Button
                  variant="fresh"
                  size="medium"
                  fullWidth
                  className={styles.planGame}
                  onClick={() =>
                    openSheet(organiseEntry({ court: "have", sportId: group.sportId, groupId: group.id }))
                  }
                >
                  {t.planGame}
                </Button>
              ) : null}
            </>
          )}

          {organiser && members?.requests?.length ? (
            <>
              <h3 className={styles.label}>{t.wantToJoin}</h3>
              <ul className={styles.list} aria-label={t.wantToJoin}>
                {members.requests.map((person) => (
                  <li key={person.memberId} className={styles.row}>
                    <PersonButton
                      person={person}
                      line={levelOf(person.level)}
                      onOpen={() => openPerson(person)}
                    />
                    <span className={styles.answers}>
                      <button
                        type="button"
                        className={styles.rowButton}
                        aria-label={format(t.declineLabel, { name: person.firstName })}
                        disabled={busy}
                        onClick={() => answer(person, false)}
                      >
                        {t.decline}
                      </button>
                      <button
                        type="button"
                        className={`${styles.rowButton} ${styles.accept}`}
                        aria-label={format(t.acceptLabel, { name: person.firstName })}
                        disabled={busy}
                        onClick={() => answer(person, true)}
                      >
                        {t.accept}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {group.myRole === "invited" ? null : <h3 className={styles.label}>{t.members}</h3>}
          {group.myRole === "invited" ? null : members ? (
            <ul className={styles.list} aria-label={t.members}>
              {members.members.map((person) => {
                const me = person.userId === myId;
                const name = me ? t.you : person.firstName;
                const line = person.organiser
                  ? `${levelOf(person.level)}, ${t.organiser}`
                  : levelOf(person.level);
                return (
                  <li key={person.memberId} className={styles.row}>
                    <PersonButton
                      person={{ ...person, firstName: name }}
                      line={line}
                      tone={me ? "you" : person.organiser ? "organiser" : "player"}
                      onOpen={me ? undefined : () => openPerson(person)}
                    />
                    {organiser && !person.organiser ? (
                      <button
                        type="button"
                        className={styles.rowButton}
                        aria-label={format(t.removeLabel, { name: person.firstName })}
                        disabled={busy}
                        onClick={() => setAsking({ kind: "remove", person })}
                      >
                        {t.remove}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : here ? (
            <p className={styles.note}>{t.failed}</p>
          ) : null}

          {organiser && onlyMe ? <p className={styles.empty}>{t.empty}</p> : null}

          {organiser && groupId ? <GroupUnpaidList groupId={groupId} /> : null}

          {organiser ? (
            <>
              <h3 className={styles.label}>{t.addPlayed}</h3>
              {teammates && toAdd.length === 0 ? <p className={styles.note}>{t.noPlayed}</p> : null}
              {toAdd.length ? (
                <div className={styles.chips}>
                  {toAdd.map((person) =>
                    invited.includes(person.userId) ? (
                      <span key={person.userId} className={styles.invitedTag}>
                        {format(t.invited, { name: person.firstName })}
                      </span>
                    ) : (
                      <Chip
                        key={person.userId}
                        pressed={false}
                        disabled={busy}
                        onClick={() => void invite(person)}
                      >
                        {format(t.invite, { name: person.firstName })}
                      </Chip>
                    ),
                  )}
                </div>
              ) : null}
            </>
          ) : null}

          {organiser ? (
            <button
              type="button"
              className={styles.danger}
              disabled={busy}
              onClick={() => setAsking({ kind: "delete" })}
            >
              {t.delete}
            </button>
          ) : group.myRole === "member" ? (
            <button
              type="button"
              className={styles.danger}
              disabled={busy}
              onClick={() => setAsking({ kind: "leave" })}
            >
              {t.leave}
            </button>
          ) : null}

          <ConfirmDialog
            open={asking !== null}
            title={
              asking?.kind === "remove"
                ? format(t.removeTitle, { name: asking.person.firstName })
                : asking?.kind === "delete"
                  ? t.deleteTitle
                  : t.leaveTitle
            }
            body={
              asking?.kind === "remove"
                ? format(t.removeBody, { name: asking.person.firstName })
                : asking?.kind === "delete"
                  ? t.deleteBody
                  : t.leaveBody
            }
            cancelLabel={t.cancel}
            confirmLabel={
              asking?.kind === "remove" ? t.remove : asking?.kind === "delete" ? t.delete : t.leave
            }
            onCancel={() => setAsking(null)}
            onConfirm={() => asking && confirm(asking)}
          />
        </>
      ) : null}
    </Sheet>
  );
}

function PersonButton({
  person,
  line,
  tone = "player",
  onOpen,
}: {
  person: Pick<Person, "firstName" | "initial">;
  line: string;
  tone?: "player" | "you" | "organiser";
  onOpen?: () => void;
}) {
  const content = (
    <>
      <Avatar name={person.initial} tone={tone} />
      <span className={styles.personText}>
        <span className={styles.personName}>{person.firstName}</span>
        <span className={styles.personLine}>{line}</span>
      </span>
    </>
  );
  if (!onOpen) return <div className={styles.person}>{content}</div>;
  return (
    <button type="button" className={styles.person} onClick={onOpen}>
      {content}
    </button>
  );
}
