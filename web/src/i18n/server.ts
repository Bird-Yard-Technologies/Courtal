import "server-only";

import { lang } from "next/root-params";
import { notFound } from "next/navigation";

import { isLanguage, type Language } from "@/lib/language";

import { messagesFor, type Messages } from "./messages";

/** The page's language, from the /ro or /en the proxy put in front of the address. */
export async function getLanguage(): Promise<Language> {
  const value = await lang();
  if (!isLanguage(value)) notFound();
  return value;
}

/** The texts of the page's language, for Server Components. */
export async function getMessages(): Promise<Messages> {
  return messagesFor(await getLanguage());
}
