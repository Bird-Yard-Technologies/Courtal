"use client";

import { useEffect } from "react";

import { keepSessionFresh } from "@/lib/session";

/**
 * Keeps the session going while a page behind sign-in is open: a new session shortly before the access
 * token runs out, and off to Welcome when another tab signs out (src/lib/session.ts). It shows nothing.
 */
export function SessionKeeper() {
  useEffect(() => keepSessionFresh(), []);
  return null;
}
