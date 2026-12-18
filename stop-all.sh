#!/usr/bin/env bash
for p in 3000 3001 3002; do kill $(lsof -tiTCP:$p -sTCP:LISTEN) 2>/dev/null; done
echo "services stopped"
