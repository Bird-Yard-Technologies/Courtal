import { OrganiseSheet } from "@/features/organise/OrganiseSheet";
import { ShareSheet } from "@/features/share/ShareSheet";
import { AppShell } from "@/components/shell";
import { getLanguage } from "@/i18n/server";
import { organiseReference, shareReference } from "@/lib/reference/seed";

// The four tabs. They will need an account: E2-S9 sends signed-out visitors to Welcome from src/proxy.ts.
// The sheets that open from more than one tab live here, so they open on top of whichever tab is showing.
export default async function AppLayout({ children }: LayoutProps<"/[lang]">) {
  const language = await getLanguage();
  return (
    <AppShell>
      {children}
      <OrganiseSheet reference={organiseReference(language)} />
      <ShareSheet reference={shareReference(language)} />
    </AppShell>
  );
}
