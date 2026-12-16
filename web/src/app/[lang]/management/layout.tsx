import type { Metadata } from "next";

import { Theme } from "@/features/management/ui";

// The venue calendar (decision D31). src/proxy.ts shows these pages on management.courtal.ro, at
// addresses without /management, and nowhere else. They are for venues only, so never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function ManagementLayout({ children }: LayoutProps<"/[lang]/management">) {
  return <Theme>{children}</Theme>;
}
