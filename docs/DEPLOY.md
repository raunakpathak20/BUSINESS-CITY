# Deploying Business City

**Quickest path:** a fresh Ubuntu server (for example Oracle Cloud Always Free, see `docs/HOSTING.md`) and one command: `DOMAIN=your.domain REPO=<git url> bash deploy/setup-ubuntu.sh`. It installs Node 22 and Caddy, builds, writes `.env` and starts the `business-city` systemd service with HTTPS. Updates: `bash /opt/business-city/deploy/update.sh`. With Docker: `docker build -t business-city .` and `docker run -d -p 8080:8080 -v city-data:/data --env-file .env business-city`.

## Requirements
- Node.js 22 or newer
- A Linux server with a domain and HTTPS (Caddy or Nginx in front, or a platform such as Render or Railway that gives you HTTPS)

## Steps
```bash
git clone <your repo> business-city && cd business-city
npm ci
npm run build          # builds public/ (live app) and dist/demo.html (offline demo)
cp .env.example .env   # fill in the values
npm test               # rules-engine tests
NODE_ENV=production node --env-file=.env server/index.js
```

Keep it running with a process manager, for example:
```bash
npm i -g pm2 && pm2 start "node --env-file=.env server/index.js" --name city && pm2 save
```

### Caddy (automatic HTTPS) example
```
yourdomain.com {
  reverse_proxy localhost:8080
}
```
WebSockets (`/ws`) work through Caddy without extra settings. For Nginx, add `proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`.

## Environment variables
| Name | Meaning |
|---|---|
| `PORT` | Port to listen on (default 8080) |
| `DATA_DIR` | Where `db.json` and daily backups live |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Payments. Without them, production refuses purchases |
| `RAZORPAY_WEBHOOK_SECRET` | Confirms payments even if the buyer closes the tab |
| `ADMIN_TOKEN` | Enables `/api/admin/*` for moderation |
| `SEED_DEMO=1` | Fill a *staging* city with fictional sample startups |
| `PUBLIC_URL` | Your public origin, e.g. `https://businesscity.in`. Used for canonical links, the sitemap and badges on the crawlable pages |
| `PAYMENTS_MODE=mock` | Fake checkout for testing without Razorpay |
| `COOKIE_SECURE=1` | Secure cookies (on by default in production) |
| `TRUST_PROXY=0` | Set only if not behind a proxy |
| `RESIDENT_OWNER_EMAIL` | The city owner's email. The resident HQs (ListIQ, FynxIQ) move to that account when it signs in |
| `RESIDENTS=0` | Leave the resident HQs out |
| `MAX_PLAYERS` | Most people online at once (default 2000) |
| `BACKUP_DAYS` | Daily backups to keep in `DATA_DIR/backups` (default 30) |
| `LEGAL_NAME`, `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `BUSINESS_ADDRESS`, `GRIEVANCE_OFFICER` | Shown on `/terms`, `/privacy`, `/refunds`, `/contact`. The server warns at start-up while they are empty |

## Admin quick reference
Open the next plot phase (waitlisted founders get 48 hours first):
```bash
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"phase":2}' https://yourdomain.com/api/admin/phase
```
Hand the resident HQs to an account (the same as `RESIDENT_OWNER_EMAIL`):
```bash
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"email":"you@example.com"}' https://yourdomain.com/api/admin/residents/claim
```
```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://yourdomain.com/api/admin/overview
```
```bash
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"reason":"scam"}' https://yourdomain.com/api/admin/buildings/<buildingId>/archive
```

## Scaling notes
- The JSON store is one process, one file. It is fine for thousands of founders; move to Postgres (`docs/schema.sql`) before running more than one server.
- Presence sends each player the nearest 60 others, 5 times a second. One server handles about 2,000 concurrent people; beyond that, shard by district.
