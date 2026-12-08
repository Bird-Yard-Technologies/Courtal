/*
 * The toast: one short confirmation at a time ("Game created. Your group chat is ready."). Showing a new
 * one replaces the current one. It hides itself after TOAST_MS, as the prototype's flash() does.
 */

/** How long a toast stays: 1.8 s in the prototype ("about 2 seconds" in the story). */
export const TOAST_MS = 1800;

export type ToastState = {
  /** The text. It stays while the toast fades out, so the fade does not show an empty box. */
  message: string;
  visible: boolean;
  /** Changes with every toast, so the same text shown twice still counts as new. */
  id: number;
};

let state: ToastState = { message: "", visible: false, id: 0 };
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: ToastState) {
  state = next;
  for (const listener of listeners) listener();
}

/** Shows a toast. The text comes from the caller, in the page's language. */
export function showToast(message: string) {
  clearTimeout(timer);
  set({ message, visible: true, id: state.id + 1 });
  timer = setTimeout(hideToast, TOAST_MS);
}

export function hideToast() {
  clearTimeout(timer);
  if (state.visible) set({ ...state, visible: false });
}

export function subscribeToast(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToast() {
  return state;
}

const EMPTY: ToastState = { message: "", visible: false, id: 0 };

export function getServerToast() {
  return EMPTY;
}
