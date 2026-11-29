# Decisions, known gaps and verification status

## Verification status

**Executed during development (in an environment without internet access):**

- Business-rule unit tests run with a minimal test runner: visibility matrix, subscription rules, seller and report state machines, search tokenising, Tehran-time bucketing, link and image-URL rules, slugs, cache TTL clipping (API: 58 tests, plus 4 route-audit tests).
- Frontend unit tests (33): validation schemas, link helpers, formatting, SEO structured data, seller action rules, and **WCAG AA contrast of all design-token pairs in light and dark**.
- The **route authorization audit** against the real controllers: 82 routes, no violations, exact public set.
- **Service worker routing**: the real `sw.js` was run in a stubbed worker scope; API calls, private pages, other origins and non-GET requests are never cached.
- Syntax of every file (API 113, web 127), all relative and `@/` imports resolve, client/server boundaries are correct, every Persian copy key referenced exists, no explicit `any`, no secret-named `NEXT_PUBLIC_` variable, no secret referenced in web code.
- The icon set and social image were generated and checked; the test PNG generator output decodes in an independent library; CI, compose and JSON config files are valid.

**Written but never executed (needs your first run):**

- `npm install`, the TypeScript type-check, ESLint, `nest build`, `next build`, `prisma validate` / `migrate`.
- The API integration tests (they need PostgreSQL), the Redis tests, and the Playwright browser and accessibility tests.
- The Docker images, Railway, Vercel and CI pipelines.

Expect a handful of small type errors on the first build (for example Prisma/Nest typings) and possibly some accessibility findings from axe. These are normal first-run fixes, not design problems.

### Self-review against the brief (section 107)

Legend: **V** verified by running something; **W** written and reviewed, needs its first real run; **G** known gap.

| # | Check | Status | Evidence / note |
|---|---|---|---|
| 1 | TypeScript errors | W | syntax verified; full type-check needs installed packages |
| 2 | ESLint | W | config added; not run |
| 3 | Build | W | not run |
| 4-5 | Prisma schema, relations | W | reviewed by hand; run `prisma validate` |
| 6 | API authentication | V | route audit: default-deny, 82 routes |
| 7 | RBAC | V | route audit enforces role rules per path |
| 8 | Ownership checks | W | no ids in seller routes; isolation tests written |
| 9 | Subscription visibility | V/W | rule matrix tested as pure code; DB form tested in integration tests |
| 10 | Product limit | W | shop-row lock; 12-parallel-requests test written |
| 11 | Admin permissions | V | route audit |
| 12 | Upload security | W | real-byte decoding and re-encoding; tests written |
| 13 | Rate limiting | W/V | audit requires limits on public mutations; Redis storage test is gated on Redis |
| 14 | Pagination | W | `limit <= 50` in DTOs; tests assert 400 |
| 15 | Search | W | tokenising verified; queries need the database |
| 16 | Responsive layout | W | Playwright overflow/navigation tests written |
| 17 | Dark mode | V/W | contrast of tokens verified; behaviour test written |
| 18 | PWA | V/W | worker rules verified; install/offline browser test written |
| 19 | Accessibility | V/W | contrast verified; axe tests written |
| 20 | SEO | V/W | structured data unit-tested; rendered pages not checked |
| 21-23 | Error, loading, empty states | W | present in every data view; not rendered |
| 24-25 | Race conditions, transactions | W | row locks, atomic updates, unique indexes; parallel tests written |
| 26 | Cache invalidation | V/W | TTL clipping tested; Redis integration tests written |
| 27 | Environment variables | V/W | zod validation implemented; no secrets in web code (verified) |
| 28 | Production deployment | W | YAML/JSON valid; images not built |

## Deviations from the brief (and why)

