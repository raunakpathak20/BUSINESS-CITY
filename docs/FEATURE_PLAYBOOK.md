# Business City: feature playbook

Every feature in the build, planned the same way: **who it is for, the job it does, how it works, the psychology behind it** (numbers point to sources in `RESEARCH.md`), **how it is protected from abuse**, and **the number that tells you it is working**.

## The core loop

```
Founder claims a FREE plot ─► builds HQ (IKEA effect) ─► adds products + perk ─► shares link / badge
        ▲                                                                              │
        │                                                                              ▼
 pays for floors, billboards,          Visitors arrive ─► quests send them into HQs ─► click products,
 Pro analytics, premium plots  ◄──────── leave reviews, redeem perks (coins) ─► Skyline rank rises
        ▲                                                                              │
        └──────────── founder sees analytics + crowns + Ledger mentions ◄──────────────┘
```

Two-sided platforms die if one side is empty [31][32]. So **visitors get their own reasons to come** (quests, coins, perks, pitch voting), not only "look at ads".

## North-star and health metrics

| Metric | Why | Target for the first 90 days |
|---|---|---|
| **Weekly active visitors who click at least 1 product** | The value founders pay for | 5,000 |
| Founders with a "complete" HQ (journey 9/9) | Supply quality | 300 |
| Free→paid conversion (any purchase) | Revenue | 5–8% of active founders |
| D7 visitor retention | Stickiness | 20%+ |
| Shares per new HQ | Virality (K-factor) | 1.5+ |
| Reports per 100 HQs | Trust | under 2 |

---

## 1. City layout: districts, plaza and landmarks
- **For:** everyone. **Job:** make a huge space understandable in 10 seconds.
- **How:** a 6×6 grid; the 2×2 centre is Founders Square (Business City HQ in the middle, Pitch Stadium, Auction House, City Hall, Metro). Eight coloured districts by industry. A river marks the city edge. A minimap and the Metro give fast travel.
- **Psychology:** Lynch's legible city [1]; similar startups together means visitors who like one find the next (mere exposure [26]).
- **Abuse:** not applicable.
- **Metric:** % of sessions that visit 2+ districts.

## 2. Free plot and two free floors
- **For:** founders. **Job:** remove every barrier to the first yes.
- **How:** one free standard plot per founder (enforced by account, and on the server by email). Premium plots (facing Founders Square or a garden square) are always paid.
- **Psychology:** zero-price effect [2]; foot-in-the-door [20]; ownership [4][5].
- **Abuse:** one free plot per account; in production add a domain-email or phone OTP (see `YOUR_TASKS.md`). Idle plots are released (feature 20).
- **Metric:** visitor→claim rate; time to claim.

## 3. HQ editor with live preview
- **For:** founders. **Job:** make building feel like play, and make the result look professional.
- **How:** 6 templates, 2 colours, roof, status board, logo, floors slider. Every change rebuilds the 3D building on the street instantly; "Save" publishes it. Template-based on purpose: free-form editors make cities ugly.
- **Psychology:** IKEA effect [3] (completion matters, so the editor pushes to "Save" and a grand opening); labor illusion [28]; aesthetic-usability [33].
- **Abuse:** all input sanitised in `engine.js`; images limited to PNG/JPEG/WebP under ~250 KB; reports and takedowns.
- **Metric:** % of claimers who save a named HQ within 10 minutes.

## 4. Founder journey checklist
- **How:** 9 steps (account, plot, name, look, logo, 3 products, story, perk, share). Shown at the top of the editor and in Quests.
- **Psychology:** endowed progress (it truly starts at 2/9) [6]; goal gradient [7][8]; open loops [9].
- **Metric:** journey completion rate; median steps completed.

## 5. Interiors: lobby board, showroom, story, team, jobs
- **For:** visitors and founders. **Job:** turn a building into a sales room.
- **How:** Floor 1 lobby has the interactive board (headline, announcement, metrics), reception with logo, founder story wall, team wall, careers board, a glowing **website portal**, guestbook kiosk, perk kiosk, and a data-room door if for sale. Floors 2+ are showrooms with up to 6 product pedestals; each product opens a card with a **direct link** to buy.
- **Psychology:** reciprocity via perks [19]; credibility through story and team [34]; one clear prompt per object [27].
- **Abuse:** links are `rel="nofollow noopener"` and validated as http(s); "you are leaving Business City" note.
- **Metric:** product click-through rate per visit (shown in owner analytics).

