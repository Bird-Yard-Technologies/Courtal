import type { Metadata } from "next";

import { SessionKeeper } from "@/features/auth/SessionKeeper";
import { TeamDashboard } from "@/features/team/TeamDashboard";
import { getMessages } from "@/i18n/server";

// The Courtal team's dashboard (COURTAL-258): courtal.ro/team. It needs an account (src/lib/session-paths.ts),
// and only the team gets the numbers: the backend answers 403 to anyone else. Never indexed.
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).team.title, robots: { index: false, follow: false } };
}

export default function TeamPage() {
  return (
    <>
      <SessionKeeper />
      <TeamDashboard />
    </>
  );
}
