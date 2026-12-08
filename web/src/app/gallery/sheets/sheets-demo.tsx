"use client";

import { useState } from "react";

import { Button, TextInput } from "@/components/controls";
import { closeSheet, openSheet, Sheet } from "@/components/sheet";

import styles from "./page.module.css";

// The test page is in English; the website's languages arrive with COURTAL-46.
const CLOSE = "Close";

export function SheetsDemo() {
  const [name, setName] = useState("");

  return (
    <>
      <div className={styles.actions}>
        <Button fullWidth onClick={() => openSheet("demo")}>
          Open a sheet
        </Button>
        <Button variant="white" fullWidth onClick={() => openSheet("dialog-demo")}>
          Open a dialog
        </Button>
      </div>

      <Sheet
        name="demo"
        title="A demo sheet"
        closeLabel={CLOSE}
        height={90}
        footer={
          <Button fullWidth onClick={closeSheet}>
            Done
          </Button>
        }
      >
        <p className={`text-secondary ${styles.text}`}>
          What you type stays here while another sheet is open on top.
        </p>
        <div className={styles.stack}>
          <TextInput
            label="Your name"
            placeholder="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button variant="white" size="medium" fullWidth onClick={() => openSheet("demo-child:7")}>
            Open another sheet
          </Button>
          <ol className={styles.rows} aria-label="Rows to scroll">
            {Array.from({ length: 16 }, (_, i) => (
              <li key={i}>Row {i + 1}</li>
            ))}
          </ol>
        </div>
      </Sheet>

      <Sheet name="demo-child" title="A sheet on top" closeLabel={CLOSE} height={62}>
        {(param) => (
          <>
            <p className={`text-secondary ${styles.text}`}>
              Close it to go back to the first sheet. It was opened with {param ?? "nothing"} in the URL.
            </p>
            <div className={styles.stack}>
              <Button variant="dark" fullWidth onClick={closeSheet}>
                Back to the first sheet
              </Button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet
        name="dialog-demo"
        title="A dialog on desktop"
        closeLabel={CLOSE}
        height={62}
        desktop="dialog"
        footer={
          <Button fullWidth onClick={closeSheet}>
            Done
          </Button>
        }
      >
        <p className={`text-secondary ${styles.text}`}>
          On a phone this is a sheet like the others. On a wide screen it opens in the middle, for short steps
          such as signing in.
        </p>
      </Sheet>
    </>
  );
}
