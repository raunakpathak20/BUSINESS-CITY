# Business City

![The playable Business City skyline and the jet above Founders Square](docs/screenshots/Sky.webp)

An open-world 3D city, laid out like Manhattan, where startups and brands build their headquarters. Founders claim a free plot, design their building, fill a showroom with products that link straight to their store, and grow with paid floors, billboards and analytics. Visitors walk, ride, drive or fly a jet through eight districts, walk into realistic interiors, unlock City Deals by visiting, collect daily coin crates, fill a City Passport, race the Sky Rings, browse City Jobs, earn coins on quests, spend them on perks, review HQs and vote in the weekly Pitch Battle. Founders can put up a For Sale board and open a data room at the Auction House.

The city is a 1 km grid with avenues, a ring of towers, Founders Park, a river with two bridges, four garden squares and, in the middle of Founders Square, **Business City HQ**: the city's own five-floor building with the Welcome Center, a live model of the city, the Deals & Jobs Exchange, the Pitch Hall, the Founders Lounge and a Sky Deck. The demo opens as an empty city with 144 open plots: 104 standard and 40 premium (premium plots face Founders Square or a garden square), including Harbour Row on the south side. Open plots are lawns painted AVAILABLE, and the map shows them in green and gold. Owners can set their own message on their LED screen and put a billboard with their logo on the roof. The full-screen map (M) shows where you are and what is open. Press P to take a photo with a caption, or copy a link that drops a friend on the same spot.

**Working on the code, or handing it to an AI agent? Read [AGENTS.md](AGENTS.md).**

**Going live?** [docs/HOSTING.md](docs/HOSTING.md) (free hosting on Oracle Cloud, one-command setup), [docs/GO_LIVE.md](docs/GO_LIVE.md) (the launch plan), [docs/SCALE_PLAN.md](docs/SCALE_PLAN.md) (load test: 500 people online, 0 errors) and [docs/LAUNCH_X.md](docs/LAUNCH_X.md) (marketing on X).

**Play it too:** drift the car through the 16-gate Downtown Sprint, deliver parcels across town on the scooter before the clock runs out, or fly the jet through the Sky Rings with flight assist off. Crashes throw sparks and dent the car; T resets. Weekly leaderboards, and a garage of paint jobs and jet liveries.

| Storefront | Café and showroom | Night flight |
|---|---|---|
| ![Chai Republic entrance](docs/screenshots/Shop.webp) | ![Chai Republic showroom](docs/screenshots/Cafe.webp) | ![City lights from the jet](docs/screenshots/Night.webp) |

## Run it

```bash
npm install
npm run build
npm test
SEED_DEMO=1 npm start        # http://localhost:8080 with fictional sample startups and mock payments
```

`dist/demo.html` is a single file that runs the whole city in a browser with no server (data stays in that browser).

## Explore as a visitor

The city opens above the skyline in a paused jet. Press **W** to take off, use **F** to pause or resume, or choose **Sky tour** for a guided flight. Select **Visit HQ** to go inside. Choose the Business City logo to return to the overview. On a phone, use **Start flying** and drag the joystick to steer and change altitude.

Try **Discover → Products** and search for **chai kit** in the sample city. Save the item, use **See in 3D** to find its display or share its page. Guests can also follow the **Daily trail** through up to three businesses. Saved products and daily progress stay in the current browser.

The live server has a lightweight product directory at `/products` that works without WebGL or JavaScript. Each `/product/:bid/:pid` page links to the corresponding showroom at `/#product-<bid>/<pid>`. Real products link out to the seller’s checkout. Fictional products offer a clearly marked simulation that collects no payment or delivery details.

Browsers without WebGL 2 open a seven-stop photo tour. It uses captures of the sample city and keeps product search, saved items and merchant links available. Open `/?tour=photos` to use the same mode on any device.

See [visitor research and launch experiments](docs/VISITOR_DISCOVERY.md) and [art and font credits](client/assets/CREDITS.md).

## What is where

