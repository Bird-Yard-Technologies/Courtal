import type { Metadata } from "next";

import { profileReference } from "@/features/profile/reference";
import { ProfileScreen } from "@/features/profile/ProfileScreen";
import { getLanguage, getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).tabs.profile };
}

export default async function ProfilePage() {
  const language = await getLanguage();
  return <ProfileScreen reference={profileReference(language)} />;
}
