# TENNO architecture

The twelve deliverables requested at the end of the project brief. Setup, deployment and environment variables are in the [README](../README.md);
decisions, known gaps and the verification status are in [DECISIONS.md](DECISIONS.md).

## 1. Folder structure

Top level (the complete tree, generated from the repository, is in [`folder-structure.txt`](folder-structure.txt)):

```
apps/api/                    NestJS API
  prisma/                    schema.prisma, seed.ts, sql/ (custom SQL appended to the first migration)
  src/
    main.ts, app.module.ts, app.setup.ts
    config/env.ts            validated environment (fails fast)
    common/                  guards, decorators, filters, pagination, helpers, route-audit.spec.ts
    prisma/, redis/          database and cache clients (global modules)
    modules/                 auth, shops, products, categories, search, favorites, saved-shops, subscriptions,
                             admin, analytics, reports, content (banners + collections), seller-dashboard,
                             cache, uploads, health
  test/                      API integration tests (real database)
apps/web/                    Next.js website and dashboards
  src/app/(site)/            customer pages      (auth)/ login + register      (dashboard)/ seller + admin
  src/components/            ui/ (primitives)  layout/  common/  dashboard/  pwa/
  src/features/              auth, saved, search, shops, products, analytics, reports, dashboard
  src/lib/, schemas/, store/, providers/, constants/, types/
  public/                    sw.js, offline.html, icons, og.png
  e2e/                       Playwright browser tests
docs/  deploy/  Dockerfile.api  Dockerfile.web  docker-compose.prod.yml  railway.json  .github/workflows/ci.yml
```

## 2. Database schema

PostgreSQL through Prisma (`apps/api/prisma/schema.prisma`). Seventeen entities:

| Group | Entities |
|---|---|
| Identity | `User` (role, status, sellerStatus), `RefreshToken` (family id, keyed hash, revoked/expires) |
| Business | `Plan` (type, durationDays, maxActiveProducts), `Subscription` (one per seller), `SubscriptionHistory` (audit), `AdminNote` |
| Catalogue | `Shop`, `Category`, `Product`, `ProductImage`, `Variant` |
| Customer | `Favorite`, `SavedShop` |
| Operations | `AnalyticsEvent` (no user column by design), `Report` |
| Content | `Banner`, `FeaturedCollection` |

Key decisions in the schema:

- Plan limits are **data** (`Plan.maxActiveProducts`: 8 trial, 25 paid in the seed), not code.
- `Subscription.startDate/endDate` are the source of truth; `daysRemaining` is always computed. Dates are NULL until the seller is approved, and NULL means "never visible".
- `Shop.storeType` (NORMAL/FEATURED/PREMIUM) replaces the brief's separate `isFeatured`/`isPremium` flags, so contradictory states cannot exist.
- Critical history is protected from casual deletion: foreign keys to users, subscriptions and history use `Restrict`, not `Cascade`.
- Uniqueness is enforced by the database: phone, email, shop username/slug, `(userId, productId)`, `(userId, shopId)`, `(productId, size, color)`, `(shopId, slug)`.
- Custom SQL (`prisma/sql/`): `CHECK (quantity >= 0)`, positive plan limits, ordered subscription dates, a partial unique index allowing one open report per person per target, and `pg_trgm` indexes for search.

## 3. API architecture

- NestJS modular monolith, URI versioning (`/api/v1`), `/health` unversioned. Swagger at `/docs` outside production.
- Controllers stay thin; business rules live in services and in small **pure** rule files that are unit-tested (`visibility.ts`, `subscription.rules.ts`, `seller-status.rules.ts`, `report-status.rules.ts`, `search-text.ts`, `local-dates.ts`, `link-rules.ts`).
- Every error has one shape: `{ "success": false, "message", "code", "details" }`. Paginated lists: `{ data, page, limit, total, totalPages }`, `limit <= 50`, `page <= 10000`.
- Responses use explicit `select` allow-lists. Public responses never include owner ids, exact stock, or timestamps of other people.
- Validation: `class-validator` DTOs with `whitelist` and `forbidNonWhitelisted`, so unknown fields (for example `storeType` sent by a seller) are rejected with 400.
- Rate limits: global 120/min per client; register 5/min, login 10/min, refresh 30/min, search 60/min, suggestions 120/min, analytics events 120/min, reports 10/hour, uploads 20-30/min. Counters live in Redis when configured (fail-open if Redis is down).
- Security headers (Helmet), `trust proxy` for correct client IPs, structured Winston logging, environment validated with zod at startup.
- 82 routes in total: 36 admin-only, 20 seller-only, 9 customer-only, 16 public, 1 for any signed-in user (`/auth/me`).

