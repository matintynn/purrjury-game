# purrjury-game

PURRJURY: a cat-themed party game for 3 to 4 players, each on their own phone. Everyone gets a secret word except the Undercover, who gets a slightly different one. Describe, discuss, then vote them out.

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
