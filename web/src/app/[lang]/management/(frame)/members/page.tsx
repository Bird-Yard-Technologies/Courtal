import type { Metadata } from "next";

import { MembersScreen } from "@/features/management/members/MembersScreen";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).members.title };
}

// The members and their "abonament" (COURTAL-299).
export default function MembersPage() {
  return <MembersScreen />;
}