## 6. Paid floors (the core revenue)
- **How:** +1 floor ₹499, **+3 floors ₹999 (Best value)**, +6 floors ₹1,799, each for 30 days. No auto-renewal. Unused paid floors lock again after expiry but content stays.
- **Psychology:** decoy effect [11]; charm pricing [13]; anchoring with per-floor price [12]; height is a visible status signal [16].
- **Abuse:** server-side verification of Razorpay signatures and webhooks; idempotent fulfilment.
- **Metric:** % of complete HQs that buy floors; average revenue per paying founder.

## 7. Premium plots and extra plots
- **How:** 144 plots in all: 104 standard and 40 premium. Premium plots face Founders Square or a garden square (₹4,999/30 days); extra standard plots ₹1,999/30 days. A paid plot is released 7 days after expiry.
- **Psychology:** location value is intuitive, like real estate; anchoring [12].
- **Metric:** premium occupancy.

## 8. Visitor quests, coins and perks
- **For:** visitors (demand side). **Job:** give a reason to walk into HQs and click.
- **How:** daily quests (visit 5 HQs +50, walk 3 districts +30, check 3 products +30, 1 honest review +20) and a weekly vote (+40). Coins buy perks that founders set (for example 15% off for 40 coins). Coins have **no cash value**.
- **Psychology:** goal gradient [8]; competence (SDT) [21]; reciprocity loop between visitors and founders [19]; gamification tied to real goals [36][37].
- **Abuse:** own HQ never counts; a visit counts once per HQ per day; one review per person per HQ; perks once per visitor. No randomness or gambling [41].
- **Metric:** quests completed per visitor; perks redeemed per HQ.

## 9. Daily streak with freezes
- **How:** +10 coins per streak day (max +70 a day). One free freeze each week saves a single missed day.
- **Psychology:** loss aversion [10], softened on purpose so it never feels like punishment.
- **Metric:** D1/D7 retention of streak users vs others.

## 10. The Skyline (leaderboard) and crowns
- **How:** rank = unique visitors×3 + clicks×2 + reviews×4 + rating (only after 3 reviews) + verification. Top 3 get a golden crown on the roof, visible city-wide.
- **Psychology:** status signalling [16]; social proof [15]; competence [21].
- **Abuse:** **cannot be bought**; owner visits do not count; ratings damped until 3 reviews.
- **Metric:** % of founders who check the Skyline weekly.

## 11. Grand opening
- **How:** the first time an HQ is saved with a name: fireworks, balloons and a red ribbon for 48 hours, plus a City Ledger entry.
- **Psychology:** peak-end rule [22]; awe drives sharing [29].
- **Metric:** shares within 48 hours of opening.

## 12. Share links and the website badge
- **How:** every HQ has a deep link (`#b-<id>`) that drops visitors at the door. Owners get a copy-paste badge for their website, plus WhatsApp, LinkedIn and X share buttons.
- **Psychology:** social currency and public visibility [30]; free backlinks.
- **Metric:** visits from shared links per HQ (K-factor).

## 13. Referrals: invite 3 founders, get a free floor
- **How:** each user has a code; `#ref-CODE` links pre-fill it. A founder who joins with it **and claims a plot** counts; every 3 unlock a permanent bonus floor.
- **Psychology:** reciprocity [19]; goal gradient [8].
- **Abuse:** counts only after a plot claim; in production pair with phone/email verification.
- **Metric:** % of new founders from referrals.

## 14. Auction House and data rooms (sell your startup)
- **How:** founders list asking price, monthly revenue, age, reason and what is included; the HQ shows a red For Sale board and a data-room door. Buyers request access with an introduction and a confidentiality checkbox. Success fee 3% only on a closed sale.
- **Psychology:** reduces the "lemons" problem with information and verification [18]; reputation [17].
- **Abuse:** cannot set status "For sale" without a listing; buyer requests visible only to the owner; you need an escrow partner and marketplace terms (see `YOUR_TASKS.md`).
- **Metric:** listings, buyer requests per listing, closed deals.

