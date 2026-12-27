import type { Metadata } from "next";

import { PricesSettings } from "@/features/management/settings/PricesSettings";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).venueSettings.prices };
}

// Prices by hour, day and season (COURTAL-335).
export default async function PricesPage() {
  return (
    <>
      <h1>{(await getMessages()).venueSettings.prices}</h1>
      <PricesSettings />
    </>
  );
}
