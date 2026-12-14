import { useId, type ReactNode, type Ref } from "react";

import { cx } from "./cx";
import styles from "./form-part.module.css";

export type FormPartProps = {
  /** The id of the part's label, which names the part for screen readers. */
  labelledBy?: string;
  /** Greyed out and unusable until the part before it is complete. */
  locked?: boolean;
  /** One short line saying what to do first, shown while the part is locked: "Pick your days first." */
  lockedHint?: string;
  /**
   * One short line saying what is missing, shown in danger red with a red frame around the part: "Pick at
   * least one day." A part that is also locked keeps its "do this first" line, in red.
   */
  error?: string | null;
  /**
   * The label, and anything beside it. It stays readable and usable while the part is greyed out, so a
   * switch beside the label, such as "Per day", still works.
   */
  head: ReactNode;
  /** The controls. */
  children: ReactNode;
  /** An id for the line, for a control inside the part that should be described by it too. */
  lineId?: string;
  className?: string;
  /** To move the focus to the part when it is the first one missing. */
  ref?: Ref<HTMLDivElement>;
};

/**
 * One part of a form that is filled in step by step (COURTAL-130): its label, its controls and one line
 * under the label when there is something to say.
 *
 * - **Locked:** the controls are greyed out, cannot be reached with the keyboard or a tap, and screen
 *   readers hear them as unavailable, because they sit in a disabled `fieldset`. The line says what to do
 *   first.
 * - **Missing:** a red frame, the line in danger red, and `aria-invalid` with the line as the description,
 *   so the message never depends on colour. The part can take the focus, which reads its name and the line.
 */
export function FormPart({
  labelledBy,
  locked = false,
  lockedHint,
  error,
  head,
  children,
  lineId,
  className,
  ref,
}: FormPartProps) {
  const generated = useId();
  const line = lineId ?? `${generated}-line`;
  const text = locked && lockedHint ? lockedHint : error || null;
  return (
    // aria-invalid is a global ARIA attribute: a group of toggle buttons has no other place for it, and
    // screen readers read the line through aria-describedby either way.
    // eslint-disable-next-line jsx-a11y/role-supports-aria-props
    <div
      ref={ref}
      role="group"
      className={cx(styles.part, locked && styles.locked, error && styles.invalid, className)}
      aria-labelledby={labelledBy}
      aria-invalid={error ? true : undefined}
      aria-describedby={text ? line : undefined}
      tabIndex={-1}
      data-part={error ? "missing" : locked ? "locked" : "open"}
    >
      <div className={styles.head}>{head}</div>
      {text ? (
        <p id={line} className={cx(styles.line, error && styles.error)}>
          {text}
        </p>
      ) : null}
      <fieldset className={styles.body} disabled={locked}>
        {children}
      </fieldset>
    </div>
  );
}