## 15. Pitch Stadium (weekly battle)
- **How:** founders enter once a week with a one-line pitch; every person gets one vote per week; last week's winner is shown.
- **Psychology:** ritual and a weekly deadline bring people back; voting is participation (relatedness [21]).
- **Abuse:** one vote per account per week; no self-voting. In production add phone verification before voting if abuse appears.
- **Metric:** weekly voters; entrants per week.

## 16. City Ledger (news feed)
- **How:** real events only: openings, new listings, pitch entries; plus HQ, plot and founder counts.
- **Psychology:** honest social proof [14][15]; momentum.
- **Metric:** clicks from Ledger into HQs.

## 17. Billboards and Featured
- **How:** 4 plaza billboards (₹2,999/week; they sell out for real at 4), Featured beam of light + top of directory (₹1,499/week). Clicking a billboard opens that HQ.
- **Psychology:** mere exposure [26]; real scarcity [42].
- **Abuse:** clearly labelled as paid (no disguised ads) [43].
- **Metric:** billboard occupancy; clicks per billboard.

## 18. Verified badge
- **How:** owner adds a DNS TXT record `business-city-verify=<token>`; the server checks DNS and adds ✓.
- **Psychology:** credibility [34]; costly signalling [16].
- **Metric:** % verified among complete HQs.

## 19. Reviews (guestbook)
- **How:** 1–5 stars plus at least 10 characters, one per person per HQ, not your own.
- **Psychology:** reputation systems [17].
- **Metric:** reviews per 100 visits.

## 20. Use it or lose it
- **How:** free HQs idle for 60 days show an "Inactive" board; after 90 days the plot returns to the city. Signing in reactivates instantly.
- **Psychology:** loss aversion [10]; keeps the city alive and fair.
- **Metric:** % of HQs active in the last 30 days.

## 21. Live presence (multiplayer)
- **How:** on the live server everyone sees other avatars move (nearest 60 sent, 5 updates/second) and a real "N in the city now" count.
- **Psychology:** relatedness [21]; third place [25]; real social proof [14].
- **Metric:** concurrent users at peak.

## 22. A real city: walk, ride a scooter, drive a car
- **How:** human-scale streets: four-lane roads with lane markings, zebra crossings, stop lines and working traffic lights; raised sidewalks with lamps, trees, benches, bins, hydrants and bus shelters; named streets; district gateway pylons; an elevated metro line with a running train; a river edge and a skyline beyond. Press **V** (or 1/2/3) to switch between walking, a scooter and a car. AI traffic (cars, taxis, auto-rickshaws, buses, scooters) keeps left, stops at red lights, turns at junctions and brakes for you. Pedestrians fill the sidewalks and the square. A 10-minute day/night cycle with a physical sky, reflective glass, lit windows, street-light pools and bloom. HD/Fast graphics toggle (Fast is the default on phones).
- **Psychology:** presence and plausibility (Slater 2009 [47]): when a world behaves the way people expect, they act in it as if it were real, and stay; lively sidewalks and active ground floors make people linger (Jacobs [49], Gehl [50]); legible paths, edges, districts, nodes and landmarks (Lynch [1]).
- **Abuse protection:** traffic and pedestrians are scenery only and are never counted as visitors or shown as social proof.
- **Metric:** session length; share of sessions that reach a second district.

## 26. Business-type buildings and deep customisation
- **How:** pick a business type (15 presets: SaaS, AI, fintech, food, fashion, beauty, gaming, creator, education, health, EV, real estate, agency, investor, climate) and the HQ is rebuilt to fit. Then tune 11 architectural styles (each with its own massing: glass tower, octagonal AI spire with LED rings, finance house with colonnade, stacked tech campus, minimal cube, brick loft with fire escape, heritage stone with mansard, retail flagship, neon arcade, saw-tooth creator studio with a mural, eco terraces), 6 facade materials, 4 window types, 5 ground floors (glass lobby, shop, café with outdoor seating, showroom, studio roller door), 3 sign types (rooftop letters, vertical blade, fascia), 8 roofs, and four colours including window trim and night glow. Every change previews live on the street.
- **Psychology:** IKEA effect [3] and psychological ownership [5]: the more of themselves founders put into the building, the more they value it and come back; defaults [35] (the preset) remove the blank-page problem.
- **Metric:** share of founders who change at least 3 look options; 7-day return rate of founders.

