import type { Metadata } from "next";

import { GamesScreen } from "@/features/games/GamesScreen";
import { getLanguage, getMessages } from "@/i18n/server";
import { homeReference } from "@/lib/reference/seed";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).tabs.games };
}

export default async function GamesPage() {
  const language = await getLanguage();
  return <GamesScreen reference={homeReference(language)} />;
}
