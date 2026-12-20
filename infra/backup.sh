#!/usr/bin/env bash
# Backup do banco. Uso: bash backup.sh
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p backups
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > "backups/db-$(date +%F-%H%M).sql.gz"
ls -t backups/*.sql.gz | tail -n +15 | xargs -r rm --
echo "Backup salvo em infra/backups (mantidos os 14 mais recentes)."
