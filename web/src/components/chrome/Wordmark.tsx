/**
 * The Courtal wordmark on a dark background, from the prototype: the green "C" bracket around a ball,
 * then "urtal" in white.
 *
 * @param label read by screen readers in place of the drawing. Leave it out where the text around the
 *   wordmark already says "Courtal".
 */
export function Wordmark({ width, height, label }: { width: number; height: number; label?: string }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 280 100"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <path
        d="M74 14H40C24 14 14 24 14 40v24c0 16 10 26 26 26h34"
        fill="none"
        stroke="var(--color-green)"
        strokeWidth="13"
        strokeLinecap="round"
      />
      <circle cx="57" cy="53.5" r="19.5" fill="var(--color-white)" />
      <circle cx="57" cy="53.5" r="12" fill="var(--color-green)" />
      <text
        x="84"
        y="72"
        fill="var(--color-white)"
        fontFamily="var(--font-sans)"
        fontSize="68"
        fontWeight="600"
        letterSpacing="-1"
      >
        urtal
      </text>
    </svg>
  );
}
