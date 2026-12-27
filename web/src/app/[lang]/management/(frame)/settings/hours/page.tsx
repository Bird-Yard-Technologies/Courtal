import type { Metadata } from "next";

import { HoursSettings } from "@/features/management/settings/HoursSettings";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).venueSettings.hours };
}

// Opening hours and closed days (COURTAL-242).
export default async function HoursPage() {
  return (
    <>
      <h1>{(await getMessages()).venueSettings.hours}</h1>
      <HoursSettings />
    </>
  );
}
