# syntax=docker/dockerfile:1
# The website image. Build it from the repository root, because the website reads the build kit (kit/) while it builds:
#   docker build -f infra/docker/web.Dockerfile -t courtal-web .
#
# COURTAL_API_URL is where the website forwards /api. It is read when the website is built and again when it starts
# (web/next.config.ts), so the build argument and the container's environment should match.

FROM node:25-alpine AS build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY kit/ /src/kit/
COPY web/ ./
ARG COURTAL_API_URL=http://backend:8080
ENV COURTAL_API_URL=${COURTAL_API_URL}
RUN npm run build && rm -rf .next/cache

FROM node:25-alpine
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
