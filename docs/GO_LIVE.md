# Going live, step by step

The code runs today as an offline demo (`dist/demo.html`) and as a full server (`server/index.js`). This is the order to take it to a public launch. Each step says **who** does it: **You** (needs your identity, money, signature or judgement) or **Agent** (code work another AI agent or developer can do from this repo). Details for the "You" steps are in `docs/YOUR_TASKS.md`; server setup is in `docs/DEPLOY.md`.

## Phase 0: Decide (1–3 days)
1. **You.** Final name. "Business City" is generic and hard to trademark. Search IP India and file in classes 35, 41 and 42. Buy the domain.
2. **You.** Final prices in `shared/config.js` (`SKUS`): plot, premium plot, extra floors, screen ads, billboards.
3. **You.** Who it is for first (for example Indian student and early-stage startups) and one launch goal (for example 300 HQs built in the first 60 days).

## Phase 1: Company, legal, payments (weeks 1–2)
4. **You.** Register the company (Private Limited), PAN, GST and a current account.
5. **You.** A lawyer writes Terms, Privacy Policy (DPDP Act 2023), Refund and Cancellation Policy, Marketplace Terms and Community Guidelines. Appoint a Grievance Officer (IT Rules 2021).
6. **You.** Razorpay account and KYC. Test keys first, then live keys. Add the webhook (`/api/webhooks/razorpay`).
7. **Done.** Legal page templates at `/terms`, `/privacy`, `/refunds`, `/contact`, `/guidelines` (`server/legal.js`), filled from `.env` and linked from the page footers, the sign-up form and the checkout. **You:** fill the `.env` values and have a lawyer check the text.
8. **Agent.** GST invoices: a PDF receipt per payment with your GSTIN, sent by email and listed in the account panel.

## Phase 2: Production server (week 2)
9. **You.** A server in India. Free: Oracle Cloud Always Free in Mumbai or Hyderabad (`docs/HOSTING.md` compares the options). Point the domain at it; a subdomain such as `city.fynxiq.com` works to start.
10. **Done (you run it).** `deploy/setup-ubuntu.sh` sets up HTTPS (Caddy), the systemd service, `NODE_ENV=production`, `PUBLIC_URL`, a random `ADMIN_TOKEN` and `SEED_DEMO=0`. A `Dockerfile` is there for container hosts.
11. **Agent.** Move from the JSON store to Postgres (`docs/schema.sql`) before more than one server or more than a few thousand founders. Daily backups copied off the server; test a restore once.
12. **Agent.** Error monitoring (Sentry or similar) and uptime checks on `/` and `/api/city`. Alerts to your phone.
13. **Agent.** Check the "Demo" badge (`#demoBar`) is gone on the live site. It already shows only in the offline demo or a city seeded with `SEED_DEMO=1`.

## Phase 3: Accounts and safety (weeks 2–3)
14. **You.** Choose an email provider (Amazon SES, Postmark or Resend) and verify the domain (SPF, DKIM).
15. **Agent.** Email verification, password reset and sign-in with a one-time code (email OTP). Optional: Google sign-in. Today sign-up is email and password only.
16. **Agent.** One free plot per verified email (the server already enforces one per account).
17. **Agent.** Moderation: a Report button on every HQ, product and screen message (the admin endpoints exist), a word filter on names and screen text, and image checks on uploaded logos and photos.
18. **Agent.** Security review: rate limits on every write route (auth already has them), upload size limits, CSRF on cookie sessions, the `npm audit` fix list, and a scan of the deployed site.

## Phase 4: Speed and reach (week 3)
19. **Agent.** Phone performance: test on a mid-range Android phone (Fast quality). Target first view under 5 seconds on 4G, 30 fps while walking. Lazy-load interiors and textures that are not near you.
20. **Agent.** SEO: the crawlable pages (`/b/:id`, `/products`, `/city`, `/deals`, `/jobs`) already exist. Add Open Graph images per HQ so shared links show the building.
21. **You.** Submit `sitemap.xml` in Google Search Console and Bing Webmaster Tools.
22. **Agent.** Privacy-friendly analytics (Plausible or similar): visits, HQ entries, claims started at the Welcome Center, claims finished, product link clicks.

## Phase 5: Fill the city before launch (weeks 3–6)
23. **You.** The most important step: recruit the **Founding 500**, real startups that build their HQ before the public launch. A city with no buildings does not keep visitors. Start with college E-cells, incubators, startup communities and your own network.
24. **You.** Onboard each one in a 15-minute call or a short video: claim the plot, upload a logo, add three products with links, set a City Deal.
25. **You.** A first Pitch Battle with a small prize or sponsor, and five to ten real investors for Investor Row.
26. **Agent.** A "Founding member" badge on HQs claimed before launch day, and a public counter of real HQs (no fake numbers).

## Phase 6: Staged launch (weeks 6–8)
27. **Closed beta (week 6).** 50–100 founders and their friends. Fix what breaks. Watch the errors and the analytics daily.
28. **Open beta (week 7).** Open sign-ups. Founders share their HQ link (`#b-<id>`), which drops visitors at their door.
29. **Public launch (week 8).** X first (plan and draft posts in `docs/LAUNCH_X.md`), then Product Hunt, LinkedIn, Instagram reels of the city (use the photo mode, P), startup newsletters, college fests.
30. **You.** Every day: reports and moderation (`/api/admin/overview`), payments, and support email. Every week: the City Ledger, the Pitch Battle winner, a short update to founders.

## Already built for launch
- Load tested: 150 and 500 people online at once with 0 errors (`docs/SCALE_PLAN.md`).
- When the 144 founding plots run out, founders join a waitlist and get 48 hours' first pick when you open the next phase.
- The city owner's own companies, ListIQ and FynxIQ, stand ready on their plots and move to your account through `RESIDENT_OWNER_EMAIL`.
- Share cards for links, and Share on X buttons after building an HQ and after a personal best.

## What to measure from day one
- Visitors who enter Business City HQ in their first session.
- Claims started at the Welcome Center, and claims finished.
- HQs with at least three products; product link clicks per HQ.
- Visitors who come back within 7 days.
- Paid floors, premium plots and screen ads sold, and refunds.

## Rules that stay true after launch
- No fake scarcity, fake timers, loot boxes or paid randomness. Coins cannot be bought or cashed out.
- Every ad is labelled as an ad.
- No real company name or logo without written permission.
- `SEED_DEMO` stays off in production.
