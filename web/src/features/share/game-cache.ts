import type { components } from "@/lib/api/schema";

export type Game = components["schemas"]["Game"];

/**
 * Games the organiser just created, so the Share sheet shows the game at once instead of loading it
 * again. After a reload the Share sheet loads it from the API.
 */
const games = new Map<string, Game>();

export function rememberGame(game: Game) {
  games.set(game.id, game);
}

export function recalledGame(id: string): Game | undefined {
  return games.get(id);
}
