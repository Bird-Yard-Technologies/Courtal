import { expect, type Page } from "@playwright/test";

export type LayoutCheckOptions = {
  /** The smallest tap target, in CSS px. AGENTS.md section 4: 44. */
  minTarget?: number;
  /** Check only this element and what is inside it, such as an open sheet: `dialog[open]`. */
  within?: string;
};

/**
 * The layout check every screen test calls (AGENTS.md section 7). It fails with a list of problems when:
 * - the page scrolls sideways, or an element sticks out of the viewport (horizontal scrollers excepted);
 * - a control cannot be seen in full: once scrolled as close to the middle of the screen as the page
 *   allows, something else, such as a fixed bottom bar, covers it;
 * - a control is smaller than 44 x 44 px.
 *
 * Opt-outs, each to be justified in the pull request:
 * - `data-small-target-ok` on a control that may be smaller (an inline text link, for example);
 * - `data-layout-ignore` on an element whose subtree is not checked.
 */
export async function expectLayoutOk(page: Page, options: LayoutCheckOptions = {}) {
  const minTarget = options.minTarget ?? 44;

  const problems = await page.evaluate(
    async ({ min, within }) => {
      const found: string[] = [];
      // A sheet that is still opening is a little smaller than it will be: wait for what ends by itself.
      const ending = document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
      await Promise.race([
        Promise.allSettled(ending.map((animation) => animation.finished)),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
      const root = document.documentElement;
      const viewportWidth = root.clientWidth;
      const viewportHeight = window.innerHeight;

      const describe = (el: Element) => {
        const id = el.id ? `#${el.id}` : "";
        const label = el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().slice(0, 40);
        return `<${el.tagName.toLowerCase()}${id}>${label ? ` "${label}"` : ""}`;
      };
      const isShown = (el: Element) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.opacity !== "0";
      };
      const insideHorizontalScroller = (el: Element) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(p).overflowX)) return true;
        }
        return false;
      };
      const insideFixedChrome = (el: Element) => {
        for (let p: Element | null = el; p; p = p.parentElement) {
          if (["fixed", "sticky"].includes(getComputedStyle(p).position)) return true;
        }
        return false;
      };
      const scope = within ? document.querySelector(within) : document.body;
      if (!scope) return [`Nothing matches ${within}.`];
      const ignored = (el: Element) => !!el.closest("[data-layout-ignore]");

      // 1. Nothing scrolls sideways or sticks out.
      if (root.scrollWidth > viewportWidth + 1) {
        found.push(`The page scrolls sideways: ${root.scrollWidth}px wide in a ${viewportWidth}px viewport.`);
      }
      for (const el of Array.from(scope.querySelectorAll("*"))) {
        if (ignored(el) || !isShown(el) || insideHorizontalScroller(el)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.left < -1 || rect.right > viewportWidth + 1) {
          found.push(
            `Sticks out of the viewport (${Math.round(rect.left)} to ${Math.round(rect.right)}px): ${describe(el)}`,
          );
        }
      }

      // 2 and 3. Every control can be seen in full and is big enough to tap.
      const controls = scope.querySelectorAll(
        [
          "a[href]",
          "button",
          "input:not([type=hidden])",
          "select",
          "textarea",
          "summary",
          "[role=button]",
          "[role=link]",
          "[role=tab]",
          "[role=switch]",
          "[role=checkbox]",
          "[role=radio]",
          "[tabindex]:not([tabindex='-1'])",
        ].join(","),
      );
      for (const el of Array.from(controls)) {
        if (ignored(el) || !isShown(el)) continue;

        const size = el.getBoundingClientRect();
        if (!el.hasAttribute("data-small-target-ok") && (size.width < min - 0.5 || size.height < min - 0.5)) {
          found.push(
            `Tap target smaller than ${min}px (${Math.round(size.width)} x ${Math.round(size.height)}): ${describe(el)}`,
          );
        }

        if (insideFixedChrome(el)) continue;
        el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        // Gone meanwhile: a row's arrow leaves once the row was scrolled to its end, to look at the cards in it.
        if (!el.isConnected) continue;
        const outside = () => {
          const rect = el.getBoundingClientRect();
          return rect.height <= viewportHeight && (rect.top < -1 || rect.bottom > viewportHeight + 1);
        };
        if (outside()) {
          // The page may have grown right after the scroll, as below: look once more.
          await new Promise((resolve) => setTimeout(resolve, 250));
          el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
          await new Promise((resolve) => requestAnimationFrame(resolve));
          if (el.isConnected && outside()) found.push(`Cannot be scrolled fully into view: ${describe(el)}`);
          continue;
        }
        const covering = () => {
          const now = el.getBoundingClientRect();
          const x = now.left + now.width / 2;
          for (const y of [now.top + 2, now.top + now.height / 2, now.bottom - 2]) {
            if (y < 0 || y > viewportHeight) continue;
            const hit = document.elementFromPoint(x, y);
            if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) return hit;
          }
          return null;
        };
        if (covering()) {
          // The page may still have been growing, a photo loading above it: look once more where it is now.
          await new Promise((resolve) => setTimeout(resolve, 250));
          el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const still = el.isConnected ? covering() : null;
          if (still) found.push(`Hidden under ${describe(still)}: ${describe(el)}`);
        }
      }

      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      return found;
    },
    { min: minTarget, within: options.within },
  );

  expect(problems, `Layout problems:\n${problems.join("\n")}`).toEqual([]);
}

/** The words inside the element that are broken over two lines, for large text (COURTAL-321). */
export function brokenWords(page: Page, within: string): Promise<string[]> {
  return page.locator(within).evaluate((root) => {
    const broken: string[] = [];
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      for (const word of (node.textContent ?? "").matchAll(/[\p{L}\p{N}]+/gu)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        // A word cut short with "..." has two boxes too, on one line.
        const lines = new Set(
          Array.from(range.getClientRects(), (box) => (box.width > 0 ? Math.round(box.top) : null)),
        );
        lines.delete(null);
        if (lines.size > 1) broken.push(word[0]);
      }
    }
    return broken;
  });
}
