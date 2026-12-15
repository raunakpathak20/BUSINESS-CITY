# Business City

An open-world 3D city, laid out like Manhattan, where startups and brands build their headquarters. Founders claim a free plot, design their building, fill a showroom with products that link straight to their store, and grow with paid floors, billboards and analytics. Visitors walk, ride, drive or fly a jet through eight districts, walk into realistic interiors, unlock City Deals by visiting, collect daily coin crates, fill a City Passport, race the Sky Rings, browse City Jobs, earn coins on quests, spend them on perks, review HQs and vote in the weekly Pitch Battle. Founders can put up a For Sale board and open a data room at the Auction House.

The city is a 1 km grid with avenues, a ring of towers, Founders Park, a river with two bridges and four anchor HQs (Frontier Labs, Nimbus, Haven AI and Bazaar One; all fictional). The plots next to the anchors are marked on the street and on the map. Owners can set their own message on their LED screen and put a billboard with their logo on the roof. The full-screen map (M) shows where you are and what is open. Press P to take a photo with a caption, or copy a link that drops a friend on the same spot.

**Working on the code, or handing it to an AI agent? Read [AGENTS.md](AGENTS.md).**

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
| `client/src/world/` | Three.js world. `city.js` roads, junction signals, sidewalks, street furniture, square, landmarks, metro, plot markers · `manhattan.js` outer towers, park, river, bridges · `anchors.js` the four anchor HQs · `audio.js` engine sound · `buildings.js` 11 architectural styles with ground floors, signs, roofs and LED screens · `facades.js` procedural facades (day, night-lit windows, reflective glass) · `screens.js` the city LED ad network · `vehicles.js` cars, taxis, autos, buses, scooters, AI traffic and your own car and scooter · `people.js` pedestrians · `env.js` sky, sun, reflections, bloom · `avatar.js`, `interior.js` (walkable interiors), `jet.js` (jet, Sky Rings), `sky.js` (clouds, birds, blimp, helicopter), `drops.js` (coin crates, deal A-boards), `fx.js`. |
| `client/src/ui/` | Panels and dialogs (`panels.js`), the city map and minimap (`map.js`). |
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
Press **?** (or the **? Help** button) in the city for the full list, with settings.

| Key | Does |
|---|---|
| **WASD** / arrows | Walk (Shift to run). In a vehicle: W throttle, S brake then reverse, A/D steer |
| **V**, or **1 / 2 / 3 / 4** | Walking, scooter, car or **jet** (vehicles stay parked where you leave them) |
| **Space** | Hard brake. In the jet: climb |
| Jet | W/S speed, A/D turn, **Space** climb, **Shift** or **C** dive. "Sky tour" flies you round the top HQs. Fly through START to race the Sky Rings |
| **E** / Enter | Enter an HQ or anchor, use a landmark (Passport stamp), view a plot. Inside: use what is in front of you |
| **M** | The city map: where you are, open plots, anchors, HQs. Click a place to go there |
| **P** | Take a photo, save or share it, or copy a link to this spot |
| **N** | Day or night |
| **/** | Find a startup |
| Drag / wheel, **Q** / **R** | Look around / zoom / turn the camera |

Driving: the steering is smoothed and returns to centre when you let go, and **street assist** lines the car up with the street (turn it off in Help). The dial shows D, N or R. Engine sound can be turned off in the bottom bar.

On phones: the joystick bottom-left walks or drives, the red button brakes, and you tap buildings to see them. Phones start in **Fast** graphics; **HD** turns on bloom and sharper shadows.
