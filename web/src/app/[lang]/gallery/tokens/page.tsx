import type { Metadata } from "next";

import styles from "./page.module.css";
import { TokenValue } from "./token-value";
import {
  COLOR_TOKENS,
  FILL_TOKENS,
  GLASS_TOKENS,
  LAYOUT_TOKENS,
  MOTION_TOKENS,
  ONE_OFF_COLOR_TOKENS,
  OTHER_TOKENS,
  RADIUS_TOKENS,
  SHADOW_TOKENS,
  TEXT_STYLES,
} from "./tokens";

// A test page for the team and the agents, not a product screen: it shows every design token and text
// style so they can be checked against the kit. It is not linked from anywhere and not indexed.
export const metadata: Metadata = {
  title: "Design tokens",
  robots: { index: false, follow: false },
};

function Swatches({ id, title, tokens }: { id: string; title: string; tokens: readonly string[] }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className="text-section-title">
        {title}
      </h2>
      <ul className={styles.grid}>
        {tokens.map((name) => (
          <li key={name} className={styles.item}>
            <span className={styles.swatch} style={{ background: `var(${name})` }} />
            <span className="text-label">{name}</span>
            <TokenValue name={name} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function TokensPage() {
  return (
    <main className={styles.page}>
      <h1 className="text-screen-title">Design tokens</h1>
      <p className="text-secondary">
        Every token in src/styles/tokens.css and every text style in src/styles/type.css.
      </p>

      <Swatches id="colours" title="Colours" tokens={COLOR_TOKENS} />
      <Swatches id="fills" title="Lines and fills" tokens={FILL_TOKENS} />
      <Swatches id="one-off-colours" title="One-off colours" tokens={ONE_OFF_COLOR_TOKENS} />

      <section className={styles.section} aria-labelledby="radii">
        <h2 id="radii" className="text-section-title">
          Radii
        </h2>
        <ul className={styles.grid}>
          {RADIUS_TOKENS.map((name) => (
            <li key={name} className={styles.item}>
              <span className={styles.radius} style={{ borderRadius: `var(${name})` }} />
              <span className="text-label">{name}</span>
              <TokenValue name={name} />
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="elevation">
        <h2 id="elevation" className="text-section-title">
          Elevation
        </h2>
        <ul className={styles.grid}>
          {SHADOW_TOKENS.map((name) => (
            <li key={name} className={styles.item}>
              <span
                className={styles.shadow}
                style={{
                  boxShadow: `var(${name})`,
                  background:
                    name === "--shadow-primary"
                      ? "var(--color-green)"
                      : name === "--shadow-join"
                        ? "var(--color-fresh)"
                        : undefined,
                }}
              />
              <span className="text-label">{name}</span>
              <TokenValue name={name} />
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="glass">
        <h2 id="glass" className="text-section-title">
          Glass
        </h2>
        <div className={styles.glassStage}>
          <div className={`glass ${styles.glassSample}`}>
            <span className="text-label">Light glass</span>
          </div>
          <div className={`glass-sheet ${styles.glassSample}`}>
            <span className="text-label">Sheet glass</span>
          </div>
        </div>
        <ul className={styles.list}>
          {GLASS_TOKENS.map((name) => (
            <li key={name}>
              <span className="text-label">{name}</span> <TokenValue name={name} />
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="motion">
        <h2 id="motion" className="text-section-title">
          Motion
        </h2>
        <p className="text-secondary">With Reduce Motion on, both durations drop to 0.01ms.</p>
        <ul className={styles.list}>
          {MOTION_TOKENS.map((name) => (
            <li key={name}>
              <span className="text-label">{name}</span> <TokenValue name={name} />
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="layout">
        <h2 id="layout" className="text-section-title">
          Layout
        </h2>
        <ul className={styles.list}>
          {LAYOUT_TOKENS.map((name) => (
            <li key={name}>
              <span className="text-label">{name}</span> <TokenValue name={name} />
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="type">
        <h2 id="type" className="text-section-title">
          Type
        </h2>
        <ul className={`${styles.list} ${styles.fontList}`}>
          {OTHER_TOKENS.map((name) => (
            <li key={name}>
              <span className="text-label">{name}</span> <TokenValue name={name} />
            </li>
          ))}
        </ul>
        <ul className={styles.typeList}>
          {TEXT_STYLES.map((style) => (
            <li key={style.className} className={styles.typeItem}>
              <span className="text-caption">
                {style.role}, .{style.className}
              </span>
              <span className={style.className} data-text-style={style.className}>
                {style.sample}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
