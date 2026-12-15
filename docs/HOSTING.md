# Where to host Business City (free first, paid when it grows)

The city needs one thing most free hosts do not give: **a disk that keeps its files**. Every HQ, account, purchase and race time lives in `data/db.json` (plus uploaded logos in `data/media/`). A host that wipes its disk when it sleeps or redeploys wipes the city. It also needs **WebSockets** (live visitors) and a process that **stays awake**.

Checked December 2026. Free tiers change often, so look at each provider's own page before you sign up.

## The recommendation

| Stage | Where | Cost | Why |
|---|---|---|---|
| **Launch (free)** | **Oracle Cloud Always Free** VM in Mumbai or Hyderabad, Caddy for HTTPS, Cloudflare free DNS in front | ₹0 (a card is needed to verify) | Always on, real disk, Indian region, enough CPU and RAM for hundreds of people online |
| Teaser before launch | `dist/demo.html` on **Cloudflare Pages** or **GitHub Pages** | ₹0 | The whole city in one file, no server. Each visitor's data stays in their own browser, so use it as a preview only |
| Growth (paid) | A small VPS in Mumbai or Bangalore (DigitalOcean, AWS Lightsail, Hetzner and others), same `deploy/setup-ubuntu.sh` | roughly ₹400–1,200 a month | No free-tier limits or capacity queues; same setup script |

**Domain:** you can start for free on a subdomain of a domain you already own, for example `city.fynxiq.com` or `city.listiq.in`: add one `A` record pointing at the server. Buy the brand domain when the name is final.

## Oracle Cloud Always Free: step by step

1. Sign up at oracle.com/cloud/free. Choose **India West (Mumbai)** or **India South (Hyderabad)** as the home region. This cannot be changed later, and Always Free machines only run in the home region.
2. Create a compute instance: **Ubuntu 24.04**, shape **VM.Standard.A1.Flex** (Arm). Give it as many OCPUs and GB as your free allowance shows (see the note below); 1 OCPU and 6 GB is already plenty for launch. If it says "out of host capacity", try another availability domain or try again later; the two small AMD machines (VM.Standard.E2.1.Micro) also work for a quiet start.
3. Add your SSH key, create, and note the public IP.
4. In the instance's **Virtual Cloud Network → Security List**, add ingress rules for TCP **80** and **443** from `0.0.0.0/0`.
5. Point your domain's `A` record at the IP (in Cloudflare, start with the proxy **off**, the grey cloud, until HTTPS works; then you can turn it on).
6. SSH in and run:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/raunakpathak20/BUSINESS-CITY/main/deploy/setup-ubuntu.sh -o setup.sh
   DOMAIN=city.fynxiq.com REPO=https://github.com/raunakpathak20/BUSINESS-CITY.git bash setup.sh
   ```
   It installs Node 22 and Caddy, opens the server's own firewall (Oracle's Ubuntu images block ports 80/443 with iptables even after step 4), builds the app, creates `/opt/business-city/.env` with a random `ADMIN_TOKEN`, and starts the `business-city` service with automatic HTTPS. If the repository is private, clone it once with a GitHub deploy key or token instead of the `curl` line, then run `bash /opt/business-city/deploy/setup-ubuntu.sh` with the same variables.
7. Edit `/opt/business-city/.env`: `RESIDENT_OWNER_EMAIL`, the Razorpay keys, `LEGAL_NAME`, `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `BUSINESS_ADDRESS`, `GRIEVANCE_OFFICER`. Then `sudo systemctl restart business-city`.
8. Later updates: `bash /opt/business-city/deploy/update.sh` (pull, test, build, restart; the data folder is not touched).

**Things to know about Oracle's free tier**
- In mid-2026 Oracle reportedly halved the Arm allowance, from 4 OCPUs and 24 GB to **2 OCPUs and 12 GB** ([InfoQ](https://infoq.com/news/2026/07/oracle-cloud-free-tier-limits/), [Linuxiac](https://linuxiac.com/?p=214114)). Older pages, including some of Oracle's own, still show 4 and 24 ([Oracle: Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm)). Check the limits your console shows and stay inside them; reports say usage above them may be billed on pay-as-you-go accounts.
- Oracle can reclaim Always Free machines that sit idle for a week. A city with visitors is not idle, but check that page for the current rule.
- Back up off the server. The app keeps 30 daily copies in `data/backups/`; copy that folder somewhere else every week (for example with `rclone` to Google Drive or Cloudflare R2).

## Why not the usual free app hosts

| Host | Free tier today | Problem for this app |
|---|---|---|
| **Render** | Free web services sleep after 15 minutes without traffic; waking takes about a minute; **no persistent disk**, local files are lost when it spins down ([Render: Deploy for free](https://render.com/docs/free), [Do Render apps sleep?](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts)) | The JSON store would be wiped. Fine for a staging copy with `SEED_DEMO=1`, not for the real city |
| **Koyeb** | Free instance scales to zero after about an hour with no traffic and wakes within seconds; community answers say an open WebSocket keeps it awake ([Koyeb community](https://community.koyeb.com/t/deployment-keeps-sleeping/3300), [Koyeb: Light Sleep](https://www.koyeb.com/blog/avoid-cold-starts-with-scale-to-zero-light-sleep)) | Same disk problem; use for staging only |
| **Vercel, Netlify, Cloudflare Pages** | Static sites and short functions | No long-running WebSocket server and no disk. Good for the static teaser only |

The repository also has a `Dockerfile` (data in a `/data` volume), so any container host with a persistent volume works the same way.

## Payments and premium: how it works once live

- Paid upgrades (extra floors, plots, screen ads, billboards, featured spots, coin drops, Analytics Pro, garage looks) are sold through **Razorpay**. The server creates the order, Razorpay takes the payment, and the server checks Razorpay's signature (and the webhook, in case the buyer closes the tab) before it unlocks anything.
- What a person buys is saved on **their account** on the server (`data/db.json`): it follows them to any device once they sign in, and it is never trusted from the browser. Time-limited upgrades end on their own date; garage looks stay forever.
- Until Razorpay keys are in `.env`, the production server refuses purchases (the offline demo uses a free mock checkout that says so).
- Razorpay asks to see Terms, Privacy, Refund and Contact pages on the live site before it turns on live payments. They are built in at `/terms`, `/privacy`, `/refunds`, `/contact` and `/guidelines`, and fill in from `.env`. They are templates: have a lawyer check them.
