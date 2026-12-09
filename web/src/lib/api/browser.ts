import { createApiClient, type ApiClient } from "./client";

/** The cookie the backend sets for CSRF protection (api/CONVENTIONS.md, "CSRF"). */
export const CSRF_COOKIE = "XSRF-TOKEN";
export const CSRF_HEADER = "X-XSRF-TOKEN";

let client: ApiClient | undefined;

/** The API client in the browser. Requests go to the website's own /api path, with the session cookie. */
export function browserApi(): ApiClient {
  client ??= createApiClient("");
  return client;
}

function readCookie(name: string, cookies: string): string | null {
  for (const part of cookies.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

/**
 * The header every request that changes data sends: the CSRF cookie's value. The first time, it asks the
 * backend for the cookie. Returns no header when the backend sets none (the mock server, for example).
 */
export async function csrfHeaders(api: ApiClient = browserApi()): Promise<Record<string, string>> {
  let token = readCookie(CSRF_COOKIE, document.cookie);
  if (!token) {
    try {
      await api.GET("/api/v1/auth/csrf");
    } catch {
      // Leave it to the request itself to fail.
    }
    token = readCookie(CSRF_COOKIE, document.cookie);
  }
  return token ? { [CSRF_HEADER]: token } : {};
}
