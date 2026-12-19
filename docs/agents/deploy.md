# Deploy

The app ships as a platform-neutral Docker image (`Dockerfile`, Node 22, Next.js `output: "standalone"`).

## Build

Multi-stage: deps (pnpm via corepack, pinned by `packageManager`, `--frozen-lockfile`, honours `allowBuilds`) -> build (`pnpm build` = `prisma generate && next build`, `SKIP_ENV_VALIDATION=1`) -> slim runtime. The build needs no database and no secrets. The runtime image also carries `prisma/` and a standalone Prisma CLI (installed with npm at the version pinned in `package.json`).

```sh
docker build -t alvo-songs .
```

## What runs at start

`docker/entrypoint.sh`, as a non-root user:

1. `docker/check-env.mjs` fails fast (non-zero exit, names of missing vars only) if `DATABASE_URL` / `DATABASE_URL_UNPOOLED` are unset, or, when `APP_ENV=production`, `AUTH_SECRET` / `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`.
2. `prisma migrate deploy` against `DATABASE_URL_UNPOOLED`.
3. `exec node server.js` on `PORT` (default 3000), `HOSTNAME=0.0.0.0`.

`GET /api/health` returns 200 without touching the database (used by the image `HEALTHCHECK`).

## Environment variables

| Name | Meaning |
| --- | --- |
| `DATABASE_URL` | Postgres URL used by the app at runtime (pooled is fine). Required. |
| `DATABASE_URL_UNPOOLED` | Direct Postgres URL used by `prisma migrate deploy`. Required. Can equal `DATABASE_URL` for a plain Postgres. |
| `APP_ENV` | `production`, `preview` or `development`. `production` requires the auth secrets. Falls back to `VERCEL_ENV`, then `development`. |
| `APP_URL` | Public origin of the app (server-side tRPC base URL). Falls back to the origin of `AUTH_URL`, then `VERCEL_URL`, then localhost. |
| `AUTH_URL` | Auth.js base URL (origin, or origin + `/api/auth`). Set it off Vercel: without it, Auth.js may build OAuth URLs from the container bind host (`0.0.0.0:3000`) unless the proxy forwards `X-Forwarded-Host`. |
| `AUTH_TRUST_HOST` | Set `true` behind a reverse proxy that is not Vercel. |
| `AUTH_SECRET` | Auth.js session secret. Required when `APP_ENV=production`. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google OAuth client. Required when `APP_ENV=production`. |
| `AUTH_REDIRECT_PROXY_URL` | Optional OAuth redirect proxy for preview deploys. |
| `PORT` | Listen port, default 3000. |

## Run locally

With the local Postgres from `./start-database.sh` (or any Postgres reachable from the container):

```sh
docker run --rm -p 3000:3000 \
  -e DATABASE_URL=postgresql://postgres:alvo_dev@host.docker.internal:5432/alvo_songs \
  -e DATABASE_URL_UNPOOLED=postgresql://postgres:alvo_dev@host.docker.internal:5432/alvo_songs \
  -e AUTH_TRUST_HOST=true \
  --add-host=host.docker.internal:host-gateway \
  alvo-songs
```

Seed from the host with `pnpm db:seed` (same `DATABASE_URL*`). Without `APP_ENV` the auth secrets are optional; with `APP_ENV=production` they are required.

## Vercel

Vercel still migrates on deploy: `vercel.json` sets `buildCommand` to `pnpm vercel-build` (`prisma generate`, `prisma migrate deploy`, `next build`). `pnpm build` itself never migrates; run `pnpm db:migrate:deploy` for that.