## 27. City LED screen network (ads)
- **How:** every HQ has an LED screen by default (owners can switch it to "my brand + city ads" or off). The square has four double-sided LED pylons, the stadium a giant screen, bus shelters ad panels. All play from shared channels. Paid **City screen ads** (₹1,999 for 7 days, at most 10 brands at a time) play in every other slot; when nobody has booked, the screens run the city's own promos: claim a free plot (with the real number of open plots), the Pitch Battle, startups for sale, advertise here, daily quests, get verified, the latest real opening, the real Skyline top 3, and a city clock.
- **Psychology:** mere exposure [26] for advertisers; the house promos are prompts in the Fogg model [27] that point visitors to the next useful action.
- **Abuse protection:** every paid slide carries an "Ad" label (ASCI code: ads must be identifiable as ads [48]; CCPA dark-patterns guidelines [43] on disguised ads). Slots are capped and sell out honestly. Ad text is limited to 70 characters and goes through the same sanitiser as everything else; you can take an HQ down from the admin API.
- **Metric:** screen-ad revenue per week; slot fill rate.

## 28. Walkable, realistic interiors
- **How:** every HQ is a room you walk around in with your own avatar (WASD, click the floor to walk there, E to use what is in front of you). Ground floor: sliding doors, reception with a receptionist, LED board, story plaque, team wall, careers screen, "Visit website", perk and deal totems, elevator with a floor list, meeting/data room. The ground floor matches the business: café counters and tables, retail racks and mannequins, beauty bar, gaming stations, creator studio, EV showroom with a car on a turntable, or an office lounge. Upper floors are showrooms with product plinths, spotlights and city views. Staff sit, type and walk.
- **Psychology:** place illusion [47]; a store layout people already know makes products easy to find (ability in the Fogg model [27]).
- **Metric:** time inside; product clicks per interior visit.

## 29. Exteriors and city life
- **How:** recessed, lit lobbies you can see into from the street (café counters, shop shelves, showroom cars, reception); open plots are mown lawns with a "Claim this plot · free" sign and a hologram of the tower you could build; real tree crowns; cars with brake lights, indicators at junctions and headlight beams at night; clouds, flocks of birds, a blimp with two LED screens, a helicopter and passing airliners.
- **Psychology:** active frontages [49][50]; a visible "your HQ here" hologram is a concrete prompt for founders [27].

## 30. Jet, Sky Tour and Sky Rings
- **How:** press **4** (or V to cycle) to take off in a jet. W/S throttle, A/D turn, Space climb, Shift or C dive, E to land at the HQ below you. **Sky tour** flies you on autopilot past the top HQs and back to Founders Square. **Sky Rings** is a 14-ring course around the city with a timer, a personal best and a weekly leaderboard (impossible times under 15 s are rejected). The rings show only while you fly: before a race only START, during a race the next ring and a faint one after it, so they never clutter the streets or the skyline.
- **Psychology:** play draws visitors to brand worlds [56]; a weekly board gives a reason to come back without punishing anyone who misses a week.
- **Abuse protection:** lap times are range-checked on the server and rate-limited.
- **Metric:** share of sessions that fly; weekly racers.

## 31. City Deals
- **How:** founders add a deal (title, code, 1–90 days, a "free" tick) in Edit HQ → Perk & deal. The **Deals** board lists every live deal, free ones first. The code unlocks when a signed-in visitor walks into the HQ (automatically, with a toast), and a green or gold totem inside shows it again. A sidewalk A-board outside the door says "FREE" or "DEAL". Owner analytics count deals unlocked.
- **Psychology:** zero-price effect [55]; the visit is the price, so the reward and the founder's goal are the same act.
- **Abuse protection:** "free" only when no purchase is needed (stated in the editor); deals expire; one code per visitor.
- **Metric:** deals unlocked per day; share of deal unlockers who click through to the website.

