import { NextResponse, type NextRequest } from "next/server";

import { isLanguage, pickLanguage } from "@/lib/language";

/**
 * Serves every page in the browser's language (decision D4) while the addresses stay the same in both:
 * /games is rewritten to /ro/games or /en/games on the server, from the `Accept-Language` header. The
 * first page therefore arrives in the right language, and a link sent to a friend opens in theirs.
 *
 * Pages behind sign-in will send signed-out visitors to Welcome here (E2-S9).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Addresses that already name a language (/en/games) are served as they are.
  if (isLanguage(pathname.split("/")[1])) return NextResponse.next();

  const language = pickLanguage(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${language}${pathname === "/" ? "" : pathname}`;

  // next.config.ts adds Vary: Accept-Language, so caches keep the two languages apart.
  return NextResponse.rewrite(url);
}

export const config = {
  // Not the API or the chat's live connection (forwarded to the backend in next.config.ts), Next's own
  // files, or files such as icon.svg.
  matcher: ["/((?!api/|ws$|_next/|_vercel/|.*\\.[^/]+$).*)"],
};
