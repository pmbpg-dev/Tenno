-- Prisma cannot express CHECK constraints. Append this to the FIRST generated migration
-- (prisma/migrations/<timestamp>_init/migration.sql) before running it on a real database.
ALTER TABLE "Variant" ADD CONSTRAINT "variant_quantity_non_negative" CHECK ("quantity" >= 0);
ALTER TABLE "Plan" ADD CONSTRAINT "plan_limits_positive" CHECK ("durationDays" > 0 AND "maxActiveProducts" > 0);
ALTER TABLE "Subscription" ADD CONSTRAINT "subscription_dates_ordered" CHECK ("endDate" IS NULL OR "startDate" IS NULL OR "endDate" >= "startDate");

-- One open report per person per target. Makes duplicate reports impossible even with parallel requests.
CREATE UNIQUE INDEX IF NOT EXISTS "report_one_open_per_target"
  ON "Report" ("reporterId", "targetType", "targetId")
  WHERE "status" IN ('OPEN', 'IN_REVIEW');
