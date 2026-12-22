# syntax=docker/dockerfile:1.7
# Production image for any host that runs containers (HOST-03). Vercel does not use this file.
#   docker build --build-arg APP_URL=https://your-domain -t sd-mocktail .
#   docker run --env-file .env.production -p 3000:3000 sd-mocktail
# Settings come from environment variables at run time (see .env.example and docs/SETUP.md).

FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && apk add --no-cache libc6-compat

# 1. Dependencies (the test database binary is not downloaded: tests do not run in this image)
FROM base AS deps
WORKDIR /app
ENV MONGOMS_DISABLE_POSTINSTALL=1
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# 2. Build with standalone output
FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Prerendered pages embed absolute share-image links, so the public address is needed at build time.
ARG APP_URL
ENV APP_URL=$APP_URL BUILD_STANDALONE=1
RUN pnpm build

# 3. Small runtime image, running as a non-root user
FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
