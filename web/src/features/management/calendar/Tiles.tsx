import { useId } from "react";

import { Icon, type IconName } from "../ui";
import styles from "./panel.module.css";

/** Choices shown as tiles, such as "Neplătit" and "Plătit": radio buttons, so arrows move between them. */
export function Tiles<T extends string>({
  legend,
  options,
  value,
  onChange,
  big,
}: {
  legend: string;
  options: { value: T; label: string; icon?: IconName; tone?: string }[];
  value: T;
  onChange: (value: T) => void;
  big?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={styles.tiles}>
      <legend>{legend}</legend>
      <div className={big ? styles.big : styles.small}>
        {options.map((option) => (
          <label key={option.value} data-tone={option.tone}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.icon && <Icon name={option.icon} size={24} weight={2.2} />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
