# What only you can do

The software is built. These steps need your identity, your money, your signature or your judgement, so I could not do them. They are in the order I would do them.

## 1. Business and legal (week 1–2)
- [ ] **Final name and trademark.** "Business City" is a working title and generic, so it is hard to trademark. Pick a distinctive name, search it on the IP India trademark registry (ipindia.gov.in), and file in Class 35, 41 and 42.
- [ ] **Buy the domain** for that name.
- [ ] **Register the company** (Private Limited is best for raising money), then PAN, GST registration and a current bank account. Razorpay needs these for KYC.
- [ ] **Have a lawyer check** the built-in templates at `/terms`, `/privacy`, `/refunds`, `/contact` and `/guidelines` (`server/legal.js`), and fill in `LEGAL_NAME`, `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `BUSINESS_ADDRESS` and `GRIEVANCE_OFFICER` in the server's `.env`. Razorpay checks these pages before it turns on live payments. Marketplace Terms for startup sales still need writing.
- [ ] **Appoint a Grievance Officer** and publish their name and contact on the site, as required for intermediaries under India's IT Rules 2021.
- [ ] **Confirm coins are legal as designed**: no cash value, cannot be bought, cannot be withdrawn. Keep it that way.
- [ ] **Pick an escrow partner** for startup sales (for example a licensed escrow provider) and sign the 3% success-fee terms. Do not hold buyers' money yourself.

## 2. Payments (week 2)
- [ ] Create a **Razorpay** account and finish KYC.
- [ ] Create **test** API keys first; put them in `.env` as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
- [ ] In Razorpay > Webhooks, add `https://YOUR-DOMAIN/api/webhooks/razorpay` for `payment.captured` and `order.paid`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.
- [ ] Do one test purchase of each product, then switch to **live** keys.
- [ ] **Decide final prices.** Mine are starting points in `shared/config.js` (`SKUS`). Change only that file.

## 3. Hosting (week 2)
- [ ] Create an **Oracle Cloud Always Free** account with Mumbai or Hyderabad as the home region and start an Ubuntu Arm VM (free; needs a card for verification). Steps in `docs/HOSTING.md`.
- [ ] Point a domain at it (a free subdomain like `city.fynxiq.com` is fine to start) and run `deploy/setup-ubuntu.sh` with `DOMAIN` and `REPO`.
- [ ] In `/opt/business-city/.env` set **`RESIDENT_OWNER_EMAIL`** to the email you will sign up with: ListIQ and FynxIQ move to your account when you sign in.
- [ ] Set a long random `ADMIN_TOKEN` and keep it private.
- [ ] Turn on daily server backups (the app also writes `data/backups/`). Copy them off the server weekly.
- [ ] Keep `SEED_DEMO=0` in production so the fictional sample startups never appear as real ones.
- [ ] Set `PUBLIC_URL=https://your-domain` so HQ pages, the sitemap and badges use your real domain. Then submit `https://your-domain/sitemap.xml` in **Google Search Console** and **Bing Webmaster Tools** (needs your Google/Microsoft account and DNS access).

## 4. Accounts I did not set up for you
- [ ] **Email provider** (for example Amazon SES, Postmark or Resend) for password reset, email verification, receipts and "your floors expire in 3 days" reminders. Tell me which one and I will wire it in.
- [ ] **Error monitoring** (for example Sentry) and **privacy-friendly analytics** (for example Plausible). Add a cookie/consent notice if your analytics needs one.
- [x] **GitHub repository**: done. The code is on `main` in your repo, with `AGENTS.md` so another AI agent or developer can carry on.

## 5. Content and community (before launch)
- [ ] **Recruit the Founding 500**: real startups that build their HQ before launch. A city with no buildings will not attract visitors; this is the most important task on this list.
- [ ] Recruit 5–10 real **investors** for Investor Row and verify them yourself.
- [ ] A **sponsor and prize** for the first Pitch Battle.
- [ ] A **brand designer** for the final logo and identity (the current look is a clean placeholder system).

## 5b. Business City HQ and real companies
- [ ] The city ships with **no company names at all**: only Business City's own HQ in the centre. Using Google, OpenAI, Anthropic or any real company's name or logo without permission could be trademark infringement or a false claim of endorsement.
- [ ] A real company can join like any startup (claim a plot). For anything more (a sponsored floor in the HQ, its logo on a city screen), get **written permission** first.
- [ ] Decide whether plots that face a garden square should cost more than other premium plots. The code already flags them (`near` in `generatePlots`), so a separate price is a small change in `shared/engine.js`.
- [ ] Register the Business City name and logo (the three-tower mark) as a trademark before launch.

## 6. Running it (every week)
- [ ] Review **reports** daily: `GET /api/admin/overview` with your admin token; take down bad HQs with `POST /api/admin/buildings/<id>/archive`.
- [ ] Post the **City Ledger** highlights weekly (openings, crowns, pitch winner, race leaders) on LinkedIn and X. Plan and drafts: `docs/LAUNCH_X.md`.
- [ ] When the founding plots run out, open the next phase with `POST /api/admin/phase` (see `docs/DEPLOY.md`). Waitlisted founders get 48 hours' first pick.
- [ ] Review new **City screen ads** (`GET /api/admin/overview` lists active ones; `POST /api/admin/screen-ads/<building id>/remove` takes one down). Take down anything misleading: you are the publisher, and ASCI expects ads to be honest and labelled.
- [ ] Test on **real phones** (low-end Android especially) and tell me what feels slow. Phones start in **Fast** graphics; the HD button turns on bloom and sharper shadows. Tell me your target phone and I will tune traffic and pedestrian counts for it.
- [ ] Check new **City Deals** weekly: a deal marked "free" must need no purchase. Archive HQs that mislead.
- [ ] Every Monday the top 3 **Crowd Pullers** are featured automatically. Post them on LinkedIn and X; it is the best reason for founders to share their HQ link.
- [ ] Get **50 real free deals** before launch (a free trial, a free sample, a free consult). The Deals page is the easiest thing to market to visitors.
- [ ] Watch the metrics in `FEATURE_PLAYBOOK.md` and tell me which to improve first.

## 7. When you grow
- [ ] Past ~5,000 weekly active users, move from the JSON store to **Postgres** (`docs/schema.sql` is ready). I can do the migration.
- [ ] Phone OTP verification if you see fake accounts farming free plots or votes.
