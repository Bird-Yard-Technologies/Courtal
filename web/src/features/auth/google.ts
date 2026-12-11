/*
 * Google's own sign-in button (Google Identity Services). The backend takes the ID token the button gives
 * (`POST /api/v1/auth/google`). Google's script is loaded only once a sign-in sheet opens, so a visitor who
 * only looks at Welcome never contacts Google.
 */

/** The OAuth client id from Google Cloud. Public: every browser sees it. Empty when it is not set. */
export const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();

export const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";

/** How long to wait for Google's script before showing that Google sign-in is not available. */
const LOAD_TIMEOUT_MS = 10_000;

/** The height of Google's "large" button, and the widths it can be asked for. */
export const GOOGLE_BUTTON_HEIGHT = 40;
const GOOGLE_MIN_WIDTH = 200;
const GOOGLE_MAX_WIDTH = 400;

export type GoogleButtonText = "continue_with" | "signin_with";

type GoogleButtonOptions = {
  type: "standard";
  theme: "outline";
  size: "large";
  shape: "rectangular";
  logo_alignment: "center";
  text: GoogleButtonText;
  width: number;
  locale: string;
};

type GoogleId = {
  initialize(options: { client_id: string; callback: (answer: { credential?: string }) => void }): void;
  renderButton(parent: HTMLElement, options: GoogleButtonOptions): void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let loading: Promise<GoogleId | null> | null = null;
let listener: ((idToken: string) => void) | null = null;

/**
 * Loads Google's script and sets it up, once. `null` when it cannot be used: no client id, or the script
 * did not load (offline, or blocked by the browser). A failed load is tried again the next time.
 *
 * `language` is the page's: Google draws the button's text from the script, and without `hl` it picks a
 * language itself, from where the visitor seems to be.
 */
export function loadGoogle(language: string, clientId: string = GOOGLE_CLIENT_ID): Promise<GoogleId | null> {
  if (!clientId) return Promise.resolve(null);
  loading ??= new Promise<GoogleId | null>((resolve) => {
    const script = document.createElement("script");
    const giveUp = () => {
      clearTimeout(timer);
      script.remove();
      loading = null;
      resolve(null);
    };
    const timer = setTimeout(giveUp, LOAD_TIMEOUT_MS);
    script.src = `${GOOGLE_SCRIPT}?hl=${encodeURIComponent(language)}`;
    script.async = true;
    script.onerror = giveUp;
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (!id) return giveUp();
      clearTimeout(timer);
      id.initialize({
        client_id: clientId,
        callback: (answer) => {
          if (answer.credential) listener?.(answer.credential);
        },
      });
      resolve(id);
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Who gets the ID token when the person has chosen their Google account: the open sheet. */
export function onGoogleCredential(handler: (idToken: string) => void): () => void {
  listener = handler;
  return () => {
    if (listener === handler) listener = null;
  };
}

/**
 * The width to ask Google for, so that the button, once scaled up to `height`, is as wide as `boxWidth`.
 * Google's button is 40 px high and 200 to 400 px wide.
 */
export function googleWidth(boxWidth: number, height: number): number {
  const scale = height / GOOGLE_BUTTON_HEIGHT;
  return Math.min(GOOGLE_MAX_WIDTH, Math.max(GOOGLE_MIN_WIDTH, Math.round(boxWidth / scale)));
}

/**
 * How much to scale Google's button: up to the height of the other buttons, and never wider than the box.
 * Google allows scaling its button as long as its proportions stay.
 */
export function googleScale(
  box: { width: number; height: number },
  button: { width: number; height: number },
) {
  if (!button.width || !button.height || !box.width || !box.height) return 1;
  return Math.min(box.height / button.height, box.width / button.width);
}

/** In tests: forget the loaded script. */
export function resetGoogle() {
  loading = null;
  listener = null;
}
