#!/usr/bin/env bash
# Deploy the latest code: pull, test, build, restart. The city's data in /opt/business-city/data
# is not touched. Run on the server:  bash /opt/business-city/deploy/update.sh
set -euo pipefail
APP=/opt/business-city
BRANCH="${BRANCH:-main}"
cd "$APP"
sudo -u city git fetch --depth 1 origin "$BRANCH"
sudo -u city git reset --hard "origin/$BRANCH"
sudo -u city npm ci
sudo -u city npm test
sudo -u city npm run build
sudo systemctl restart business-city
sleep 2
curl -fsS http://127.0.0.1:8080/healthz >/dev/null && echo "Updated and running." || { echo "Not answering: journalctl -u business-city -n 50"; exit 1; }
