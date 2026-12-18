#!/usr/bin/env bash
# One-time setup: env files, npm install, create databases, run migrations, seed demo data.
# Needs Node.js 18+ and a running MySQL 8 (root user with no password by default;
# change src/config/config.json in each service if yours is different).
set -e
cd "$(dirname "$0")"
SERVICES="flights-service booking-service api-gateway"

command -v node >/dev/null || { echo "Node.js is not installed"; exit 1; }
command -v mysql >/dev/null || echo "warning: mysql client not found, make sure MySQL server is running"

# shared secret used by booking-service -> flights-service calls, and the gateway's user JWT secret
SERVICE_SECRET=$(openssl rand -hex 24)
GATEWAY_SECRET=$(openssl rand -hex 24)

for svc in $SERVICES; do
  echo "==> $svc"
  if [ ! -f "$svc/.env" ]; then
    sed -e "s/change-me-service-secret/$SERVICE_SECRET/" -e "s/change-me-gateway-secret/$GATEWAY_SECRET/" \
      "$svc/.env.example" > "$svc/.env"
    echo "    created .env"
  fi
  if [ ! -f "$svc/src/config/config.json" ]; then
    cp "$svc/src/config/config.example.json" "$svc/src/config/config.json"
    echo "    created src/config/config.json"
  fi
  (cd "$svc" && npm install --no-audit --no-fund --loglevel=error)
  (cd "$svc/src" \
    && (npx sequelize db:create 2>/dev/null || echo "    database already exists") \
    && npx sequelize db:migrate \
    && if [ -d seeders ]; then npx sequelize db:seed:all; fi)
done

echo
echo "Setup done. Start everything with ./start-all.sh"
