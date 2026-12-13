// Verdigris Vaults — procedural hedge-maze generation and pathfinding.
// Recursive-backtracker mazes, braided with loops so a wrong turn costs
// time but never strands you. Vine gates bar the true path; each brass
// key hides in a dead end reachable before its gate, so every wing is
// solvable and none is trivial. Clockwork wasps patrol the corridors,
// and from wing V the Brass Guardian hunts with a longer scent.
'use strict';

import { TAU, clamp, key2, mulberry32 } from './util.js';
import { relicsForWing } from './systems.js';

// Wall bitmask per cell: N=1 E=2 S=4 W=8.
export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'N' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'E' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'S' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'W' },
];

export function genMazeWalls(w, h, rng) {
  const walls = new Uint8Array(w * h).fill(15);
  const seen = new Uint8Array(w * h);
  const stack = [[0, h - 1]];
  seen[(h - 1) * w] = 1;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = DIRS.filter(d => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx];
    });
    if (!opts.length) { stack.pop(); continue; }
    const d = opts[Math.floor(rng() * opts.length)];
    const nx = cx + d.dx, ny = cy + d.dy;
    walls[cy * w + cx] &= ~d.bit;
    walls[ny * w + nx] &= ~d.opp;
    seen[ny * w + nx] = 1;
    stack.push([nx, ny]);
  }
  // Braid: knock out extra walls so there are loops and shortcuts.
  const loops = Math.floor(w * h * 0.09);
  for (let i = 0; i < loops; i++) {
    const x = Math.floor(rng() * w), y = Math.floor(rng() * h);
    const d = DIRS[Math.floor(rng() * 4)];
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    walls[y * w + x] &= ~d.bit;
    walls[ny * w + nx] &= ~d.opp;
  }
  return walls;
}

export function neighbours(maze, x, y, blocked) {
  const out = [];
  const wbits = maze.walls[y * maze.w + x];
  for (const d of DIRS) {
    if (wbits & d.bit) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
    if (blocked && blocked.has(key2(nx, ny))) continue;
    out.push([nx, ny]);
  }
  return out;
}

// Breadth-first distances + parents: wasp scent, hint trails, click paths.
export function bfs(maze, sx, sy, blocked) {
  const dist = new Map([[key2(sx, sy), 0]]);
  const prev = new Map();
  const q = [[sx, sy]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [nx, ny] of neighbours(maze, x, y, blocked)) {
      const k = key2(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, dist.get(key2(x, y)) + 1);
      prev.set(k, [x, y]);
      q.push([nx, ny]);
    }
  }
  return { dist, prev };
}

export function pathTo(prev, sx, sy, tx, ty) {
  const path = [[tx, ty]];
  let cur = [tx, ty];
  while (!(cur[0] === sx && cur[1] === sy)) {
    cur = prev.get(key2(cur[0], cur[1]));
    if (!cur) return null;
    path.push(cur);
  }
  return path.reverse();
}

