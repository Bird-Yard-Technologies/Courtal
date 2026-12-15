import { readFileSync } from "node:fs";
import path from "node:path";

import type { NextConfig } from "next";

import { apiUrl } from "./src/lib/config";

// The repository's root. The website builds in the kit's seed (src/lib/reference/seed.ts), which is
// outside web/, so the build may read from the whole repository.
const repository = path.resolve(process.cwd(), "..");

// The website's version, sent with bug reports (COURTAL-98): the package's version, and the build's name
// (COURTAL_VERSION, such as "sha-1a2b3c4") when the build is given one.
const { version } = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as {
  version: string;
};
const appVersion = [version, process.env.COURTAL_VERSION?.trim()].filter(Boolean).join(" ");

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: appVersion },
  turbopack: { root: repository },
  outputFileTracingRoot: repository,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The browser calls the API on the website's own address, so the backend's session cookies stay
  // first-party. Read when the website is built and started; set COURTAL_API_URL for both. /ws is the
  // chat's live connection (api/CHAT.md); Next forwards the WebSocket upgrade too.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${apiUrl()}/api/:path*` },
      { source: "/ws", destination: `${apiUrl()}/ws` },
    ];
  },
};

export default nextConfig;
