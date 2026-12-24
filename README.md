# Doge Dash Leaderboard

Shared public leaderboard for MiniTechBits' **Doge Dash** endless runner. The app is an Astro 5 server on Cloudflare Workers with a D1 SQLite database, built to deploy on **Webflow Cloud** and mount at `/doge-leaderboard` on [https://www.minitechbits.com](https://www.minitechbits.com).

Scores can only be submitted by the game after a run. This site is a read-only board with a refresh control.

## Stack

- Astro 5 (`output: "server"`) with `@astrojs/cloudflare` 12
- npm (`package-lock.json` committed)
- Cloudflare D1 via the `DB` binding
- Node.js 22

`astro.config.mjs` does **not** set `base` or `build.assetsPrefix`. Webflow Cloud injects the mount path at build time. Client and server paths use `import.meta.env.BASE_URL`.

## Local setup

```bash
npm install
npx wrangler d1 migrations apply doge_dash_leaderboard --local
npx astro build
npx wrangler pages dev ./dist
```

Then open:

- UI: [http://localhost:8788/](http://localhost:8788/)
- Health: [http://localhost:8788/api/health](http://localhost:8788/api/health)

`astro dev` also works for UI work. D1 bindings are available in `astro dev` through the Cloudflare adapter's platform proxy after the local migration has been applied.

Optional environment variable:

- `IP_HASH_SALT` — salt for hashing client IPs. If unset, the app uses `doge-dash-leaderboard-v1`.

## API

All API responses send `Cache-Control: no-store, no-cache, must-revalidate`. Responses never include `ip_hash`, `token_hash`, or `run_token_hash`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | `{ ok: true, db: true }` after `SELECT 1` |
| `POST` | `/api/start` | Issue a one-time `runToken` |
| `POST` | `/api/scores` | Submit `{ runToken, name, score, coins, flans }` |
| `GET` | `/api/scores?limit=25` | Top scores (`limit` clamped to 1..100) |

Allowed browser origins: `https://www.minitechbits.com`, `https://minitechbits.com`, `https://minitechbitsnews.webflow.io`, the request's own origin, and `http://localhost:*` / `http://127.0.0.1:*`.

## Webflow Cloud deployment

1. Push this repository to GitHub: `basnican/doge-dash-leaderboard`, branch `main`.
2. In Webflow, create a Cloud app from that GitHub repository and branch.
3. Set the mount path to `/doge-leaderboard`.
4. Deploy. Webflow Cloud will:
   - detect Astro 5 and use `@astrojs/cloudflare` 12
   - inject the `/doge-leaderboard` base path at build time
   - provision D1 for the `DB` binding (committed `database_id` is ignored)
   - apply `migrations/*.sql` automatically
5. Publish the MiniTechBits site so the mounted app is live at [https://www.minitechbits.com/doge-leaderboard](https://www.minitechbits.com/doge-leaderboard).

The game should call the mounted API, for example:

- `POST https://www.minitechbits.com/doge-leaderboard/api/start`
- `POST https://www.minitechbits.com/doge-leaderboard/api/scores`
- `GET https://www.minitechbits.com/doge-leaderboard/api/scores`

No extra environment variables are required. Set `IP_HASH_SALT` in the Cloud environment only if you want a custom IP-hash salt.

## Checks

```bash
npx astro check
npx astro build
```
