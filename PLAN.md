# Multiplayer Games — Plan

A multiplayer game platform for small groups (2–5 players) to play together online. The original spark was playing games with a long-distance partner, so couple-friendly games are a core category — but the platform itself is general-purpose, built to hold party/group games too, not branded around couples. Browser-first, mobile-adaptable, visually distinctive (not generic "vanilla" UI), plugin-style architecture so new games are cheap to add.

Decisions locked in:
- **Pacing:** support both real-time (live) and async (play on your own time) games.
- **Access:** no accounts for v1 — join via room code / shareable link.
- **Scope:** build the shared platform (lobby, rooms, game registry) first, then plug games into it.
- **UI bar:** highly creative, motion- and detail-rich — heavier bundles are acceptable in trade for a distinctive feel.
- **Hosting:** budget for paid hosting where it buys reliability; also support a local-run distribution mode for the frontend.
- **Player count:** the platform supports 2–5 player rooms; the first games built are 2-player, group games (3–5) come once the platform is proven.
- **Install paths:** support multiple ways to open the game — browser (hosted link, works on any device incl. mobile), a downloadable desktop app, and a shell/CLI install for power users — all joining the same room via the same link/code.
- **Game categories:** each game carries tags (e.g. `couple-friendly`, `party`, `quick`) so the platform can surface the right games for the group/context, rather than the whole product being couple-only.

---

## 1. Core architecture decision: "Duo Space" + Rooms

No-accounts and streak-tracking pull in opposite directions — streaks need a stable identity, but we don't want login. Resolution:

- On first visit, two people can generate a permanent **Duo Space** (a UUID-slug link, e.g. `yourapp.example/space/xk29fa`). Both bookmark it once. This is the persistent identity used for streaks, history, and async games — inherently a 2-person concept, and the natural home for couple-friendly games specifically.
- From inside a Duo Space, launching a **live game** (e.g. Mindmeld) creates a short-lived **room** with a join code for that session only — this is what powers the real-time socket layer.
- Async games (e.g. Closer) write directly against the Duo Space id, no room needed — visit anytime, submit your answer, see results when both have answered.

**Rooms are more general than Duo Spaces.** A room just needs a game (with its own min/max player count, 2–5) and a join code/link — it doesn't have to belong to a Duo Space. That's what lets group games (3–5 players, e.g. with friends) work the same way: create a room, share the code, people join, play — no persistent identity required unless the game wants one. Every join path — browser, desktop app, or CLI (§8) — ends at the same "enter a code / open a link" step, regardless of player count.

This is what lets "no accounts," "daily streaks," and "group games" all coexist without the data model fighting itself, and without the platform being architecturally couple-specific — "Duo Space" is just one game category's home, not the whole product.

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + TypeScript, Tailwind CSS (as a utility layer under a custom design system, not default component-library look) | Fast dev loop, responsive-by-default, easy PWA add-on, easy to wrap in Capacitor for app stores later if wanted |
| UI / motion | Framer Motion (transitions, microinteractions), React Three Fiber + drei (selective 3D/ambient flourishes), canvas-confetti (celebration moments), Howler.js (sound design) | You want a highly creative, non-generic feel and are fine with a heavier bundle — this is scoped per-game via code-splitting so weight stays contained to whichever game is active |
| Realtime backend | Node.js + Express + Socket.IO, TypeScript | Simple room-based pub/sub model, huge ecosystem, easy to reason about |
| Persistent data | Postgres (Supabase-managed, or self-hosted) | Durable storage for duo spaces, rooms, streaks, history; Supabase also gives built-in auth for whenever accounts are added |
| Live state & caching | Redis | Holds active room/game state and presence; survives backend restarts, sets up cleanly for future scaling. Lives in the cloud regardless of where the frontend runs — this is the "state management / caching on servers" piece |
| Shared types | A `shared` package with TS interfaces | Frontend and backend both import the same `GameManifest`, `RoomState`, event payload types — keeps the plugin contract honest as you add games |

Monorepo via **pnpm workspaces** (simple, no need for Nx/Turborepo yet).

## 3. UI & art direction

The goal is "this feels like a crafted little world," not "this feels like a form." Concretely:

- Define a distinct visual identity for the platform shell up front (custom palette, type pairing, motion language) that reads as playful/general-purpose — not romance-themed — since the platform hosts more than couple games. Individual games are free to have their own thematic skin layered on top (e.g. a warm, hand-drawn aesthetic specifically for a couple-friendly game like Closer) without that theme bleeding into the whole product.
- Every key moment (match found, streak extended, game won) gets a deliberate animated payoff — not a plain toast.
- Use React Three Fiber sparingly but purposefully: e.g. an ambient background scene on the home screen, or a 3D reveal moment inside a game, rather than 3D everywhere.
- Sound as a first-class channel (subtle UI sounds, win/streak stings) — several flagship games are about closeness between two specific people, and audio does a lot of emotional work there that a generic app wouldn't bother with.
- Because bundle weight is an accepted trade-off, don't prematurely optimize; do keep the plugin architecture's per-game code-splitting so the *initial* app shell stays light even if individual games are rich.

