import type { Metadata } from "next";

import { CardsDemo } from "./cards-demo";
import styles from "./page.module.css";
import { loadCardSeed } from "./seed";

// A test page for the team and the agents, not a product screen: the game card in each state, the venue card
// and the avatars, next to the matching parts of kit/screenshots/. It is not linked from anywhere and not
// indexed. The component gallery (COURTAL-46) takes it over.
export const metadata: Metadata = {
  title: "Cards",
  robots: { index: false, follow: false },
};

export default async function CardsPage() {
  const { games, venues } = await loadCardSeed();
  return (
    <main className={styles.page}>
      <h1 className="text-screen-title">Cards</h1>
      <p className="text-secondary">
        The game card, the venue card and the avatars, from src/components/cards, next to the kit&apos;s
        screenshots. The games and venues come from the kit&apos;s seed.
      </p>
      <CardsDemo games={games} venues={venues} />
    </main>
  );
}
