import { MapBackground } from "@/components/shell";
import { HomeScreen } from "@/features/home/HomeScreen";
import { getLanguage } from "@/i18n/server";
import { homeReference } from "@/lib/reference/seed";

export default async function HomePage() {
  const language = await getLanguage();
  return (
    <>
      <MapBackground tone="light" />
      <HomeScreen reference={homeReference(language)} />
    </>
  );
}
