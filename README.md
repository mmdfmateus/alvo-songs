# Alvo Cifras

Alvo Cifras: song catalog (cifras + letras) and COMU program slides builder.

**Spec (v1):** [`docs/prd/v1.md`](docs/prd/v1.md) · **Glossary:** [`CONTEXT.md`](CONTEXT.md) · **Decisions:** [`docs/adr/`](docs/adr/)

## Dev

T3 App Router + Prisma on Postgres. Local dev uses Docker Postgres, the same engine as production — not SQLite. `dev:local` and `db:seed` refuse non-localhost database URLs.

```bash
cp .env.example .env   # works as-is; set AUTH_* only for Google login
pnpm dev:local         # local Docker Postgres + migrate + seed + dev server
```

`dev:local` refuses to run unless both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` point at `localhost`/`127.0.0.1`. Manual alternative:

```bash
./start-database.sh
pnpm db:migrate
pnpm db:seed   # livrinho → ~110 Songs (Artist unset; flagged rows in Revisar)
pnpm dev
```

Any Google account may sign in. `User.isAdmin` is a separate flag from `User.isEditor`. An Admin can open Usuários, see who has signed in, and set or unset Editor. There is no way to appoint another Admin from the site. Mutate and Admin checks re-read the flags on every call.

### Google login on Vercel Preview

Preview hosts change per PR, so Google’s `redirect_uri` is proxied through production via Auth.js:

1. Set `AUTH_REDIRECT_PROXY_URL=https://alvo-songs.vercel.app/api/auth` on **Preview and Production** (same `AUTH_SECRET` on both).
2. In Google Cloud Console → OAuth client → Authorized redirect URIs, include  
   `https://alvo-songs.vercel.app/api/auth/callback/google` (and `http://localhost:3000/api/auth/callback/google` for local).
3. Leave `AUTH_REDIRECT_PROXY_URL` unset locally.

```bash
pnpm test
pnpm typecheck
```