## 4. Repo structure

```
/apps
  /web        React + Vite frontend (PWA)
  /server     Express + Socket.IO backend
/packages
  /shared     TS types: Room, Player, GameManifest, socket event contracts
  /games      one folder per game; each exports a client component + server handler,
              registered in a central game registry
/cli          local-run distribution: a small script/package that serves the built
              web app on localhost, pointed at the cloud backend (see §8)
/desktop      Tauri wrapper around the same web app, for the installable desktop build (see §8)
package.json         (pnpm workspace root)
pnpm-workspace.yaml
```

## 5. Game plugin contract

Each game is self-contained and registers itself with the platform core:

```ts
GameManifest {
  id: string
  name: string
  mode: 'realtime' | 'async'
  minPlayers: number   // e.g. 2
  maxPlayers: number   // e.g. 2 for Mindmeld/Closer, up to 5 for future group games
  tags: string[]       // e.g. ['couple-friendly'], ['party'], ['quick'] — drives discovery/filtering in the lobby
}

// server side
GameServerHandler {
  onRoomCreate(room)
  onPlayerJoin(room, player)
  onAction(room, playerId, action)      // live games
  onAsyncSubmit(duoId, playerId, submission)  // async games
  getStateForPlayer(room, playerId)     // supports hidden info, e.g. "your word" in a guessing game
  checkGameOver(room)
}

// client side: a React component that receives { socket, room, playerId } and renders itself
```

The platform core only knows about rooms, players, and "here's the active game's component" — it never knows game-specific rules. This is what makes adding game #6 cheap.

## 6. Data model (Postgres)

- `duo_spaces (id, slug, created_at, last_active_at)` — persistent 2-person home base, used by couple-friendly/streak games
- `duo_players (id, duo_space_id, display_name, last_seen_at)` — the two people in a Duo Space, no password
- `rooms (id, code, duo_space_id NULLABLE, game_id, min_players, max_players, status, created_at)` — short-lived, live-game only; `duo_space_id` is set only when launched from within a Duo Space, but a room can also stand alone (a group game with friends, for example)
- `room_players (id, room_id, display_name, socket_id, joined_at)` — up to `max_players` per room; this is what makes 2–5 player rooms work uniformly, independent of the Duo Space concept
- `game_sessions (id, room_id, state jsonb, status, updated_at)` — generic per-room live state blob
- `async_entries (id, duo_space_id, game_id, date, player_a_answer jsonb, player_b_answer jsonb, streak_count)` — daily quiz / puzzle history; stays 2-player-specific since it's tied to a Duo Space

Active room/session state is cached in Redis; Postgres is the durable record.

## 7. Realtime protocol (Socket.IO)

Client → Server: `join_room {code, name}`, `leave_room`, `game_action {type, payload}`
Server → Client: `room_state {players, status}`, `game_state {...}` (per-player, filtered for hidden info), `player_joined`, `player_left`, `error`

## 8. Distribution & hosting

Two different questions: **where the frontend runs** and **where the shared "brain" (backend + DB + cache) runs**. The backend must always be centrally hosted and always-on — that's the only way players in different locations can reach the same game state, regardless of how the frontend is delivered. Given paid hosting is on the table, that's where the budget should go, since it buys reliability (no cold starts) and makes the Redis-backed live state actually useful.

### Frontend: multiple supported ways to open it

All of these load the same React app and the same "enter a room code / open a link" join flow — they only differ in *how you launch the app*, never in how you join a game.

