# PIXEL KOMBAT 3 — Online Multiplayer Server

Lightweight Node.js + Socket.IO server for private rooms, quick match, fighter selection, input relay, and host-authoritative state sync.

## Run locally (Termux / desktop)

```bash
cd server
pnpm install
pnpm start
```

The server listens on port `8081` by default (override with `PORT`). Check health at:

```bash
curl http://localhost:8081/health
```

## Deploy online (Render / Railway / Fly.io)

1. Push/connect the `shadow12145s/pixel-kombat-3` repo.
2. Set the **Root Directory** to `server`.
3. Build command: `pnpm install` (or `npm install`).
4. Start command: `pnpm start` (or `npm start`).
5. Optional env vars:
   - `PORT` (provided automatically by most hosts)
   - `CORS_ORIGIN` (e.g. `https://shadow12145s.github.io`, defaults to `*`)
6. Copy the deployed HTTPS URL and paste it into **Online Multiplayer → SAVE SERVER** inside the game.

## Socket.IO Events

- **Client → Server:** `create`, `join { code }`, `quick`, `select { char, stage }`, `ready (boolean)`, `input { p, input }`, `state (snapshot, host only)`, `matchOver { winner }`, `leave`
- **Server → Client:** `room { kind, code, player, players, ready, chars, stage }`, `match { code, p1, p2, stage }`, `input { p, input }`, `state (snapshot)`, `matchOver { winner, reason }`, `opponentLeft`
