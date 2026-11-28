#!/usr/bin/env bash
# Serverda ishga tushirish/yangilash (docker compose shart emas).
# Ishlatish:  ./deploy.sh        — .env dan sozlamalarni oladi
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] || cp .env.example .env
set -a; . ./.env; set +a
PORT_HOST="${HOST_PORT:-8090}"
IMAGE=sayyoh-web:latest
NAME=sayyoh-web

echo "▶ Image yig'ilmoqda..."
docker build -t "$IMAGE" .

echo "▶ Konteyner almashtirilmoqda..."
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" --restart unless-stopped \
  --env-file .env -p "${PORT_HOST}:3000" \
  -v sayyoh-data:/app/data "$IMAGE"
# HTTPS proksi (deploy/https.sh) bilan bir tarmoqda bo'lishi uchun
docker network inspect sayyoh-net >/dev/null 2>&1 && docker network connect sayyoh-net "$NAME" 2>/dev/null || true

echo "▶ Tekshirilmoqda..."
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${PORT_HOST}/api/meta" >/dev/null 2>&1; then
    echo "✔ Ishlayapti: http://$(hostname -I | awk '{print $1}'):${PORT_HOST}"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 1
done
echo "✖ Javob yo'q. Loglar:"; docker logs --tail 50 "$NAME"; exit 1
