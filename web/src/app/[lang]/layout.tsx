import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";

import { HydrationMark } from "@/components/shell/HydrationMark";
import { I18nProvider } from "@/i18n/client";
import { getLanguage, getMessages } from "@/i18n/server";
import { LANGUAGES } from "@/lib/language";

import "../globals.css";

// Outfit (SIL Open Font License). next/font downloads it when the site is built and serves it from the
// website itself, so browsers never contact Google.
const outfit = Outfit({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-outfit",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getMessages();
  return { title: { default: t.metadata.title, template: `%s | ${t.metadata.title}` } };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
  themeColor: "#FAFAF7",
};

/** Both languages are built ahead; the proxy picks one per visitor (see src/proxy.ts). */
export function generateStaticParams() {
  return LANGUAGES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const language = await getLanguage();
  return (
    <html lang={language} className={outfit.variable}>
      <body>
        <I18nProvider language={language} messages={await getMessages()}>
          {children}
        </I18nProvider>
        <HydrationMark />
      </body>
    </html>
  );
}
