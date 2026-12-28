"use client";

import Link from "next/link";
import { useState } from "react";

import { ConfirmDialog, showToast } from "@/components/chrome";
import { useLanguage, useMessages } from "@/i18n/client";
import { format } from "@/i18n/messages";

import {
  cardStatus,
  cityText,
  requestTitle,
  whenText,
  type MatchRequest,
  type RequestsReference,
} from "./request";
import { cancelRequest, reloadMyRequests } from "./requests-data";
import styles from "./requests.module.css";
import { resultsHref } from "./results-url";

export type YourRequestsProps = {
  /** Your open requests, newest first; null when they could not be loaded. */
  requests: MatchRequest[] | null;
  reference: RequestsReference;
};

/**
 * "Your requests" on Home, as in the prototype: one card per open Find a match request with its sport and
 * your level, its days and times, and how many games fit. Tapping a card opens its results; Cancel asks
 * first. Home shows the section only while there is a request, or when they could not be loaded.
 */
export function YourRequests({ requests, reference }: YourRequestsProps) {
  const messages = useMessages();
  const t = messages.requests;
  const language = useLanguage();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  async function cancel(id: string) {
    if (cancelling) return;
    setCancelling(id);
    const done = await cancelRequest(id);
    setCancelling(null);
    showToast(done ? t.cancelled : t.cancelFailed);
  }

  return (
    <section className={styles.yours} aria-labelledby="your-requests">
      <h2 id="your-requests" className={`text-section-title ${styles.yoursTitle}`}>
        {t.yourRequests}
      </h2>
      {requests === null ? (
        <p className={styles.yoursNote}>
          {t.requestsFailed}{" "}
          <button type="button" className={styles.textLink} onClick={reloadMyRequests}>
            {t.tryAgain}
          </button>
        </p>
      ) : (
        <ul className={styles.yoursList}>
          {requests.map((request) => {
            const title = requestTitle(request, reference, t, language);
            return (
              <li key={request.id} className={styles.requestCard}>
                <Link href={resultsHref(request.id)} className={styles.requestLink}>
                  <span
                    className={
                      request.matchCount > 0 ? `${styles.countTile} ${styles.countTileOn}` : styles.countTile
                    }
                    aria-hidden="true"
                  >
                    {request.matchCount}
                  </span>
                  <span className={styles.requestText}>
                    <span className={styles.requestTitle}>{title}</span>
                    <span className={styles.requestWhen}>
                      {whenText(request, reference, t, language)}, {cityText(request, reference, t)}
                    </span>
                    <span className={styles.requestStatus}>
                      {cardStatus(request.matchCount, t, language)}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  className={styles.cancelButton}
                  aria-label={format(t.cancelLabel, { title })}
                  disabled={cancelling === request.id}
                  onClick={() => setConfirming(request.id)}
                >
                  <span className={styles.cancelChip}>{t.cancel}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={confirming !== null}
        title={t.cancelTitle}
        body={t.cancelBody}
        cancelLabel={t.keep}
        confirmLabel={t.cancelRequest}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const id = confirming;
          setConfirming(null);
          if (id) void cancel(id);
        }}
      />
    </section>
  );
}
