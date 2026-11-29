-- Trigram indexes make partial, case-insensitive search (ILIKE '%text%') fast. Without them every search scans the table.
-- Append to the first migration (like constraints.sql), or run once:  psql "$DATABASE_URL" -f prisma/sql/search-indexes.sql
-- Managed Postgres (Supabase etc.) allows pg_trgm; enable it in the dashboard if CREATE EXTENSION is refused.
-- Note: trigram indexes help for search terms of 3+ characters; shorter terms fall back to a scan, fine at small scale.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "Shop_shopName_trgm_idx"   ON "Shop"     USING gin ("shopName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_name_trgm_idx"    ON "Product"  USING gin ("name"     gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Category_name_trgm_idx"   ON "Category" USING gin ("name"     gin_trgm_ops);
