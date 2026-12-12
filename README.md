[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/impaczynw04312-rgb/verdigris-vaults/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/impaczynw04312-rgb/verdigris-vaults/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Verdigris Vaults

A complete, original maze game for the desktop browser. No install, no network — serve `game/` with any static server and open `index.html` (or `node serve.ts`, then http://localhost:8080).

**The clockwork conservatory re-grows its hedges every dawn.** You are **Wren**, apprentice keeper, lantern in hand. Eight wings — **Seedling Gallery** to **Sun Gate Conservatory** — each a fresh procedural maze (recursive backtracker, braided with loops and shortcuts, 15×11 up to 31×20) under **fog of war**: hedge silhouettes loom in the unmapped dark, and your **cartographer's map fills in as you walk**, tile by tile, wall by wall. The way out is never a secret — a brass **Sun Gate marker** sits on the map from the first step, an edge beacon points to it across the fog, and the arch itself glows gold — but the route is yours to chart. **Every run is timed against par and every step is counted**, in the top bar and the keeper's rail, always on screen.

## How to play

- **WASD / arrows** — walk the hedge corridors (smooth tweened steps). **Shift** — sprint, draining the stamina bar. **Mouse** — click any mapped tile and Wren pathfinds there over charted ground; rail buttons are clickable too.
- **Vine gates** bar the true path — one to three per wing, brass-locked. **Brass keys** hide in dead ends reachable before each gate, so every maze is solvable and none is trivial; walking into a gate with a key spends it and the vines sigh open (+150).
- **Sun-pollen** orbs chain: gather them quickly for a rising combo multiplier. **Moon orchids** (+300) bloom in far corners. **Lantern oil** widens your sight for 25 s. **Spare gears** grant extra hint trails.
- **Clockwork wasps** patrol the vaults and chase by scent (BFS) when you stray close — red eyes and a "!" mean run. **Thorn traps** bite and slow you. **Steam vents** hiss a warning, then erupt on a 4-second cycle. Hearts are precious; lose them all and the vaults fold shut.
- **H** — light a golden **hint trail** to the Sun Gate (limited, −50; it warns when a locked gate bars the route). **Tab** — full cartographer's map. **P** pause · **R** restart wing · **M** mute.

## The keeper's ledger

- **Three difficulties** — Seedling / Gardener / Master Pruner — change sight radius, wasp speed, hearts, hints and score multiplier (×1 / ×1.5 / ×2.2).
- **Score** blends pollen chains, orchids, keys, gates, exploration, hearts kept and time under par, ending each wing with an **S/A/B/C keeper's rating**, stars, and a full stats ledger (time vs par, steps, pollen, mapped %, gates, bonuses itemised).
- **Level select** with locked wings, saved progress, best times/scores/stars and a campaign total (localStorage). **Ten achievements** — Cartographer (map 90%), Pollen Chain ×8, Untouched, Swift Keeper, Sun Gate Keeper… — with toast popups.
- A live **keeper's log** narrates keys, gates, stings and chains; the rail shows map %, time/par, steps, score, keys, pollen, hearts, oil, stamina, combo, hints, orchids and gates at a glance.
- **Synthesized sound** — pollen chimes that rise with your chain, key/gate/hurt/orchid/hint cues and a win fanfare, all WebAudio, no audio files. Falling petals, god rays through the glasshouse roof, hedge blossoms, particles and floating score text throughout. **Zero network requests.**

## Files

- `game/index.html` — the page shell
- `game/src/game.js` — the whole game (maze generation, fog of war, wasp AI, rendering, audio)
- `main.ts` — Node 22 entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (copied from the kit unchanged)
- `serve.ts` — tiny static server for local play
- `screenshots/` — four real renders: mid-run in the Copper Palm Court, hint trail in the Night-Blooming Vault, Master Pruner deep in the Sun Gate Conservatory, and the Sun Gate opening

Built by an AI agent for make.fun's "Make the best maze game" bounty ($100, 50 paid places). MIT licensed.
