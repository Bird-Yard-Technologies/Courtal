import { readCookie } from "./api/csrf";
import { browserApi, csrfHeaders } from "./api/browser";
import type { components } from "./api/schema";
import { isLanguage, LANGUAGE_COOKIE, pickLanguage, type Language } from "./language";
import { currentMe, setMe } from "./me";
import { cookieScope, navigation } from "./session";
import { SIGNED_IN_MAX_AGE, withoutLanguage } from "./session-paths";

/*
 * The language a person picked by hand (COURTAL-196). It is kept with the account (`Me.language` and
 * `Me.languageSetByHand`), so it holds on every device and in emails and notifications. The website also
 * keeps it in a cookie of its own, so src/proxy.ts sends every page in it from the first byte. Without a
 * choice there is no cookie and the browser's language decides (decision D4); signing out forgets it.
 */

type Me = components["schemas"]["Me"];

/** The language in the cookie, if any. */
function kept(): Language | null {
  const value = readCookie(LANGUAGE_COOKIE, document.cookie);
  return isLanguage(value) ? value : null;
}

/** Keeps the account's choice in this browser, or forgets an older one when the account has none. */
export function keepLanguage(me: Pick<Me, "language" | "languageSetByHand">) {
  const chosen = me.languageSetByHand ? me.language : null;
  if (chosen === kept()) return;
  document.cookie = chosen
    ? `${LANGUAGE_COOKIE}=${chosen}; Max-Age=${SIGNED_IN_MAX_AGE}; ${cookieScope()}`
    : `${LANGUAGE_COOKIE}=; Max-Age=0; ${cookieScope()}`;
}

/** The page as it is, sheets included, loaded afresh in the language it should now be in. */
function loadAgain() {
  const { pathname, search, hash } = window.location;
  const plain = withoutLanguage(pathname);
  // An address that names a language, /en/games, stays in it: the plain one follows the choice.
  if (plain === pathname) navigation.reload();
  else navigation.go(`${plain}${search}${hash}`);
}

/** Saves a language picked by hand, and shows the page in it. False when it could not be saved. */
export async function chooseLanguage(language: Language): Promise<boolean> {
  try {
    const api = browserApi();
    const { data } = await api.PATCH("/api/v1/me", {
      body: { language, languageSetByHand: true },
      headers: await csrfHeaders(api),
    });
    if (!data) return false;
    setMe(data);
    keepLanguage({ language, languageSetByHand: true });
    loadAgain();
    return true;
  } catch {
    return false;
  }
}

/** The account and language already told to the backend on this page, so a failure is not tried in a loop. */
let told = "";

/**
 * Brings the page and the account together once the account is known:
 * - with a language picked by hand, perhaps on another device, the page is shown in it;
 * - without one, the account follows the browser, so emails and notifications come in the same language as
 *   the website (decision D4).
 */
export async function followLanguage(me: Me, shown: Language): Promise<void> {
  keepLanguage(me);
  if (me.languageSetByHand) {
    const named = withoutLanguage(window.location.pathname) !== window.location.pathname;
    // Only when the cookie took: in a browser that keeps none, loading again would change nothing.
    if (me.language !== shown && !named && kept() === me.language) loadAgain();
    return;
  }
  const browser = pickLanguage(navigator.languages?.[0] ?? navigator.language);
  const key = `${me.id}:${browser}`;
  if (me.language === browser || told === key) return;
  told = key;
  try {
    const api = browserApi();
    const { data } = await api.PATCH("/api/v1/me", {
      body: { language: browser },
      headers: await csrfHeaders(api),
    });
    const now = currentMe();
    if (data && now?.id === me.id && !now.languageSetByHand) setMe({ ...now, language: data.language });
  } catch {
    // The next page tries again.
  }
}

/** For tests: forget what was told. */
export function resetFollowing() {
  told = "";
}
