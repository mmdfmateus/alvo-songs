# syntax=docker/dockerfile:1
# Node 22, Debian slim (Prisma engines need glibc + openssl).
ARG NODE_IMAGE=node:22-bookworm-slim

# ---- deps: install with the pinned pnpm (packageManager) ----
FROM ${NODE_IMAGE} AS deps
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
# postinstall runs `prisma generate`, so the schema must be present.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
# Dummy URLs only so Prisma can parse the schema; nothing connects to them.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    DATABASE_URL_UNPOOLED=postgresql://build:build@localhost:5432/build \
    pnpm install --frozen-lockfile
# Exact Prisma version resolved by the lockfile (package.json only has a range).
RUN node -p "require('prisma/package.json').version" > /tmp/prisma-version

# ---- prisma-cli: standalone Prisma CLI at the version pinned in package.json ----
FROM ${NODE_IMAGE} AS prisma-cli
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /prisma-cli
COPY --from=deps /tmp/prisma-version /tmp/prisma-version
RUN PRISMA_VERSION="$(cat /tmp/prisma-version)" \
    && echo '{"name":"prisma-cli","private":true}' > package.json \
    && npm install --no-audit --no-fund --omit=dev "prisma@${PRISMA_VERSION}"

# ---- build ----
FROM deps AS build
COPY . .
ENV SKIP_ENV_VALIDATION=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_URL=postgresql://build:build@localhost:5432/build \
    DATABASE_URL_UNPOOLED=postgresql://build:build@localhost:5432/build
RUN pnpm build

# ---- runtime ----
FROM ${NODE_IMAGE} AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
RUN groupadd --system --gid 1001 app && useradd --system --uid 1001 --gid app app

COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/prisma ./prisma
COPY --from=prisma-cli --chown=app:app /prisma-cli /prisma-cli
# Env policy shared with the app (plain ESM, no dependencies).
COPY --chown=app:app src/app-env.js ./docker/app-env.mjs
COPY --chown=app:app docker/check-env.mjs ./docker/check-env.mjs
COPY --chown=app:app docker/entrypoint.sh ./docker/entrypoint.sh
RUN chmod +x ./docker/entrypoint.sh

USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["./docker/entrypoint.sh"]
