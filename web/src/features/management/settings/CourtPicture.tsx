import type { Surface } from "./courts";
import styles from "./settings.module.css";

/** A court's lines from above, on a 96 by 54 picture. The tennis ones are the approved design's. */
const LINES: Record<string, string> = {
  tennis: "M12 9h72v36H12zM12 14h72M12 40h72M30 14v26M66 14v26M30 27h36M48 6v42",
  padel: "M12 9h72v36H12zM27 9v36M69 9v36M27 27h42M48 6v42",
  football:
    "M12 9h72v36H12zM48 9v36M41 27a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 17h11v20H12M84 17H73v20h11",
  volleyball: "M12 9h72v36H12zM36 9v36M60 9v36M48 6v42",
  basketball:
    "M12 9h72v36H12zM48 9v36M42 27a6 6 0 1 0 12 0a6 6 0 1 0-12 0M12 21h13v12H12M84 21H71v12h13M12 12c26 0 26 30 0 30M84 12c-26 0-26 30 0 30",
};

export function CourtPicture({ sportId, surface }: { sportId: string; surface?: Surface | null }) {
  return (
    <svg
      viewBox="0 0 96 54"
      className={styles.picture}
      data-surface={surface ?? undefined}
      fill="none"
      stroke="#fff"
      strokeWidth="1.2"
      aria-hidden="true"
    >
      <path d={LINES[sportId] ?? LINES.tennis} />
    </svg>
  );
}
