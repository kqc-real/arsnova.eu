# =============================================================================
# arsnova.eu – Multi-Stage Dockerfile
# Stage 1: Install dependencies + build
# Stage 2: Production image (node:24-trixie-slim, Digest-Pinning)
#
# Beide Stages verwenden dieselbe Multi-Arch-Index-Referenz von Docker Hub
# (OCI image index), nicht einen plattformspezifischen Manifest-Digest.
# Geprüft: 2026-12-18 via
#   docker buildx imagetools inspect node:24-trixie-slim
# Aktualisierung des Digests: docs/SECURITY-OVERVIEW.md
#   („Container-Basisimage“).
# =============================================================================

# ─── Stage 1: Build ─────────────────────────────────────────────────────────
FROM node:24-trixie-slim@sha256:dba4ec110a0d6a2f5c030319586a231e634325e344b80577e25f9cbf303aa6f7 AS builder

# Prisma benötigt OpenSSL bereits bei der Client-Generierung.
RUN apt-get update -o APT::Update::Error-Mode=any \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package manifests + npm config first (layer caching)
COPY package.json package-lock.json .npmrc ./
COPY libs/shared-types/package.json libs/shared-types/
COPY libs/session-export-report/package.json libs/session-export-report/
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/

RUN npm ci

# Copy source
COPY tsconfig.json ./
COPY libs/ libs/
COPY apps/backend/ apps/backend/
COPY apps/frontend/ apps/frontend/
COPY prisma/ prisma/

# Generate Prisma client
RUN npx prisma generate

# Build shared-types + backend (tsc -b handles project references).
# Postbuild: Node ESM in production requires explicit .js extensions in dist/
# for every ESM workspace emitted by tsc -b (shared-types + session-export-report).
COPY scripts/fix-esm-imports.mjs scripts/ensure-schema.mjs scripts/ensure-schema.d.mts scripts/
RUN npx tsc -b apps/backend/tsconfig.json \
    && node scripts/fix-esm-imports.mjs

# Build frontend localized (de/en/fr/es/it) including root redirect index
RUN npm run build:localize -w @arsnova/frontend

# ─── Stage 2: Production ────────────────────────────────────────────────────
FROM node:24-trixie-slim@sha256:dba4ec110a0d6a2f5c030319586a231e634325e344b80577e25f9cbf303aa6f7 AS production

# System-Chromium für PDF, wget für die App- und Relay-Healthchecks.
RUN apt-get update -o APT::Update::Error-Mode=any \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      ca-certificates chromium fontconfig fonts-freefont-ttf fonts-noto-core \
      fonts-noto-color-emoji openssl wget \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ARG APP_VERSION=1.5.0
ENV NODE_ENV=production \
    APP_VERSION=$APP_VERSION

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium \
    PUBLIC_FRONTEND_URL=http://127.0.0.1:3000 \
    HOME=/tmp

# Copy package manifests + npm config, install production deps only
COPY package.json package-lock.json .npmrc ./
COPY libs/shared-types/package.json libs/shared-types/
COPY libs/session-export-report/package.json libs/session-export-report/
COPY apps/backend/package.json apps/backend/

RUN npm ci --omit=dev \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /opt/yarn-v* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
      /root/.npm /tmp/.npm

# Copy Prisma schema, config + generated client
COPY prisma/ prisma/
COPY prisma.config.ts tsconfig.json ./
COPY --from=builder /app/node_modules/.prisma node_modules/.prisma

# Copy compiled backend
COPY --from=builder /app/apps/backend/dist apps/backend/dist
COPY --from=builder /app/apps/backend/assets/qa-summary apps/backend/assets/qa-summary
COPY --from=builder /app/apps/backend/assets/instance-branding apps/backend/assets/instance-branding

# Copy compiled shared-types (needed at runtime via npm workspace resolution)
COPY --from=builder /app/libs/shared-types/dist libs/shared-types/dist
COPY --from=builder /app/libs/shared-types/package.json libs/shared-types/package.json
COPY --from=builder /app/libs/session-export-report/dist libs/session-export-report/dist
COPY --from=builder /app/libs/session-export-report/package.json libs/session-export-report/package.json

# Copy Angular build output (served by Express as static files)
COPY --from=builder /app/apps/frontend/dist/browser apps/frontend/dist

# Entrypoint: versionierte Migrationen vor dem App-Start anwenden
COPY scripts/docker-entrypoint.sh /app/scripts/
COPY deploy/production/profiles/arsnova.click.json deploy/production/profiles/arsnova.click.json
COPY scripts/container-runtime-smoke.mjs scripts/build-instance-demo-pdfs.mjs /app/scripts/
COPY scripts/pdf-worker-healthcheck.mjs /app/scripts/
COPY scripts/pdf-worker-runtime-smoke.mjs /app/scripts/
RUN chmod +x /app/scripts/docker-entrypoint.sh \
    && mkdir -p /run/pdf-worker /run/spacy \
    && mkdir -p /app/apps/backend/assets/instance-branding/prebuilt-reports \
    && chown node:node /run/pdf-worker /run/spacy /app/apps/backend/assets/instance-branding/prebuilt-reports

# Nach allen Installationen und Kopien auch geerbte SUID-/SGID-Bits entfernen.
RUN find / -xdev -type f -perm /6000 -exec chmod a-s {} +

# App, Prisma-Migrationen und Chromium benötigen keine Root-Rechte.
USER node

# Render trusted demo fixtures at build time. App runtime keeps worker mode.
RUN NODE_ENV=development PDF_RENDER_MODE=local node /app/scripts/build-instance-demo-pdfs.mjs

ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/trpc/health.check || exit 1

EXPOSE 3000

CMD ["node", "apps/backend/dist/index.js"]
