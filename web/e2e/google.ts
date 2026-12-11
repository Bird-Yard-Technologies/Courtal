import type { Page } from "@playwright/test";

/*
 * Stands in for Google's sign-in script, so no test ever contacts Google: it draws a 40 px high button, as
 * Google does, and hands over an ID token when it is tapped. Every test gets it through e2e/fixtures.ts; a
 * page a test makes itself calls standInForGoogle().
 */

export const GOOGLE_STAND_IN = `
  window.google = { accounts: { id: {
    initialize(options) { window.__google = options; },
    renderButton(parent, options) {
      parent.textContent = "";
      const button = document.createElement("div");
      button.setAttribute("role", "button");
      button.tabIndex = 0;
      button.textContent = options.text === "signin_with" ? "Sign in with Google" : "Continue with Google";
      button.dataset.locale = options.locale;
      const width = Math.max(200, Math.min(400, options.width));
      button.style.cssText = "display:flex;align-items:center;justify-content:center;box-sizing:border-box;" +
        "height:40px;width:" + width + "px;border:1px solid #dadce0;border-radius:4px;background:#fff;" +
        "font:500 14px sans-serif;color:#3c4043";
      button.addEventListener("click", () => window.__google.callback({ credential: "e2e-google-id-token" }));
      parent.appendChild(button);
    },
  } } };
`;

export async function standInForGoogle(page: Page) {
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: GOOGLE_STAND_IN }),
  );
}
