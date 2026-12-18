#!/usr/bin/env bash
# Starts the 3 services in the background. Logs go to ./logs
cd "$(dirname "$0")"
mkdir -p logs
for svc in flights-service booking-service api-gateway; do
  (cd "$svc" && exec nohup node src/index.js > "../logs/$svc.log" 2>&1 < /dev/null) &
done
sleep 3
echo "API Gateway      http://localhost:3000   <- send all requests here"
echo "Flights service  http://localhost:3001"
echo "Booking service  http://localhost:3002"
lsof -iTCP:3000-3002 -sTCP:LISTEN -nP | awk 'NR>1{print "listening:", $9}'
