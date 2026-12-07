# TABOO — Cultural Reflex Arcade

**Live Demo:** [https://taboo.soujin.me](https://taboo.soujin.me)

A fast-paced, zero-narrative arcade sorter built around cognitive switching and cultural muscle memory. Swipe or tap social actions into **NORM** or **TABOO** under the active country rule — until the context shifts mid-run and flips your instincts upside down.

## Features & Architecture

- **Brutalist Arcade UI:** Distraction-free viewport with kinetic card physics, synthesized Web Audio feedback, 12 selectable geometric SVG avatars, and zero heavy frontend dependencies.
- **Trilingual Localization (EN / RU / KK):** Complete English, Russian, and Kazakh interface and dataset across **10 cultural contexts**, **85 stimuli**, and **442 context–stimulus rules** with automatic locale detection and live switching.
- **Smart Seeded Deck Engine:** Deterministic `Mulberry32` PRNG with strict 50/50 polarity balancing, anti-repetition cooldowns, and intentional polarity-flip injection after every context shift.
- **Solo & Real-Time Multiplayer:**
  - **Solo Mode:** 30-second reflex run with `3 · 2 · 1` pre-run countdown, combo multipliers (`x1` → `x8`), escalating error penalties, first-card interactive tutorial, and post-run mistake recap.
  - **Multiplayer Mode:** Private 4-character room codes (with one-click `?room=CODE` invite links), public matchmaking queues, synchronized 45-second matches on identical seeded decks, live Top-5 HUD, and `x8` sabotage context shifts.
- **Cloudflare Edge Stack:**
  - **Workers Static Assets (`public/`):** Instant edge delivery for the vanilla HTML/CSS/JS frontend.
  - **Cloudflare D1 (`schema.sql`):** Account-free global Top-15 leaderboard with server-side score validation, profanity filtering, and rate limiting.
  - **Cloudflare Durable Objects (`src/worker.js`):** `Matchmaker` singleton for public room discovery and per-room `GameRoom` instances using the WebSocket Hibernation API and Alarms (compatible with Cloudflare's Free Tier).

## Local Setup & Self-Hosting

### Prerequisites
- Node.js `>= 18`
- A Cloudflare account (Free Tier works)

### 4-Step Deployment

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create and configure your D1 database:**
   ```bash
   cp wrangler.example.toml wrangler.toml
   npx wrangler d1 create taboo-db
   ```
   Copy the returned `database_id` into `wrangler.toml`, then initialize the schema:
   ```bash
   npx wrangler d1 execute taboo-db --remote --file=./schema.sql
   ```

3. **Run locally (Assets + D1 + Durable Objects):**
   ```bash
   npx wrangler dev
   ```

4. **Deploy to Cloudflare:**
   ```bash
   npx wrangler deploy
   ```

### Useful Scripts

```bash
npm test            # Run deck balance, game state, and Worker/DO unit tests
npm run build:data  # Regenerate public/data.json and public/data.js from scripts/
```

## Credits & License

Built by [Soujin Productions](https://soujin.me).

Licensed under the [MIT License](./LICENSE).
