"use client";

import { Button, LoadFailed } from "@/components/controls";
import { openSheet } from "@/components/sheet";
import { format } from "@/i18n";
import { useLanguage, useMessages } from "@/i18n/client";

import { groupLine, useMyGroups } from "./groups-api";
import { GROUP_FORM_SHEET, GROUP_SHEET } from "./GroupSheet";
import styles from "./groups.module.css";

/**
 * "Your groups" on the Games tab (COURTAL-159, F1): the groups you organise, then those you are in, each
 * with its sport and number of members, and New group. An organiser sees how many want to join.
 */
export function GroupsSection({ sports, enabled }: { sports: Record<string, string>; enabled: boolean }) {
  const t = useMessages().groups;
  const language = useLanguage();
  const groups = useMyGroups(enabled);

  return (
    <section aria-labelledby="your-groups" className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 id="your-groups" className="text-section-title">
          {t.yourGroups}
        </h2>
        <Button variant="white" size="medium" onClick={() => openSheet(`${GROUP_FORM_SHEET}:new`)}>
          {t.newGroup}
        </Button>
      </div>
      {groups === null ? <LoadFailed className={styles.note} text={t.groupsFailed} /> : null}
      {groups && groups.length === 0 ? <p className={styles.note}>{t.noGroups}</p> : null}
      {groups && groups.length > 0 ? (
        <ul className={styles.groups}>
          {groups.map((group) => (
            <li key={group.id}>
              <button
                type="button"
                className={styles.groupRow}
                onClick={() => openSheet(`${GROUP_SHEET}:${group.id}`)}
              >
                <span className={styles.groupText}>
                  <span className={styles.groupName}>{group.name}</span>
                  <span className={styles.groupLine}>
                    {groupLine(group, sports[group.sportId] ?? group.sportId, t, language)}
                  </span>
                </span>
                {group.waitingRequests > 0 ? (
                  <span className={styles.waiting}>
                    {group.waitingRequests === 1
                      ? t.waitingOne
                      : format(t.waiting, { n: group.waitingRequests })}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
