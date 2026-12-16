import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Theme } from "@/features/management/ui";

import { galleryEnabled } from "../../gallery/catalogue";
import { PartsDemo } from "./parts-demo";

// Every part of the venue calendar's look, at management.localhost:3000/gallery. For the team, like
// Courtal's own gallery, and served in the same cases.
export const metadata: Metadata = { title: "Parts" };

export default function PartsPage() {
  if (!galleryEnabled()) notFound();
  return (
    <Theme>
      <PartsDemo />
    </Theme>
  );
}
