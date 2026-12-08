"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

import { cx } from "./cx";
import styles from "./text-field.module.css";

type LabelProps = {
  /** The field's label, shown above it, such as "Your name". */
  label: ReactNode;
  /** Keep the label for screen readers only, where the screen already makes the field's purpose clear. */
  hideLabel?: boolean;
};

function FieldLabel({ id, label, hideLabel }: LabelProps & { id: string }) {
  return (
    <label htmlFor={id} className={hideLabel ? styles.hiddenLabel : "text-label"}>
      {label}
    </label>
  );
}

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "children"> & LabelProps;

/** A single line text input with its label. */
export function TextInput({ label, hideLabel, id, className, type = "text", ...rest }: TextInputProps) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className={cx(styles.field, className)}>
      <FieldLabel id={inputId} label={label} hideLabel={hideLabel} />
      <input id={inputId} type={type} className={styles.input} {...rest} />
    </div>
  );
}

export type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "children"> & LabelProps;

/** A multi line text area with its label. */
export function TextArea({ label, hideLabel, id, className, rows = 5, ...rest }: TextAreaProps) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className={cx(styles.field, className)}>
      <FieldLabel id={inputId} label={label} hideLabel={hideLabel} />
      <textarea id={inputId} rows={rows} className={styles.textarea} {...rest} />
    </div>
  );
}
