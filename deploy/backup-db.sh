#!/usr/bin/env bash
# Daily database backup (cron: /etc/cron.d/riwaq-backup). Keeps the last 14 days.
set -euo pipefail
dir=/var/backups/riwaq
mkdir -p "$dir"
file="$dir/riwaq-$(date +%F).sql.gz"
sudo -u postgres pg_dump --no-owner riwaq | gzip -9 > "$file.tmp" && mv "$file.tmp" "$file"
chmod 600 "$file"
find "$dir" -name 'riwaq-*.sql.gz' -mtime +14 -delete
