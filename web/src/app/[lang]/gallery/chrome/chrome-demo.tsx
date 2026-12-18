"use client";

import { useState } from "react";

import {
  BugReportPill,
  BellButton,
  ChatButton,
  CityPill,
  ConfirmDialog,
  CornerSlot,
  ProfileButton,
  showToast,
  TabBar,
  Toaster,
  type TabId,
  Wordmark,
} from "@/components/chrome";
import { Button } from "@/components/controls";
import { openSheet, Sheet } from "@/components/sheet";

import { KitReference } from "../controls/reference";
import bugPill from "./kit/bug-pill.png";
import headerPills from "./kit/header-pills.png";
import tabBar from "./kit/tab-bar.png";
import styles from "./page.module.css";

// The gallery is in English, with the prototype's wording: it is a tool for the team, not a screen.
const CLOSE = "Close";

type ConfirmKind = "cancelGame" | "leave" | "cancelRequest";

/** The prototype's confirm dialogs, and the toast each action shows afterwards. */
function confirmTexts(kind: ConfirmKind, organiser: string) {
  switch (kind) {
    case "cancelGame":
      return {
        title: "Cancel this game?",
        body: "Everyone who joined gets a message.",
        cancelLabel: "Keep it",
        confirmLabel: "Cancel game",
        done: "Game cancelled. Your players get a message.",
      };
    case "leave":
      return {
        title: "Leave this game?",
        body: `${organiser} gets a message and your spot opens up.`,
        cancelLabel: "Stay",
        confirmLabel: "Leave",
        done: "You left the game",
      };
    case "cancelRequest":
      return {
        title: "Cancel this request?",
        body: "You stop getting matches for it.",
        cancelLabel: "Keep it",
        confirmLabel: "Cancel request",
        done: "Request cancelled",
      };
  }
}

const TABS = [
  { id: "home", href: "#home", label: "Home" },
  { id: "courts", href: "#courts", label: "Courts" },
  { id: "games", href: "#games", label: "Games" },
  { id: "profile", href: "#profile", label: "Profile" },
] as const;

export function ChromeDemo({ organiser }: { organiser: string }) {
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [lastConfirm, setLastConfirm] = useState<ConfirmKind>("cancelGame");
  const [tab, setTab] = useState<TabId>("games");
  const [unread, setUnread] = useState(1);
  const texts = confirmTexts(confirm ?? lastConfirm, organiser);

  const ask = (kind: ConfirmKind) => {
    setLastConfirm(kind);
    setConfirm(kind);
  };

  return (
    <>
      <section className={styles.section} aria-labelledby="toast">
        <h2 id="toast" className="text-section-title">
          Toast
        </h2>
        <p className={`text-secondary ${styles.note}`}>
          Not in the kit&apos;s screenshots. It follows the prototype&apos;s code: it shows at the top for 1.8
          seconds and screen readers announce it.
        </p>
        <div className={styles.actions}>
          <Button size="medium" onClick={() => showToast("Game created. Your group chat is ready.")}>
            Game created
          </Button>
          <Button variant="white" size="medium" onClick={() => showToast("Game link copied")}>
            Game link copied
          </Button>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="confirm">
        <h2 id="confirm" className="text-section-title">
          Confirm dialogs
        </h2>
        <p className={`text-secondary ${styles.note}`}>
          Not in the kit&apos;s screenshots. The wording is the prototype&apos;s. Focus starts on the neutral
          button; Escape does the same as it.
        </p>
        <div className={styles.actions}>
          <Button variant="white" size="medium" onClick={() => ask("cancelGame")}>
            Cancel game
          </Button>
          <Button variant="white" size="medium" onClick={() => ask("leave")}>
            Leave game
          </Button>
          <Button variant="white" size="medium" onClick={() => ask("cancelRequest")}>
            Cancel request
          </Button>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="pills">
        <h2 id="pills" className="text-section-title">
          Header pills
        </h2>
        <div className={styles.compare}>
          <KitReference images={[{ src: headerPills, alt: "Home header in the kit" }]} />
          <div className={styles.site}>
            <span className={styles.siteLabel}>Website</span>
            <div className={styles.header}>
              <CityPill city="Cluj-Napoca" />
              <div className={styles.headerButtons}>
                <BellButton label="Notifications, 2 unread" unread={2} onClick={() => {}} />
                <ChatButton
                  label={unread ? `Chats, ${unread} unread` : "Chats"}
                  unread={unread}
                  onClick={() => setUnread(unread ? 0 : 1)}
                />
                <ProfileButton initial="I" label="Profile" onClick={() => setTab("profile")} />
              </div>
            </div>
            <p className={`text-secondary ${styles.note}`}>
              Here the chat button turns its badge on and off, and the profile button selects Profile in the
              tab bar.
            </p>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="corner">
        <h2 id="corner" className="text-section-title">
          Corner slot
        </h2>
        <div className={styles.compare}>
          <KitReference images={[{ src: bugPill, alt: "Something not working? pill in the kit" }]} />
          <div className={styles.site}>
            <span className={styles.siteLabel}>Website</span>
            <p className={`text-secondary ${styles.note}`}>
              The pill is in the top right corner of this page. It stays above open sheets and keeps working
              there.
            </p>
            <Button variant="white" size="medium" onClick={() => openSheet("chrome-demo")}>
              Open a sheet
            </Button>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="tabs">
        <h2 id="tabs" className="text-section-title">
          Tab bar
        </h2>
        <div className={styles.compare}>
          <KitReference images={[{ src: tabBar, alt: "Tab bar in the kit with Games selected" }]} />
          <div className={styles.site}>
            <span className={styles.siteLabel}>Website</span>
            <p className={`text-secondary ${styles.note}`}>The tab bar is at the bottom of this page.</p>
          </div>
        </div>
      </section>

      <TabBar
        items={[...TABS]}
        current={tab}
        label="Main"
        onNavigate={(id, event) => {
          event.preventDefault();
          setTab(id);
        }}
      />

      <section className={styles.section} aria-labelledby="wordmark">
        <h2 id="wordmark" className="text-section-title">
          Wordmark
        </h2>
        <p className={`text-secondary ${styles.note}`}>
          On dark backgrounds: Welcome, and the game card of the invite page.
        </p>
        <div className={styles.dark}>
          <Wordmark width={140} height={50} label="Courtal" />
        </div>
      </section>

      <CornerSlot>
        <BugReportPill label="Something not working?" onClick={() => openSheet("report")} />
      </CornerSlot>

      <Sheet name="chrome-demo" title="Above a sheet" closeLabel={CLOSE} height={78}>
        <p className={`text-secondary ${styles.note}`}>
          The pill in the corner and the toast stay above this sheet. A confirm dialog covers both.
        </p>
        <div className={styles.actions}>
          <Button size="medium" onClick={() => showToast("Game link copied")}>
            Show a toast
          </Button>
          <Button variant="white" size="medium" onClick={() => ask("cancelGame")}>
            Cancel game
          </Button>
        </div>
      </Sheet>

      <Sheet name="report" title="Something not working?" closeLabel={CLOSE} height={62} desktop="dialog">
        <p className={`text-secondary ${styles.note}`}>The report form comes with E10-S8.</p>
      </Sheet>

      <ConfirmDialog
        open={confirm !== null}
        title={texts.title}
        body={texts.body}
        cancelLabel={texts.cancelLabel}
        confirmLabel={texts.confirmLabel}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          showToast(texts.done);
        }}
      />

      <Toaster />
    </>
  );
}