| Mode | How | Best for |
|---|---|---|
| **Browser (default, only real option on mobile)** | Static build deployed to Cloudflare Pages or Vercel — free, and a rich/heavy bundle doesn't change that (both have generous-to-unlimited bandwidth for static assets). PWA manifest so it can be "added to home screen" on iOS/Android | Playing from a phone with zero install — the primary way this gets used day-to-day, and the only mobile path for now (an app-store build stays a Phase 5 "later," per the original goal of avoiding that overhead up front) |
| **Desktop app (installer)** | Wrap the same frontend with **Tauri** (lighter than Electron — small installer size, uses the OS's native webview) to produce a real `.dmg` / `.exe` / `.AppImage` you double-click to launch | People who want an actual icon/app rather than a browser tab. Note: unsigned installers trigger OS warnings (macOS Gatekeeper, Windows SmartScreen) — code-signing certs (~$100/yr Windows, Apple Developer account you already have for chefai covers macOS notarization) are a real but optional cost if this needs to feel fully "legit" |
| **CLI / shell script (local-run)** | A small CLI (e.g. `npx <cli-name>`) or a `run.sh` in `/cli` that serves the built app on localhost, pointed at the same cloud backend via a config/env var | Developer-y users who'd rather run a command than install anything |

Desktop app and CLI are both **desktop-only** — there's no equivalent for mobile, so the browser/PWA path stays the primary, required channel; the other two are convenience layers on top.

### Backend: paid, always-on

| Piece | Recommendation | Notes |
|---|---|---|
| Realtime server (Socket.IO) | Render paid web service (~$7/mo) or a small VPS (Hetzner/DigitalOcean, ~$5–6/mo) | Paid tier removes the free-tier spin-down/cold-start — matters more now that reconnect + richer live state are in play |
| Database | Supabase Postgres (free tier is plenty at this scale) | Managed backups, built-in auth for later |
| Cache / live state | Upstash Redis (free tier is generous) or self-hosted Redis next to the server | Shared state needed regardless of frontend mode — not optional once local-run is in the mix |

Two viable shapes for this:
- **Managed services** (Render + Supabase + Upstash): least ops burden; realistically the only paid line item is backend compute (~$7/mo), since the DB and cache free tiers cover this scale comfortably.
- **Single small VPS** running Docker Compose (server + Postgres + Redis together, ~$5/mo all-in): cheaper and fully under your control, at the cost of owning patching/backups yourself.

Recommendation: start with managed services (simplest to stand up, ~$7/month total), and only move to a self-managed VPS later if cost or control becomes a real concern — the architecture doesn't change either way, just where each piece is deployed.

## 9. Roadmap

**Phase 0 — Scaffolding**
Monorepo, shared types package, minimal Express+Socket.IO server, minimal Vite+React app with the initial design system (palette, type, motion primitives) in place from the start rather than bolted on later. Deploy the skeleton end-to-end (frontend hosted, backend + Redis + Postgres on the chosen paid stack) to prove the pipeline before building real games.

**Phase 1 — Platform core**
Duo Space creation/link, room creation/join by code, lobby UI with presence ("partner joined"), reconnect-on-refresh, game registry that routes to the active game's component. This is also where the local-run CLI gets its first pass, since the lobby is simple enough to validate it end-to-end.

**Phase 2 — First two games (prove both patterns)**

Design principle: originals inspired by real-life games people play, not digital ports of existing board/video games. These two are intentionally simple in *rules* (even if visually rich) — they exist to prove the plumbing, not to be the flagship experience. The bigger, more unique games (and whether a light connecting storyline makes sense, in the spirit of *It Takes Two* but much smaller) come after the platform works — see Phase 4.

- **Real-time — "Mindmeld"** *(tags: couple-friendly, party, quick)*: inspired by the spontaneous "say the same word at the same time" game. A prompt appears for both players ("Name an animal"); each types a hidden answer against a timer; reveal simultaneously — match scores a point. Proves synced timers, simultaneous hidden input, reveal mechanics, and round/score state.
- **Async — "Closer"** *(tags: couple-friendly)*: inspired by "We're Not Really Strangers" / the "36 Questions to Fall in Love" exercise. One new question a day (light "would you rather" to deeper prompts); each answers whenever free; once both have answered, answers are revealed to each other. Tracks a daily streak and doubles as a growing log of past answers. Proves the Duo Space + streak data model.

**Phase 3 — Mobile polish**
PWA manifest + service worker so "Add to Home Screen" feels app-like on iOS/Android without app store friction. Full responsive pass, performance check on mid-range phones given the heavier UI choices.

**Phase 4 — Expand the library**
Brainstorm and add more games — originals inspired by real-life activities, mixing couple-friendly and general-audience titles, with room to consider a light connecting storyline/theme across the couple-friendly ones (an *It Takes Two*-flavored idea, scaled down) — using the now-proven plugin pattern.

**Phase 4.5 — Group games (3–5 players)**
The data model and room/lobby UI are already built to handle this (§1, §6), so this is mostly game design + lobby UX work (showing 3-5 joined players, handling someone leaving mid-game, etc.) rather than a platform rebuild. First candidate: a group version of one of the real-time mechanics already proven in Phase 2.

**Phase 5 — Optional later**
Accounts (Supabase auth) for cross-device history, web push notifications ("your partner made a move"), voice/video via a deep link to a free Jitsi Meet room rather than building WebRTC yourself, and — only if wanted — a Capacitor wrap for Play Store/App Store distribution reusing the same React codebase.

## 10. Open questions to revisit later

- Abuse/collision protection for room codes (no accounts = anyone with a code can join): mitigate with sufficiently random codes and an optional passphrase per Duo Space.
- Whether to ever add more than 5 players per room — the schema (§6) isn't hard-blocked to 5, just what's planned for now.
- How polished the local-run CLI needs to be (a raw `run.sh` vs. a published `npx` package) — can start crude and upgrade once it's clear people actually use that path.
- What the actual product/brand name is — "Duo Space," "Mindmeld," "Closer" etc. are working names throughout this doc, not final branding.
