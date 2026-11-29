-- This is an empty migration.
-- ===== custom SQL (constraints.sql) =====
-- Prisma cannot express CHECK constraints. Append this to the FIRST generated migration
-- (prisma/migrations/<timestamp>_init/migration.sql) before running it on a real database.
ALTER TABLE "Variant" ADD CONSTRAINT "variant_quantity_non_negative" CHECK ("quantity" >= 0);
ALTER TABLE "Plan" ADD CONSTRAINT "plan_limits_positive" CHECK ("durationDays" > 0 AND "maxActiveProducts" > 0);
ALTER TABLE "Subscription" ADD CONSTRAINT "subscription_dates_ordered" CHECK ("endDate" IS NULL OR "startDate" IS NULL OR "endDate" >= "startDate");

-- One open report per person per target. Makes duplicate reports impossible even with parallel requests.
CREATE UNIQUE INDEX IF NOT EXISTS "report_one_open_per_target"
  ON "Report" ("reporterId", "targetType", "targetId")
  WHERE "status" IN ('OPEN', 'IN_REVIEW');


-- ===== custom SQL (search-indexes.sql) =====
-- Trigram indexes make partial, case-insensitive search (ILIKE '%text%') fast. Without them every search scans the table.
-- Append to the first migration (like constraints.sql), or run once:  psql "$DATABASE_URL" -f prisma/sql/search-indexes.sql
-- Managed Postgres (Supabase etc.) allows pg_trgm; enable it in the dashboard if CREATE EXTENSION is refused.
-- Note: trigram indexes help for search terms of 3+ characters; shorter terms fall back to a scan, fine at small scale.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "Shop_shopName_trgm_idx"   ON "Shop"     USING gin ("shopName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_name_trgm_idx"    ON "Product"  USING gin ("name"     gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Category_name_trgm_idx"   ON "Category" USING gin ("name"     gin_trgm_ops);