## 32. Coin drops
- **How:** each day 6 HQs get a glowing coin crate with a light beam at their door, the same for everyone and shown as gold dots on the minimap. Walk or ride up to one to collect 15 coins (max 10 a day). Founders can buy a **Daily coin drop** (₹999 for 7 days) for a guaranteed crate at their own door.
- **Psychology:** location rewards drive footfall [53]; the effect fades over weeks [54], so crates are one reason among several.
- **Abuse protection:** fixed reward (no gambling), daily cap, owners cannot collect their own crate, coins have no cash value.
- **Metric:** crates collected per visitor; footfall at sponsored doors vs other HQs.

## 33. City Passport
- **How:** 17 permanent stamps: 8 districts, 5 Founders Square landmarks (press E at each), Sky Rings, and 10/25/50 unique HQs. The core set makes you a Citizen (+200 coins, a City Ledger mention).
- **Psychology:** collections and goal gradient [6][8].
- **Metric:** share of visitors with 5+ stamps after a week.

## 34. Crowd Pullers
- **How:** every person who arrives through an HQ's link (3D link, `/b/:id` page or website badge) is credited to that HQ; a sign-up counts 5×. Newcomers who arrive this way get a 25-coin welcome gift. Each Monday the top 3 of the past week are featured on Founders Square for 7 days, free.
- **Psychology:** built-in sharing loop [57]; reciprocity: founders who bring people get visibility back.
- **Abuse protection:** one arrival per IP per HQ per hour, owners and bots not counted, settlement runs once per week.
- **Metric:** share of new visitors who come through HQ links (the k-factor of the city).

## 35. City Jobs
- **How:** every open role from every HQ on one board, searchable, with "Visit HQ" before "Apply".
- **Psychology:** job seekers are a large, motivated visitor group who return often; meeting the team's HQ first is useful, not a trick.

## 36. Crawlable pages, sitemap and badge (live server)
- **How:** `/b/:id` for every HQ (OpenGraph tags for link previews, schema.org Organization with offers and ratings, products, story, jobs, reviews, nearby HQs), `/city`, `/deals`, `/jobs`, `sitemap.xml`, `robots.txt`, and `/badge/:id.svg`, an image badge founders put on their own site. The share dialog uses these on the live server. Set `PUBLIC_URL` so links and the sitemap use your domain.
- **Psychology / growth:** findability [58]; link previews make shares look trustworthy [34].
- **Abuse protection:** sample HQs are `noindex` and not in the sitemap; outbound links are `nofollow`.

## 37. A New York style city
- **How:** the 6 × 6 startup core sits inside two rings of NYC style towers (setbacks, water towers, crowns), with Founders Park, a riverside promenade, two bridges and a far skyline. The city is 1 km × 1 km. Background towers are calm, so the startup HQs stand out.
- **Psychology:** legibility and landmarks [61]; less clutter [62]; place illusion [47].
- **Metric:** time in the city per visit; share of visitors who leave Founders Square.

## 38. Business City HQ and the garden squares
- **How:** the city's own building stands in the middle of Founders Square, the biggest in the startup district: a colonnaded Welcome Hall, four glass floors that turn 5° each, a roof Sky Deck and the Business City mark on top. Inside, five floors hold the city's services: Welcome Center (claim a plot), a live scale model of the city, the Startup Directory, the Deals & Jobs Exchange, the Pitch Hall and Auction Room, the Founders Lounge (passport, quests, City Ledger) and the Sky Deck (Skyline ranking, City Lookout). Every service opens the same panel as the menu, so nothing is hidden behind the building. The four former anchor blocks are now garden squares; the 32 plots that face them are premium.
- **Psychology / economics:** a clear landmark and a single front door for newcomers [61]; the anchor effect of a busy central building [59][60]; third places [25].
- **Abuse protection:** no company names or logos anywhere in the shipped city.
- **Metric:** share of first sessions that enter the HQ; claims started at the Welcome Center; claim rate of square-facing plots compared with the others.

