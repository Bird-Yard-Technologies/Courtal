import type { Metadata } from "next";

import { PlayersSettings } from "@/features/management/settings/PlayersSettings";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).venueSettings.forPlayers };
}

// WhatsApp, the app and the booking rules (COURTAL-242).
export default async function PlayersPage() {
  return (
    <>
      <h1>{(await getMessages()).venueSettings.forPlayers}</h1>
      <PlayersSettings />
    </>
  );
}
