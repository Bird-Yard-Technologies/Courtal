import type { Metadata } from "next";

import { getMessages } from "@/i18n/server";

import { ComingSoon } from "../coming-soon";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).tabs.courts };
}

export default async function CourtsPage() {
  const t = await getMessages();
  return <ComingSoon title={t.courts.title} />;
}
