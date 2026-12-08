"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { Language } from "@/lib/language";

import type { Messages } from "./messages";

const I18nContext = createContext<{ language: Language; messages: Messages } | null>(null);

/**
 * Gives Client Components the page's language and its texts. The root layout puts it around every page,
 * so the browser only downloads the texts of its own language.
 */
export function I18nProvider({
  language,
  messages,
  children,
}: {
  language: Language;
  messages: Messages;
  children: ReactNode;
}) {
  return <I18nContext value={{ language, messages }}>{children}</I18nContext>;
}

function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("Translations need an I18nProvider above them.");
  return value;
}

export function useLanguage(): Language {
  return useI18n().language;
}

/** The texts of the page's language, for Client Components. */
export function useMessages(): Messages {
  return useI18n().messages;
}
