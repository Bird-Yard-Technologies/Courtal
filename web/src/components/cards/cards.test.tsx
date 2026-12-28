import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Avatar, GameCard, type GameCardProps, initialOf, VenueCard } from ".";

// Vitest imports the court images as plain URLs, without the sizes next/image needs.
vi.mock("next/image", () => ({
  default: ({ src, alt, className }: ComponentProps<"img"> & { src: unknown }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(src)} alt={alt} className={className} />
  ),
}));

afterEach(cleanup);

const GAME: GameCardProps = {
  label: "Football 6v6 at Făget Sport Arena, Wednesday 2 December, 20:30",
  sport: "football",
  title: "Football 6v6",
  venue: "Făget Sport Arena",
  weekday: "Wed",
  day: "2",
  time: "20:30",
  spotsTaken: 9,
  spotsTotal: 12,
  spotsLabel: "9 of 12",
  level: "Intermediate",
  status: "join",
  statusLabel: "Join",
};

describe("game card", () => {
  it("is one button named after the game, then its spots, level and tag", () => {
    const onClick = vi.fn();
    render(<GameCard {...GAME} onClick={onClick} />);
    const card = screen.getByRole("button", { name: `${GAME.label}, 9 of 12, Intermediate, Join` });
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(card);
    expect(onClick).toHaveBeenCalled();
  });

  it("is a link when it has an address", () => {
    render(<GameCard {...GAME} href="/games/g2" />);
    expect(screen.getByRole("link", { name: /^Football 6v6 at / }).getAttribute("href")).toBe("/games/g2");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws one dot per spot, the taken ones first, and hides them from screen readers", () => {
    render(<GameCard {...GAME} />);
    const dots = screen.getByText("9 of 12").previousElementSibling!;
    expect(dots.getAttribute("aria-hidden")).toBe("true");
    expect(dots.children).toHaveLength(12);
    const classes = [...dots.children].map((dot) => dot.className);
    expect(new Set(classes.slice(0, 9)).size).toBe(1);
    expect(new Set(classes.slice(9)).size).toBe(1);
    expect(classes[0]).not.toBe(classes[11]);
  });

  it("shows the tag for each state, with a tick when you're in", () => {
    const { rerender } = render(<GameCard {...GAME} status="pending" statusLabel="Pending" />);
    expect(screen.getByText("Pending")).toBeTruthy();
    rerender(<GameCard {...GAME} status="in" statusLabel="You're in" />);
    expect(screen.getByText("You're in").querySelector("svg")).not.toBeNull();
    rerender(<GameCard {...GAME} status="organiser" statusLabel="2 requests" />);
    expect(
      screen.getByRole("button", { name: `${GAME.label}, 9 of 12, Intermediate, 2 requests` }),
    ).toBeTruthy();
  });

  it("shows no tag on your own game when nobody has asked to join", () => {
    render(<GameCard {...GAME} status="organiser" statusLabel={undefined} />);
    expect(screen.getByRole("button", { name: `${GAME.label}, 9 of 12, Intermediate` })).toBeTruthy();
    expect(screen.queryByText("Join")).toBeNull();
  });

  it("hides the title, venue and date tile, which the label already says, from screen readers", () => {
    render(<GameCard {...GAME} />);
    for (const text of ["Football 6v6", "Wed", "20:30"]) {
      expect(screen.getByText(text).closest('[aria-hidden="true"]'), text).not.toBeNull();
    }
  });
});

describe("venue card", () => {
  it("is one button named by the venue, its sports and how you book", () => {
    const onClick = vi.fn();
    render(
      <VenueCard
        sport="tennis"
        name="Baza Sportivă Unirea"
        sports="Tennis and Football"
        booking="Online and phone"
        onClick={onClick}
      />,
    );
    const card = screen.getByRole("button", {
      name: "Baza Sportivă Unirea, Tennis and Football, Online and phone",
    });
    fireEvent.click(card);
    expect(onClick).toHaveBeenCalled();
  });
});

describe("avatar", () => {
  it("shows the first letter in capitals, Romanian letters included", () => {
    expect(initialOf("mara")).toBe("M");
    expect(initialOf(" ștefan")).toBe("Ș");
    expect(initialOf("🇷🇴Ana")).toBe("🇷🇴");
    expect(initialOf("")).toBe("");
  });

  it("is hidden from screen readers next to a written name, and an image with a label on its own", () => {
    const { container, rerender } = render(<Avatar name="Mara" />);
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
    rerender(<Avatar name="Iarina" tone="you" size="large" label="Iarina" />);
    expect(screen.getByRole("img", { name: "Iarina" }).textContent).toBe("I");
  });
});
