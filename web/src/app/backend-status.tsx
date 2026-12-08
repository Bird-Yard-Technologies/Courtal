import { headers } from "next/headers";

import { createApiClient, fetchVersion } from "@/lib/api/client";
import { apiUrl } from "@/lib/config";
import { pickLanguage, type Language } from "@/lib/language";

const MESSAGES: Record<
  Language,
  {
    running: string;
    connected: (name: string, version: string) => string;
    unreachable: (url: string) => string;
  }
> = {
  en: {
    running: "The website is running.",
    connected: (name, version) => `Connected to ${name} ${version}.`,
    unreachable: (url) => `Cannot reach the API at ${url}. Start the backend or the mock server.`,
  },
  ro: {
    running: "Site-ul funcționează.",
    connected: (name, version) => `Conectat la ${name} ${version}.`,
    unreachable: (url) => `Nu pot contacta API-ul la ${url}. Pornește backend-ul sau serverul mock.`,
  },
};

/** Calls the API from the server on every request and says whether it answered. */
export async function BackendStatus() {
  const language = pickLanguage((await headers()).get("accept-language"));
  const t = MESSAGES[language];
  const baseUrl = apiUrl();
  const result = await fetchVersion(createApiClient(baseUrl));

  return (
    <div lang={language} className="placeholder-status text-secondary">
      <p>{t.running}</p>
      <p role="status" data-api={result.ok ? "ok" : "unreachable"}>
        {result.ok ? t.connected(result.version.name, result.version.version) : t.unreachable(baseUrl)}
      </p>
    </div>
  );
}
