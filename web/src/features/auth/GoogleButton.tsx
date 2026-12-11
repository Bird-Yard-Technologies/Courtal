"use client";

import { useEffect, useRef, useState } from "react";

import { useLanguage } from "@/i18n/client";

import styles from "./auth.module.css";
import { GOOGLE_CLIENT_ID, googleScale, googleWidth, loadGoogle, type GoogleButtonText } from "./google";

type Fit = { scale: number; width: number; height: number };

export type GoogleButtonProps = {
  /** Which of Google's wordings: "Continue with Google" on Create account, "Sign in with Google" on Sign in. */
  text: GoogleButtonText;
  /** The same wording in the page's language, for the button shown when Google's cannot be. */
  label: string;
  /** Tapped while Google sign-in cannot be used: no client id, or Google's script did not load. */
  onUnavailable: () => void;
};

/**
 * Google's own sign-in button, in the page's language. Google draws it 40 px high and at most 400 px wide,
 * so it is scaled up, proportions kept, to the height of the buttons around it (54 px in the prototype).
 * While Google's script loads, a white box keeps its place. When Google cannot be used, the prototype's
 * white button stands in and says so when tapped.
 */
export function GoogleButton({ text, label, onUnavailable }: GoogleButtonProps) {
  const language = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [fit, setFit] = useState<Fit | null>(null);
  const unavailable = !GOOGLE_CLIENT_ID || failed;

  useEffect(() => {
    const boxEl = box.current;
    const hostEl = host.current;
    if (unavailable || !boxEl || !hostEl) return;
    let gone = false;
    let asked = 0;
    let render = () => {};
    const observer = new ResizeObserver(() => render());

    void loadGoogle(language).then((google) => {
      if (gone) return;
      if (!google) {
        setFailed(true);
        return;
      }
      render = () => {
        const boxSize = { width: boxEl.clientWidth, height: boxEl.clientHeight };
        if (!boxSize.width || !boxSize.height) return;
        const width = googleWidth(boxSize.width, boxSize.height);
        if (width !== asked) {
          asked = width;
          google.renderButton(hostEl, {
            type: "standard",
            theme: "outline",
            size: "large",
            shape: "rectangular",
            logo_alignment: "center",
            text,
            width,
            locale: language,
          });
        }
        // offsetWidth and offsetHeight leave the scaling out: the size Google drew it at.
        const drawn = { width: hostEl.offsetWidth, height: hostEl.offsetHeight };
        if (!drawn.width || !drawn.height) return;
        const scale = googleScale(boxSize, drawn);
        setFit((before) =>
          before && before.scale === scale && before.width === drawn.width * scale
            ? before
            : { scale, width: drawn.width * scale, height: drawn.height * scale },
        );
      };
      render();
      observer.observe(boxEl);
      observer.observe(hostEl);
    });

    return () => {
      gone = true;
      observer.disconnect();
    };
  }, [unavailable, text, language]);

  if (unavailable) {
    return (
      <button type="button" className={styles.google} onClick={onUnavailable}>
        {label}
      </button>
    );
  }

  return (
    <div ref={box} className={styles.googleBox} data-ready={fit ? "" : undefined}>
      <div className={styles.googleFit} style={fit ? { width: fit.width, height: fit.height } : undefined}>
        <div
          ref={host}
          className={styles.googleHost}
          style={fit ? { transform: `scale(${fit.scale})` } : { visibility: "hidden" }}
        />
      </div>
    </div>
  );
}
