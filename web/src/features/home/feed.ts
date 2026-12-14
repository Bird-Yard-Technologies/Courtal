import type { components } from "@/lib/api/schema";
import { format, type Messages } from "@/i18n/messages";

import type { OpenGame } from "../games/card";

/** One card of What's happening: for now always an achievement (decision D10). */
export type FeedItem = components["schemas"]["FeedItem"];

type Texts = Messages["home"];

/** The item as it shows right after a tap on Cheer, before the backend answers. */
export function toggled(item: FeedItem): FeedItem {
  const cheeredByMe = !item.cheeredByMe;
  return { ...item, cheeredByMe, cheers: Math.max(0, item.cheers + (cheeredByMe ? 1 : -1)) };
}

/** The list with one item replaced by a newer copy of it. An item that is not listed changes nothing. */
export function replaced(items: FeedItem[], item: FeedItem): FeedItem[] {
  return items.map((one) => (one.id === item.id ? item : one));
}

/** The list with the next page added. An item earned meanwhile can shift the pages: none shows twice. */
export function appended(items: FeedItem[], page: FeedItem[]): FeedItem[] {
  const listed = new Set(items.map((item) => item.id));
  return [...items, ...page.filter((item) => !listed.has(item.id))];
}

/** The games that match your profile, for the main sport: the feed follows it, as the rest of Home does. */
export function gamesFor(games: OpenGame[], mainSport: string): OpenGame[] {
  return mainSport === "all" ? games : games.filter((game) => game.sportId === mainSport);
}

/** "Cheer 12", as in the prototype. */
export function cheerLabel(cheers: number, t: Texts): string {
  return format(t.cheer, { n: cheers });
}
