# syntax=docker/dockerfile:1
# The website image. Build it from the repository root, because the website reads the build kit (kit/) while it builds:
#   docker build -f infra/docker/web.Dockerfile -t courtal-web .
#
# COURTAL_API_URL is where the website forwards /api. It is read when the website is built and again when it starts
# (web/next.config.ts), so the build argument and the container's environment should match.
# NEXT_PUBLIC_GOOGLE_CLIENT_ID is built into the pages; CI passes the repository variable GOOGLE_CLIENT_ID.

FROM node:24-alpine AS build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY kit/ /src/kit/
COPY web/ ./
ARG COURTAL_API_URL=http://backend:8080
ENV COURTAL_API_URL=${COURTAL_API_URL}
# The Google OAuth client id for "Continue with Google". It is public, and built into the pages (NEXT_PUBLIC_), so it
# is a build argument. Empty: the Google button says it is not available. One client serves every environment (D14).
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=
ENV NEXT_PUBLIC_GOOGLE_CLIENT_ID=${NEXT_PUBLIC_GOOGLE_CLIENT_ID}
# The Google Maps key, for the map behind Welcome and Home and the venue map in Organise. Public too, and restricted
# to Courtal's addresses in Google Cloud. Empty: no map, and Google is never contacted.
ARG NEXT_PUBLIC_GOOGLE_MAPS_KEY=
ENV NEXT_PUBLIC_GOOGLE_MAPS_KEY=${NEXT_PUBLIC_GOOGLE_MAPS_KEY}
RUN npm run build && rm -rf .next/cache

FROM node:24-alpine
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts
# next.config.ts and the module it imports are read again at start.
COPY web/next.config.ts ./
COPY web/src/lib/config.ts ./src/lib/config.ts
COPY --from=build --chown=node:node /src/web/.next ./.next
ARG COURTAL_API_URL=http://backend:8080
ENV COURTAL_API_URL=${COURTAL_API_URL}
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1
CMD ["node_modules/.bin/next", "start"]
