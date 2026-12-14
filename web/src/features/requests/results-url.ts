"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

/*
 * The results of a request are a state of Home, in the URL as `/?request={requestId}`, so a reload keeps
 * them, the back button returns to Home and the Home tab leaves them.
 */
export const REQUEST_PARAM = "request";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOME = /^\/(en|ro)?\/?$/;

/** Whether the page showing is Home, where the results live. */
export function onHome(pathname: string = window.location.pathname): boolean {
  return HOME.test(pathname);
}

/** The address of a request's results on Home. */
export function resultsHref(id: string): string {
  return `/?${REQUEST_PARAM}=${id}`;
}

/** Whether the page showing is already this request's results. */
export function showsResults(id: string): boolean {
  return onHome() && new URLSearchParams(window.location.search).get(REQUEST_PARAM) === id;
}

/**
 * Reads the request in the URL and tells Home, null when there is none. It renders nothing. It must sit
 * inside a Suspense boundary, because the URL's parameters are only known in the browser.
 */
export function RequestParam({ onChange }: { onChange: (id: string | null) => void }) {
  const value = useSearchParams().get(REQUEST_PARAM);
  const id = value && ID.test(value) ? value : null;
  useEffect(() => {
    onChange(id);
  }, [id, onChange]);
  return null;
}
