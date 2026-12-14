import { LevelSheet } from "@/features/level/LevelSheet";
import type { Language } from "@/lib/language";

import { AddSportSheet, NameSheet } from "./ProfileSheetsClient";
import { profileReference } from "./reference";

/** The Profile tab's sheets, mounted in the app layout: changing your name, adding a sport and its level. */
export function ProfileSheets({ language }: { language: Language }) {
  const reference = profileReference(language);
  return (
    <>
      <NameSheet />
      <AddSportSheet reference={reference} />
      <LevelSheet sports={reference.sports} />
    </>
  );
}
