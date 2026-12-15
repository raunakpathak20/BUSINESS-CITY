#!/usr/bin/env bash
# One-time setup of Business City on a fresh Ubuntu 22.04 or 24.04 server
# (Oracle Cloud Always Free, or any VPS). Run it as a user with sudo:
#
#   curl -fsSL https://raw.githubusercontent.com/<you>/<repo>/main/deploy/setup-ubuntu.sh -o setup.sh
#   DOMAIN=businesscity.in REPO=https://github.com/<you>/<repo>.git bash setup.sh
#
# What it does: installs Node.js 22 and Caddy, opens ports 80 and 443, clones the repo into
# /opt/business-city, builds it, writes a .env with a fresh ADMIN_TOKEN, and starts the
# business-city systemd service behind Caddy with automatic HTTPS. Safe to run again.
set -euo pipefail

DOMAIN="${DOMAIN:?Set DOMAIN, e.g. DOMAIN=businesscity.in}"
REPO="${REPO:?Set REPO to your git URL}"
BRANCH="${BRANCH:-main}"
APP=/opt/business-city

echo "==> Packages"
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg git debian-keyring debian-archive-keyring apt-transport-https

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "==> Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null; then
  echo "==> Caddy"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y && sudo apt-get install -y caddy
fi

echo "==> Firewall: allow web traffic"
# Oracle's Ubuntu images block everything but SSH with iptables, even after you open the ports
# in the cloud console's security list. These rules let ports 80 and 443 through.
if command -v iptables >/dev/null; then
  for port in 80 443; do
    sudo iptables -C INPUT -p tcp --dport $port -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 5 -p tcp --dport $port -j ACCEPT
  done
  if command -v netfilter-persistent >/dev/null; then sudo netfilter-persistent save; fi
fi
if command -v ufw >/dev/null && sudo ufw status | grep -q active; then sudo ufw allow 80/tcp; sudo ufw allow 443/tcp; fi

echo "==> App user and code"
id city >/dev/null 2>&1 || sudo useradd --system --create-home --shell /usr/sbin/nologin city
if [ -d "$APP/.git" ]; then
  sudo -u city git -C "$APP" fetch --depth 1 origin "$BRANCH" && sudo -u city git -C "$APP" reset --hard "origin/$BRANCH"
else
  sudo mkdir -p "$APP" && sudo chown city:city "$APP"
  sudo -u city git clone --depth 1 --branch "$BRANCH" "$REPO" "$APP"
fi
sudo -u city mkdir -p "$APP/data"

echo "==> Build"
cd "$APP"
sudo -u city npm ci
sudo -u city npm test
sudo -u city npm run build

if [ ! -f "$APP/.env" ]; then
  echo "==> .env (first run)"
  TOKEN="$(openssl rand -hex 32)"
  sudo -u city tee "$APP/.env" >/dev/null <<ENV
NODE_ENV=production
PORT=8080
DATA_DIR=$APP/data
PUBLIC_URL=https://$DOMAIN
ADMIN_TOKEN=$TOKEN
SEED_DEMO=0
COOKIE_SECURE=1
# Fill these in, then: sudo systemctl restart business-city
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
RESIDENT_OWNER_EMAIL=
ENV
  sudo chmod 600 "$APP/.env"
  echo "    ADMIN_TOKEN saved in $APP/.env (keep it secret)."
fi

echo "==> Service"
sudo cp "$APP/deploy/business-city.service" /etc/systemd/system/business-city.service
sudo systemctl daemon-reload
sudo systemctl enable business-city
sudo systemctl restart business-city

echo "==> HTTPS"
sed "s/businesscity.example/$DOMAIN/g" "$APP/deploy/Caddyfile" | sudo tee /etc/caddy/Caddyfile >/dev/null
sudo systemctl reload caddy || sudo systemctl restart caddy

sleep 3
if curl -fsS http://127.0.0.1:8080/healthz >/dev/null; then
  echo "Done. Business City is running. Open https://$DOMAIN once your DNS points here."
else
  echo "The service did not answer. Look at: journalctl -u business-city -n 50"
  exit 1
fi