| Brief | Built | Reason |
|---|---|---|
| `isFeatured`, `isPremium` fields | one `storeType` enum | prevents contradictory states |
| Subscription per shop | one subscription per **seller** | the trial exists before a shop does; the visibility rule stays simple |
| Supabase SDK, service role key | generic S3 adapter | provider-independent; Supabase works through its S3 endpoint; no powerful key in the app |
| Mapbox | MapLibre + OpenStreetMap | no token, no paid dependency, works from Iran |
| `NEXT_PUBLIC_API_URL` | same-origin `/api` proxy | first-party cookie, no CORS, no public API URL |
| `next-pwa` | hand-written service worker | `next-pwa` is unmaintained for the App Router; the safety rules are explicit and tested |
| shadcn CLI | hand-written shadcn-pattern components | no internet to run the CLI; `components.json` is included |
| Drag-and-drop ordering | up/down buttons | accessible by keyboard and screen reader, no extra dependency |
| Trial "3 months" | 90 days from approval | exact and testable; the trial starts at approval, not at signup |
| Paid limit undefined | 25 active products (a data row) | change `Plan.maxActiveProducts` without code |

## Architecture decisions

- **Visibility is computed, never trusted from the client or a job.** Every public query composes one rule; `endDate > now` is evaluated on each request.
- **404 for hidden things.** Hidden stores, other sellers' products and missing items answer identically, so nothing can be probed.
- **Identity only from the token.** No route takes a user, owner or shop id for seller actions.
- **Short-lived access token in memory, refresh token in an HttpOnly cookie with rotation and reuse detection**: a stolen script cannot read a durable credential.
- **Trust the database for races.** Counting-then-inserting is protected by a row lock; stock changes are a single guarded `UPDATE`; "save" actions rely on unique constraints with `ON CONFLICT DO NOTHING`.
- **Caches expire before the truth can change** (TTL clipped to subscription end) and are versioned for instant invalidation.
- **Product lists and search are not cached**: correctness over cache hit rate; trigram indexes provide speed.
- **Analytics identify nobody**: the table has no user column and the endpoint rejects identity fields.
- **Manual subscription activation** at launch: admin tools already audit every change; a payment gateway can call the same service later.
- **Persian-first, single city**: copy lives in constants (not a full i18n framework) and `Shop.city` exists as an enum so more cities can be added later without a rewrite.

## Known gaps

These are not implemented; none were silently dropped.

1. **No forgot-password or change-password flow**, and no phone-number verification (OTP). Anyone can register any phone number. An SMS provider is needed for both; this is the most important next feature.
2. **Admin product moderation**: reports can be resolved, but an admin can only hide content by suspending the whole seller, not a single product.
3. **No UI to create more admins** (the first admin comes from the seed). **No store deletion** (soft-delete columns exist; no endpoint or screen).
4. **No online payment**: subscriptions are activated by an admin. The seller page tells sellers to contact you.
5. **No notifications** (email, SMS, push) for approval, expiry warnings or reports.
6. **Analytics are not bot-proof** and grow without bound: views are counted once per session in the browser, but a script can post events (only the per-IP limit applies). Add a retention job and treat numbers as trends.
7. **`SubscriptionHistory` is append-only by convention** (no code updates or deletes it) but the database does not forbid it; add a trigger if you need hard immutability.
8. **Content Security Policy is partial** (`frame-ancestors`, `base-uri`, `form-action`, `object-src`). A script-source CSP needs per-request nonces.
9. **Search is simple**: partial matching with Persian/Arabic letter normalisation; no typo tolerance or relevance scoring.
10. **Store location is typed as coordinates** (no map picker). The public OSM tile server has a usage policy for heavy traffic.
11. **The sitemap lists up to 400 stores and 1000 products**; use a sitemap index beyond about 2,000 URLs.
12. **Image processing runs inside the request** (fine for small scale); move it to a queue if uploads become heavy.
13. **Fonts are downloaded at build time** from Google Fonts; build where it is reachable or switch to local fonts.
14. **Migrations are not committed**: no CLI was available to generate them. `npm run db:init` creates them (with the custom SQL) on your first run; commit the result.

## Suggested next steps

1. First run: install, build, run all test suites, fix what they find, commit `package-lock.json` and the migrations.
2. Password reset and phone verification (with an SMS provider).
3. Product-level moderation for admins; expiry warning notifications to sellers.
4. Native-speaker review of all Persian copy; real photography for banners and collections.
5. Load test the search and store list with realistic data; add an analytics retention job.
