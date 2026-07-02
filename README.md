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

## Environment

- `apps/web`: `VITE_SERVER_URL` — backend URL (defaults to `http://localhost:3001`)
- `apps/server`: `PORT` (default `3001`), `CORS_ORIGIN` (default `*`)
