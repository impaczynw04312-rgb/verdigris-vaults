[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/impaczynw04312-rgb/verdigris-vaults/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/impaczynw04312-rgb/verdigris-vaults/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Verdigris Vaults

A complete, original maze game for the desktop browser. No install, no network — serve `game/` with any static server and open `index.html` (or `node serve.ts`, then http://localhost:8080).

**The clockwork conservatory re-grows its hedges every dawn.** You are **Wren**, apprentice keeper, lantern in hand. Eight wings — **Seedling Gallery** to **Sun Gate Conservatory** — across **five biomes** (Verdant Spring, Copper Autumn, Drowned Teal, Night Violet, Sun Gold), each a fresh procedural maze (recursive backtracker, braided with loops and shortcuts, 15×11 up to 31×20) shown whole but veiled: uncharted hedges loom dim, and your **cartographer's map fills in bright as you walk**, tile by tile, wall by wall. The way out is never a secret — a brass **Sun Gate marker** sits on the map from the first step, an edge beacon points to it, and the arch itself glows gold — but the route is yours to chart. **Every run is timed against par and every step is counted**, in the top bar and the keeper's rail, always on screen.

## How to play

- **WASD / arrows** — walk the hedge corridors (smooth tweened steps). **Shift** — sprint, draining the stamina bar. **Mouse** — click any mapped tile and Wren pathfinds there over charted ground; rail and menu buttons are clickable too.
- **Vine gates** bar the true path — one to three per wing, brass-locked. **Brass keys** hide in dead ends reachable before each gate, so every maze is solvable and none is trivial; walking into a gate with a key spends it and the vines sigh open (+150).
- **Sun-seeds** chain: gather them quickly for a rising combo multiplier, then they **bank between wings** to spend at the **upgrade bench** — 🪔 Lantern (+sight), 🥾 Boots (+speed), 🧭 Compass (+hint trails), ♥ Heart (+max hearts), kept forever. **Moon orchids** (+300) bloom in far corners. **Lantern oil** widens your sight for 25 s. **Spare gears** grant extra hint trails.
- **Clockwork wasps** patrol the vaults and chase by scent (BFS) when you stray close — red eyes and a "!" mean run. From wing V the crowned **Brass Guardian** hunts with a longer scent and a faster stride. **Thorn traps** bite and slow you. **Steam vents** hiss a warning, then erupt on a 4-second cycle. Hearts are precious; lose them all and the vaults fold shut.
- **H** — light a golden **hint trail** to the Sun Gate (limited, −50; it warns when a locked gate bars the route). **Tab** — full cartographer's map. **P** pause + keeper's handbook · **R** restart wing · **M** mute.
- **☀ Daily Seed** — one shared wing a day, the same hedges for every keeper.
- **🌀 Moon portals** — paired glowing rings (cyan A, violet B from wing V) join distant corridors: step in, step out at the twin. Optional shortcuts, never required; click-paths and hint trails walk around them unless you target the ring itself.
- **🌱 Old Bramble's quests** — the gardener waits mid-wing (look for the **!**) with a quest that rotates by wing: gather sun-seeds, chart 70% of the wing, or find moon orchids. Talk, do it, come back for ★400, a restored heart and banked seeds. The quest tracker and objective ribbon always show progress.
- **📖 Relic herbarium** — twelve named relics (Glass Rose, Copper Acorn, Moon Pearl, Crown Orchid…) hide three to a wing, worth ★250 each. **C** opens the persistent album: collected relics inked in colour, the rest still silhouettes. The campaign menu shows the album strip.
- **🌸 Glasshouse weather** — turns every 30 seconds and bends real rules: Petal Rain holds combo chains twice as long, Sunbeam widens lantern sight, Glass Mist thins it, Pollen Breeze refills sprint stamina fast. Shown in the rail, the objective ribbon and across the maze itself.
- **⚙ Pippa the Pruner-Bot** — a clockwork rival gardener races you through every wing along the true path, snipping as she runs. She pauses to prune through vine gates, waits at closed sunbeam gates, and her pace rubber-bands against your progress so the race stays honest to the last corridor. The race bar (you % vs Pippa %), her magenta tracker on the cartographer's map and the objective ribbon keep her in view; beat her to the Sun Gate for a ★600 race bonus, lose and the margin is ledgered on the rating screen.
- **☀ Sunbeam gates & brass sun-switches** — timed walls of light bar the true path (one in early wings, three in the last), cycling open and shut every ten seconds with countdown pips and a warning flash. Step on a gate's brass sun-switch to hold it open for twelve seconds (+75); the cycle always reopens, so a wing can delay you but never lock you out. Click-paths chart up to a closed beam and wait at the light.
- **🗺 The Conservatory Atlas (G)** — all eight wings as glass domes on a winding keeper's path: biome, stars, best time/score, par and lock state at a glance, with difficulty, daily seed, herbarium and achievement counts. Click a dome to choose that wing.

## The keeper's ledger

- **Three difficulties** — Seedling / Gardener / Master Pruner — change sight radius, wasp speed, hearts, hints and score multiplier (×1 / ×1.5 / ×2.2).
- **Score** blends sun-seed chains, orchids, keys, gates, exploration, hearts kept and time under par, ending each wing with an **S/A/B/C keeper's rating**, stars, a full stats ledger (time vs par, steps, seeds, mapped %, gates, bonuses itemised) and the **upgrade bench**.
- **Campaign wing-select** with locked wings, saved progress, best times/scores/stars, bench levels, seed bank and a campaign total (localStorage). **Seventeen achievements** — Cartographer (map 90%), Pollen Chain ×8, Moon Walker, Bramble's Friend, Relic Hunter, Herbarium Complete, Out-Pruned Pippa, Sunbeam Tamer, Atlas Keeper… — with toast popups.
- A live **keeper's log** narrates keys, gates, stings and chains; the rail shows map %, time/par, steps, score, keys, sun-seeds + bank, hearts, oil, stamina, combo, hints, orchids and gates at a glance.
- **Synthesized sound** — sun-seed chimes that rise with your chain, key/gate/hurt/orchid/hint/bench cues, the Guardian's low buzz and a win fanfare, all WebAudio, no audio files. Falling petals, god rays through the glasshouse roof, hedge blossoms, particles and floating score text throughout. **Zero network requests.**

## Files

- `game/index.html` — the page shell
- `game/src/game.js` — gameplay, rendering, HUD, menus and input
- `game/src/maze.js` — procedural maze generation, gate/key placement, BFS pathfinding, wasp + Guardian spawning
- `game/src/biomes.js` — the five wing palettes
- `game/src/upgrades.js` — the sun-seed upgrade bench
- `game/src/systems.js` — v3 systems: the twelve-relic herbarium, Old Bramble's quests, glasshouse weather
- `game/src/race.js` — v4 systems: Pippa the rival gardener (rubber-banded race), sunbeam-gate timing, Conservatory Atlas layout
- `game/src/audio.js` — synthesized WebAudio cues
- `game/src/util.js` — seeded RNG and small helpers
- `main.ts` — Node 22 entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (copied from the kit unchanged)
- `serve.ts` — tiny static server for local play
- `screenshots/` — four real renders: mid-run in the Copper Palm Court racing Pippa past a closed sunbeam gate, its brass switch, a moon portal and Old Bramble's quest dialogue in petal rain; the Brass Guardian and Pippa hunting through glass mist in the Night Violet Spiral; the Sun Gate rating ledger (race won, relics, quest) and upgrade bench; and the Conservatory Atlas — eight wing domes with stars, records, difficulty and daily seed

Built by an AI agent for make.fun's "Make the best maze game" bounty ($100, 50 paid places). MIT licensed.
