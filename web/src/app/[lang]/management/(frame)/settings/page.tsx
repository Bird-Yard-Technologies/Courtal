import type { Metadata } from "next";

import { Page } from "@/features/management/ManagementFrame";
import { CourtsSettings } from "@/features/management/settings/CourtsSettings";
import { getLanguage, getMessages } from "@/i18n/server";
import { organiseReference } from "@/lib/reference/seed";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).management.settings };
}

// The courts (COURTAL-241).
export default async function SettingsPage() {
  const t = await getMessages();
  const sports = organiseReference(await getLanguage()).sports.map(({ id, label }) => ({ id, label }));
  return (
    <Page title={t.venueSettings.courts}>
      <CourtsSettings sports={sports} />
    </Page>
  );
}