// Build one wing: maze, gates on the true path, keys before their
// gates, sun-seeds / orchids / oil / gears / thorns / steam scattered,
// wasps placed far from the door, and the Guardian in later wings.
// v3 adds moon-portal pairs (step in, step out at the twin ring),
// three named relics for the herbarium album, and Old Bramble the
// gardener, who waits mid-wing with a quest.
export function buildLevel(def, idx, seed, diffIdx) {
  const rng = mulberry32(seed ^ (idx * 2654435761) ^ (diffIdx * 97));
  const walls = genMazeWalls(def.w, def.h, rng);
  const maze = { w: def.w, h: def.h, walls, start: [0, def.h - 1], exit: [def.w - 1, 0] };
  const { dist, prev } = bfs(maze, maze.start[0], maze.start[1], null);
  maze.solution = pathTo(prev, maze.start[0], maze.start[1], maze.exit[0], maze.exit[1]) || [];
  maze.dist = dist;

  const gates = new Map(), items = new Map();
  const sol = maze.solution;
  const gateCells = [];
  for (let i = 0; i < def.keys; i++) {
    const frac = (i + 1) / (def.keys + 1);
    let gi = clamp(Math.floor(sol.length * frac), 3, sol.length - 3);
    while (gateCells.some(g => Math.abs(g[0] - sol[gi][0]) + Math.abs(g[1] - sol[gi][1]) < 4) && gi < sol.length - 3) gi++;
    gateCells.push(sol[gi]);
    gates.set(key2(sol[gi][0], sol[gi][1]), { open: false });
  }
  const taken = new Set([key2(...maze.start), key2(...maze.exit), ...gates.keys()]);
  const deadEnds = [];
  for (let y = 0; y < def.h; y++) for (let x = 0; x < def.w; x++) {
    if (neighbours(maze, x, y, null).length === 1) deadEnds.push([x, y]);
  }
  for (let i = 0; i < gateCells.length; i++) {
    const blocked = new Set(gateCells.slice(i).map(g => key2(g[0], g[1])));
    const reach = bfs(maze, maze.start[0], maze.start[1], blocked).dist;
    let cands = deadEnds.filter(([x, y]) => reach.has(key2(x, y)) && !taken.has(key2(x, y)) && reach.get(key2(x, y)) >= 4);
    if (!cands.length) cands = [...reach.keys()].map(k => k.split(',').map(Number)).filter(([x, y]) => !taken.has(key2(x, y)) && reach.get(key2(x, y)) >= 5);
    cands.sort((a, b) => reach.get(key2(b[0], b[1])) - reach.get(key2(a[0], a[1])));
    const pick = cands[Math.floor(rng() * Math.min(4, cands.length))] || maze.start;
    items.set(key2(pick[0], pick[1]), { type: 'key' });
    taken.add(key2(pick[0], pick[1]));
  }
  const scatter = (type, n, minDist) => {
    let placed = 0, guard = 0;
    while (placed < n && guard++ < 800) {
      const x = Math.floor(rng() * def.w), y = Math.floor(rng() * def.h);
      const k = key2(x, y);
      if (taken.has(k) || (dist.get(k) ?? 0) < minDist) continue;
      items.set(k, { type, phase: rng() * TAU });
      taken.add(k); placed++;
    }
    return placed;
  };
  const pollenTotal = scatter('pollen', def.pollen, 2);
  scatter('orchid', def.orchids, Math.floor(sol.length * 0.35));
  scatter('oil', 2 + Math.floor(idx / 3), 4);
  scatter('gear', 2, 5);
  scatter('thorn', def.thorns, 4);
  scatter('steam', def.steam, 6);

  // v3: three named relics for the herbarium album, off the true path.
  for (const relic of relicsForWing(idx)) {
    let guard = 0;
    while (guard++ < 800) {
      const x = Math.floor(rng() * def.w), y = Math.floor(rng() * def.h);
      const k = key2(x, y);
      if (taken.has(k) || (dist.get(k) ?? 0) < 5) continue;
      items.set(k, { type: 'relic', relic: relic.id, phase: rng() * TAU });
      taken.add(k); break;
    }
  }
  // v3: moon portals — paired rings joining distant corridors. One pair
  // per wing, two from wing V. Optional shortcuts, never required, so
  // the gate/key solvability invariant is untouched.
  const freeCell = (minDist, maxDist) => {
    let best = null, guard = 0;
    while (guard++ < 900) {
      const x = Math.floor(rng() * def.w), y = Math.floor(rng() * def.h);
      const k = key2(x, y), d = dist.get(k) ?? 0;
      if (taken.has(k) || d < minDist || (maxDist && d > maxDist)) continue;
      best = [x, y]; break;
    }
    return best;
  };
  const portalPairs = idx >= 4 ? 2 : 1;
  for (let pair = 0; pair < portalPairs; pair++) {
    const a = freeCell(5, Math.floor(sol.length * 0.55));
    if (!a) break;
    taken.add(key2(a[0], a[1]));
    // twin: the farthest free cell we can sample from the first ring
    let b = null, bestD = -1;
    for (let i = 0; i < 240; i++) {
      const x = Math.floor(rng() * def.w), y = Math.floor(rng() * def.h);
      const k = key2(x, y);
      if (taken.has(k) || (dist.get(k) ?? 0) < 6) continue;
      const d = Math.abs(x - a[0]) + Math.abs(y - a[1]);
      if (d > bestD) { bestD = d; b = [x, y]; }
    }
    if (!b) break;
    taken.add(key2(b[0], b[1]));
    items.set(key2(a[0], a[1]), { type: 'portal', pair, twin: key2(b[0], b[1]), phase: rng() * TAU });
    items.set(key2(b[0], b[1]), { type: 'portal', pair, twin: key2(a[0], a[1]), phase: rng() * TAU });
  }
  // v3: Old Bramble the gardener waits mid-wing with a quest.
  const npc = freeCell(5, Math.max(8, Math.floor(sol.length * 0.6)));
  if (npc) {
    items.set(key2(npc[0], npc[1]), { type: 'npc', phase: rng() * TAU });
    taken.add(key2(npc[0], npc[1]));
  }

  // v4: sunbeam gates — timed walls of light across the true path, each
  // with a brass sun-switch on the near side that holds it open. The
  // ten-second cycle always reopens, so these can delay but never lock.
  const sunbeams = new Map();
  const beamCount = 1 + (idx >= 3 ? 1 : 0) + (idx >= 6 ? 1 : 0);
  const gateIdx = gateCells.map(g => sol.findIndex(c => c[0] === g[0] && c[1] === g[1]));
  for (let i = 0; i < beamCount; i++) {
    let bi = clamp(Math.floor(sol.length * (i + 1) / (beamCount + 1)) + 3, 4, sol.length - 4);
    let guard = 0;
    while (guard++ < sol.length) {
      const [bx, by] = sol[bi];
      const clear = !taken.has(key2(bx, by)) && gateIdx.every(g => Math.abs(g - bi) >= 4)
        && [...sunbeams.keys()].every(k => { const [ox, oy] = k.split(',').map(Number); return Math.abs(ox - bx) + Math.abs(oy - by) >= 5; });
      if (clear) break;
      bi = 4 + ((bi - 3) % (sol.length - 7));
    }
    const [bx, by] = sol[bi];
    if (taken.has(key2(bx, by))) continue;
    const beamKey = key2(bx, by);
    sunbeams.set(beamKey, { offset: (i * 3.7 + idx * 1.3) % 10, holdUntil: 0, solIdx: bi });
    taken.add(beamKey);
    // sun-switch: reachable from the door without crossing this beam,
    // near enough to find, off the true path where possible.
    const reach = bfs(maze, maze.start[0], maze.start[1], new Set([beamKey])).dist;
    let cands = [...reach.keys()].map(k => k.split(',').map(Number))
      .filter(([x, y]) => !taken.has(key2(x, y)) && reach.get(key2(x, y)) >= 3
        && Math.abs(x - bx) + Math.abs(y - by) <= 9);
    cands.sort((a, b) => (Math.abs(a[0] - bx) + Math.abs(a[1] - by)) - (Math.abs(b[0] - bx) + Math.abs(b[1] - by)));
    const pick = cands[Math.floor(rng() * Math.min(5, cands.length))];
    if (pick) {
      items.set(key2(pick[0], pick[1]), { type: 'sunswitch', link: beamKey, phase: rng() * TAU });
      taken.add(key2(pick[0], pick[1]));
    }
  }

  const enemies = [];
  const spawnHunter = (kind, minDist) => {
    let guard = 0;
    while (guard++ < 600) {
      const x = Math.floor(rng() * def.w), y = Math.floor(rng() * def.h);
      if ((dist.get(key2(x, y)) ?? 0) < minDist || taken.has(key2(x, y))) continue;
      if (enemies.some(e => Math.abs(e.x - x) + Math.abs(e.y - y) < 5)) continue;
      enemies.push({ kind, x, y, px: x, py: y, fx: x, fy: y, tx: x, ty: y, moveT: 1, tick: rng() * 300, alert: 0, wing: rng() * TAU });
      return;
    }
  };
  for (let i = 0; i < def.wasps; i++) spawnHunter('wasp', 9);
  if (idx >= 4) spawnHunter('guardian', 14); // the Brass Guardian wakes in wing V
  return { maze, gates, items, enemies, pollenTotal, sunbeams };
}
