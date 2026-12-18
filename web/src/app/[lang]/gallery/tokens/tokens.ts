// What the tokens page shows. The values live only in src/styles/tokens.css; tokens.test.ts checks that
// this list and that file name the same tokens.

export const COLOR_TOKENS = [
  "--color-abyss",
  "--color-green",
  "--color-fresh",
  "--color-paper",
  "--color-white",
  "--color-ink-2",
  "--color-danger",
  "--color-status-green",
  "--color-date-green",
] as const;

export const FILL_TOKENS = [
  "--color-divider",
  "--color-track",
  "--color-chat-system",
  "--color-switch-off",
  "--color-unchecked",
  "--color-backdrop",
  "--color-backdrop-light",
  "--color-grabber",
  "--color-tag",
  "--color-dot-empty",
  "--color-level-bar",
  "--color-progress-track",
  "--color-or-line",
] as const;

export const ONE_OFF_COLOR_TOKENS = [
  "--color-date-tile",
  "--color-badge-locked",
  "--color-chevron",
  "--color-tab-inactive",
  "--color-venue-on-image",
  "--color-on-dark-secondary",
  "--color-invite-header",
  "--color-apple",
  "--color-placeholder",
] as const;

export const RADIUS_TOKENS = [
  "--radius-button",
  "--radius-chip",
  "--radius-bubble",
  "--radius-bubble-tail",
  "--radius-seg-track",
  "--radius-seg",
  "--radius-row-button",
  "--radius-input",
  "--radius-card",
  "--radius-card-large",
  "--radius-hero",
  "--radius-stat",
  "--radius-group",
  "--radius-sheet",
  "--radius-tab-bar",
  "--radius-thumb",
  "--radius-tile",
  "--radius-bar",
  "--radius-history-image",
] as const;

export const SHADOW_TOKENS = [
  "--shadow-card",
  "--shadow-card-strong",
  "--shadow-control",
  "--shadow-info",
  "--shadow-hero",
  "--shadow-primary",
  "--shadow-game-card",
  "--shadow-venue-card",
  "--shadow-bubble",
  "--shadow-chat-input",
  "--shadow-join",
  "--shadow-avatar-large",
  "--shadow-medal",
  "--shadow-medal-locked",
  "--shadow-apple",
  "--shadow-google",
  "--shadow-field-card",
] as const;

export const GLASS_TOKENS = [
  "--glass-background",
  "--glass-filter",
  "--glass-border",
  "--glass-shadow",
  "--sheet-background",
  "--sheet-filter",
  "--sheet-border",
  "--sheet-shadow",
  "--image-badge-background",
  "--image-badge-filter",
  "--image-badge-border",
  "--image-badge-shadow",
  "--welcome-glass-background",
  "--welcome-glass-filter",
  "--welcome-pill-border",
  "--welcome-pill-shadow",
  "--welcome-management-shade",
  "--map-credit-height",
  "--welcome-button-border",
  "--welcome-button-shadow",
] as const;

export const MOTION_TOKENS = [
  "--ease-sheet",
  "--duration-sheet",
  "--ease-switch",
  "--duration-switch",
] as const;

export const OTHER_TOKENS = ["--font-sans"] as const;

export const LAYOUT_TOKENS = ["--tab-bar-clearance"] as const;

export const ALL_TOKENS = [
  ...COLOR_TOKENS,
  ...FILL_TOKENS,
  ...ONE_OFF_COLOR_TOKENS,
  ...RADIUS_TOKENS,
  ...SHADOW_TOKENS,
  ...GLASS_TOKENS,
  ...MOTION_TOKENS,
  ...OTHER_TOKENS,
  ...LAYOUT_TOKENS,
];

/** Each text style with a sample in the prototype's wording. */
export const TEXT_STYLES = [
  { className: "text-hero", role: "Hero headline", sample: "Find your game." },
  { className: "text-screen-title", role: "Screen title", sample: "Open games" },
  { className: "text-sheet-title", role: "Sheet title", sample: "Organise a game" },
  { className: "text-card-title", role: "Card title on image", sample: "Football 6v6" },
  { className: "text-section-title", role: "Section title", sample: "Your requests" },
  { className: "text-label", role: "Field label", sample: "Sport" },
  { className: "text-body", role: "Body", sample: "Players pick a spot, like goalkeeper" },
  { className: "text-button", role: "Button", sample: "Find a match" },
  { className: "text-secondary", role: "Secondary", sample: "Near you this week" },
  { className: "text-caption", role: "Caption", sample: "3 of 4" },
  { className: "text-micro", role: "Micro label", sample: "Wed" },
] as const;
