"use client";

import { Avatar, GameCard, type GameCardStatus, VenueCard } from "@/components/cards";
import { showToast, Toaster } from "@/components/chrome";

import { KitReference } from "../controls/reference";
import avatarLarge from "./kit/avatar-large.png";
import avatarRows from "./kit/avatar-rows.png";
import gameCard from "./kit/game-card.png";
import venueBadgeMixed from "./kit/venue-badge-mixed.png";
import venueCard from "./kit/venue-card.png";
import styles from "./page.module.css";
import type { SampleGame, SampleVenue } from "./seed";

// The gallery is in English, with the prototype's wording: it is a tool for the team, not a screen.

/** The prototype's tag for each state. */
const STATUS_LABEL: Record<Exclude<GameCardStatus, "organiser">, string> = {
  join: "Join",
  pending: "Pending",
  in: "You're in",
  confirm: "Confirm",
};

function Card({ game, status, requests }: { game: SampleGame; status: GameCardStatus; requests?: number }) {
  const statusLabel =
    status === "organiser"
      ? requests
        ? `${requests} request${requests === 1 ? "" : "s"}`
        : undefined
      : STATUS_LABEL[status];
  return (
    <GameCard
      label={game.label}
      sport={game.sport}
      title={game.title}
      venue={game.venue}
      weekday={game.weekday}
      day={game.day}
      time={game.time}
      spotsTaken={game.spotsTaken}
      spotsTotal={game.spotsTotal}
      spotsLabel={game.spotsLabel}
      level={game.level}
      status={status}
      statusLabel={statusLabel}
      onClick={() => showToast(`Opens ${game.title}`)}
    />
  );
}

export function CardsDemo({ games, venues }: { games: SampleGame[]; venues: SampleVenue[] }) {
  const [tennis, football, padel, singles, fiveASide] = games;
  const venueById = (id: string) => venues.find((venue) => venue.id === id)!;

  return (
    <>
      <section className={styles.section} aria-labelledby="game-card">
        <h2 id="game-card" className="text-section-title">
          Game card
        </h2>
        <div className={styles.compare}>
          <KitReference images={[{ src: gameCard, alt: "Game card in the kit, with Join" }]} />
          <div className={styles.site}>
            <span className={styles.siteLabel}>Website</span>
            <Card game={tennis} status="join" />
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="states">
        <h2 id="states" className="text-section-title">
          States
        </h2>
        <p className={`text-secondary ${styles.note}`}>
          After you ask to join, then once the organiser accepts you, then your own games: with two join
          requests, and with none yet.
        </p>
        <div className={styles.cards}>
          <Card game={football} status="pending" />
          <Card game={padel} status="in" />
          <Card game={fiveASide} status="organiser" requests={2} />
          <Card game={singles} status="organiser" />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="venue-card">
        <h2 id="venue-card" className="text-section-title">
          Venue card
        </h2>
        <div className={styles.compare}>
          <KitReference
            images={[
              { src: venueCard, alt: "Venue card in the kit, with Book online" },
              { src: venueBadgeMixed, alt: "Online and phone badge in the kit" },
            ]}
          />
          <div className={styles.site}>
            <span className={styles.siteLabel}>Website</span>
            {["clujana", "unirea", "porumb"].map((id) => {
              const venue = venueById(id);
              return (
                <VenueCard
                  key={id}
                  sport={venue.sport}
                  name={venue.name}
                  sports={venue.sports}
                  booking={venue.booking}
                  onClick={() => showToast(`Opens ${venue.name}`)}
                />
              );
            })}
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="avatars">
        <h2 id="avatars" className="text-section-title">
          Avatars
        </h2>
        <div className={styles.compare}>
          <KitReference
            images={[
              { src: avatarRows, alt: "Join requests in the kit, with Fresh avatars" },
              { src: avatarLarge, alt: "Your avatar on Profile in the kit" },
            ]}
          />
          <div className={styles.site}>
            <span className={styles.siteLabel}>Website</span>
            <ul className={styles.rows} aria-label="Players">
              <li>
                <Avatar name={football.organiser} tone="organiser" />
                {football.organiser}, organiser
              </li>
              {football.players.slice(1, 3).map((name) => (
                <li key={name}>
                  <Avatar name={name} />
                  {name}
                </li>
              ))}
              <li>
                <Avatar name="Iarina" tone="you" />
                You
              </li>
            </ul>
            <div className={styles.sizes}>
              <Avatar name="Iarina" tone="you" size="large" label="Iarina" />
              <Avatar name="Mara" size="medium" label="Mara" />
              <Avatar name="Ștefan" size="small" label="Ștefan" />
            </div>
            <p className={`text-secondary ${styles.note}`}>
              68, 36 and 32 px, as in the prototype. Fresh for other players, Abyss with a green letter for
              you, green for the organiser.
            </p>
          </div>
        </div>
      </section>

      <Toaster />
    </>
  );
}
