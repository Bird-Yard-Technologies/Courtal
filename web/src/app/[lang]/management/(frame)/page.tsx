import type { Metadata } from "next";

import { Page } from "@/features/management/ManagementFrame";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).management.bookings };
}

// The day view comes here (COURTAL-237).
export default async function BookingsPage() {
  const t = await getMessages();
  return (
    <Page title={t.management.bookings}>
      <p>{t.comingSoon.body}</p>
    </Page>
  );
}