| Path | What |
|---|---|
| `shared/config.js` | City layout, districts, **prices**, templates, quests, limits. Tune the business here. |
| `shared/engine.js` | All rules: plots, buildings, floors, quests, streaks, reviews, perks, Skyline, marketplace, pitch, purchases, inactivity. Used by both browser and server. |
| `shared/discovery.js` | Search, the public product index and daily routes for visitors. |
| `shared/seed.js` | Fictional sample startups for staging (`SEED_DEMO=1`, flagged `demo: true`). The offline demo starts with an empty city. |
| `client/src/world/` | Three.js world. `city.js` roads, junction signals, sidewalks, street furniture, square, landmarks, metro, plot markers · `manhattan.js` outer towers, park, river, bridges · `cityhq.js` Business City HQ (outside) · `hqInterior.js` its five floors inside · `squares.js` the garden squares · `audio.js` engine sound · `buildings.js` 11 architectural styles with ground floors, signs, roofs and LED screens · `facades.js` procedural facades (day, night-lit windows, reflective glass) · `screens.js` the city LED ad network · `vehicles.js` cars, taxis, autos, buses, scooters, AI traffic and your own car and scooter · `people.js` pedestrians · `env.js` sky, sun, reflections, bloom · `avatar.js`, `interior.js` (walkable interiors), `jet.js` (jet, Sky Rings), `sky.js` (clouds, birds, blimp, helicopter), `drops.js` (coin crates, deal A-boards), `fx.js`. |
| `client/src/ui/` | Panels and dialogs (`panels.js`), discovery and saved products (`discovery.js`), interactive skyline labels (`pins.js`), the city map and minimap (`map.js`). |
| `client/src/api/` | `local.js` (in-browser demo) and `remote.js` (live server) with the same interface. |
| `server/index.js` | Express API, sessions, Razorpay payments and webhook, DNS verification, admin moderation, WebSocket presence. |
| `server/seo.js` | Crawlable pages at `/b/:id`, `/products`, `/product/:bid/:pid`, `/city`, `/deals`, `/jobs`, `sitemap.xml`, `robots.txt`, `/badge/:id.svg`. |
| `tests/` | Rules, discovery, flight and public page tests (`npm test`). |
| `docs/RESEARCH.md` | **The psychology used, with sources.** |
| `docs/FEATURE_PLAYBOOK.md` | Every feature planned: job, mechanics, psychology, abuse protection, metric. |
| `docs/YOUR_TASKS.md` | **What only you can do** (legal, payments, hosting, launch). |
| `docs/GO_LIVE.md` | **Going live, step by step**: who does what, in order, from company and payments to the staged launch. |
| `docs/DEPLOY.md` | Production setup. |
| `docs/schema.sql` | Postgres schema for scaling. |

## Controls
Press **H** or **?** outdoors to see the controls and settings.

| Key | Does |
|---|---|
| **WASD** / arrows | Walk (Shift to run). In a vehicle: W throttle, S brake then reverse, A/D steer |
| **V**, or **1 / 2 / 3 / 4** | Walking, scooter, car or **jet** (vehicles stay parked where you leave them) |
| **Space** | Hard brake. In the jet: climb |
| Jet | W/S speed, A/D turn, **Space** climb, **Shift** or **C** dive. "Sky tour" flies you round the top HQs. Fly through START to race the Sky Rings |
| **E** / Enter | Enter an HQ or Business City HQ, use a landmark (Passport stamp), view a plot. Inside: use what is in front of you |
| **M** | The city map: where you are, open plots, Business City HQ, squares, HQs. Click a place to go there |
| **P** | Take a photo, save or share it, or copy a link to this spot |
| **N** | Day or night |
| **/** | Search businesses and products |
| Drag / wheel, **Q** / **R** | Look around / zoom / turn the camera |

Driving: the steering is smoothed and returns to centre when you let go, and **street assist** lines the car up with the street (turn it off in Help). The dial shows D, N or R. Use the speaker in the side toolbar to toggle sound.

On phones: the joystick bottom-left walks or drives, the red button brakes, and you tap buildings to see them. Phones start in **Fast** graphics; **HD** turns on bloom and sharper shadows.
