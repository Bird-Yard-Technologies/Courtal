import type { Metadata } from "next";

import { CourtsScreen } from "@/features/courts/CourtsScreen";
import { getLanguage, getMessages } from "@/i18n/server";
import { homeReference } from "@/lib/reference/seed";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).tabs.courts };
}

export default async function CourtsPage() {
  const language = await getLanguage();
  return <CourtsScreen reference={homeReference(language)} />;
}
