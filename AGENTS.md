# Working on Business City (guide for AI agents and new developers)

Business City is an open-world 3D city in the browser, built with Three.js. Startups claim a free plot, build and customise an HQ, and show their products inside it. Visitors walk, ride a scooter, drive a car or fly a jet around a New York style grid. Read this file before you change anything.

## Commands

```bash
npm install
npm test             # engine, discovery, flight and public page tests (node --test). Must stay green.
npm run build        # esbuild: public/ (live app) + dist/demo.html (single-file offline demo)
SEED_DEMO=1 npm start  # http://localhost:8080, fictional sample startups, mock payments
```

`dist/demo.html` runs the whole city with no server. It keeps its data in `localStorage` (key `bc.db.v5`) and starts as an empty city: no sample startups, every plot open (`freshCity()` in `client/src/api/local.js`). The same file is published as a Claude artifact. Inside that viewer a plain download link does nothing, so files are saved through the viewer's `downloads` capability (`app.inViewer` and `app.downloads` in `main.js`, used by `showPhoto`). The build output (`public/`, `dist/`) is git-ignored, so always rebuild before you test.

## How it fits together

```
shared/   rules and data used by BOTH the browser demo and the server
client/   the 3D world and the UI (bundled by scripts/build.mjs)
server/   Express API, payments, SEO pages, WebSocket presence
tests/    engine tests
docs/     research, feature playbook, deploy guide, owner's task list, go-live plan (GO_LIVE.md)
```

- **One rules engine.** `shared/engine.js` holds every rule (plots, floors, quests, passport, deals, reviews, marketplace, screens, rooftop signs). `client/src/api/local.js` runs it in the browser. `server/index.js` runs it on the server. `client/src/api/remote.js` calls the server. `local.js` and `remote.js` expose the same interface. Never put a rule in the client only.
- **Config is the control panel.** `shared/config.js` holds the city layout, districts, prices (`SKUS`), Business City HQ and its services (`CITY_HQ`), the garden squares (`SQUARES`), plots, limits, screens and quests.

## File map