## 4. Authentication architecture

```
register / login ──► access token (JWT, 15 min)  ──► kept in browser MEMORY only, sent as Authorization: Bearer
                └─► refresh token (random, 48 bytes) ──► HttpOnly cookie, path /api/v1/auth, SameSite=Lax, Secure in production
                                                       └► database stores only an HMAC-SHA256 of it (keyed with JWT_REFRESH_SECRET)
refresh (page load, or after a 401) ──► requires header x-tenno-csrf: 1
        old token revoked atomically ──► new token in the same "family"
        old token presented again ──► reuse detected ──► the whole family is revoked
```

- Passwords: Argon2id. Login runs a dummy hash for unknown users to equalise timing.
- On **every** request the API reads the user's current role and status from the database, so a suspension or role change applies immediately (existing access tokens stop working).
- Suspending a user also revokes all their refresh tokens.
- The website proxies `/api` to the API, so the cookie is first-party and CORS/third-party-cookie problems do not exist.

## 5. Authorization architecture

Four layers, all on the server (the frontend is never trusted):

1. **Authentication**: a global `JwtAuthGuard`. Every route requires a valid token unless it is explicitly marked `@Public()`.
2. **Role**: `RolesGuard` with `@Roles(...)`.
3. **Ownership**: seller routes contain no shop id. The shop is found from the token (`ownerId`). Product and variant routes verify the product belongs to the caller's shop; someone else's product answers `404`, exactly like a missing one.
4. **Business rules**: visibility, product limit, state machines, one-open-report, stock rules.

`apps/api/src/common/route-audit.spec.ts` parses every controller and fails the build if: an `/admin` route is not ADMIN-only, a `/seller` route is not SELLER-only, favourites/saved/reports are not CUSTOMER-only, an unexpected route is public, a public state-changing route lacks a rate limit, or any non-admin route takes a user/owner id from the URL. `npm run audit:routes` prints the whole matrix.

## 6. Subscription state machine

Visibility rule (one file, two forms that must agree: a Prisma `where` and a TypeScript predicate, both in `modules/shops/visibility.ts`). A store is public only if **all** hold:

`shop ACTIVE and not deleted` AND `owner account ACTIVE` AND `seller APPROVED` AND `subscription TRIAL or ACTIVE` AND `endDate > server time (strictly)`

Everything public (store pages, product pages, lists, search, suggestions, favourites, saved stores, sitemap, analytics events, reports) builds on it.

```mermaid
stateDiagram-v2
    [*] --> TRIAL: seller registers (no dates yet, never visible)
    TRIAL --> TRIAL: admin approves, 90-day clock starts
    TRIAL --> ACTIVE: admin activates a paid plan (1 / 6 / 12 months)
    ACTIVE --> ACTIVE: renewal stacks on the remaining time
    TRIAL --> EXPIRED: endDate reached
    ACTIVE --> EXPIRED: endDate reached
    EXPIRED --> ACTIVE: admin activates a plan or adds time
    TRIAL --> SUSPENDED: admin
    ACTIVE --> SUSPENDED: admin
    SUSPENDED --> ACTIVE: admin changes status
```

- "Expired" is decided by the clock on every request. A job (every 10 minutes, `FOR UPDATE SKIP LOCKED`) only syncs the stored status and writes an `AUTO_EXPIRED` audit record, so correctness never depends on it.
- Admin tools: add/remove days, set expiry, change status, activate a plan. Each change locks the subscription row and appends an immutable `SubscriptionHistory` record (who, when, previous and new end date and status, days added/removed, note).

Seller approval: `PENDING -> APPROVED | REJECTED`, `REJECTED -> APPROVED`, `APPROVED -> SUSPENDED`, `SUSPENDED -> APPROVED` (reactivate). Changes use an atomic compare-and-set, so two admins cannot both succeed. Reject and suspend require a written reason.
Reports: `OPEN -> IN_REVIEW -> RESOLVED | DISMISSED` (also `OPEN -> RESOLVED | DISMISSED`); decided reports are final.

