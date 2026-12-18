import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  BugReportPill,
  BellButton,
  ChatButton,
  CityPill,
  CornerSlot,
  hideToast,
  ProfileButton,
  showToast,
  TabBar,
  Toaster,
  TOAST_MS,
} from ".";
import { getToast } from "./toast-store";

afterEach(() => {
  cleanup();
  act(() => hideToast());
  vi.useRealTimers();
});

describe("toast", () => {
  it("shows the text in a live region, then hides itself after TOAST_MS", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    const region = screen.getByRole("status");
    expect(region.textContent).toBe("");

    act(() => showToast("Game link copied"));
    expect(region.textContent).toBe("Game link copied");
    expect(region.firstElementChild?.hasAttribute("data-visible")).toBe(true);

    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(region.firstElementChild?.hasAttribute("data-visible")).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(region.firstElementChild?.hasAttribute("data-visible")).toBe(false);
  });

  it("replaces the current toast and starts its time again", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => showToast("Game link copied"));
    act(() => vi.advanceTimersByTime(TOAST_MS - 100));
    act(() => showToast("You left the game"));
    expect(screen.getByRole("status").textContent).toBe("You left the game");
    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(getToast().visible).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(getToast().visible).toBe(false);
  });

  it("puts the same text shown twice in a new node, so it is announced again", () => {
    render(<Toaster />);
    act(() => showToast("Game link copied"));
    const first = screen.getByRole("status").firstElementChild;
    act(() => showToast("Game link copied"));
    expect(screen.getByRole("status").firstElementChild).not.toBe(first);
  });
});

describe("tab bar", () => {
  const items = [
    { id: "home", href: "/", label: "Home" },
    { id: "courts", href: "/courts", label: "Courts" },
    { id: "games", href: "/games", label: "Games" },
    { id: "profile", href: "/profile", label: "Profile" },
  ] as const;

  it("is a named navigation with a labelled link per tab and the current one marked", () => {
    render(<TabBar items={[...items]} current="games" label="Main" />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const links = screen.getAllByRole("link");
    expect(nav.contains(links[0])).toBe(true);
    expect(links.map((link) => link.textContent)).toEqual(["Home", "Courts", "Games", "Profile"]);
    expect(screen.getByRole("link", { name: "Games" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Home" })?.hasAttribute("aria-current")).toBe(false);
    expect(screen.getByRole("link", { name: "Courts" }).getAttribute("href")).toBe("/courts");
  });

  it("lets the caller handle a tap", () => {
    const onNavigate = vi.fn((_id: string, event: { preventDefault: () => void }) => event.preventDefault());
    render(<TabBar items={[...items]} current="home" label="Main" onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole("link", { name: "Profile" }));
    expect(onNavigate).toHaveBeenCalledWith("profile", expect.anything());
  });
});

describe("header pills", () => {
  it("shows the city", () => {
    render(<CityPill city="Cluj-Napoca" />);
    expect(screen.getByText("Cluj-Napoca")).toBeTruthy();
  });

  it("names the chat button with the unread count and shows the badge only when there is one", () => {
    const onClick = vi.fn();
    const { rerender } = render(<ChatButton label="Chats, 1 unread" unread={1} onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Chats, 1 unread" });
    expect(button.textContent).toBe("1");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalled();

    rerender(<ChatButton label="Chats" unread={0} onClick={onClick} />);
    expect(screen.getByRole("button", { name: "Chats" }).textContent).toBe("");
  });

  it("shows the bell's badge the same way, up to 99", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <BellButton label="Notifications, 120 unread" unread={120} onClick={onClick} />,
    );
    const bell = screen.getByRole("button", { name: "Notifications, 120 unread" });
    expect(bell.textContent).toBe("99+");
    fireEvent.click(bell);
    expect(onClick).toHaveBeenCalled();
    rerender(<BellButton label="Notifications" unread={0} onClick={onClick} />);
    expect(screen.getByRole("button", { name: "Notifications" }).textContent).toBe("");
  });

  it("names the profile button by its label, not the initial", () => {
    render(<ProfileButton initial="I" label="Profile" onClick={() => {}} />);
    expect(screen.getByRole("button", { name: "Profile" }).textContent).toBe("I");
  });
});

describe("corner slot", () => {
  it("draws its content in the page when no sheet is open", () => {
    const onClick = vi.fn();
    render(
      <CornerSlot>
        <BugReportPill label="Something not working?" onClick={onClick} />
      </CornerSlot>,
    );
    const pill = screen.getByRole("button", { name: "Something not working?" });
    expect(pill.parentElement?.parentElement).toBe(document.body);
    fireEvent.click(pill);
    expect(onClick).toHaveBeenCalled();
  });
});
