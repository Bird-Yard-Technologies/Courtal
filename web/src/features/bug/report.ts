import type { TabId } from "@/components/chrome";
import { parseEntry } from "@/components/sheet";
import type { components } from "@/lib/api/schema";

export type BugArea = components["schemas"]["BugArea"];
export type BugSeverity = components["schemas"]["BugSeverity"];

/** The bug report sheet in the URL: `?sheet=bug`. */
export const BUG_SHEET = "bug";

/** "Where", in the prototype's order. */
export const BUG_AREAS: readonly BugArea[] = [
  "home",
  "find",
  "organise",
  "games",
  "chat",
  "courts",
  "profile",
  "other",
];

/** "How much does it get in the way?", in the prototype's order. */
export const BUG_SEVERITIES: readonly BugSeverity[] = ["small", "annoying", "blocks"];

/** What the API takes for "What happened?". */
export const TEXT_MAX = 2000;

/** The area of each sheet, from the prototype's BUGWHERE, with the sheets the website has added. */
const SHEET_AREA: Record<string, BugArea> = {
  find: "find",
  organise: "organise",
  edit: "organise",
  share: "organise",
  game: "games",
  chat: "chat",
  chats: "chat",
  venue: "courts",
  player: "profile",
  level: "profile",
  notifications: "profile",
  "profile-name": "profile",
  "profile-sport": "profile",
};

/** The open sheets under the bug report itself, bottom first, by name. */
function sheetsUnder(stack: readonly string[]): string[] {
  return stack.map((entry) => parseEntry(entry).name).filter((name) => name !== BUG_SHEET);
}

/**
 * The area to preselect in "Where": the top sheet's, or the tab's with no sheet open. A sheet the list does
 * not know is "Something else", as in the prototype.
 *
 * `results` is whether Home shows a request's results (`/?request=`), which belong to Find a match.
 */
export function areaOf(tab: TabId, stack: readonly string[], results = false): BugArea {
  const top = sheetsUnder(stack).at(-1);
  if (top) return SHEET_AREA[top] ?? "other";
  if (tab === "home" && results) return "find";
  return tab;
}

/**
 * The screen for the team, such as "/games?sheet=game&sheet=player": the tab's path and the open sheets by
 * name. No ids, so a report never says which game or player was open.
 */
export function screenOf(tab: TabId, stack: readonly string[], results = false): string {
  const path = tab === "home" ? "/" : `/${tab}`;
  const parts = [
    ...(tab === "home" && results ? ["request"] : []),
    ...sheetsUnder(stack).map((name) => `sheet=${name}`),
  ];
  return `${path}${parts.length ? `?${parts.join("&")}` : ""}`.slice(0, 200);
}

/** What the form holds. */
export type BugDraft = {
  area: BugArea;
  text: string;
  severity: BugSeverity;
  /** "Add a screenshot" */
  screenshot: boolean;
};

/** The form as it opens: the area of the screen behind it, "Annoying" and the screenshot on. */
export function freshDraft(area: BugArea): BugDraft {
  return { area, text: "", severity: "annoying", screenshot: true };
}

/** The image types the API takes, and its size limit. */
export const IMAGE_TYPES: readonly string[] = ["image/png", "image/jpeg", "image/webp"];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Whether the API would take this image. */
export function imageOk(image: { type: string; size: number }): boolean {
  return IMAGE_TYPES.includes(image.type) && image.size > 0 && image.size <= IMAGE_MAX_BYTES;
}

/** The file name the screenshot is sent under, by its type. */
export function imageName(type: string): string {
  return `screenshot.${type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"}`;
}

/**
 * The report as the form the API takes (`multipart/form-data`): each field that has a value, and the image
 * under a name of ours, so a chosen file's own name is never sent.
 */
export function toFormData(fields: Record<string, string | undefined>, image: Blob | null): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined && value !== "") form.append(name, value);
  }
  if (image) form.append("screenshot", image, imageName(image.type));
  return form;
}
