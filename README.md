# TABOO (`taboo.soujin.me`)

Fast-paced arcade cultural reflex sorter running on **Cloudflare Workers**, **Workers Static Assets**, **Cloudflare D1**, and **Cloudflare Durable Objects** (WebSocket Hibernation API).

## Architecture

- **`public/`** — Static frontend (`index.html`, `styles.css`, `app.js`, `deck.js`, `i18n.js`, `icons.js`, `data.js`, `data.json`) served from Cloudflare's edge via `env.ASSETS`.
- **`src/worker.js`** — Worker entrypoint + Durable Objects:
  - `GET /api/leaderboard` & `POST /api/score` — Account-free global top-15 leaderboard backed by **Cloudflare D1** (`env.DB`).
  - `POST /api/room/create` & `POST /api/room/public` — Room allocation & public matchmaking coordinated by the **`Matchmaker`** singleton Durable Object.
  - `GET /ws/:roomCode` — Real-time multiplayer WebSockets handled by per-room **`GameRoom`** Durable Objects using the WebSocket Hibernation API and Alarms.
- **`schema.sql`** — D1 SQLite schema for the `leaderboard` table.
- **`wrangler.toml`** — Worker bindings (`ASSETS`, `DB`, `GAME_ROOM`, `MATCHMAKER`), custom domain route (`taboo.soujin.me`), and Free-Tier SQLite DO migrations.

## Deployment (4 Steps)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create the D1 database and copy the returned `database_id` into `wrangler.toml`:
   ```bash
   npx wrangler d1 create taboo-db
   ```
3. Initialize the remote D1 schema:
   ```bash
   npx wrangler d1 execute taboo-db --remote --file=./schema.sql
   ```
4. Deploy to Cloudflare (provisions SSL and binds `taboo.soujin.me` via Cloudflare DNS):
   ```bash
   npx wrangler deploy
   ```

## Local Development & Testing

```bash
npm run dev         # Run locally with Wrangler (Assets + D1 + Durable Objects)
npm run build:data  # Rebuild public/data.json and public/data.js from scripts/
npm test            # Run deck, game, and Worker/DO unit tests
```
