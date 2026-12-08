"use client";

import { useId, type ReactNode } from "react";

import styles from "./switch.module.css";

export type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** The switch's name for screen readers, unless `labelledBy` points at a visible label. */
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
};

/** An on and off switch. Screen readers hear a switch that is on or off. */
export function Switch({
  checked,
  onChange,
  label,
  labelledBy,
  describedBy,
  disabled,
  id,
  className,
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      className={className ? `${styles.target} ${className}` : styles.target}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.track} aria-hidden="true">
        <span className={styles.knob} />
      </span>
    </button>
  );
}

export type SwitchRowProps = Omit<SwitchProps, "label" | "labelledBy" | "describedBy"> & {
  title: ReactNode;
  description?: ReactNode;
};

/** A white row with a title, an optional line below it and a switch. A tap anywhere on the row toggles. */
export function SwitchRow({ title, description, className, ...switchProps }: SwitchRowProps) {
  const id = useId();
  return (
    <label className={className ? `${styles.row} ${className}` : styles.row}>
      <span className={styles.text}>
        <span id={`${id}-title`} className={styles.title}>
          {title}
        </span>
        {description && (
          <span id={`${id}-description`} className={styles.description}>
            {description}
          </span>
        )}
      </span>
      <Switch
        {...switchProps}
        labelledBy={`${id}-title`}
        describedBy={description ? `${id}-description` : undefined}
      />
    </label>
  );
}
