import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";

import "./globals.css";

// Outfit (SIL Open Font License). next/font downloads it when the site is built and serves it from the
// website itself, so browsers never contact Google.
const outfit = Outfit({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "Courtal",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
  themeColor: "#FAFAF7",
};

// The language and the `lang` attribute per request arrive with the i18n setup in COURTAL-46 (E1-S6).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={outfit.variable}>
      <body>{children}</body>
    </html>
  );
}
