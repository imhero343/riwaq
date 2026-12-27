#!/usr/bin/env bash
# Deploy the latest main on the VPS: ssh riwaq-vps 'bash /opt/riwaq/app/deploy/deploy.sh'
set -euo pipefail
# Everything runs inside main(): bash reads the whole function before starting, so the
# `git pull` below can update this very file without confusing the run in progress.
main() {
APP=/opt/riwaq/app
as_riwaq() { sudo -u riwaq bash -c "set -a; . /etc/riwaq/riwaq.env; set +a; cd $APP && $1"; }

as_riwaq "git pull --ff-only -q"
echo "→ $(sudo -u riwaq git -C $APP log --oneline -1)"
# build tools (tsx, typescript, tailwind) are devDependencies: NODE_ENV=production would skip them
as_riwaq "npm ci --include=dev --no-audit --no-fund >/dev/null"

# Same database steps as the Vercel prebuild (schema, seeds, catalog, links, study content).
as_riwaq "VERCEL_ENV=production npx tsx scripts/vercel-prebuild.ts"

# Verse recitations for new lessons. The site plays from the source meanwhile, so a failure is not fatal.
install -d -o riwaq -g riwaq /srv/riwaq-files/recitation
as_riwaq "npx tsx scripts/fetch-recitations.ts /srv/riwaq-files/recitation" || echo "! some recitations were not copied"

as_riwaq "NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/riwaq-build.log 2>&1" || { tail -40 /tmp/riwaq-build.log; exit 1; }
systemctl restart riwaq
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null http://127.0.0.1:3000/; then echo "✓ running"; exit 0; fi
  sleep 2
done
echo "✗ the site did not answer after restart"; journalctl -u riwaq -n 30 --no-pager; exit 1
}
main "$@"
