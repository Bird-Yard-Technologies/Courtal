import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { galleryEnabled } from "./catalogue";

// The component gallery: a tool for the team and the agents to check every component against the kit, not
// a product screen. It is in English, served only in development or in a build made with
// COURTAL_GALLERY=on (the Playwright tests do this), and never indexed.
export const metadata: Metadata = {
  title: { default: "Gallery", template: "%s | Gallery" },
  robots: { index: false, follow: false },
};

export default function GalleryLayout({ children }: LayoutProps<"/[lang]/gallery">) {
  if (!galleryEnabled()) notFound();
  return <div lang="en">{children}</div>;
}