## 39. Clear plots, steady screens, rooftop billboards
- **How:** empty plots are lawns marked AVAILABLE (gold for premium) with an availability board; the hologram shows only near the plot. LED screens redraw only while a slide moves, never fade to black, and are drawn at 2× resolution. Owners can set their own message (title, text, colours) on their screen, and put a billboard with their logo and name on the roof, from Edit HQ > Screen & billboard.
- **Psychology:** clutter [62]; active frontages [50]; ads labelled [43][48].
- **Metric:** share of HQs with a custom screen or roof sign; screen ad bookings.

## 40. City map
- **How:** M or the Map button. Shows you, every street name, districts, the park, the river, Business City HQ, the garden squares, open plots (green, premium gold), HQs, deals and coin crates. Zoom, pan, search, and click a place to see it or go there. The info line states the city size and how many plots are open.
- **Psychology:** legibility [61]; real numbers, not fake scarcity [42].

## 41. Driving feel, controls and settings
- **How:** smoothed steering that returns to centre, street assist that lines the car up with the street, body roll and pitch, wheels that steer and spin, a chase camera that pulls back at speed, a gear dial (D, N, R), engine sound you can turn off, and a brake button on phones. The ? key opens the controls for the mode you are in, plus settings (street assist, sound, HD, night).
- **Psychology:** aesthetic-usability effect [33]; sensible defaults [35].

## 42. Photo mode and spot links
- **How:** P (or the Photo button) takes a picture of what you see with a caption strip (Business City, place, date). Save it, share it (phones), or copy a link (`#at-x_z_yaw`) that drops a friend on the same spot.
- **Psychology / growth:** social currency and shareable content [29][30]; built-in sharing loop [57].
- **Metric:** photos taken per 100 visits; arrivals through spot links.

## 23. Directory, search and Metro
- **How:** search by name or tagline, filter by district and status (Hiring, Raising, For sale, Acquiring), one tap to go there.
- **Psychology:** ability in the Fogg model [27]: low-effort paths for people who came with a goal.

## 24. Owner analytics (free) and Analytics Pro
- **How:** free: 7 days of unique visitors, clicks, CTR, rank, rating, perks redeemed, buyer requests. Pro (₹299/30 days): 30 days plus clicks per product.
- **Psychology:** curiosity gap [23], honestly described; competence [21].
- **Metric:** Pro conversion.

## 25. Trust and safety
- **How:** Report button on every HQ; admin API to list reports, take down HQs, and verify manually (`/api/admin/*` with `ADMIN_TOKEN`); rate limits; CSRF guard; secure cookies; strict Content Security Policy.
- **Why:** a business city lives on trust; India's IT Rules require a grievance mechanism for intermediaries (see `YOUR_TASKS.md`).

---

## Virality playbook (launch)

1. **Founding 500**: invite 500 real startups personally before launch; give them "Founding member" status (a future badge) and premium-plot discounts. An empty city kills a two-sided market [32].
2. **Launch week Pitch Battle** with a real prize (sponsor: an investor on Investor Row).
3. **Badge on every founder's website**: each HQ link drives new visitors with no ad spend.
7. **Crowd Pullers race in launch month**: tell the Founding 500 that the 3 HQs bringing the most people each week get featured free. Founders then market the city for you.
8. **"Free in the city" campaign**: get 50 founders to post a genuinely free City Deal before launch, then promote the Deals page (`/deals`) on social media and deal communities.
9. **Sky Rings weekend cup**: a weekly lap-time leaderboard; post the winner in the City Ledger.
4. **Weekly City Ledger post** on LinkedIn and X: openings, crowns, pitch winner.
5. **College E-cells and incubators**: one district event each month (a hackathon whose winners get premium plots).
6. **Seasonal events** (Diwali lights, New Year fireworks): repeat peaks [22].

## Roadmap after this build

| Next | Why |
|---|---|
| Email login with OTP, receipts and renewal reminders | Trust and fewer fake accounts |
| Postgres (schema in `docs/schema.sql`) | Past about 5,000 active users |
| Founder chat / "knock on door" | Direct sales conversations |
| AI receptionist in each lobby | Answers visitor questions 24/7 |
| Events hall rental | New revenue: launches and webinars |
| Mobile app wrapper | Push notifications for quests and streaks |
