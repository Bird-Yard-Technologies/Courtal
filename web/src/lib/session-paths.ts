import { isLanguage } from "./language";

/*
 * Which pages need an account, and where a person goes back to after signing in. Used on the server
 * (src/proxy.ts) and in the browser (src/lib/session.ts), so it uses nothing from either.
 */

/** The backend's session cookie: the access token, httpOnly, gone after about 15 minutes. */
export const SESSION_COOKIE = "courtal_session";

/**
 * The website's own cookie: "this browser is signed in". It holds no secret. The backend's refresh cookie
 * is only sent to /api/v1/auth, so pages cannot see it; this one tells them that a session can probably
 * be refreshed, long after the access token ran out.
 */
export const SIGNED_IN_COOKIE = "courtal_signed_in";

/** 400 days, the longest a browser keeps a cookie. The refresh token decides when the session ends. */
export const SIGNED_IN_MAX_AGE = 400 * 24 * 60 * 60;

/** Where signed-out visitors are sent. */
export const WELCOME_PATH = "/welcome";

/** The Welcome page's parameter for the page to return to: /welcome?next=%2Fgames. */
export const NEXT_PARAM = "next";

/** The Welcome page's parameter for why you are there: /welcome?session=expired. */
export const SESSION_PARAM = "session";
export const SESSION_EXPIRED = "expired";

/** The Welcome back sheet's name in the URL: /welcome?sheet=signin. */
export const SIGN_IN_SHEET = "signin";

/**
 * The pages that need an account: the four tabs, the folders under src/app/[lang]/(app), and the team's
 * dashboard (COURTAL-258).
 */
const ACCOUNT_PAGES = ["/games", "/courts", "/profile", "/team"];

/** A page's path without the language in front: /en/games is /games, /ro is /. */
export function withoutLanguage(pathname: string): string {
  const [, first, ...rest] = pathname.split("/");
  if (!isLanguage(first)) return pathname;
  return `/${rest.join("/")}`;
}

/** Whether a page needs an account. Welcome, the reset page, invite pages and the gallery do not. */
export function needsAccount(pathname: string): boolean {
  const path = withoutLanguage(pathname).replace(/\/+$/, "") || "/";
  return path === "/" || ACCOUNT_PAGES.some((page) => path === page || path.startsWith(`${page}/`));
}

const ORIGIN = "https://courtal.invalid";

/**
 * The page to return to after signing in, from the `next` parameter: a path on this website, or `null`.
 * Anything that could lead to another website is refused, and so are Welcome itself and the API.
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || value.length > 2000) return null;
  // One slash at the start, and nothing a browser could read as another host: //host, /\host, tabs.
  if (!/^\/(?![/\\])/.test(value) || /[\\\u0000-\u001f\u007f]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value, ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== ORIGIN) return null;
  const path = withoutLanguage(url.pathname);
  if (path === WELCOME_PATH || path.startsWith(`${WELCOME_PATH}/`) || path.startsWith("/api/")) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The address of Welcome that remembers the page to return to. */
export function welcomeAddress(
  next: string | null,
  options: { expired?: boolean; language?: string } = {},
): string {
  const parts: string[] = [];
  if (options.expired) parts.push(`${SESSION_PARAM}=${SESSION_EXPIRED}`);
  const back = safeNext(next);
  if (back && back !== "/") parts.push(`${NEXT_PARAM}=${encodeURIComponent(back)}`);
  // The Welcome back sheet opens at once when the session ran out: the person already has an account.
  if (options.expired) parts.push(`sheet=${SIGN_IN_SHEET}`);
  const prefix = options.language ? `/${options.language}` : "";
  return `${prefix}${WELCOME_PATH}${parts.length ? `?${parts.join("&")}` : ""}`;
}
