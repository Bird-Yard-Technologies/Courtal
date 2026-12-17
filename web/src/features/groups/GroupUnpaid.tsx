"use client";

import { useCallback, useEffect, useState } from "react";

import { showToast } from "@/components/chrome";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";
import { browserApi, csrfHeaders } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import { bucharestDate, shortDate } from "@/lib/dates";

import styles from "./groups.module.css";

type GroupUnpaid = components["schemas"]["GroupUnpaid"];

/**
 * "Not paid yet" on the group sheet, for the organiser (COURTAL-165, F5): each member who owes something,
 * with their unpaid games, the amount of each and their total, and Mark as paid on each game. Courtal only
 * keeps the list; the money goes from player to organiser outside it (D9).
 */
export function GroupUnpaidList({ groupId }: { groupId: string }) {
  const t = useMessages().groups;
  const language = useLanguage();
  const [loaded, setLoaded] = useState<{ id: string; unpaid: GroupUnpaid | null }>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    (isCurrent: () => boolean = () => true) =>
      browserApi()
        .GET("/api/v1/groups/{groupId}/unpaid", { params: { path: { groupId } } })
        .then(({ data }) => isCurrent() && setLoaded({ id: groupId, unpaid: data ?? null }))
        .catch(() => isCurrent() && setLoaded({ id: groupId, unpaid: null })),
    [groupId],
  );

  useEffect(() => {
    let current = true;
    load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const unpaid = loaded && loaded.id === groupId ? loaded.unpaid : undefined;
  if (unpaid === undefined) return null;

  async function markPaid(gameId: string, membershipId: string, name: string, game: string) {
    if (busy) return;
    setBusy(true);
    try {
      const api = browserApi();
      const { data } = await api.PUT("/api/v1/games/{gameId}/cost-split/players/{membershipId}", {
        params: { path: { gameId, membershipId } },
        body: { paid: true },
        headers: await csrfHeaders(api),
      });
      showToast(data ? format(t.markedPaid, { name, game }) : t.markPaidFailed);
      await load();
    } catch {
      showToast(t.markPaidFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h3 className={styles.label}>{t.unpaidTitle}</h3>
      {unpaid === null ? (
        <p className={styles.note}>{t.unpaidFailed}</p>
      ) : unpaid.members.length === 0 ? (
        <p className={styles.note}>{t.unpaidNone}</p>
      ) : (
        <>
          <p className={styles.unpaidTotal}>{format(t.unpaidTotal, { amount: unpaid.totalRon })}</p>
          <ul className={styles.list} aria-label={t.unpaidTitle}>
            {unpaid.members.map((member) => (
              <li key={member.memberId} className={styles.unpaidMember}>
                <p className={styles.unpaidName}>
                  <span>{member.firstName}</span>
                  <span>{format(t.unpaidAmount, { amount: member.totalRon })}</span>
                </p>
                <ul className={styles.unpaidGames}>
                  {member.games.map((game) => {
                    const label = `${game.title}, ${shortDate(bucharestDate(game.startsAt), language)}`;
                    return (
                      <li key={game.membershipId} className={styles.row}>
                        <span className={styles.unpaidGame}>
                          {label}
                          <span className={styles.unpaidGameAmount}>
                            {format(t.unpaidAmount, { amount: game.amountRon })}
                          </span>
                        </span>
                        <button
                          type="button"
                          className={styles.rowButton}
                          aria-label={format(t.markPaidLabel, { name: member.firstName, game: label })}
                          disabled={busy}
                          onClick={() =>
                            void markPaid(game.gameId, game.membershipId, member.firstName, label)
                          }
                        >
                          {t.markPaid}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className={styles.note}>{t.unpaidNote}</p>
    </>
  );
}
