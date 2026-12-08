import type { ButtonHTMLAttributes } from "react";

import styles from "./button.module.css";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "dark" | "fresh" | "white";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary: green with Abyss text. dark: Abyss. fresh: the light green "Group chat" button. */
  variant?: ButtonVariant;
  /** large: 56 px, the sheet's main action. medium: 48 px, inside cards. */
  size?: "large" | "medium";
  fullWidth?: boolean;
};

/** The button's classes, for a link that looks like a button. */
export function buttonClassName({
  variant = "primary",
  size = "large",
  fullWidth = false,
}: Pick<ButtonProps, "variant" | "size" | "fullWidth"> = {}): string {
  return cx(styles.button, styles[variant], styles[size], fullWidth && styles.fullWidth);
}

/** The main buttons. Disabled buttons fade to 40% and lose their shadow. */
export function Button({
  variant = "primary",
  size = "large",
  fullWidth = false,
  type = "button",
  className,
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={cx(buttonClassName({ variant, size, fullWidth }), className)} {...rest} />
  );
}
