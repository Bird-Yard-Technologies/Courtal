/** The design's line icons, on a 24 px square, drawn in the text's colour. */
const PATHS = {
  calendar: "M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4",
  settings:
    "M9.2 12a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M10.19 5.24L10.5 2.52L13.5 2.52L13.81 5.24L15.5 5.94L17.64 4.23L19.77 6.36L18.06 8.5L18.76 10.19L21.48 10.5L21.48 13.5L18.76 13.81L18.06 15.5L19.77 17.64L17.64 19.77L15.5 18.06L13.81 18.76L13.5 21.48L10.5 21.48L10.19 18.76L8.5 18.06L6.36 19.77L4.23 17.64L5.94 15.5L5.24 13.81L2.52 13.5L2.52 10.5L5.24 10.19L5.94 8.5L4.23 6.36L6.36 4.23L8.5 5.94z",
  person: "M8.3 7.5a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0-7.4 0M4.5 20.5c0-4.5 3-6.5 7.5-6.5s7.5 2 7.5 6.5z",
  member:
    "M3 5.5h18v13H3zM6.4 10.2a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0M5.6 15.5c.2-1.6 1.2-2.3 2.7-2.3s2.5.7 2.7 2.3M14 10h4M14 14h4",
  down: "M6 9l6 6 6-6",
  up: "M6 15l6-6 6 6",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  search: "M4.5 10.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l5 5",
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14M19 5L5 19",
  check: "M4 12.5l5.5 5.5L20 6.5",
  pen: "M4 20l1-4.5L16 4.5 19.5 8 8.5 19zM13.5 7l3.5 3.5",
  lock: "M5 11h14v9H5zM8 11V7.5a4 4 0 0 1 8 0V11",
  /** A player's phone: booked on WhatsApp or in the app. */
  phone: "M7.5 3h9v18h-9zM11 17.8h2",
  note: "M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h3.5",
  cash: "M3 6.5h18v11H3zM9.4 12a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0M6 9.5v5M18 9.5v5",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, weight = 2 }: { name: IconName; size?: number; weight?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flex: "none" }}
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
