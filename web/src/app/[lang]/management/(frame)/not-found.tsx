import Link from "next/link";

import { Page } from "@/features/management/ManagementFrame";
import { getMessages } from "@/i18n/server";

export default async function ManagementNotFound() {
  const t = await getMessages();
  return (
    <Page title={t.notFound.title}>
      <p>{t.notFound.body}</p>
      <Link href="/" data-small-target-ok>
        {t.management.backToBookings}
      </Link>
    </Page>
  );
}
