import { Suspense } from "react";

import { BackendStatus } from "./backend-status";

// Placeholder until the real screens arrive: proves the website runs and reaches the API.
export default function Home() {
  return (
    <main className="placeholder">
      <h1 className="text-sheet-title">Courtal</h1>
      <Suspense fallback={<p className="placeholder-status" aria-busy="true" />}>
        <BackendStatus />
      </Suspense>
    </main>
  );
}
