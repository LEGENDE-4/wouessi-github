#!/bin/sh
set -e

echo "🔧 Running database migrations…"
npx prisma migrate deploy 2>/dev/null || npx prisma db push --accept-data-loss

echo "🌱 Seeding initial data…"
node src/seed.js

echo "🚀 Starting Wouessi Prospects v3…"
exec "$@"
