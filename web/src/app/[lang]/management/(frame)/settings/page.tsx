import type { Metadata } from "next";

import { Page } from "@/features/management/ManagementFrame";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).management.settings };
}

// The courts come here (COURTAL-241).
export default async function SettingsPage() {
  const t = await getMessages();
  return (
    <Page title={t.management.settings}>
      <p>{t.comingSoon.body}</p>
    </Page>
  );
}
