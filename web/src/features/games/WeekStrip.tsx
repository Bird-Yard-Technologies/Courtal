import styles from "./games.module.css";

export type StripDay = {
  /** "YYYY-MM-DD" */
  date: string;
  /** The weekday's initial: "W". */
  initial: string;
  day: number;
  /** For screen readers: "Wednesday 2 December, 1 game". */
  label: string;
  dots: Array<"open" | "mine">;
};

/**
 * The week strip of the Games calendar (screenshot 14-games): seven days from today, today on a light circle,
 * the chosen day on Abyss, and dots for the games on each day. Screen readers hear the full date and the
 * number of games.
 */
export function WeekStrip({
  days,
  today,
  value,
  label,
  onChange,
}: {
  days: StripDay[];
  today: string;
  value: string;
  /** The group's name: "Day". */
  label: string;
  onChange: (date: string) => void;
}) {
  return (
    <div className={styles.week} role="group" aria-label={label}>
      {days.map((d) => (
        <button
          key={d.date}
          type="button"
          className={styles.weekDay}
          aria-pressed={d.date === value}
          data-today={d.date === today || undefined}
          onClick={() => onChange(d.date)}
        >
          <span className={styles.srOnly}>{d.label}</span>
          <span className={styles.weekInitial} aria-hidden="true">
            {d.initial}
          </span>
          <span className={styles.weekCircle} aria-hidden="true">
            {d.day}
          </span>
          <span className={styles.weekDots} aria-hidden="true">
            {d.dots.map((dot, i) => (
              <span key={i} className={dot === "mine" ? styles.dotMine : styles.dotOpen} />
            ))}
          </span>
        </button>
      ))}
    </div>
  );
}
