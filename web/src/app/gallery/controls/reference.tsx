import Image, { type StaticImageData } from "next/image";

import styles from "./page.module.css";

/** Parts of kit/screenshots/, cut by scripts/crop-kit-references.mjs. They are 2x, so shown at half size. */
export function KitReference({ images }: { images: Array<{ src: StaticImageData; alt: string }> }) {
  return (
    <figure className={styles.kit}>
      <figcaption>Kit</figcaption>
      <div className={styles.kitImages}>
        {images.map(({ src, alt }) => (
          <Image
            key={src.src}
            src={src}
            alt={alt}
            width={src.width / 2}
            height={src.height / 2}
            unoptimized
          />
        ))}
      </div>
    </figure>
  );
}
