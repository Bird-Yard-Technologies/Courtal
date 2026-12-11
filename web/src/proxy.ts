import { NextResponse, type NextRequest } from "next/server";

import { isLanguage, pickLanguage } from "@/lib/language";
import {
  needsAccount,
  SESSION_COOKIE,
  SIGNED_IN_COOKIE,
  SIGNED_IN_MAX_AGE,
  welcomeAddress,
} from "@/lib/session-paths";

/**
 * Runs on the server before every page.
 *
 * Language (decision D4): every page is served in the browser's language while the addresses stay the
 * same in both. /games is rewritten to /ro/games or /en/games from the `Accept-Language` header, so the
 * first page arrives in the right language, and a link sent to a friend opens in theirs.
 *
 * Session (E2-S9): the pages that need an account send signed-out visitors to Welcome, which remembers
 * the page they wanted. A visitor counts as signed in with either cookie:
 * - `courtal_session`, the backend's access token, which lasts about 15 minutes;
 * - `courtal_signed_in`, the website's own note that this browser signed in. The refresh cookie is only
 *   sent to /api/v1/auth, so it never reaches a page; with this note the page opens and the browser
 *   refreshes the session itself (src/lib/session.ts).
 *
 * Neither cookie is checked here: this only decides which page to show. The pages hold no personal data,
 * and the backend checks the session on every API call.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const named = pathname.split("/")[1];
  const language = isLanguage(named) ? named : null;
  const session = request.cookies.has(SESSION_COOKIE);
  const tab = needsAccount(pathname);

  if (tab && !session && !request.cookies.has(SIGNED_IN_COOKIE)) {
    const welcome = welcomeAddress(`${pathname}${search}`, language ? { language } : {});
    return NextResponse.redirect(new URL(welcome, request.url));
  }

  let response: NextResponse;
  if (language) {
    // Addresses that already name a language (/en/games) are served as they are.
    response = NextResponse.next();
  } else {
    const url = request.nextUrl.clone();
    url.pathname = `/${pickLanguage(request.headers.get("accept-language"))}${pathname === "/" ? "" : pathname}`;
    response = NextResponse.rewrite(url);
  }

  // Set by the server each time, so the note lasts as long as the person keeps coming back: browsers
  // shorten the life of cookies set from scripts. Not on Welcome: a session that just ended there must
  // stay forgotten, even while its access token's cookie is still around.
  if (tab && session) {
    response.cookies.set(SIGNED_IN_COOKIE, "1", {
      path: "/",
      maxAge: SIGNED_IN_MAX_AGE,
      sameSite: "lax",
      secure: (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https"),
    });
  }
  return response;
}

export const config = {
  // Not the API or the chat's live connection (forwarded to the backend in next.config.ts), Next's own
  // files, or files such as icon.svg.
  matcher: ["/((?!api/|ws$|_next/|_vercel/|.*\\.[^/]+$).*)"],
};
