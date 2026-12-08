import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

export type PressableProps = {
  /** Where the card goes. Without it, the card is a button that calls onClick. */
  href?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
};

/** A whole card as one link or one button, so it is a single tap target with a single name. */
export function Pressable({
  href,
  onClick,
  className,
  children,
}: PressableProps & { className: string; children: ReactNode }) {
  if (href !== undefined) {
    return (
      <Link href={href} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick}>
      {children}
    </button>
  );
}
