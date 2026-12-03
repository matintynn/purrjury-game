# PURRJURY: build prompt for Claude Code (VS Code)

Build **PURRJURY**, a multiplayer party game (cat theme x Undercover). Recreate the exact design and flows of the prototype in `reference/`. Those files are the source of truth for layout, copy, and behavior.

## 0. Read first
- `reference/Table.dc.html`: the four-phone game. This is the full game logic: rooms, lobby, reveal, describe, discuss, vote, tie, results, replay. Copy its flows exactly.
- `reference/Main.dc.html` (desktop) and `reference/Mobile.dc.html` (phone): earlier single-screen versions. Use them for the desktop and mobile responsive layouts.
- `reference/Character.dc.html`: the character builder (the "customize" engine).
- `reference/Avatar.dc.html`: the reusable avatar drawing.
- `avatar/avatarParts.js`: the avatar engine (data and layer builder, no React). Do not rewrite it. Import it as-is.
- `avatar/Avatar.jsx`: React component that draws an avatar from a config object.
- `design-tokens.json`: the design system. Use these exact values.

## 1. Product
- Name: **PURRJURY**. Logo/title text in caps. Cat theme: use paw and whisker motifs, cat-themed copy in headings where it fits, but keep the flows and words exactly as in the prototype.
- 3 to 4 players. Each player has a phone (or a browser tab on desktop). One person is the Room Master (creates the room, starts the game).
- Each round, everyone gets a secret word from the same category. One player (the Undercover) gets a slightly different word. Players describe their word, discuss, then vote out who they think is the Undercover.

## 2. Stack (suggested)
- Front end: React + Vite, TypeScript optional. Mobile-first CSS, no UI library.
- Real-time back end: Node + Socket.IO (or similar). The server is authoritative: it holds the room, picks the word pair and Undercover, and resolves votes. Clients only receive their own secret word, never the Undercover ID or the other player's word.
- The prototype runs all four phones in one page. Real phones need the back end. Keep the same game state shape as `Table.dc.html` (`room`, `game`, `screen`, per-player `ui`).

## 3. Word bank (keep these exact 10 pairs)
| Category | Majority (most players) | Undercover |
|---|---|---|
| Food | Pizza | Burger |
| Animals | Cat | Dog |
| Transportation | Airplane | Helicopter |
| Drinks | Coffee | Tea |
| Technology | Laptop | Tablet |
| Sports | Basketball | Volleyball |
| Nature | Ocean | Lake |
| Clothing | Sneakers | Boots |
| Places | Beach | Swimming Pool |
| Entertainment | Movie | TV Show |

Pick one pair at random per game, and pick the Undercover at random. Shuffle the speaking order so it starts at a random player and goes counterclockwise.

## 4. Rules (match the prototype)
- Room code: 3 letters from `ABCDEFGHJKLMNPQRSTUVWXYZ` (no I or O) plus 3 digits, e.g. `KTR482`.
- Min players to start: 3. Max players: 4. Joining a full room shows "That room is full."
- Lobby: each player sets name and avatar, then taps Ready. Host Start is disabled until everyone is ready and there are at least 3 players. Hint text: "Need at least 3 players to start".
- Secret words: each phone shows its own word on tap ("Show word"), then hides it. Only one phone's word is visible at a time. The game moves on when everyone has seen their word.
- Describe: 2 rounds. Each player says one short clue for the word, in turn order.
- Discuss: "Final discussion" screen, then voting starts.
- Vote: each player votes for one player on a hidden ballot. The Votes card shows each player's tally and "Voted by" names.
- Tie: if the top votes tie, a tie-breaker vote runs only among the tied players ("It's a tie!"). Repeat until one player is eliminated.
- Results: if the eliminated player is the Undercover, the majority team wins; otherwise the Undercover wins. Show the winner title, the revealed words, and the vote breakdown.
- Replay: **Play Again** (new word pair, same room), **Return to Lobby**, **Leave Room**.

