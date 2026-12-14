import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormPart } from "@/components/controls";

import type { Missing } from "./form-steps";
import { useFormSteps } from "./use-form-steps";

afterEach(cleanup);

beforeEach(() => {
  // jsdom has neither.
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
});

const ORDER = ["days", "times", "distance"] as const;
type Part = (typeof ORDER)[number];

/** A form with the Find a match sheet's three parts, each a button that fills or empties it. */
function Form({ onSend, refuse }: { onSend(): void; refuse?: Missing<Part> }) {
  const [days, setDays] = useState(false);
  const [times, setTimes] = useState(false);
  const [open, setOpen] = useState(true);
  const missing: Missing<Part> = {};
  if (!days) missing.days = "Pick at least one day.";
  if (!times) missing.times = "Pick at least one time.";
  const steps = useFormSteps({
    order: ORDER,
    missing,
    values: { days: String(days), times: String(times), distance: "5" },
    active: open,
  });
  return (
    <>
      <FormPart
        ref={steps.ref("days")}
        labelledBy="days"
        error={steps.error("days")}
        head={<h3 id="days">Days</h3>}
      >
        <button type="button" onClick={() => setDays(!days)}>
          Saturday
        </button>
      </FormPart>
      <FormPart
        ref={steps.ref("times")}
        labelledBy="times"
        locked={steps.locked("times")}
        lockedHint="Pick your days first."
        error={steps.error("times")}
        head={<h3 id="times">Times</h3>}
      >
        <button type="button" onClick={() => setTimes(!times)}>
          Evening
        </button>
      </FormPart>
      <FormPart
        ref={steps.ref("distance")}
        labelledBy="distance"
        locked={steps.locked("distance")}
        lockedHint="Pick your times first."
        error={steps.error("distance")}
        head={<h3 id="distance">Distance</h3>}
      >
        <button type="button">5 km</button>
      </FormPart>
      <button
        type="button"
        onClick={() => {
          if (!steps.check()) return;
          if (refuse) steps.refuse(refuse);
          else onSend();
        }}
      >
        Send request
      </button>
      <button type="button" onClick={() => setOpen(!open)}>
        Close
      </button>
    </>
  );
}

const part = (name: string) => screen.getByRole("group", { name });
const locked = (name: string) => part(name).querySelector("fieldset")!.disabled;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("a form filled in one part at a time", () => {
  it("greys out a part until the one before it is complete, and says what to do first", () => {
    render(<Form onSend={() => {}} />);
    expect(locked("Days")).toBe(false);
    expect(locked("Times")).toBe(true);
    expect(part("Times").textContent).toContain("Pick your days first.");
    expect(part("Distance").textContent).toContain("Pick your times first.");
    expect(screen.getByRole("button", { name: "Evening" }).matches(":disabled")).toBe(true);

    press("Saturday");
    expect(locked("Times")).toBe(false);
    expect(part("Times").textContent).not.toContain("Pick your days first.");
    expect(locked("Distance")).toBe(true);

    press("Evening");
    expect(locked("Distance")).toBe(false);
  });

  it("sends nothing while a part is missing, marks every missing part and focuses the first", () => {
    const onSend = vi.fn();
    render(<Form onSend={onSend} />);
    expect(part("Days").getAttribute("aria-invalid")).toBeNull();

    press("Send request");
    expect(onSend).not.toHaveBeenCalled();
    expect(part("Days").getAttribute("aria-invalid")).toBe("true");
    expect(part("Days").textContent).toContain("Pick at least one day.");
    expect(document.getElementById(part("Days").getAttribute("aria-describedby")!)?.textContent).toBe(
      "Pick at least one day.",
    );
    // A part that is also greyed out is marked, and keeps its "do this first" line.
    expect(part("Times").getAttribute("aria-invalid")).toBe("true");
    expect(part("Times").textContent).toContain("Pick your days first.");
    // Distance has a value: it is greyed out, not missing.
    expect(part("Distance").getAttribute("aria-invalid")).toBeNull();
    expect(document.activeElement).toBe(part("Days"));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
  });

  it("takes a mark off when its part is complete, and does not bring it back before the next press", () => {
    const onSend = vi.fn();
    render(<Form onSend={onSend} />);
    press("Send request");

    press("Saturday");
    expect(part("Days").getAttribute("aria-invalid")).toBeNull();
    expect(part("Times").getAttribute("aria-invalid")).toBe("true");
    expect(part("Times").textContent).toContain("Pick at least one time.");

    press("Evening");
    expect(part("Times").getAttribute("aria-invalid")).toBeNull();

    press("Saturday");
    expect(part("Days").getAttribute("aria-invalid")).toBeNull();
    press("Saturday");
    press("Send request");
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("keeps the lines as they are while a finger or the mouse is down", () => {
    render(<Form onSend={() => {}} />);
    press("Send request");
    press("Saturday");

    fireEvent.pointerDown(screen.getByRole("button", { name: "Evening" }));
    press("Evening");
    expect(part("Times").getAttribute("aria-invalid")).toBe("true");
    expect(part("Times").textContent).toContain("Pick at least one time.");
    expect(locked("Distance")).toBe(true);

    fireEvent.pointerUp(screen.getByRole("button", { name: "Evening" }));
    expect(part("Times").getAttribute("aria-invalid")).toBeNull();
    expect(part("Times").textContent).not.toContain("Pick at least one time.");
    expect(locked("Distance")).toBe(false);
  });

  it("jumps to the first missing part when motion is reduced", () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    render(<Form onSend={() => {}} />);
    press("Send request");
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
  });

  it("shows the API's message on the part it refused, until that part changes", () => {
    render(<Form onSend={() => {}} refuse={{ times: "Evening is over for today." }} />);
    press("Saturday");
    press("Evening");
    press("Send request");
    expect(part("Times").getAttribute("aria-invalid")).toBe("true");
    expect(part("Times").textContent).toContain("Evening is over for today.");
    expect(document.activeElement).toBe(part("Times"));

    press("Evening");
    expect(part("Times").textContent).not.toContain("Evening is over for today.");
  });

  it("forgets the marks when the form leaves the screen", () => {
    render(<Form onSend={() => {}} />);
    press("Send request");
    expect(part("Days").getAttribute("aria-invalid")).toBe("true");
    press("Close");
    press("Close");
    expect(part("Days").getAttribute("aria-invalid")).toBeNull();
  });
});
