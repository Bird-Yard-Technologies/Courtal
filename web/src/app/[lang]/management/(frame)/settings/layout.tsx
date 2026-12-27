import type { ReactNode } from "react";

import { Page } from "@/features/management/ManagementFrame";
import { SettingsNav } from "@/features/management/settings/SettingsNav";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <Page>
      <SettingsNav />
      {children}
    </Page>
  );
}