| File | What it does |
|---|---|
| `shared/config.js` | Layout constants (`CITY`, `WORLD_HALF`, `PARK`), `blockKind(i, j)`, `generatePlots()` (144 plots: 104 standard + 40 premium, `near` = faces a garden square), `CITY.VACANT_SHELLS`, `CITY_HQ` (floors and services, `hqService(id)`), `SQUARES`, `areaAt(x, z)` (the place name for any point), prices, limits |
| `shared/engine.js` | All rules. `BUILDING_FIELDS` lists what an owner may edit. `cleanScreenMsg` and `cleanRoofSign` clean the screen and billboard inputs |
| `shared/discovery.js` | Lightweight product index, search and daily trail selection |
| `shared/seed.js` | Fictional demo startups (`demo: true`). Used only by `SEED_DEMO=1` on the server and by tests; the browser demo starts empty |
| `client/src/start.js` | Starts the 3D app or the accessible sample photo tour (`ui/photoTour.js`) when WebGL 2 is unavailable |
| `client/src/main.js` | Boot, game loop (`frame()`), player and vehicle control, camera, interiors, HUD, keyboard, routes (`#product-<bid>/<pid>`, `#b-<id>`, `#b-city-hq`, `#at-x_z_yaw`, `#ref-<code>`), photo mode |
| `client/src/world/city.js` | Road grid, kerbs, sidewalks, signals, street furniture, metro, plot markers, Founders Square. Calls `manhattan.js`, `cityhq.js` and `squares.js` |
| `client/src/world/manhattan.js` | The outer ring of NYC style towers, Founders Park, the river, bridges and the far skyline |
| `client/src/world/cityhq.js` | Business City HQ, the city's own building in the middle of Founders Square: forecourt, colonnade, Welcome Hall, four twisting glass floors, the Sky Deck and the Business City mark. Also the brand: `drawMark`, `wordmarkCanvas`, `markGeometry`. `hqSummary()` gives the HQ in the shape of a building object |
| `client/src/world/hqInterior.js` | Inside Business City HQ, five floors (`buildHQInterior(floor, opts)`): Welcome Hall (Welcome Center, city model, directory, café, live LED wall), Deals & Jobs Exchange, Pitch Hall & Auction Room, Founders Lounge, Sky Deck. Picks are `{ type: 'panel', id }` and open `openService(id)` in `main.js` |
| `client/src/world/squares.js` | The four garden squares (Banyan, Neem, Gulmohar, Amaltas) on blocks (1,1), (4,1), (1,4), (4,4) |
| `client/src/world/buildings.js` | Startup HQs: 11 styles, ground floors, roofs, LED screens, rooftop billboards (`roofSignTexture`) |
| `client/src/world/facades.js` | Procedural facade textures. `scatterLights(material, share)` patches the shader so only some windows light up at night |
| `client/src/world/screens.js` | The LED screen network. Each screen redraws only while a slide moves, at no more than 30 fps, and it never fades to black. Slides: ads, the owner's own content, custom message, city promos |
| `client/src/world/interior.js` | Walkable startup interiors. Also exports the shared room runtime (`roomRuntime`: walking, camera, people, doors, nearest spot), `npcFactory` and the furniture helpers that `hqInterior.js` uses |
| `client/src/world/vehicles.js` | Vehicle models, AI traffic and the player's car and scooter. `CFG` holds the handling numbers: grip and slide (handbrake drifts), nitro boost, damage. `paint(kind, color)` repaints the player's ride for garage looks |
| `client/src/world/crashfx.js` | Pooled crash effects: sparks, dust, tyre smoke, skid marks and explosions (`createCrashFx(scene)`) |
| `client/src/world/courses.js` | Street games: the Downtown Sprint gates (`SPRINT`) and the Courier Run drop-off beam (`createStreetGames(scene)`). `main.js` starts runs (`startSprint`, `startCourier`) and handles their events in `onGame` |
| `client/src/world/doors.js` | One shared pair of glass doors that moves to whichever HQ entrance you walk toward and opens; `main.js` walks you in automatically |
| `client/src/world/construction.js` | Building sites: scaffolding, crane and a progress label while a new HQ goes up (15–30 s, `buildTime` in config) |
| `client/src/world/audio.js` | Engine sound (Web Audio). It can be muted, and the choice is kept in `localStorage` `bc.sound` |
| `client/src/world/jet.js`, `flight.js`, `aircraft.js` | Jet physics, rooftop clearance, scenic tour, Sky Rings and jet model |
| `client/src/world/fitout.js`, `surfaces.js`, `plaza.js`, `trees.js` | Interior furniture and merchandise, local materials, public square and street planting |
| `client/src/world/visitors.js` | Other live visitors and their vehicles |
| `client/src/ui/discovery.js`, `pins.js`, `icons.js` | Visitor search, guest bookmarks, product links and interactive labels |
| `client/src/world/env.js`, `sky.js`, `people.js`, `drops.js`, `fx.js`, `avatar.js`, `geo.js`, `textures.js` | Lighting, sky, pedestrians, coin crates, effects, avatars, the `Kit` geometry merger, canvas textures |
| `client/src/ui/map.js` | The full-screen city map and the minimap. Plots of phases that are not open yet are grey "SOON" lots |
| `client/src/ui/builder.js`, `client/builder.css` | The 6-step HQ builder with a live 3D preview: website import, templates (`STARTERS`), style, floors, showroom, review. Opens on every new claim |
| `client/src/ui/dom.js` | `$`, `h()` (escape every user string), `openPanel`, `modal`, `toast(text, kind, ms, action)` |
| `client/src/ui/panels.js` | Every panel: HQ card, plot, waitlist (`showWaitlist`), Business City HQ (`showHQ`), editor (including the "Screen & billboard" tab), deals, passport, games (`showGames`), garage (`showGarage`), checkout, controls and settings (`showControls`), photo (`showPhoto`) |
| `client/index.html`, `client/styles.css`, `client/hud.css`, `client/discover.css` | Page shell and styles |
| `server/index.js`, `server/seo.js`, `server/store.js` | API, crawlable pages, JSON store (atomic writes, 30 daily backups) |
| `server/legal.js` | Terms, privacy, refunds, contact and guidelines pages, filled from `.env` (`LEGAL_NAME`, `SUPPORT_EMAIL`, ...). Templates: a lawyer must check them |
| `server/presence.js`, `server/media.js`, `server/importSite.js` | Live positions (nearest 60, 5 per second), uploaded images, "Fill from my website" (safe fetch) |
| `shared/residentLogos.js` | Logos of the city owner's own companies (`RESIDENTS` in config), shown with permission |
| `scripts/loadtest.mjs` | Load test: `node scripts/loadtest.mjs <url> <people> <seconds>` |
| `deploy/`, `Dockerfile` | `setup-ubuntu.sh` (one-command server setup with Caddy and systemd), `update.sh`, `Caddyfile`, `business-city.service`. Hosting choices are in `docs/HOSTING.md` |

## City geometry (you will need this)

- The core is 6 × 6 blocks. Block 80 m, road 20 m, pitch 100 m. The core spans ±300 m around Founders Square (0, 0).
- `CITY.RING = 2` adds two rings of blocks around the core, so the city spans ±500 m (`WORLD_HALF`). The river runs beyond that.
- `blockKind(i, j)` returns `plaza`, `square`, `plots`, `park`, `fabric` (background towers) or `outside`.
- Plots: 4 per block on the 28 core plot blocks (112) plus **Harbour Row**, the first ring row south of the core (`isHarbourRow`, j = 6, i −1 to 6: 32 plots). 144 in all. `districtAt(i, j)` gives a block's district (Harbour Row takes the district north of it). Plot ids are `p<i><j><k>`, with `w` for i = −1 (`pw60`).
- **Premium plots** (tier id `prime`, label "Premium") face Founders Square or face a garden square across the street: 40 plots. The rest are standard (one free per founder).
- `CITY.VACANT_SHELLS` (off) would put placeholder building shells on some open plots. Off, every open plot is a lawn painted AVAILABLE with a board.
- **Business City HQ** stands at (0, 0) in the middle of Founders Square: 44 m square, 5 floors, about 55 m to the mast light, with doors on all four sides (`world.hq.doors`). The landmark id is `hq`, and walking in stamps the passport.
- The garden squares sit on blocks (1,1), (4,1), (1,4) and (4,4). Founders Park covers i 1–4, j −2 to −1.
- `areaAt(x, z)` names any point. The HUD, the map and photo captions all use it.

