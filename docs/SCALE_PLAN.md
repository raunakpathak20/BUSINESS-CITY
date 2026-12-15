# Fast loading and 100+ people at once

## Measured (December 2026)

`scripts/loadtest.mjs` opens the page, loads the city and a building, and keeps a live WebSocket per simulated person, moving them around for 20 seconds. One Node process on a small container:

| People online | Page p95 | City data p95 | Building p95 | Live updates | Errors | Server memory |
|---|---|---|---|---|---|---|
| 150 | 7 ms | 4 ms | 4 ms | every 200 ms (p95 205 ms) | 0 | 110 MB |
| 500 | 14 ms | 5 ms | 27 ms | every 200 ms (p95 209 ms) | 0 | 117 MB |

Run it yourself against any server:
```bash
node scripts/loadtest.mjs https://your-domain 150 30
```

## Why it holds up

- **Live presence is local.** Each person gets the nearest 60 others, 5 times a second, in compact messages. A crowd in one square does not slow down someone across town. `MAX_PLAYERS` (default 2000) caps the total.
- **The city data is cached.** `/api/city` is built once per change and served pre-compressed (brotli or gzip), so 500 people loading at once cost one compression.
- **Writes are batched.** The JSON store writes at most once every 1.5 s, atomically (temp file and rename), however busy the city is.
- **Static files are content-hashed** (`app.<hash>.js`) and served pre-compressed with a one-year cache, so a returning visitor downloads nothing but the city data.

## Fast first load

- About **293 KB** of JavaScript over the wire (brotli) for the whole 3D app; textures are small WebP files.
- Phones start in **Fast** graphics (no bloom, fewer shadows, less traffic). The HD button turns the extras on.
- Interiors are built only when you walk in; distant HQ details, labels and podiums are hidden by distance.
- Browsers without WebGL 2 get a photo tour instead of a blank page.
- Put Cloudflare's free proxy in front once HTTPS works: hashed files are then served from Cloudflare's edge in India.

## When to change what

| Sign | Do this |
|---|---|
| 300+ online at peak, or CPU above 60% for long | Give the VM more cores (Oracle Arm, up to your free allowance) or move to a 2–4 vCPU VPS |
| `data/db.json` above ~50 MB, or saves taking more than ~100 ms | Move to Postgres (`docs/schema.sql` maps every collection to a table) |
| More than one server needed | Postgres first, then split live presence by district behind the same domain |
| Slow first load on phones | Check the HD/Fast default, then the WebP sizes in `client/assets/` |

## The ~100 plot limit, and the waitlist

Phase 1 has 144 plots. When they are gone, new founders join the **waitlist** (Plots menu, or the map's grey "SOON" lots) and pick a district. Opening the next phase (West Side Row, then East Side Row) gives waitlisted founders a 48-hour head start, in order of joining, and tells each one in the city. Open a phase on the live server with:

```bash
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"phase":2}' https://your-domain/api/admin/phase
```
