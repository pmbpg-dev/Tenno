# TENNO (تنو)

A local fashion **discovery** platform for physical clothing stores in **Saveh, Iran**.

TENNO is **not** an online shop. Customers browse stores and products, save favourites, see addresses and contact stores, then
visit in person. There is no cart, checkout or online payment. **Revenue comes from seller subscriptions** (3 months free trial,
then 1, 6 or 12 months). Customers never pay TENNO.

- Persian (`fa`), right-to-left, light and dark themes, installable as an app (PWA).
- Stores appear publicly **only** while the seller is approved, the account is active and the subscription is valid. This rule lives
  in one place on the server and is enforced for every public query.

> **Read this first.** The code base was written in an environment without internet access, so the NestJS, Prisma and Next.js
> builds, the database-backed tests and the browser tests have **not been executed yet**. Pure business logic, syntax, imports and
> the authorization matrix were verified by running them. Details and the full self-review are in
> [`docs/DECISIONS.md`](docs/DECISIONS.md#verification-status). Expect to fix a few small type errors on the first build.

## Repository layout

| Path | What it is |
|---|---|
| `apps/api` | NestJS 11 REST API (`/api/v1`), Prisma 6, PostgreSQL, Redis |
| `apps/web` | Next.js 15 (App Router) website and dashboards, Tailwind 4, shadcn-style components |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [decisions and known gaps](docs/DECISIONS.md), [folder tree](docs/folder-structure.txt) |
| `Dockerfile.*`, `docker-compose.prod.yml`, `deploy/`, `railway.json` | Deployment |
| `.github/workflows/ci.yml` | Continuous integration |

## Quick start (local development)

Requirements: Node.js 22, npm 10+, Docker (for PostgreSQL and Redis).

```bash
npm install                                            # installs both apps

docker compose up -d                                   # PostgreSQL :5432, Redis :6379
docker compose exec postgres createdb -U tenno tenno_test   # separate database for the API tests

cp apps/api/.env.example apps/api/.env
#   set JWT_SECRET and JWT_REFRESH_SECRET (two different values):  openssl rand -base64 48
#   set SEED_ADMIN_PASSWORD (12+ characters)

npm run db:init            # creates the first migration (plus the custom SQL) and applies it
npm run seed               # plans, categories, collections and the admin account

cp apps/web/.env.example apps/web/.env.local

npm run api:dev            # terminal 1: http://localhost:4000   (API docs: /docs)
npm run web:dev            # terminal 2: http://localhost:3000
```

Sign in as the admin with `SEED_ADMIN_PHONE` / `SEED_ADMIN_PASSWORD` from `apps/api/.env`. Register a seller on the site, approve them
under **Admin → Sellers**, and the store becomes public. In development uploads are written to `apps/api/uploads`
(`STORAGE_DRIVER=local`, `PUBLIC_API_URL=http://localhost:4000`).

## Environment variables

### API (`apps/api/.env`)

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `JWT_SECRET` | yes | Signs access tokens. 32+ characters. Never shared with the browser |
| `JWT_REFRESH_SECRET` | yes | Keyed-hashes refresh tokens in the database. 32+ characters, **different** from `JWT_SECRET` |
| `ACCESS_TOKEN_TTL_SECONDS` | no (900) | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | no (30) | Refresh token lifetime |
| `REDIS_URL` | recommended | Cache and shared rate limits. Without it everything still works (no cache, per-process limits) |
| `CORS_ORIGINS` | no | Comma-separated allowed origins (the site normally proxies, so this rarely matters) |
| `COOKIE_SAMESITE` | no (`lax`) | `lax` when the site proxies `/api` (default). `none` only for HTTPS cross-site |
| `COOKIE_DOMAIN` | no | Only for sharing the cookie across subdomains |
| `STORAGE_DRIVER` | no (`local`) | `local` (development only) or `s3`. **Must be `s3` in staging/production** |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`, `S3_FORCE_PATH_STYLE` | with `s3` | Any S3-compatible bucket |
| `LOCAL_UPLOAD_DIR`, `PUBLIC_API_URL` | with `local` | Where development uploads go and how they are linked |
| `RATE_LIMIT_DISABLED` | no | Test-only. Refused when `NODE_ENV` is staging or production |
| `SEED_ADMIN_PHONE`, `SEED_ADMIN_PASSWORD` | for `seed` | The first admin account |
| `TEST_DATABASE_URL`, `TEST_REDIS_URL` | tests | The API integration tests **wipe every table** of `TEST_DATABASE_URL`. Never point it at real data |

The API validates its configuration on startup and refuses to start with a missing or weak value.

### Website (`apps/web/.env.local`)

| Variable | Meaning |
|---|---|
| `INTERNAL_API_URL` | Where the Next.js **server** reaches the API. Server-only. Also read **at build time** (the `/api` rewrite is baked in) |
| `MEDIA_ORIGIN` | Origin that serves uploaded images (CDN / bucket URL). Server-only, build time |
| `NEXT_PUBLIC_SITE_URL` | Public address of the site (canonical links, sitemap, social previews). The only value that is safe for the browser |
| `NEXT_OUTPUT=standalone` | Docker builds only |
| `E2E_BASE_URL`, `E2E_ADMIN_PHONE`, `E2E_ADMIN_PASSWORD`, `E2E_PROD` | Browser tests |

**Why this differs from the original brief:** the brief listed `SUPABASE_*`, `MAPBOX_TOKEN`, `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_MAPBOX_TOKEN`.
Storage is a generic S3 adapter (Supabase Storage works through its S3 endpoint), the map is MapLibre + OpenStreetMap (no token), and the
browser only talks to its own origin, so there is no public API URL. No secret is ever placed in a `NEXT_PUBLIC_` variable.

## Database

PostgreSQL via Prisma. `npm run db:init` creates the first migration from `schema.prisma` and **appends** the SQL Prisma cannot express:

- `prisma/sql/constraints.sql`: stock can never be negative, plan limits positive, subscription dates ordered, one open report per person per target
- `prisma/sql/search-indexes.sql`: trigram indexes for fast partial, case-insensitive search (needs the `pg_trgm` extension)

Commit the generated `apps/api/prisma/migrations/` folder. In production apply migrations with `npx prisma migrate deploy` (the Docker image does
this on start). Later schema changes: `npx prisma migrate dev --name what_changed` in `apps/api`.

## Testing

```bash
npm test -w apps/api            # unit tests: visibility, subscription rules, state machines, route authorization audit...
npm run test:e2e -w apps/api    # API integration tests against a real database (TEST_DATABASE_URL, optional TEST_REDIS_URL)
npm test -w apps/web            # frontend unit tests: forms, links, formatting, SEO data, contrast of the design tokens
npm run e2e -w apps/web         # browser tests (Playwright): needs the whole stack running
npm run audit:routes            # prints who can call every API route
```

Browser tests: `npm run e2e:install -w apps/web` once, start the API and the website, then
`E2E_ADMIN_PASSWORD=<seed admin password> npm run e2e`. They cover registration, logout confirmation, seller registration, admin approval,
product creation, the 8-product limit, search, favourites, saved stores, subscription expiry, layout on a phone, dark mode, accessibility (axe)
and the PWA and SEO files. Set `E2E_PROD=1` against a production build to also test offline behaviour.

## Production build

```bash
npm run build -w apps/api && npm run start:prod -w apps/api     # applies migrations, then starts
npm run build -w apps/web && npm run start -w apps/web
```

## Deployment

The browser only ever talks to the website; the website forwards `/api` to the API. So the API needs no public CORS setup and the
refresh-token cookie is first-party.

### Option A: Vercel (website) + Railway (API) + managed PostgreSQL / Redis / storage

1. **PostgreSQL**: Railway PostgreSQL, Supabase, or any provider. Put the connection string in `DATABASE_URL`.
2. **Redis**: Railway Redis or any Redis-compatible provider. Set `REDIS_URL`.
3. **Storage**: create a bucket. For **Supabase Storage**: Project Settings → Storage → S3 connection gives the endpoint, region and keys. Make the bucket
   public and set `S3_PUBLIC_BASE_URL` to its public object URL prefix. Use `S3_FORCE_PATH_STYLE=true`.
4. **API on Railway**: new service from this repository (it uses `railway.json` and `Dockerfile.api`). Add all API variables. Health check: `/health`.
5. **Website on Vercel**: import the repository, set **Root Directory** to `apps/web`. Variables: `INTERNAL_API_URL` = the Railway service's public URL,
   `MEDIA_ORIGIN` = the bucket's public origin, `NEXT_PUBLIC_SITE_URL` = your domain. Redeploy after changing them (read at build time).
6. Run `npm run seed` once against the production database (admin, plans, categories) from a trusted machine.

### Option B: one server (recommended when your users are in Iran)

Some foreign platforms are slow or unreachable from Iran. The same stack runs on one VPS with Docker:

```bash
cp deploy/.env.prod.example .env.prod     # fill in domain, passwords, secrets, S3 values
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

Caddy gets a free HTTPS certificate automatically and only ports 80/443 are exposed. Use an S3-compatible bucket reachable by your users
(for example a domestic provider). The website image downloads fonts from Google Fonts **while building**, so build it where Google is
reachable (CI) and ship the image, or switch `next/font/google` to `next/font/local`.

### Maps

The store map uses **MapLibre GL with OpenStreetMap tiles** (no key needed). The public OSM tile server is fine for launch but has a usage
policy; for heavy traffic point `apps/web/src/features/shops/store-map.tsx` at a tile provider you pay for or host (the only file that knows the provider).

## Operating notes

- **Subscriptions expire by the clock.** Visibility compares `endDate` with server time on every request, so correctness never depends on a
  scheduled job. A job (every 10 minutes) only updates stored statuses for reports.
- **Caching** covers public data only and always expires before a cached store could outlive its subscription (see `docs/ARCHITECTURE.md`).
- **Backups:** back up PostgreSQL, the only source of truth. Redis and the cache can be lost safely.
- **Analytics grow forever.** Plan a retention job (for example delete events older than 12 months) once traffic is real.
- **Rotating secrets:** changing `JWT_SECRET` logs everyone out. Changing `JWT_REFRESH_SECRET` invalidates all refresh tokens.
- **Logs** are structured JSON in production (Winston). Passwords, tokens and secrets are never logged.
- **Known gaps** (no password reset, no phone verification, no admin product moderation...): see [`docs/DECISIONS.md`](docs/DECISIONS.md#known-gaps).
#   T e n n o  
 