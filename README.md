# Business City

An open-world 3D city where startups and brands build their headquarters. Founders claim a free plot, design their building, fill a showroom with products that link straight to their store, and grow with paid floors, billboards and analytics. Visitors walk, ride, drive or fly a jet through eight districts, walk into realistic interiors, unlock City Deals by visiting, collect daily coin crates, fill a City Passport, race the Sky Rings, browse City Jobs, earn coins on quests, spend them on perks, review HQs and vote in the weekly Pitch Battle. Founders can put up a For Sale board and open a data room at the Auction House.

## Run it

```bash
npm install
npm run build
npm test
SEED_DEMO=1 npm start        # http://localhost:8080 with fictional sample startups and mock payments
```

`dist/demo.html` is a single file that runs the whole city in a browser with no server (data stays in that browser).

## What is where

| Path | What |
|---|---|
| `shared/config.js` | City layout, districts, **prices**, templates, quests, limits. Tune the business here. |
| `shared/engine.js` | All rules: plots, buildings, floors, quests, streaks, reviews, perks, Skyline, marketplace, pitch, purchases, inactivity. Used by both browser and server. |
| `shared/seed.js` | Fictional sample startups for demos (flagged `demo: true`). |
| `client/src/world/` | Three.js world. `city.js` roads, junction signals, sidewalks, street furniture, square, landmarks, metro, plot hoardings · `buildings.js` 11 architectural styles with ground floors, signs, roofs and LED screens · `facades.js` procedural facades (day, night-lit windows, reflective glass) · `screens.js` the city LED ad network · `vehicles.js` cars, taxis, autos, buses, scooters, AI traffic and your own car and scooter · `people.js` pedestrians · `env.js` sky, sun, reflections, bloom · `avatar.js`, `interior.js` (walkable interiors), `jet.js` (jet, Sky Rings), `sky.js` (clouds, birds, blimp, helicopter), `drops.js` (coin crates, deal A-boards), `fx.js`. |
| `client/src/ui/` | Panels and dialogs. |
| `client/src/api/` | `local.js` (in-browser demo) and `remote.js` (live server) with the same interface. |
| `server/index.js` | Express API, sessions, Razorpay payments and webhook, DNS verification, admin moderation, WebSocket presence. |
| `server/seo.js` | Crawlable pages: `/b/:id`, `/city`, `/deals`, `/jobs`, `sitemap.xml`, `robots.txt`, `/badge/:id.svg`. |
| `tests/` | Rules-engine tests (`npm test`). |
| `docs/RESEARCH.md` | **The psychology used, with sources.** |
| `docs/FEATURE_PLAYBOOK.md` | Every feature planned: job, mechanics, psychology, abuse protection, metric. |
| `docs/YOUR_TASKS.md` | **What only you can do** (legal, payments, hosting, launch). |
| `docs/DEPLOY.md` | Production setup. |
| `docs/schema.sql` | Postgres schema for scaling. |

## Controls
| Key | Does |
|---|---|
| **WASD** / arrows | Walk (Shift to run). In a vehicle: W/S throttle and brake, A/D steer |
| **V**, or **1 / 2 / 3 / 4** | Switch between walking, scooter, car and **jet** (vehicles stay parked where you leave them) |
| Jet | W/S throttle, A/D turn, **Space** climb, **Shift** or **C** dive, **E** land at the HQ below. "Sky tour" flies you round the top HQs. Fly through START to race the Sky Rings |
| **Space** | Handbrake |
| **E** / Enter | Enter an HQ, use a landmark (collects a Passport stamp), view a plot. Inside: use what is in front of you |
| Drag / scroll | Look around / zoom |
| **N** | Day or night |
| **/** and **M** | Search the directory / Metro fast travel |

Walk up to a glowing coin crate to collect it. The top bar has **Deals**, **Jobs** and **Passport**.

The bottom-right bar has the same buttons (Walk, Scooter, Car, Jet, Night, HD/Fast graphics). On phones: the joystick bottom-left walks or drives; tap buildings to see them.
