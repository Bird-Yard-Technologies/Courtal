import { NextResponse, type NextRequest } from "next/server";

import { isLanguage, LANGUAGE_COOKIE, pickLanguage } from "@/lib/language";
import { isManagementHost, isManagementPage, managementPage, needsAccountOn } from "@/lib/management-host";
import { policyHeader, policyOf } from "@/lib/script-policy";
import { SESSION_COOKIE, SIGNED_IN_COOKIE, SIGNED_IN_MAX_AGE, welcomeAddress } from "@/lib/session-paths";

function withPolicy(response: NextResponse, page: string) {
  response.headers.set(policyHeader(), policyOf(page));
  return response;
}

/**
 * Runs on the server before every page.
 *
 * Language (decision D4): every page is served in the browser's language while the addresses stay the
 * same in both. /games is rewritten to /ro/games or /en/games from the `Accept-Language` header, so the
 * first page arrives in the right language, and a link sent to a friend opens in theirs. A signed-in person
 * who picked a language by hand gets that one instead, from the website's own cookie (COURTAL-196).
 *
 * Session (E2-S9): the pages that need an account send signed-out visitors to Welcome, which remembers
 * the page they wanted. A visitor counts as signed in with either cookie:
 * - `courtal_session`, the backend's access token, which lasts about 15 minutes;
 * - `courtal_signed_in`, the website's own note that this browser signed in. The refresh cookie is only
 *   sent to /api/v1/auth, so it never reaches a page; with this note the page opens and the browser
 *   refreshes the session itself (src/lib/session.ts).
 *
 * Management (decision D31): management.courtal.ro shows the venue calendar's pages and nothing of the
 * Courtal app, and every other address answers as if those pages did not exist. Its sessions are its own:
 * cookies belong to one address.
 *
 * Scripts (COURTAL-293): every page is sent with the policy that says which scripts it may run.
 *
 * Neither cookie is checked here: this only decides which page to show. The pages hold no personal data,
 * and the backend checks the session on every API call.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const named = pathname.split("/")[1];
  const language = isLanguage(named) ? named : null;
  const session = request.cookies.has(SESSION_COOKIE);
  const signedIn = session || request.cookies.has(SIGNED_IN_COOKIE);
  const cookie = request.cookies.get(LANGUAGE_COOKIE)?.value;
  const chosen = signedIn && isLanguage(cookie) ? cookie : null;
  const rewrite = (page: string) => {
    const url = request.nextUrl.clone();
    const shown = language ?? chosen ?? pickLanguage(request.headers.get("accept-language"));
    url.pathname = `/${shown}${page}`;
    return withPolicy(NextResponse.rewrite(url), url.pathname);
  };

  const host = request.headers.get("host");
  const management = isManagementHost(host);
  // No page has this address, so it shows the not-found page (src/app/[lang]/[...missing]).
  if (!management && isManagementPage(pathname)) return rewrite("/not-found");

  const closed = needsAccountOn(host, pathname);

  if (closed && !signedIn) {
    const welcome = welcomeAddress(`${pathname}${search}`, language ? { language } : {});
    return NextResponse.redirect(new URL(welcome, request.url));
  }

  let response: NextResponse;
  if (management) {
    response = rewrite(managementPage(pathname));
  } else if (language) {
    // Addresses that already name a language (/en/games) are served as they are.
    response = withPolicy(NextResponse.next(), pathname);
  } else {
    response = rewrite(pathname === "/" ? "" : pathname);
  }

  // Set by the server each time, so the note lasts as long as the person keeps coming back: browsers
  // shorten the life of cookies set from scripts. Not on Welcome: a session that just ended there must
  // stay forgotten, even while its access token's cookie is still around.
  if (closed && session) {
    const scope = {
      path: "/",
      maxAge: SIGNED_IN_MAX_AGE,
      sameSite: "lax",
      secure: (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https"),
    } as const;
    response.cookies.set(SIGNED_IN_COOKIE, "1", scope);
    if (chosen) response.cookies.set(LANGUAGE_COOKIE, chosen, scope);
  }
  return response;
}

export const config = {
  // Not the API or the chat's live connection (forwarded to the backend in next.config.ts), Next's own
  // files, or files such as icon.svg.
  matcher: ["/((?!api/|ws$|_next/|_vercel/|.*\\.[^/]+$).*)"],
};
