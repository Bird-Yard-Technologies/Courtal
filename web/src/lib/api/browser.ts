import { sessionFetch } from "../session";
import { createApiClient, type ApiClient } from "./client";
import { csrfHeadersFor } from "./csrf";

export { CSRF_COOKIE, CSRF_HEADER } from "./csrf";

let client: ApiClient | undefined;

/**
 * The API client in the browser. Requests go to the website's own /api path, with the session cookie.
 * When the session has run out, a call gets a new one and is made again (src/lib/session.ts).
 */
export function browserApi(): ApiClient {
  if (!client) {
    client = createApiClient("", sessionFetch());
    client.use({
      onRequest({ request }) {
        // What the server writes, such as a game's title, is in the language of the page (COURTAL-321).
        const language = document.documentElement.lang;
        if (language && !request.headers.has("Accept-Language"))
          request.headers.set("Accept-Language", language);
        return request;
      },
    });
  }
  return client;
}

/**
 * The header every request that changes data sends: the CSRF cookie's value. The first time, it asks the
 * backend for the cookie. Returns no header when the backend sets none (the mock server, for example).
 */
export function csrfHeaders(api: ApiClient = browserApi()): Promise<Record<string, string>> {
  return csrfHeadersFor(api);
}
