# purrjury-game

PURRJURY: a cat-themed party game for 3 to 10 players, each on their own phone. Everyone gets a secret word except the Undercover, who gets a slightly different one. Describe, discuss, then vote them out.

## Run it

```bash
npm install
npm run dev      # front end on http://localhost:5173, server on :3001
```

Phones on the same Wi-Fi can open the Network URL Vite prints.

- `npm test`: plays full games against the server (rules, ties, word privacy, reconnects).
- `npm run build && npm start`: production build served by the Node server on one port.

## Layout

- `server/`: Socket.IO server; holds every room and is the only place the words and the Undercover live.
- `src/`: React screens.
- `avatar/`: avatar engine; `public/placeholder-avatar/`: the 12 pickable characters.
- `reference/`: the design prototypes the game follows.

## Deploy free on Render

One free Render web service runs everything (screens + real-time server). Settings live in `render.yaml`.

1. Sign in at [render.com](https://render.com) with GitHub.
2. **New → Blueprint**, pick this repo, click **Apply**.
3. Wait for the build, then open the `https://purrjury-….onrender.com` link and share it.

Free plan: the server sleeps after ~15 minutes with no players; the first visit after that takes up to a minute to wake. Rooms are kept in memory, so they clear when it sleeps or redeploys. Pushing to `master` redeploys automatically.
