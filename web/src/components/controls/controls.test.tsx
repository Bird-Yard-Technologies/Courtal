import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  Button,
  CheckboxRow,
  Chip,
  DayButton,
  RadioGroup,
  RowButton,
  RowGroup,
  SegmentedControl,
  Switch,
  SwitchRow,
  TextArea,
  TextInput,
  TimeTile,
} from ".";

afterEach(cleanup);

const LEVELS = [
  { value: "beg", label: "Beginner" },
  { value: "int", label: "Intermediate" },
  { value: "adv", label: "Advanced" },
] as const;

function Level({ initial = "int" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <SegmentedControl label="Level" options={LEVELS} value={value} onChange={setValue} />;
}

describe("Button", () => {
  it("is a plain button by default, so it never submits a form by accident", () => {
    render(<Button>Send request</Button>);
    expect(screen.getByRole("button", { name: "Send request" })).toHaveProperty("type", "button");
  });

  it("can be disabled", () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Join game
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Join game" });
    fireEvent.click(button);
    expect(button).toHaveProperty("disabled", true);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("toggle buttons", () => {
  it("chips announce whether they are selected", () => {
    render(
      <>
        <Chip pressed>Tennis</Chip>
        <Chip pressed={false} tone="dark">
          Football
        </Chip>
      </>,
    );
    expect(screen.getByRole("button", { name: "Tennis", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Football", pressed: false })).toBeTruthy();
  });

  it("row buttons are plain buttons unless they toggle", () => {
    render(
      <>
        <RowButton tone="green">Accept</RowButton>
        <RowButton pressed>Paid</RowButton>
      </>,
    );
    expect(screen.getByRole("button", { name: "Accept" }).hasAttribute("aria-pressed")).toBe(false);
    expect(screen.getByRole("button", { name: "Paid", pressed: true })).toBeTruthy();
  });

  it("day buttons are named by the full date, not the initial and the number", () => {
    render(<DayButton weekday="T" day={10} label="Thursday 10 December" pressed />);
    expect(screen.getByRole("button", { name: "Thursday 10 December", pressed: true })).toBeTruthy();
  });

  it("time tiles read their title and hours", () => {
    render(<TimeTile title="Morning" detail="08-12" pressed={false} />);
    expect(screen.getByRole("button", { name: "Morning 08-12", pressed: false })).toBeTruthy();
  });
});

describe("SegmentedControl", () => {
  it("is a radio group with the chosen segment checked", () => {
    render(<Level />);
    expect(screen.getByRole("radiogroup", { name: "Level" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Intermediate", checked: true })).toBeTruthy();
    expect(screen.getAllByRole("radio", { checked: false })).toHaveLength(2);
  });

  it("can be reached with one Tab stop, on the chosen segment", () => {
    render(<Level />);
    const tabbable = screen.getAllByRole("radio").filter((radio) => radio.tabIndex === 0);
    expect(tabbable.map((radio) => radio.textContent)).toEqual(["Intermediate"]);
  });

  it("puts the Tab stop on the first segment while nothing is chosen", () => {
    render(<Level initial="" />);
    expect(screen.getByRole("radio", { name: "Beginner" }).tabIndex).toBe(0);
  });

  it("changes the choice with the arrow keys, Home and End, and wraps around", () => {
    render(<Level />);
    const radio = (name: string) => screen.getByRole("radio", { name });

    fireEvent.keyDown(radio("Intermediate"), { key: "ArrowRight" });
    expect(radio("Advanced").getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(radio("Advanced"));

    fireEvent.keyDown(radio("Advanced"), { key: "ArrowRight" });
    expect(radio("Beginner").getAttribute("aria-checked")).toBe("true");

    fireEvent.keyDown(radio("Beginner"), { key: "ArrowLeft" });
    expect(radio("Advanced").getAttribute("aria-checked")).toBe("true");

    fireEvent.keyDown(radio("Advanced"), { key: "Home" });
    expect(radio("Beginner").getAttribute("aria-checked")).toBe("true");

    fireEvent.keyDown(radio("Beginner"), { key: "End" });
    expect(radio("Advanced").getAttribute("aria-checked")).toBe("true");
  });

  it("changes the choice on a click", () => {
    render(<Level />);
    fireEvent.click(screen.getByRole("radio", { name: "Beginner" }));
    expect(screen.getByRole("radio", { name: "Beginner", checked: true })).toBeTruthy();
  });
});

describe("Switch", () => {
  it("is a switch that announces on and off", () => {
    const onChange = vi.fn();
    render(<Switch label="Different times per day" checked={false} onChange={onChange} />);
    const control = screen.getByRole("switch", { name: "Different times per day", checked: false });
    fireEvent.click(control);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("in a row, takes its name from the title and its description from the line below", () => {
    function Row() {
      const [on, setOn] = useState(true);
      return (
        <SwitchRow
          title="Play with positions"
          description="Players pick a spot, like goalkeeper"
          checked={on}
          onChange={setOn}
        />
      );
    }
    render(<Row />);
    const control = screen.getByRole("switch", { name: "Play with positions", checked: true });
    expect(control.getAttribute("aria-describedby")).toBeTruthy();
    expect(document.getElementById(control.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Players pick a spot, like goalkeeper",
    );

    // A tap anywhere on the row toggles the switch.
    fireEvent.click(screen.getByText("Play with positions"));
    expect(screen.getByRole("switch", { name: "Play with positions", checked: false })).toBeTruthy();
  });
});

describe("CheckboxRow", () => {
  it("is a native checkbox named by its label and detail", () => {
    function Spots() {
      const [on, setOn] = useState(false);
      return (
        <RowGroup>
          <CheckboxRow label="Goalkeeper" detail="1 left" checked={on} onChange={() => setOn(!on)} />
        </RowGroup>
      );
    }
    render(<Spots />);
    const box = screen.getByRole("checkbox", { name: "Goalkeeper 1 left", checked: false });
    fireEvent.click(screen.getByText("Goalkeeper"));
    expect(box).toHaveProperty("checked", true);
  });
});

describe("RadioGroup", () => {
  it("is a group of native radios named by its question", () => {
    const onChange = vi.fn();
    render(
      <RadioGroup
        legend="Pick your spot"
        name="spot"
        value="gk"
        onChange={onChange}
        options={[
          { value: "gk", label: "Goalkeeper", detail: "1 open" },
          { value: "def", label: "Defender", detail: "3 open" },
          { value: "mid", label: "Midfielder", detail: "0 open", disabled: true },
        ]}
      />,
    );
    expect(screen.getByRole("group", { name: "Pick your spot" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Goalkeeper 1 open", checked: true })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Midfielder 0 open" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByText("Defender"));
    expect(onChange).toHaveBeenCalledWith("def");
  });
});

describe("text fields", () => {
  it("label the input and the text area", () => {
    render(
      <>
        <TextInput label="Your name" placeholder="Name" />
        <TextArea label="What happened?" />
      </>,
    );
    const input = screen.getByRole("textbox", { name: "Your name" });
    expect(input.getAttribute("placeholder")).toBe("Name");
    expect(screen.getByRole("textbox", { name: "What happened?" }).tagName).toBe("TEXTAREA");
  });

  it("can keep the label for screen readers only", () => {
    render(<TextInput label="Player name" hideLabel />);
    expect(screen.getByRole("textbox", { name: "Player name" })).toBeTruthy();
  });

  it("keeps a given id", async () => {
    render(<TextInput id="name" label="Your name" />);
    await act(async () => {});
    expect(screen.getByLabelText("Your name").id).toBe("name");
  });
});
