import type { Page } from "@playwright/test";

/*
 * A finger on the screen, for the Find a match hour grid. Playwright only taps, so drags are made here:
 * - in Chromium with real touch input through the DevTools protocol, which the browser turns into touch
 *   events and gestures as it would on an Android phone;
 * - in WebKit, which has no such protocol in Playwright, by dispatching touch events on the element under
 *   the finger, as Safari would (the browser itself does not scroll for these).
 * Neither is a real phone: drags are still tried by hand on an iPhone and an Android phone (E11-S7).
 */

type Point = { x: number; y: number };

const STEPS = 4;

/** Points between two points, so a move arrives as several touchmove events, as from a finger. */
function path(points: Point[]): Point[] {
  const out: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    for (let s = 1; s <= STEPS; s++) {
      out.push({ x: a.x + ((b.x - a.x) * s) / STEPS, y: a.y + ((b.y - a.y) * s) / STEPS });
    }
  }
  return out;
}

/** `second`: a second finger that lands there before both lift. */
async function cdpTouch(page: Page, points: Point[], holdMs: number, second?: Point) {
  const cdp = await page.context().newCDPSession(page);
  const [first, ...rest] = points;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...first, id: 0 }] });
  if (holdMs) await page.waitForTimeout(holdMs);
  for (const p of rest) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...p, id: 0 }] });
  }
  if (second) {
    const last = points[points.length - 1];
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { ...last, id: 0 },
        { ...second, id: 1 },
      ],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

async function syntheticTouch(page: Page, points: Point[], holdMs: number, second?: Point) {
  const send = (
    type: string,
    point: Point,
    { ended = false, other }: { ended?: boolean; other?: Point } = {},
  ) =>
    page.evaluate(
      ({ type, point, ended, other }) => {
        const w = window as unknown as { __finger?: EventTarget };
        if (type === "touchstart" && !other) {
          w.__finger = document.elementFromPoint(point.x, point.y) ?? document.body;
        }
        const target = w.__finger!;
        // WebKit in Playwright cannot construct Touch objects, so the event carries plain ones with the
        // fields the grid reads.
        const touch = { identifier: 1, target, clientX: point.x, clientY: point.y };
        const added = other && { identifier: 2, target, clientX: other.x, clientY: other.y };
        const down = ended ? [] : added ? [touch, added] : [touch];
        const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
        Object.defineProperties(event, {
          touches: { value: down },
          targetTouches: { value: down },
          changedTouches: { value: [added || touch] },
        });
        target.dispatchEvent(event);
      },
      { type, point, ended, other },
    );
  const [first, ...rest] = points;
  const last = points[points.length - 1];
  await send("touchstart", first);
  if (holdMs) await page.waitForTimeout(holdMs);
  for (const p of rest) await send("touchmove", p);
  if (second) await send("touchstart", last, { other: second });
  await send("touchend", last, { ended: true });
}

function touch(page: Page, browserName: string, points: Point[], holdMs = 0, second?: Point) {
  return browserName === "chromium"
    ? cdpTouch(page, points, holdMs, second)
    : syntheticTouch(page, points, holdMs, second);
}

/** A finger that goes down on the first point, passes through the others and lifts on the last. */
export function fingerDrag(page: Page, browserName: string, points: Point[]) {
  return touch(page, browserName, path(points));
}

/** A finger that drags through the points, then a second finger that lands on `second`; both lift. */
export function fingerDragThenSecondFinger(page: Page, browserName: string, points: Point[], second: Point) {
  return touch(page, browserName, path(points), 0, second);
}

/** A finger that holds still on `from` long enough to start selecting, then drags to `to`. */
export function fingerHoldAndDrag(page: Page, browserName: string, from: Point, to: Point) {
  return touch(page, browserName, path([from, to]), 600);
}
