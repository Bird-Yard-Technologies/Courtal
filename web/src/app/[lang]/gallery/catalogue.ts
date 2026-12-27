/**
 * The gallery's pages and the components each one shows. catalogue.test.ts checks that every component
 * in src/components appears here, so a new component cannot be left out of the gallery.
 */
export type GalleryEntry = {
  href: string;
  title: string;
  about: string;
  components: readonly string[];
};

export const GALLERY: readonly GalleryEntry[] = [
  {
    href: "/gallery/tokens",
    title: "Design tokens",
    about: "Colours, radii, shadows, glass, motion and the text styles.",
    components: [],
  },
  {
    href: "/gallery/controls",
    title: "Controls",
    about: "Buttons, chips, fields, switches and rows in every state, next to the kit's screenshots.",
    components: [
      "Button",
      "Chip",
      "SegmentedControl",
      "Switch",
      "SwitchRow",
      "CheckboxRow",
      "RowGroup",
      "RadioGroup",
      "RowButton",
      "TextInput",
      "TextArea",
      "DayButton",
      "TimeTile",
      "FormPart",
      "LoadFailed",
    ],
  },
  {
    href: "/gallery/chrome",
    title: "Chrome",
    about: "The tab bar, header pills, bug report pill, toast and confirm dialogs.",
    components: [
      "TabBar",
      "CityPill",
      "CourtalSymbol",
      "Wordmark",
      "BellButton",
      "ChatButton",
      "ProfileButton",
      "CornerSlot",
      "BugReportPill",
      "Toaster",
      "ConfirmDialog",
    ],
  },
  {
    href: "/gallery/sheets",
    title: "Sheets",
    about: "A sheet, a sheet on top of it and a dialog: swipe, backdrop, Escape and the back button.",
    components: ["Sheet"],
  },
  {
    href: "/gallery/cards",
    title: "Cards",
    about: "The game card in each state, the venue card and the avatars.",
    components: [
      "GameCard",
      "CardRow",
      "CardRowItem",
      "RowArrows",
      "CardPlaceholders",
      "VenueCard",
      "Avatar",
      "Photo",
    ],
  },
  {
    href: "/",
    title: "App shell",
    about:
      "The four tabs with the tab bar, the side rail on desktop, the light map on Home and a sample sheet on each tab.",
    components: ["AppShell", "MapBackground", "MapCredit", "PlaceMap"],
  },
  {
    href: "/welcome",
    title: "Welcome",
    about: "The frame of Welcome with the dark map. Its buttons arrive with sign-up.",
    components: [],
  },
];

/** Whether the gallery is served: always in development, and in a build made with COURTAL_GALLERY=on. */
export function galleryEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production" || env.COURTAL_GALLERY === "on";
}
