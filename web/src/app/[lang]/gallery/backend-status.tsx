import { connection } from "next/server";

import { createApiClient, fetchVersion } from "@/lib/api/client";
import { apiUrl } from "@/lib/config";

import styles from "./page.module.css";

/** Calls the API from the server on every request and says whether it answered. */
export async function BackendStatus() {
  await connection();
  const baseUrl = apiUrl();
  const result = await fetchVersion(createApiClient(baseUrl));

  return (
    <div className={`${styles.status} text-secondary`}>
      <p>The website is running.</p>
      <p role="status" data-api={result.ok ? "ok" : "unreachable"}>
        {result.ok
          ? `Connected to ${result.version.name} ${result.version.version}.`
          : `Cannot reach the API at ${baseUrl}. Start the backend or the mock server.`}
      </p>
    </div>
  );
}
