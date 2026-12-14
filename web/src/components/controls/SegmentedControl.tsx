"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

import styles from "./segmented-control.module.css";

export type SegmentedOption<T extends string> = { value: T; label: ReactNode };

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The group's name for screen readers, unless `labelledBy` points at a visible label. */
  label?: string;
  labelledBy?: string;
  className?: string;
};

/**
 * One choice out of a few, such as the level. Up to three options share the width equally, as in the
 * prototype; with more, the width goes by the length of each label. Screen readers hear a radio group. Tab moves into the group
 * and out again; the arrow keys, Home and End change the choice, as with native radio buttons.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  className,
}: SegmentedControlProps<T>) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const selected = options.findIndex((option) => option.value === value);

  function choose(index: number) {
    onChange(options[index].value);
    buttons.current[index]?.focus();
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const last = options.length - 1;
    const next = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowDown: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowUp: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    choose(next);
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={className ? `${styles.track} ${className}` : styles.track}
      // Four or more: each segment is as wide as its text needs, so the long ones are not cut short.
      data-many={options.length > 3 || undefined}
    >
      {options.map((option, index) => {
        const checked = index === selected;
        // With nothing chosen yet, Tab lands on the first segment.
        const tabbable = selected === -1 ? index === 0 : checked;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={tabbable ? 0 : -1}
            className={styles.target}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span className={styles.segment}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
