"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

import {
  Button,
  CheckboxRow,
  Chip,
  DayButton,
  FormPart,
  RadioGroup,
  RowButton,
  RowGroup,
  SegmentedControl,
  Switch,
  SwitchRow,
  TextArea,
  TextInput,
  TimeTile,
} from "@/components/controls";

import chipsLight from "./kit/chips-light.png";
import chipsWrapped from "./kit/chips-wrapped.png";
import days from "./kit/days.png";
import freshWhite from "./kit/fresh-white.png";
import inputImage from "./kit/input.png";
import primaryDark from "./kit/primary-dark.png";
import primaryDisabled from "./kit/primary-disabled.png";
import primary from "./kit/primary.png";
import radios from "./kit/radios.png";
import rowButtons from "./kit/row-buttons.png";
import segmented from "./kit/segmented.png";
import switchOff from "./kit/switch-off.png";
import switchRow from "./kit/switch-row.png";
import textareaImage from "./kit/textarea.png";
import timeTiles from "./kit/time-tiles.png";
import styles from "./page.module.css";
import { KitReference } from "./reference";
import type { GallerySeed } from "./seed";

// The bug report's areas, as in the prototype's bugAreas.
const BUG_AREAS = [
  "Home",
  "Find a match",
  "Organise",
  "Games",
  "Chat",
  "Courts",
  "Profile",
  "Something else",
];

/** The four levels a game can have (decision D24), in English: the longest names the picker has to fit. */
const FOUR_LEVELS = [
  { value: "beg", label: "Beginner" },
  { value: "int", label: "Intermediate" },
  { value: "adv", label: "Advanced" },
  { value: "elite", label: "Elite" },
];

const noSubscribe = () => () => {};
const ZONE = "Europe/Bucharest";

/** Today in Bucharest as "YYYY-MM-DD", read in the browser only, so the build never fixes a date. */
function useBucharestToday(): string | null {
  return useSyncExternalStore(
    noSubscribe,
    () => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date()),
    () => null,
  );
}

/** The seven days from today, for "Days you can play". */
function weekFrom(today: string) {
  const [year, month, day] = today.split("-").map(Number);
  return Array.from({ length: 7 }, (_, i) => {
    // Noon UTC is the same calendar day in Bucharest, so the formatters below give the right day.
    const date = new Date(Date.UTC(year, month - 1, day + i, 12));
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, ...options }).format(date);
    return {
      key: date.toISOString().slice(0, 10),
      weekday: format({ weekday: "narrow" }),
      day: date.getUTCDate(),
      label: format({ weekday: "long", day: "numeric", month: "long" }),
    };
  });
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Section({
  id,
  title,
  kit,
  children,
}: {
  id: string;
  title: string;
  kit: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.section} aria-labelledby={id} data-control={id}>
      <h2 id={id} className="text-section-title">
        {title}
      </h2>
      <div className={styles.compare}>
        {kit}
        <div className={styles.site}>
          <span className={styles.siteLabel}>Website</span>
          {children}
        </div>
      </div>
    </section>
  );
}

function NoKitImage({ children }: { children: ReactNode }) {
  return (
    <figure className={styles.kit}>
      <figcaption>Kit</figcaption>
      <p className="text-secondary">{children}</p>
    </figure>
  );
}

