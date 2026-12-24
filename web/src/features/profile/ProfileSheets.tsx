import { LevelSheet } from "@/features/level/LevelSheet";
import type { Language } from "@/lib/language";

import { PhotoSheet } from "./PhotoSheet";
import { AddSportSheet, NameSheet, PositionSheet } from "./ProfileSheetsClient";
import { profileReference } from "./reference";

/** The Profile tab's sheets, mounted in the app layout: changing your name, adding a sport, its level and position. */
export function ProfileSheets({ language }: { language: Language }) {
  const reference = profileReference(language);
  return (
    <>
      <NameSheet />
      <PhotoSheet />
      <AddSportSheet reference={reference} />
      <PositionSheet reference={reference} />
      <LevelSheet sports={reference.sports} />
    </>
  );
}
