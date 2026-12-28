"use client";

import { useState, type MouseEvent } from "react";

import { ManagementFrame, Page } from "@/features/management/ManagementFrame";
import {
  closing,
  Button,
  ChoiceRow,
  ListField,
  Notice,
  SidePanel,
  SmallCard,
  TextField,
  type NoticeContent,
} from "@/features/management/ui";

import styles from "./parts.module.css";

// The words and the made-up people are the approved design's, so the page can be held next to it.
const options = (...labels: string[]) => labels.map((label) => ({ value: label, label }));
const BOOKINGS = [
  { name: "Ionescu D.", phone: "0700 000 124", time: "19:00-20:30", due: "180 lei" },
  { name: "Iarina", phone: "0700 000 131", time: "19:00-20:00", due: null },
];

export function PartsDemo() {
  const [view, setView] = useState("Zi");
  const [court, setCourt] = useState("Teren 2");
  const [length, setLength] = useState("90 min");
  const [panel, setPanel] = useState(false);
  const [card, setCard] = useState<{ anchor: HTMLElement; booking: (typeof BOOKINGS)[number] } | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const [saved, setSaved] = useState(0);

  function showNotice() {
    setSaved(saved + 1);
    setNotice({
      id: saved,
      message: "Teren 4 e în calendar",
      undo: { label: "Renunță", onUndo: () => {} },
    });
  }

  return (
    <div lang="ro">
      <ManagementFrame venue="[NUME BAZĂ]" person="Mihai">
        <Page title="Joi, 6 nov">
          <div className={styles.row}>
            <Button>Azi</Button>
            <ChoiceRow
              label="Arată"
              hideLabel
              options={options("Zi", "Săptămână")}
              value={view}
              onChange={setView}
            />
            <Button variant="primary" icon="plus" onClick={() => setPanel(true)}>
              Rezervare
            </Button>
            <Button variant="danger" icon="close">
              Anulează
            </Button>
            <Button disabled>Indisponibil</Button>
            <Button onClick={showNotice}>Arată mesajul</Button>
          </div>
          <div className={styles.row}>
            {BOOKINGS.map((booking) => (
              <button
                key={booking.name}
                type="button"
                className={styles.booking}
                data-tone={booking.due ? "due" : "paid"}
                onClick={(event: MouseEvent<HTMLElement>) =>
                  setCard({ anchor: event.currentTarget, booking })
                }
              >
                {booking.name} <span>{booking.due}</span>
              </button>
            ))}
          </div>
        </Page>

        {panel && (
          <SidePanel
            title="Modifică"
            onClose={() => setPanel(false)}
            footer={
              <>
                <Button variant="primary" size="large" fullWidth onClick={() => setPanel(false)}>
                  Salvează
                </Button>
                <div className={styles.pair}>
                  <Button>Nu a venit</Button>
                  <Button variant="danger">Anulează</Button>
                </div>
              </>
            }
          >
            <TextField label="Nume" defaultValue="Ionescu D." autoFocus />
            <TextField label="Telefon" type="tel" placeholder="Opțional" />
            <ChoiceRow
              label="Teren"
              options={options("Teren 1", "Teren 2", "Teren 3")}
              value={court}
              onChange={setCourt}
            />
            <div className={styles.pair}>
              <ListField label="Data" options={options("Joi, 6 nov", "Vineri, 7 nov")} />
              <ListField label="Ora" options={options("18:30", "19:00", "19:30")} defaultValue="19:00" />
            </div>
            <ChoiceRow
              label="Durata"
              options={options("60 min", "90 min", "120 min")}
              value={length}
              onChange={setLength}
            />
          </SidePanel>
        )}
        {card && (
          <SmallCard
            key={card.booking.name}
            anchor={card.anchor}
            label={card.booking.name}
            tone={card.booking.due ? "due" : "paid"}
            icon={card.booking.due ? "cash" : "check"}
            band={
              card.booking.due ? (
                <>
                  <b>{card.booking.due}</b>de încasat
                </>
              ) : (
                <b>Plătit</b>
              )
            }
            onClose={() => setCard(null)}
          >
            <p className={styles.who}>
              <b>{card.booking.name}</b>
              <span>{card.booking.phone}</span>
              <br />
              {card.booking.time}
            </p>
            {card.booking.due && (
              <Button variant="primary" icon="check" fullWidth>
                Am încasat
              </Button>
            )}
            <div className={styles.pair}>
              <Button icon="pen">Modifică</Button>
              <Button variant="danger" icon="close">
                Anulează
              </Button>
            </div>
          </SmallCard>
        )}
        <Notice notice={notice} onClose={(id) => setNotice(closing(id))} />
      </ManagementFrame>
    </div>
  );
}
