import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "@/i18n/client";
import { messagesFor } from "@/i18n/messages";

import { Button, ListField, Notice, SidePanel, TextField, type NoticeContent } from ".";
import { closing, NOTICE_MS } from "./Notice";
import { placeBeside } from "./SmallCard";

afterEach(cleanup);

describe("the side panel", () => {
  function Screen({ autoFocus }: { autoFocus?: boolean }) {
    const [open, setOpen] = useState(false);
    return (
      <I18nProvider language="ro" messages={messagesFor("ro")}>
        <Button onClick={() => setOpen(true)}>Rezervare</Button>
        <p>Calendar</p>
        <TextField label="Caută un nume" />
        {open && (
          <SidePanel title="Rezervare nouă" onClose={() => setOpen(false)}>
            <TextField label="Nume" autoFocus={autoFocus} />
          </SidePanel>
        )}
      </I18nProvider>
    );
  }
  const opener = () => screen.getByRole("button", { name: "Rezervare" });
  function open(autoFocus?: boolean) {
    render(<Screen autoFocus={autoFocus} />);
    opener().focus();
    fireEvent.click(opener());
    return screen.getByRole("dialog", { name: "Rezervare nouă" });
  }

  it("takes the focus, or leaves it to a field that asked for it", () => {
    const panel = open();
    expect(document.activeElement).toBe(panel);
    cleanup();
    open(true);
    expect(document.activeElement).toBe(screen.getByLabelText("Nume"));
  });

  it("closes with X, Escape and a click outside, and gives the focus back", () => {
    open();
    for (const close of [
      () => fireEvent.click(screen.getByRole("button", { name: "Închide" })),
      () => fireEvent.keyDown(document.activeElement!, { key: "Escape" }),
      () => fireEvent.click(screen.getByText("Calendar")),
    ]) {
      close();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(opener());
      fireEvent.click(opener());
    }
  });

  it("stays open while it is used, and leaves the focus where the person went", () => {
    open();
    fireEvent.click(screen.getByLabelText("Nume"));
    expect(screen.getByRole("dialog")).toBeTruthy();

    const search = screen.getByLabelText("Caută un nume");
    search.focus();
    fireEvent.click(search);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(search);
  });

  it("closes with Android's Back on a phone, and lets go of it when it is closed otherwise", () => {
    const watchers: { onclose: (() => void) | null; destroy: () => void }[] = [];
    class CloseWatcher {
      onclose = null;
      destroy = vi.fn();
      constructor() {
        watchers.push(this);
      }
    }
    vi.stubGlobal("CloseWatcher", CloseWatcher);
    let phone = false;
    vi.stubGlobal("matchMedia", () => ({ matches: phone }));
    open();
    expect(watchers).toHaveLength(0);
    cleanup();

    phone = true;
    open();
    act(() => watchers[0].onclose!());
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByText("Calendar"));
    expect(watchers).toHaveLength(1);

    fireEvent.click(opener());
    fireEvent.click(screen.getByRole("button", { name: "Închide" }));
    expect(watchers[1].destroy).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("the small card's place", () => {
  const card = { width: 322, height: 240 };
  const screenSize = { width: 1280, height: 800 };

  it("is on the right of what was clicked, or on the left when there is no room", () => {
    expect(placeBeside({ left: 300, right: 500, top: 200 }, card, screenSize)).toEqual({
      left: 512,
      top: 200,
    });
    expect(placeBeside({ left: 1000, right: 1200, top: 200 }, card, screenSize)).toEqual({
      left: 666,
      top: 200,
    });
  });

  it("is always on the screen", () => {
    expect(placeBeside({ left: 300, right: 500, top: 780 }, card, screenSize).top).toBe(552);
    expect(placeBeside({ left: 300, right: 500, top: -90 }, card, screenSize).top).toBe(8);
    expect(placeBeside({ left: 20, right: 1260, top: 200 }, card, screenSize).left).toBe(938);
  });
});

describe("the message", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const onUndo = vi.fn();
  const notice: NoticeContent = { id: 1, message: "Salvat", undo: { label: "Renunță", onUndo } };
  function Screen() {
    const [shown, setShown] = useState<NoticeContent | null>(notice);
    return <Notice notice={shown} onClose={(id) => setShown(closing(id))} />;
  }

  it("is announced, and goes away by itself", () => {
    render(<Screen />);
    expect(screen.getByRole("status").textContent).toContain("Salvat");
    act(() => void vi.advanceTimersByTime(NOTICE_MS));
    expect(screen.queryByText("Salvat")).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
  });

  it("waits while the keyboard or the mouse is on it", () => {
    render(<Screen />);
    fireEvent.focus(screen.getByRole("button", { name: "Renunță" }));
    act(() => void vi.advanceTimersByTime(NOTICE_MS * 2));
    expect(screen.getByText("Salvat")).toBeTruthy();
    fireEvent.blur(screen.getByRole("button", { name: "Renunță" }));
    act(() => void vi.advanceTimersByTime(NOTICE_MS));
    expect(screen.queryByText("Salvat")).toBeNull();
  });

  it("never closes the one that came after it", () => {
    const next: NoticeContent = { id: 2, message: "Anulat" };
    expect(closing(1)(notice)).toBeNull();
    expect(closing(1)(next)).toBe(next);
    expect(closing(1)(null)).toBeNull();
  });

  it("takes back what was done", () => {
    render(<Screen />);
    fireEvent.click(screen.getByRole("button", { name: "Renunță" }));
    expect(onUndo).toHaveBeenCalledOnce();
    expect(screen.queryByText("Salvat")).toBeNull();
  });
});

describe("the list field", () => {
  it("is found by its label", () => {
    const onChange = vi.fn();
    const hours = ["19:00", "19:30"].map((hour) => ({ value: hour, label: hour }));
    render(<ListField label="Ora" options={hours} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Ora"), { target: { value: "19:30" } });
    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Ora")).toHaveProperty("value", "19:30");
  });
});
