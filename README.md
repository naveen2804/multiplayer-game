# Parlor (working title)

A multiplayer game platform for small groups (2–5 players) — play together from anywhere via a room code or link. No accounts. See [PLAN.md](PLAN.md) for the full architecture and roadmap.

## Structure

- `apps/web` — React + Vite frontend (design system, lobby, game surfaces)
- `apps/server` — Express + Socket.IO realtime backend
- `packages/shared` — TypeScript contracts shared by both (room/player types, socket events)
- `packages/games` — game registry; each game contributes a manifest + (later) server handler and client component

## Run it locally

```sh
pnpm install
pnpm dev          # starts server (:3001) and web (:5173) together
```

Open http://localhost:5173, host a game, then open the invite link in a second tab (or another device on your network) to join as the second player.

Realtime games (Mindmeld) need nothing else. Async games (Closer / Duo Spaces) need Postgres — see below.

## Environment

Each app has a `.env.example` — copy it to `.env` in the same folder and fill in values. `.env` files are gitignored.

- `apps/server/.env`: `PORT`, `CORS_ORIGIN`, `DATABASE_URL` (Postgres; required only for async games)
- `apps/web/.env`: `VITE_SERVER_URL` (backend URL)

## Service setup

### Local database (for developing Closer)

With Homebrew Postgres:

```sh
brew services start postgresql@18   # or your installed version
createdb parlor
```

Then in `apps/server/.env`: `DATABASE_URL=postgres://localhost:5432/parlor`.
Tables are created automatically on server boot (idempotent migrations).

### Production database — Supabase (free tier)

1. Create an account at https://supabase.com → **New project** (pick a region near your users; set a strong DB password).
2. In the dashboard: **Connect** (top bar) → connection string → **Session pooler** tab (IPv4-friendly, works with long-running Node servers).
3. Copy the URI, substitute your password, and put it in `apps/server/.env` as `DATABASE_URL`.
4. Done — the server migrates its own schema on boot. (Supabase's SQL editor under **Table Editor** lets you inspect `duo_spaces`, `duo_players`, `closer_entries`.)

### Production hosting (when ready to deploy)

- **Frontend** → Vercel or Cloudflare Pages: import the GitHub repo, set root to `apps/web`, build `pnpm --filter @parlor/web build`, output `apps/web/dist`, env `VITE_SERVER_URL=<server URL>`.
- **Server** → Render (paid instance, ~$7/mo, to avoid cold starts) or a small VPS: start command `pnpm --filter @parlor/server start`, env from `.env.example` (`CORS_ORIGIN` = your frontend URL, `DATABASE_URL` = Supabase string).
- **Redis** (later, per PLAN.md §8) → Upstash free tier once live-state persistence/multi-instance is needed; not required today.
