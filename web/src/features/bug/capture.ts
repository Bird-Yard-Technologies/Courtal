import { imageOk } from "./report";

/*
 * The picture of the page for a bug report.
 *
 * A website cannot take a screenshot by itself, so the page is copied into an SVG image and drawn on a
 * canvas (the modern-screenshot library does the copying). The browser draws that image itself, so it
 * looks like the page, except for the blur of glass in Safari.
 *
 * It happens in two steps, because the page must be copied before the report sheet covers it:
 *   1. `snapshot()` copies the page, in about a third of a second. The sheet opens after it.
 *   2. The function it returns draws the copy and gives the JPEG, while the person fills the form in.
 */

/** Draws a copied page. Gives null when the browser cannot. */
export type Snapshot = () => Promise<Blob | null>;

type Library = typeof import("modern-screenshot");
let library: Promise<Library> | undefined;

/** Loads the library, once. Called ahead of the first tap, so the tap does not wait for the network. */
export function loadCapture(): Promise<Library> {
  if (!library) {
    library = import("modern-screenshot");
    // A failed download is tried again the next time.
    library.catch(() => {
      library = undefined;
    });
  }
  return library;
}

function within<T>(ms: number, work: Promise<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), ms);
    work.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        window.clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/**
 * Makes the copy look like the screen.
 *
 * - **Open sheets** are modal dialogs, which the browser draws above everything else. In the copy they
 *   are ordinary elements, so they go to the end of the page, on top, in the order they opened.
 * - **A scrolled page:** the copy starts at the top of the page, so its content moves up by as much as the
 *   page was scrolled. The tab bar and the sheets keep their place.
 */
function arrange(root: HTMLElement, modal: readonly boolean[], scrollX: number, scrollY: number) {
  const body = root.querySelector("body");
  if (!body) return;
  // The library moves a scrolled element's content with a transform, which would move the tab bar too.
  body.style.transform = "";
  if (scrollX || scrollY) {
    body.style.position = "relative";
    body.style.left = `${-scrollX}px`;
    body.style.top = `${-scrollY}px`;
  }
  const dialogs = Array.from(root.querySelectorAll<HTMLElement>("dialog[open]")).filter((_, i) => modal[i]);
  // A covered sheet is under the one that covers it.
  dialogs.sort((a, b) => Number(b.hasAttribute("data-covered")) - Number(a.hasAttribute("data-covered")));
  dialogs.forEach((dialog, i) => {
    dialog.style.zIndex = String(2147483000 + i);
    body.append(dialog);
  });
}

function isModal(dialog: Element): boolean {
  try {
    return dialog.matches(":modal");
  } catch {
    return true;
  }
}

/**
 * How long the copy waits for any one image or font. Before it starts, the library waits for every image
 * on the page, and a lazy one below the fold never loads by itself: without a limit the copy would take
 * 30 seconds, and the report would go without a screenshot.
 */
const RESOURCE_WAIT_MS = 1000;

/**
 * Whether an element goes into the copy. An image that has not loaded shows nothing on screen, so it is
 * left out rather than fetched again.
 */
export function copied(node: Node): boolean {
  return !(node instanceof HTMLImageElement) || node.complete;
}

async function copyPage(): Promise<string> {
  const { domToForeignObjectSvg } = await loadCapture();
  const { scrollX, scrollY } = window;
  const modal = Array.from(document.querySelectorAll("dialog[open]")).map(isModal);
  const svg = await domToForeignObjectSvg(document.documentElement, {
    width: window.innerWidth,
    height: window.innerHeight,
    features: { restoreScrollPosition: true },
    filter: copied,
    timeout: RESOURCE_WAIT_MS,
    onCloneNode: (cloned) => arrange(cloned as HTMLElement, modal, scrollX, scrollY),
  });
  return (
    new XMLSerializer()
      .serializeToString(svg)
      // Characters XML does not allow would make the image unreadable.
      .replace(/[\u0000-\u0008\v\f\u000E-\u001F\uD800-\uDFFF￾￿]/gu, "")
  );
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function draw(xml: string, width: number, height: number, scale: number): Promise<Blob | null> {
  const image = new Image();
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("The copy of the page could not be read"));
  });
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await loaded;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) return null;
  const paint = () => {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  };
  paint();
  // Safari and Firefox draw the photos and the font inside such an image only on a later try.
  for (let i = 0; i < 2; i++) {
    await wait(100);
    paint();
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob && imageOk(blob) ? blob : null;
}

/**
 * Copies the page as it is now. Gives the function that draws it, or null when the page could not be
 * copied in time: the form then offers to choose an image instead.
 */
export async function snapshot(limitMs = 2500): Promise<Snapshot | null> {
  if (typeof window === "undefined") return null;
  const width = window.innerWidth;
  const height = window.innerHeight;
  // Twice the size at most: sharp enough to read, and small enough to send over a phone's connection.
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const xml = await within(limitMs, copyPage());
  if (!xml) return null;
  return async () => (await within(8000, draw(xml, width, height, scale))) ?? null;
}
