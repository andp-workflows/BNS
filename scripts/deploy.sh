#!/usr/bin/env bash
# Bhini Naturals OPS — deploy / redeploy (TASK-16 Phase 4). Linux server, run from the repo root.
# Prerequisites: Node 24, pnpm 10, PostgreSQL client tools (pg_dump), pm2, the production
# apps/api/.env and apps/web/.env.local in place (see docs/RUNBOOK.md §2 and the .env.production.example files).
#
#   scripts/deploy.sh            # backup → install → build → migrate → restart → health check
#   SKIP_BACKUP=1 scripts/deploy.sh   # first deploy only (empty database, nothing to back up)
#
# Never runs `prisma db push`. Never touches `main` or git history: deploy the commit you checked out.
set -euo pipefail

cd "$(dirname "$0")/.."
API_URL="${API_URL:-http://127.0.0.1:4000}"
WEB_URL="${WEB_URL:-http://127.0.0.1:5000}"

step() { printf '\n== %s\n' "$*"; }

step "Commit"
git log -1 --format='%h %s'

if [[ "${SKIP_BACKUP:-0}" != "1" ]]; then
  step "Backup (must succeed before any migration)"
  pnpm --filter api backup:db
fi

step "Install (lockfile only)"
pnpm install --frozen-lockfile

step "Build"
pnpm --filter api exec prisma generate
pnpm --filter api build
pnpm --filter web build

step "Migrate (deploy only; never db push)"
pnpm --filter api exec prisma migrate deploy
pnpm --filter api exec prisma migrate status

step "Restart"
if pm2 describe bhini-api >/dev/null 2>&1; then
  pm2 reload deploy/ecosystem.config.js --update-env
else
  pm2 start deploy/ecosystem.config.js
fi
pm2 save

step "Health check"
for i in $(seq 1 30); do
  if curl -fsS "$API_URL/health" | grep -q '"UP"'; then echo "API UP"; break; fi
  [[ $i == 30 ]] && { echo "API health check failed"; exit 1; }
  sleep 2
done
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null "$WEB_URL/login"; then echo "Web UP"; break; fi
  [[ $i == 30 ]] && { echo "Web check failed"; exit 1; }
  sleep 2
done

step "Done — log in once as the Owner to confirm (docs/RUNBOOK.md §7)."
