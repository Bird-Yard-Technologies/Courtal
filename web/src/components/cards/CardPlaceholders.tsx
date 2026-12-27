import styles from "./placeholders.module.css";

/**
 * Grey shapes where cards are on their way (COURTAL-331): game cards, or the taller venue cards. Only drawn:
 * screen readers skip them, and what they stand for is announced when it is there.
 */
export function CardPlaceholders({
  kind = "game",
  count = 2,
  inARow = false,
}: {
  kind?: "game" | "venue";
  count?: number;
  /** One next to the other, as in a `CardRow`; otherwise one under the other. */
  inARow?: boolean;
}) {
  return (
    <div className={inARow ? styles.row : styles.column} aria-hidden="true" data-placeholders>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={kind === "venue" ? styles.venue : styles.game} />
      ))}
    </div>
  );
}
