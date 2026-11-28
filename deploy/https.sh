#!/usr/bin/env bash
# HTTPS proksini (Caddy) ishga tushirish. Ishlatish: ./deploy/https.sh  [SITE_HOST=domen.uz]
set -euo pipefail
cd "$(dirname "$0")/.."
docker network inspect sayyoh-net >/dev/null 2>&1 || docker network create sayyoh-net
docker network connect sayyoh-net sayyoh-web 2>/dev/null || true
docker rm -f sayyoh-caddy >/dev/null 2>&1 || true
docker run -d --name sayyoh-caddy --restart unless-stopped --network sayyoh-net \
  -p 443:443 -p 443:443/udp \
  -e SITE_HOST="${SITE_HOST:-173-212-254-95.sslip.io}" \
  -v "$PWD/deploy/Caddyfile:/etc/caddy/Caddyfile:ro" \
  -v sayyoh-caddy-data:/data -v sayyoh-caddy-config:/config \
  caddy:2.8.4
echo "HTTPS: https://${SITE_HOST:-173-212-254-95.sslip.io}"
