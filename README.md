# purrjury-game

PURRJURY: a cat-themed party game for 3 to 20 players, each on their own phone. Everyone gets a secret word except the Undercover, who gets a slightly different one. Give clues, discuss, then vote them out.

The Room Master picks a game style: rounds of **Describe** (a short typed clue, one player at a time; 1 word, 2 words or a short phrase), **Draw** (everyone draws their word at once, then a gallery) and **Question** (everyone answers a question about their word; the Undercover's question is a sneaky twin). Six styles: Classic, Doodle, Questions, Classic & Doodle, Questions & Doodle, and Triple Threat. Classic and Questions also have a clue length setting. Tag anything that sounds off with 🕵️ sus! Played these words before? Any player can tell the Room Master, who can skip to a new pair. Word packs: Classic, Gen-Z, Food, Kids-safe, Spicy and Body Parts, each with at least 100 pairs.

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

One free Render web service runs everything (screens + real-time server), plus a free Render Key Value store (`purrjury-rooms`) that keeps rooms safe across redeploys. Settings live in `render.yaml`.

1. Sign in at [render.com](https://render.com) with GitHub.
2. **New → Blueprint**, pick this repo, click **Apply**.
3. Wait for the build, then open the `https://purrjury-….onrender.com` link and share it.

Free plan notes:
- While any room is open, the server pings itself every 10 minutes so Render doesn't put it to sleep mid-game. With no rooms open it's allowed to sleep; the first visit after that takes up to a minute to wake.
- Players keep their seat when their phone locks or they switch apps; they rejoin by opening the game again. The Room Master can remove someone who isn't coming back, and the game continues without them.
- A room is cleared after everyone in it has been offline for 30 minutes.
- Rooms are saved to the Key Value store (`REDIS_URL`), so a redeploy or server restart doesn't end a game: players reconnect to the same room. If you set up the Blueprint before this was added, open it in the Render dashboard and click **Sync** (or **Manual sync**) so it creates `purrjury-rooms`.
- Render's free Key Value keeps data in memory only and Render may restart it now and then, which clears saved rooms. For storage that never resets, point `REDIS_URL` at a free [Upstash](https://upstash.com) Redis database instead (use the `rediss://` URL).
- Without `REDIS_URL` the server still works; rooms just live in memory. For local testing you can set `PURRJURY_STORE_FILE=rooms.json` to save rooms to a file.