function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.4A6.8 6.8 0 0 1 4 12z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ControlsDemo({ seed }: { seed: GallerySeed }) {
  const POSITION = (id: keyof GallerySeed["positions"]) => seed.positions[id];
  const [ANYTIME, ...WINDOWS] = seed.timeWindows;
  const today = useBucharestToday();
  const week = today ? weekFrom(today) : [];

  const [sport, setSport] = useState("tennis");
  const [area, setArea] = useState("Home");
  const [darkPick, setDarkPick] = useState("gk");
  const [level, setLevel] = useState("int");
  const [fourLevels, setFourLevels] = useState("int");
  const [perDay, setPerDay] = useState(false);
  const [positions, setPositions] = useState(true);
  const [openSpots, setOpenSpots] = useState<string[]>(["gk", "def"]);
  const [spot, setSpot] = useState<string | null>("gk");
  const [pickedDays, setPickedDays] = useState<string[] | null>(null);
  const [windows, setWindows] = useState<string[]>([]);
  const [partLevel, setPartLevel] = useState("int");
  const [paid, setPaid] = useState(false);
  const [name, setName] = useState("");
  const [report, setReport] = useState("");

  // Until the user picks, the third and fifth days are chosen, as in the kit's screenshot.
  const chosenDays = pickedDays ?? week.filter((_, i) => i === 2 || i === 4).map((d) => d.key);

  return (
    <>
      <Section
        id="buttons"
        title="Buttons"
        kit={
          <KitReference
            images={[
              { src: primary, alt: "Send request, the green main button" },
              { src: primaryDisabled, alt: "Join game, faded while it cannot be used" },
              { src: primaryDark, alt: "Share invite in green next to Edit game in Abyss" },
              { src: freshWhite, alt: "Open in Google Maps, Group chat in Fresh and Private in white" },
            ]}
          />
        }
      >
        <Button fullWidth>Send request</Button>
        <Button fullWidth disabled>
          Join game
        </Button>
        <div className={styles.buttonPair}>
          <Button>Share invite</Button>
          <Button variant="dark">Edit game</Button>
        </div>
        <Button variant="white" size="medium" fullWidth>
          <PinIcon />
          Open in Google Maps
        </Button>
        <div className={styles.buttonPairFixed}>
          <Button variant="fresh" size="medium">
            <ChatIcon />
            Group chat
          </Button>
          <Button variant="white" size="medium">
            Private
          </Button>
        </div>
      </Section>

      <Section
        id="row-buttons"
        title="Buttons in rows"
        kit={<KitReference images={[{ src: rowButtons, alt: "Decline and Accept in two join requests" }]} />}
      >
        <div className={styles.requestCard}>
          {[
            { name: "Andrei", detail: `${POSITION("gk")}, intermediate` },
            { name: "Sorin", detail: `${POSITION("def")}, beginner` },
          ].map((request) => (
            <div key={request.name} className={styles.request}>
              <span className={styles.avatar} aria-hidden="true">
                {request.name[0]}
              </span>
              <span className={styles.who}>
                <strong>{request.name}</strong>
                <span className="text-secondary">{request.detail}</span>
              </span>
              <span className={styles.actions}>
                <RowButton aria-label={`Decline ${request.name}`}>Decline</RowButton>
                <RowButton tone="green" aria-label={`Accept ${request.name}`}>
                  Accept
                </RowButton>
              </span>
            </div>
          ))}
          <div className={styles.request}>
            <span className={styles.avatar} aria-hidden="true">
              V
            </span>
            <span className={styles.who}>
              <strong>Vlad</strong>
            </span>
            <span className={styles.actions}>
              <RowButton aria-label="Remove Vlad">Remove</RowButton>
              <RowButton pressed={paid} onClick={() => setPaid(!paid)}>
                {paid ? "Paid" : "Not paid"}
              </RowButton>
            </span>
          </div>
        </div>
      </Section>

      <Section
        id="chips"
        title="Chips"
        kit={
          <KitReference
            images={[
              { src: chipsLight, alt: "Sport chips with Tennis selected" },
              { src: chipsWrapped, alt: "Where chips wrapping onto three lines, with Home selected" },
            ]}
          />
        }
      >
        <p id="sport-label" className={`text-label ${styles.label}`}>
          Sport
        </p>
        <div className={styles.chipRow} role="group" aria-labelledby="sport-label">
          {seed.sports.map((s) => (
            <Chip key={s.id} pressed={sport === s.id} onClick={() => setSport(s.id)}>
              {s.label}
            </Chip>
          ))}
        </div>
        <p id="area-label" className={`text-label ${styles.label}`}>
          Where
        </p>
        <div className={styles.chipWrap} role="group" aria-labelledby="area-label">
          {BUG_AREAS.map((a) => (
            <Chip key={a} pressed={area === a} onClick={() => setArea(a)}>
              {a}
            </Chip>
          ))}
        </div>
      </Section>

      <Section
        id="dark-chips"
        title="Chips on dark cards"
        kit={
          <NoKitImage>
            No screenshot shows these. They follow chipD() in the prototype, used to pick a position on a dark
            game card.
          </NoKitImage>
        }
      >
        <div className={styles.darkCard}>
          <p id="dark-label" className={`text-label ${styles.label}`}>
            Pick your position
          </p>
          <div className={styles.chipWrap} role="group" aria-labelledby="dark-label">
            {(["gk", "def", "mid", "fwd"] as const).map((id) => (
              <Chip key={id} tone="dark" pressed={darkPick === id} onClick={() => setDarkPick(id)}>
                {POSITION(id)}
              </Chip>
            ))}
          </div>
        </div>
      </Section>

      <Section
        id="segmented"
        title="Segmented control"
        kit={<KitReference images={[{ src: segmented, alt: "Level, with Intermediate selected" }]} />}
      >
        <p id="level-label" className={`text-label ${styles.label}`}>
          Level
        </p>
        <SegmentedControl labelledBy="level-label" options={seed.levels} value={level} onChange={setLevel} />
        {/* The four levels of decision D24, whether or not the seed has Elite yet: do they fit on a phone? */}
        <p id="four-levels-label" className={`text-label ${styles.label}`}>
          Four levels
        </p>
        <SegmentedControl
          labelledBy="four-levels-label"
          options={FOUR_LEVELS}
          value={fourLevels}
          onChange={setFourLevels}
        />
      </Section>

      <Section
        id="switches"
        title="Switches"
        kit={
          <KitReference
            images={[
              { src: switchOff, alt: "Per day, switched off" },
              { src: switchRow, alt: "Play with positions, switched on" },
            ]}
          />
        }
      >
        <div className={styles.inlineRow}>
          <span className="text-label">Times</span>
          <span className={styles.inlineEnd}>
            <span className="text-secondary" aria-hidden="true">
              Per day
            </span>
            <Switch label="Different times per day" checked={perDay} onChange={setPerDay} />
          </span>
        </div>
        <SwitchRow
          title="Play with positions"
          description="Players pick a spot, like goalkeeper"
          checked={positions}
          onChange={setPositions}
        />
      </Section>

      <Section
        id="checkboxes"
        title="Checkbox rows"
        kit={
          <NoKitImage>
            No screenshot shows these. They follow &ldquo;Open these spots&rdquo; in the prototype&apos;s
            Organise a game sheet.
          </NoKitImage>
        }
      >
        <p className={`text-label ${styles.label}`}>Open these spots</p>
        <RowGroup>
          {(
            [
              { id: "gk", left: 1 },
              { id: "def", left: 3 },
              { id: "fwd", left: 2 },
            ] as const
          ).map(({ id, left }) => (
            <CheckboxRow
              key={id}
              label={POSITION(id)}
              detail={`${left} left`}
              checked={openSpots.includes(id)}
              onChange={() => setOpenSpots(toggle(openSpots, id))}
            />
          ))}
        </RowGroup>
      </Section>

      <Section
        id="radios"
        title="Radio rows"
        kit={<KitReference images={[{ src: radios, alt: "Pick your spot, with Goalkeeper chosen" }]} />}
      >
        <RadioGroup
          legend="Pick your spot"
          name="spot"
          value={spot}
          onChange={setSpot}
          options={[
            { value: "gk", label: POSITION("gk"), detail: "1 open" },
            { value: "def", label: POSITION("def"), detail: "3 open" },
            { value: "mid", label: POSITION("mid"), detail: "2 open" },
            { value: "fwd", label: POSITION("fwd"), detail: "3 open" },
          ]}
        />
      </Section>

      <Section
        id="days"
        title="Day buttons"
        kit={<KitReference images={[{ src: days, alt: "Days you can play, with two days chosen" }]} />}
      >
        <p id="days-label" className={`text-label ${styles.label}`}>
          Days you can play
        </p>
        <div className={styles.days} role="group" aria-labelledby="days-label">
          {week.map((d) => (
            <DayButton
              key={d.key}
              weekday={d.weekday}
              day={d.day}
              label={d.label}
              pressed={chosenDays.includes(d.key)}
              onClick={() => setPickedDays(toggle(chosenDays, d.key))}
            />
          ))}
        </div>
      </Section>

      <Section
        id="time-tiles"
        title="Time tiles"
        kit={<KitReference images={[{ src: timeTiles, alt: "Anytime, Morning and Midday tiles" }]} />}
      >
        <div className={styles.tiles}>
          <TimeTile
            title={ANYTIME.label}
            detail="No restrictions, any hour"
            pressed={windows.includes(ANYTIME.id)}
            onClick={() => setWindows(windows.includes(ANYTIME.id) ? [] : [ANYTIME.id])}
          />
          {WINDOWS.map((w) => (
            <TimeTile
              key={w.id}
              title={w.label}
              detail={w.hours}
              pressed={windows.includes(w.id)}
              onClick={() =>
                setWindows(
                  toggle(
                    windows.filter((x) => x !== ANYTIME.id),
                    w.id,
                  ),
                )
              }
            />
          ))}
        </div>
      </Section>

      <Section
        id="form-parts"
        title="Form parts"
        kit={
          <figure className={styles.kit}>
            <figcaption>Kit</figcaption>
            <p className={styles.note}>
              Not in the kit, which lets every part be filled in any order. A part is greyed out until the
              part before it is complete, and marked in red when the form&apos;s button is pressed with it
              missing (COURTAL-130).
            </p>
          </figure>
        }
      >
        <FormPart
          labelledBy="part-open"
          head={
            <h3 id="part-open" className={`text-label ${styles.label}`}>
              An open part
            </h3>
          }
        >
          <SegmentedControl
            labelledBy="part-open"
            options={FOUR_LEVELS}
            value={partLevel}
            onChange={setPartLevel}
          />
        </FormPart>
        <FormPart
          labelledBy="part-locked"
          locked
          lockedHint="Pick your days first."
          head={
            <h3 id="part-locked" className={`text-label ${styles.label}`}>
              A part that waits
            </h3>
          }
        >
          <div className={styles.tiles}>
            <TimeTile title="First choice" detail="08-12" pressed={false} />
            <TimeTile title="Second choice" detail="12-16" pressed={false} />
          </div>
        </FormPart>
        <FormPart
          labelledBy="part-missing"
          error="Pick at least one day."
          head={
            <h3 id="part-missing" className={`text-label ${styles.label}`}>
              A part that is missing
            </h3>
          }
        >
          <div className={styles.days}>
            {week.map((d) => (
              <DayButton key={d.key} weekday={d.weekday} day={d.day} label={d.label} pressed={false} />
            ))}
          </div>
        </FormPart>
      </Section>

      <Section
        id="text-input"
        title="Text input"
        kit={<KitReference images={[{ src: inputImage, alt: "Your name, an empty input" }]} />}
      >
        <TextInput
          label="Your name"
          placeholder="Name"
          enterKeyHint="done"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Section>

      <Section
        id="text-area"
        title="Text area"
        kit={<KitReference images={[{ src: textareaImage, alt: "What happened?, an empty text area" }]} />}
      >
        <TextArea
          label="What happened?"
          placeholder="I tapped Ask to join and nothing happened"
          value={report}
          onChange={(event) => setReport(event.target.value)}
        />
      </Section>
    </>
  );
}
