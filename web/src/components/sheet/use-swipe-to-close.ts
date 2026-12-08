"use client";

import { useEffect, useRef, type PointerEvent } from "react";

/** Wider than this, sheets are side panels or dialogs, with no swipe (decision D1). */
export const DESKTOP_QUERY = "(min-width: 1024px)";

/** Swiping further than this share of the sheet's height closes it. */
const CLOSE_DISTANCE = 0.25;
/** A flick faster than this closes it too, in px per ms. */
const CLOSE_VELOCITY = 0.5;
/** Movement below this many pixels is a tap on the grabber, not a swipe. */
const TAP_SLOP = 5;

type Drag = { startY: number; dy: number; lastY: number; lastTime: number; velocity: number; height: number };

type Elements = { surface: HTMLElement | null; body: HTMLElement | null; backdrop: HTMLElement | null };

/**
 * Swipe down to close, as iOS sheets do: the sheet follows the finger, then closes if the swipe went far
 * or fast enough, and snaps back if not. It starts on the grabber (with a finger or a mouse), or anywhere
 * in the sheet's content with a finger once the content is scrolled to the top.
 */
export function useSwipeToClose(elements: () => Elements, onClose: () => void, enabled: boolean) {
  const drag = useRef<Drag | null>(null);
  const swiped = useRef(false);
  const latest = useRef({ elements, onClose });
  useEffect(() => {
    latest.current = { elements, onClose };
  });

  const isDesktop = () => window.matchMedia(DESKTOP_QUERY).matches;

  function start(y: number) {
    const { surface, backdrop } = latest.current.elements();
    if (!surface) return;
    const now = performance.now();
    drag.current = { startY: y, dy: 0, lastY: y, lastTime: now, velocity: 0, height: surface.offsetHeight };
    surface.style.transition = "none";
    if (backdrop) backdrop.style.transition = "none";
  }

  function move(y: number) {
    const d = drag.current;
    const { surface, backdrop } = latest.current.elements();
    if (!d || !surface) return;
    const now = performance.now();
    const raw = y - d.startY;
    // Upwards the sheet resists, as on iOS.
    d.dy = raw > 0 ? raw : raw / 6;
    d.velocity = (y - d.lastY) / Math.max(1, now - d.lastTime);
    d.lastY = y;
    d.lastTime = now;
    surface.style.transform = `translateY(${d.dy}px)`;
    if (backdrop) backdrop.style.opacity = String(Math.max(0, 1 - Math.max(0, d.dy) / d.height));
  }

  function end() {
    const d = drag.current;
    const { surface, backdrop } = latest.current.elements();
    drag.current = null;
    if (!d || !surface) return;
    surface.style.transition = "";
    if (backdrop) backdrop.style.transition = "";
    const close = d.dy > d.height * CLOSE_DISTANCE || (d.velocity > CLOSE_VELOCITY && d.dy > TAP_SLOP * 2);
    if (close) {
      // Carry on downwards from where the finger let go; the sheet clears these styles once it has closed.
      surface.style.transform = "translateY(108%)";
      if (backdrop) backdrop.style.opacity = "0";
      latest.current.onClose();
    } else {
      surface.style.transform = "";
      if (backdrop) backdrop.style.opacity = "";
    }
  }

  // A finger in the content: only once it is scrolled to the top and the finger moves down.
  useEffect(() => {
    const { body } = latest.current.elements();
    if (!enabled || !body) return;
    const touch = { startY: 0, canSwipe: false, swiping: false };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || isDesktop()) return;
      touch.startY = event.touches[0].clientY;
      touch.canSwipe = body.scrollTop <= 0;
      touch.swiping = false;
    };
    const onMove = (event: TouchEvent) => {
      const y = event.touches[0].clientY;
      if (!touch.swiping) {
        if (!touch.canSwipe || y - touch.startY < TAP_SLOP || body.scrollTop > 0) {
          touch.canSwipe = false;
          return;
        }
        touch.swiping = true;
        start(touch.startY);
      }
      event.preventDefault();
      move(y);
    };
    const onEnd = () => {
      if (touch.swiping) end();
      touch.swiping = false;
    };

    body.addEventListener("touchstart", onStart, { passive: true });
    body.addEventListener("touchmove", onMove, { passive: false });
    body.addEventListener("touchend", onEnd);
    body.addEventListener("touchcancel", onEnd);
    return () => {
      body.removeEventListener("touchstart", onStart);
      body.removeEventListener("touchmove", onMove);
      body.removeEventListener("touchend", onEnd);
      body.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);

  // The grabber: a finger or a mouse.
  const grabber = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      swiped.current = false;
      if (!enabled || event.button !== 0 || isDesktop()) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      start(event.clientY);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (!drag.current) return;
      move(event.clientY);
      if (Math.abs(drag.current.dy) > TAP_SLOP) swiped.current = true;
    },
    onPointerUp() {
      end();
    },
    onPointerCancel() {
      end();
    },
    /** True when the click that follows a pointer up ends a swipe, not a tap. */
    wasSwipe() {
      const was = swiped.current;
      swiped.current = false;
      return was;
    },
  };

  return grabber;
}
