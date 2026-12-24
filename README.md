# BotArena — replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/akbar9696/botarena-duel-arena-20261224/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/akbar9696/botarena-duel-arena-20261224/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a duel
order by order, replay a loss from its seed, run a round-robin leaderboard, and
compare two versions of your own bot on identical tasks.

## Open the app

No build step, no network. Either open `game/index.html` in desktop Chrome, or:

```sh
node serve.ts        # then open http://localhost:8080
```

## The duel

- Exactly 30 delivery orders; each needs 1–5 capacity units, ceiling 8–28 points.
- Each bot starts with 24 capacity units; cost is 3 points per unit.
- Per order both bots see size, ceiling and their own capacity, then submit one
  hidden integer bid or pass. A bid is valid only above cost, at or below the
  ceiling, with enough capacity left.
- Lowest valid bid wins; equal bids go to the fixed seat priority. The winner
  spends the capacity and earns bid − cost.
- The same orders are played twice with seats swapped. Higher total wins; equal
  totals draw. Same seed + same bots = identical duel log, proven by its hash.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward/back (arrow keys work), bids, winner, capacity and score visible.
2. **Replay** — reopen a finished duel from its seed, step every order, read why
   each order was won or lost; seed + log hash shown and verified.
3. **Leaderboard** — round-robin of all built-in bots, each pair in both seat
   orders over 20 seeds: W/D/L, league points (3/1/0), average score.
4. **Version comparison** — ValueHunter v1 vs v2 against the same three
   opponents on the same seeds, with every order whose result changed.
5. **Developer** — bot interface plus JSON export/import of a full duel log
   (import re-verifies the hash against the seed).

Built-in bots: Sprint (volume), Marge (margin), Taktik (capacity-adaptive),
Zufall-fix (seeded pseudo-random), ValueHunter v1 and v2. All deterministic.

## Bot interface / add a bot

A bot is a JavaScript object whose `bid(state)` returns an integer bid or
`null` to pass. `state` carries the visible information:
`{ orderIndex, ordersLeft, size, ceiling, cost, margin, capacity, score, wins, opponentScore, history }`.

```js
export const myBot = {
  id: "my-bot", name: "MyBot", color: "#ffffff",
  blurb: "Undercuts by keeping only 2 points of profit.",
  bid(state) {
    if (state.capacity < state.size) return null;
    return state.cost + 2;
  },
};
```

Add it to the `BOTS` list in `game/src/bots.js` and it appears in every screen,
the leaderboard and comparisons. Keep it deterministic: derive any randomness
from a seed (see Zufall-fix), never `Math.random()`.

## Layout

- `game/` — the static app (`index.html`, `src/engine.js`, `src/bots.js`,
  `src/league.js`, `src/app.js`, `src/style.css`), no network requests.
- `main.ts` — Node 22 entry that writes `game/`, `screenshots/` and
  `dossier.json` to `/output` using the vendored make.fun library.
- `screenshots/` — live duel, replay, leaderboard, version comparison.
- `vendor/makefun-game.ts` — make.fun kit library, unchanged.

MIT licensed — see `LICENSE`.