## 7. Frontend architecture

- Next.js App Router. Server Components by default (home, store, product pages are rendered on the server, with metadata and JSON-LD); Client Components only for interaction.
- Server data: **TanStack Query** (search, saved lists, dashboards, admin tables). Client state: **Zustand** only for the auth session. Nothing server-owned is duplicated in Zustand.
- API access: browser client (`lib/api-client.ts`: in-memory token, one shared refresh, one retry after 401) and server client (`lib/api-server.ts`, `no-store`, so the page cache can never show a hidden store).
- Forms: React Hook Form + Zod; the API validates everything again.
- Persian copy lives in `constants/fa.ts` and `constants/fa-dashboard.ts`; errors map stable API codes to Persian messages.
- Route groups: `(site)` customer pages with header/bottom navigation, `(auth)`, `(dashboard)` for seller and admin with a role-guarded shell. Guards in the UI are a convenience; the API enforces access.
- Analytics: anonymous events through `sendBeacon` (store handle + event type only; one store view per session).

## 8. UI component architecture

- `components/ui`: shadcn-style primitives (button, input, select, dialog, alert-dialog, tabs, table, switch, badge, avatar, skeleton, card). They are written by hand in the shadcn pattern; `components.json` lets the official CLI replace them.
- `components/common`: product/store cards, grids, pagination, empty/error states, skeletons, banners, JSON-LD.
- `components/layout`: header (desktop), bottom navigation (phones, animated indicator), footer, theme controls, logout confirmation.
- `components/dashboard`: shell, stat cards, status badges, accessible SVG charts, confirm dialog (optional required note), image uploader.
- Design tokens in `globals.css` (your palette, a dedicated dark palette, radius and type scale). A test reads the real tokens and verifies WCAG AA contrast for every text/background pair in both themes.
- Motion: Framer Motion, 200 ms page transitions, `MotionConfig reducedMotion="user"` plus a CSS reduced-motion rule.

## 9. Setup instructions

See [README, Quick start](../README.md#quick-start-local-development).

## 10. Testing strategy

| Level | Where | Covers |
|---|---|---|
| Pure unit | `apps/api/src/**/*.spec.ts` | visibility matrix, subscription math, seller/report state machines, search text, Tehran-time bucketing, link/image URL rules, role guard, **route authorization audit** |
| API integration (real DB) | `apps/api/test/*.e2e-spec.ts` | lifecycle expiry, no-cron correctness, ownership isolation, role denial, escalation attempts, **parallel** requests (12 product creations -> exactly 8; 10 stock decrements -> never negative; parallel favourites/reports -> one row), uploads, search, caching with Redis (optional) |
| Frontend unit | `apps/web/src/**/*.test.ts` | validation schemas, link/phone helpers, formatting, SEO data, seller action rules, token contrast |
| Browser | `apps/web/e2e` (Playwright) | the full customer -> seller -> admin journey, 9th-product limit, expiry hides the store, layout on a phone, dark mode, axe accessibility, PWA, SEO files |
| CI | `.github/workflows/ci.yml` | lint, type-check, all of the above on every change |

## 11. Deployment

See [README, Deployment](../README.md#deployment): Vercel + Railway, or one server with Docker Compose and Caddy (recommended for users in Iran).

## 12. Technical decisions and trade-offs

See [DECISIONS.md](DECISIONS.md).

## Caching

Redis caches **public data only**: categories (5 min), the public store list (60 s), search suggestions (30 s), banners and collections (5 min).

- Every entry has a TTL, **clipped to the earliest subscription end date among the stores it shows**, so a cached page can never outlive a store's visibility, even if no invalidation event arrives.
- Keys carry a per-namespace version. Invalidation bumps the version (instant, no key scanning); a slow reader can never re-cache stale data under the new version.
- Handlers that change public data declare `@InvalidateCache(...)`; invalidation runs after the database transaction commits.
- Product lists and search results are deliberately **not** cached (they change with every product edit and expiry); trigram indexes keep them fast.
- Without Redis, or when Redis fails, requests fall back to the database.
- The service worker never caches `/api`, private pages, or cross-origin images; public pages are network-first and used from cache only when offline and less than 24 hours old.
