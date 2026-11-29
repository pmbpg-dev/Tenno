#!/usr/bin/env bash
# Creates the first database migration from schema.prisma, adds the SQL Prisma cannot express
# (CHECK constraints, the one-open-report index, trigram search indexes), and applies it.
# Safe to run again: when the init migration already exists it only applies pending migrations.
set -euo pipefail
cd "$(dirname "$0")/.."

if compgen -G "prisma/migrations/*_init" > /dev/null; then
  echo "Init migration already exists: applying pending migrations."
  npx prisma migrate deploy
  exit 0
fi

npx prisma migrate dev --create-only --name init --skip-seed
dir="$(ls -d prisma/migrations/*_init | head -1)"
{
  echo
  echo "-- ===== custom SQL (prisma/sql/constraints.sql) ====="
  cat prisma/sql/constraints.sql
  echo
  echo "-- ===== custom SQL (prisma/sql/search-indexes.sql) ====="
  cat prisma/sql/search-indexes.sql
} >> "$dir/migration.sql"
echo "Appended custom SQL to $dir/migration.sql. Commit the prisma/migrations folder."
npx prisma migrate deploy