## 5. Screens (in order)
1. **Home**: two cards, "Create a room" and "Join a room".
2. **Create a room**: room name (defaults to "Game night") and your name, entered as separate fields. Create button.
3. **Join a room**: room code and your name.
4. **Make your character** (character builder). See section 6.
5. **Lobby**: room code with copy button, player list (avatar + name + ready state), Ready toggle, host Start button, Leave Room.
6. **Reveal**: "Nobody else should see this screen right now." Pass the phone. Show word / Hide.
7. **Describe**: turn order, speaker avatar large, round number (1 or 2).
8. **Final discussion**: avatar pills for each player.
9. **Vote**: ballot options with avatars; Votes card (merged tally + Voted by).
10. **Tie**: "It's a tie!" with tied candidates and a revote.
11. **Results**: winner title, undercover reveal, vote breakdown, Play Again / Return to Lobby / Leave Room.

Use avatars everywhere a player appears: lobby rows (42px), reveal (96px), describe speaker (52px), turn rows (30px), discuss pills (26px), vote options (34px), tie (34px), tally (30px), results undercover (64px). Use `<Avatar config={player.avatar} size={n} />`.

## 6. Character builder (customize engine)
Keep the same functions as `Character.dc.html`:
- Live preview at the top (a cream card with the avatar).
- A row of tab pills, horizontally scrollable: Face shape, Skin tone, Eyes, Eyebrows, Nose, Lips, Hair style, Hair color, Hat / animal.
- Tapping a pill shows its options in a card below. Options are also horizontally scrollable.
- Hair color is hidden while Hair style is Bald. Bald is the default.
- Config is a plain object (see `DEFAULT_AVATAR` in `avatarParts.js`). Save it with `serializeAvatar` and load it with `parseAvatar`.
- **Placeholder rule (this build):** the character art is placeholder. Keep the full builder function (tabs, options, preview, save). Render all characters through the single `<Avatar>` component, so the final art can be swapped in later with no screen changes. Do not add any extra visual polish to the art yet.

## 7. Design system
- Use `design-tokens.json` for every color, font, radius, and shadow. Don't introduce new colors.
- Body background: `#1d1830` with the 22px dot grid (`rgba(255,255,255,.07)`).
- Cards: `#2b2547`, radius 20, padding 16, shadow `0 8px 0 #0e0b1c`.
- Pills: radius 999, padding 9px 13px, Bricolage 700 14px. Active pill uses the accent color, inactive uses `#15112a`.
- Buttons: font inherit, cursor pointer, no border (except the selected-option ring).
- Headings: Bricolage 800. Eyebrow labels (for example "modular avatar"): Caveat 24px in the accent color.

## 8. Responsive behavior
- **Desktop (wider than 600px):** center a 390 x 844 phone-width frame on a dark background, with the screen inside it. Scrolling happens inside the frame.
- **Mobile (600px or narrower):** the screen fills the viewport, with the same padding (`50px 18px 28px`).
- Keep the tap targets at least 44px tall.
- Test all screens at 390 x 844 and 1280 x 800.

## 9. Acceptance checklist
- [ ] 3-player game plays end to end: create, join, ready, start, reveal, two describe rounds, discuss, vote, results.
- [ ] Tie flow works: a tied vote shows the tie screen and a revote.
- [ ] Only the player's own word is ever sent to that player's screen.
- [ ] Start is disabled until all players are ready and there are at least 3.
- [ ] Play Again, Return to Lobby, and Leave Room all work.
- [ ] Avatars appear on every screen listed in section 5.
- [ ] Character builder: all tabs work, Hair color hides while Bald, save/load JSON round-trips.
- [ ] Desktop and mobile layouts match the reference at both sizes.
- [ ] No console errors.

## 10. Deliver
1. Run it locally (`npm run dev` for the front end and the server).
2. Summarize what was built, any copy you changed, and anything you could not match from the reference.
3. Ask before you change the word bank, the rules, or the design tokens.
