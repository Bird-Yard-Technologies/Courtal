"use client";

import { useEffect } from "react";

import { useLanguage } from "@/i18n/client";
import { followLanguage } from "@/lib/chosen-language";
import { useMe } from "@/lib/me";

/** Keeps the page in the language picked by hand, or else the account in the browser's (COURTAL-196). */
export function LanguageKeeper() {
  const shown = useLanguage();
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : undefined;
  useEffect(() => {
    if (me) void followLanguage(me, shown);
  }, [me, shown]);
  return null;
}
