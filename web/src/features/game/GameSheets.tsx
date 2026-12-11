import { getLanguage } from "@/i18n/server";

import { GameSheet } from "./GameSheet";
import { PlayerSheet } from "./PlayerSheet";
import { gameSheetReference } from "./reference";

/** The game sheet and the player sheet that opens on top of it, with the seed in the page's language. */
export async function GameSheets() {
  const reference = gameSheetReference(await getLanguage());
  return (
    <>
      <GameSheet reference={reference} />
      <PlayerSheet reference={reference} />
    </>
  );
}
