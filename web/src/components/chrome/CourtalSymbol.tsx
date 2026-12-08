/** The Courtal symbol, drawn to sit on Abyss: a green C around a white and green ball. */
export function CourtalSymbol({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M76 16H42C27 16 17 26 17 41v18c0 15 10 25 25 25h34"
        fill="none"
        stroke="var(--color-green)"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <circle cx="58" cy="50" r="18" fill="var(--color-white)" />
      <circle cx="58" cy="50" r="11" fill="var(--color-green)" />
    </svg>
  );
}
