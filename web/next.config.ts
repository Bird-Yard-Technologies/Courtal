import path from "node:path";

import type { NextConfig } from "next";

import { apiUrl } from "./src/lib/config";

// The repository's root. The website builds in the kit's seed (src/lib/reference/seed.ts), which is
// outside web/, so the build may read from the whole repository.
const repository = path.resolve(process.cwd(), "..");

const nextConfig: NextConfig = {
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