## Rendering rules

- Merge static geometry with `Kit` (`geo.js`). Material buckets: `matte`, `metal`, `glass`, `glow`, `double`, `leaf`. Do not add thousands of separate meshes.
- Facades use world-unit UVs (`facadeBox`) and one shared material per look.
- Night windows: wrap facade materials in `scatterLights(material, share)`. It lights offices a floor section at a time, warm or cool, and fades distant windows to an even glow so they do not flicker. Tune the share per use (background towers 0.45, startup HQs 0.95, Business City HQ 1.6 with `look.lit` 0.9 so it reads as open late) and the brightness with `userData.nightGain`.
- Plot holograms: only the nearest open plot shows one, and only from 30 to 75 m away near the ground. Sky Rings show only while flying.
- Screens must stay readable. Do not add fades to black, scanlines, flicker or progress bars. Canvases are drawn at 2×.
- Phones start in "Fast" quality. Check every change at both qualities, and keep the per-frame work light.

## Adding an owner-editable field

1. Add it to `BUILDING_FIELDS` in `shared/engine.js` and clean it there (length limits go in `LIMITS` in config).
2. Expose it in `summary()` / `publicBuilding()` when visitors may see it.
3. Add the control to the editor in `panels.js` (`showEditor`), with a live preview.
4. Draw it in `buildings.js` or `interior.js`.
5. Add a test in `tests/engine.test.js`.
6. If old saved data would break, bump the storage key in `client/src/api/local.js`.

## Checking your work visually

Headless Chromium with SwiftShader can render the local demo. Serve the built `dist/` directory with a local static server on port 4322 for this example.

```js
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await page.goto('http://127.0.0.1:4322/demo.html');
await page.waitForSelector('#loading', { state: 'detached', timeout: 90000 });
await page.click('#flightToggle'); // Start flying from the paused skyline.
```

Debug hooks on `window.__bc`:
- `shotCam([x, y, z], [tx, ty, tz])` fixes the camera for a screenshot. Pass `null` to release it.
- `teleport(x, z)`, `go(buildingId)`, `setMode('walk' | 'bike' | 'car' | 'jet')`, `setTime('day' | 'night')`.
- `app.goHQ(true, floor)` walks into Business City HQ (optionally straight to a floor); `app.openService('deals')` opens a service panel.
- `rides.state` holds speed, heading and steering, plus `nitro`, `damage`, `drifting` and `slip`. `jet.st` holds the jet's speed, heading and altitude (`st.y`; the jet sets the player's height from it), `assist` and `crashed`.
- `app.startGame('street' | 'courier' | 'rings')` starts a game; `app.settings.setFlightAssist(false)` lets the jet crash; `app.watchBuild(bid)` films a construction site.
- The page runs slowly under SwiftShader (a few frames a second), so game time moves slower than real time: wait on a condition (`rides.state.v > 10`, `#countdown` hidden) rather than a fixed delay.

Listen for `pageerror` and console errors. A change is not done while the page throws.

## Rules you must keep

- **No real company names, logos or trademarks.** The city ships with Business City's own HQ and the city owner's two companies, ListIQ and FynxIQ (`RESIDENTS` in config, shown with the owner's permission), and no other companies. The seed startups used by `SEED_DEMO=1` are fictional and flagged. A real company may appear only after it has agreed in writing, and then only as a startup that claims its own plot.
- **No dark patterns.** No fake scarcity, fake timers, confirmshaming, loot boxes or paid randomness. Coins cannot be bought or cashed out. See `docs/RESEARCH.md` section C.
- **Ads must be labelled.** Every screen ad shows that it is an ad.
- **No secrets in the repo.** Use `.env` (see `.env.example`).
- Demo data must stay flagged `demo: true`, and `SEED_DEMO` stays off in production.
- Garage looks change colour only, never speed or handling. Race times are checked on the server (`COURSES` min and max times).
- Real numbers only in the waitlist and plot counts: no invented demand.

## Git

- `main` is the working branch. Run `npm test` and `npm run build` before you commit.
- Write commit messages in plain English: say what changed and why.

## Ideas not built yet

- A separate price for plots that face a garden square (the `near` flag is ready in `generatePlots`; today they share the premium price).
- Live data on the HQ boards beyond names (deal counts, this week's pitch votes, auction listings).
- Traffic that follows signals at every junction of the outer ring.
- A light mode for the map, and the map on the server-rendered `/city` page.
