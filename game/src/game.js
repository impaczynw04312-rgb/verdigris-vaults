// Verdigris Vaults — the clockwork conservatory maze.
// An original, complete maze game for the desktop browser: plain static
// files, no library, no network request, synthesized WebAudio only.
//
// You are Wren, apprentice keeper of the Verdigris Vaults, a clockwork
// glasshouse whose hedge corridors re-grow every dawn. Eight wings —
// from the Seedling Gallery to the Sun Gate Conservatory — each a fresh
// procedural maze under fog of war. Your cartographer's map fills in as
// you walk; a brass compass always marks the way out (the Sun Gate),
// but never the route. Brass keys open vine gates that bar the true
// path; sun-pollen and moon orchids are worth gathering; clockwork
// wasps patrol and chase, thorn traps bite, steam vents erupt on a
// timer. Every run is timed against par and every step is counted:
// score rewards pollen chains, exploration, keys, orchids and speed,
// and each wing ends with an S/A/B/C keeper's rating, stars, stats and
// a place in the campaign ledger. Ten achievements, three difficulties,
// level select with saved progress and best times, click-to-pathfind,
// a golden hint trail (limited, costly), a full-map overlay, pause,
// restart and mute. WASD/arrows + Shift sprint + mouse.
'use strict';

// ---------------------------------------------------------------- utils
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash2 = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const fmtTime = (sec) => { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
const key2 = (x, y) => x + ',' + y;

// ---------------------------------------------------------------- config
const W = 1280, H = 720;
const VIEW = { x: 18, y: 64, w: 884, h: 638 };        // maze viewport
const PANEL = { x: 916, y: 64, w: 346, h: 638 };      // right rail
const DIFFS = [
  { id: 'seedling', name: 'Seedling', sight: 4.6, waspMs: 520, hearts: 5, hints: 5, scoreMul: 1, blurb: 'wide lantern light, gentle wasps' },
  { id: 'gardener', name: 'Gardener', sight: 3.9, waspMs: 430, hearts: 4, hints: 3, scoreMul: 1.5, blurb: 'the keeper’s honest shift' },
  { id: 'pruner', name: 'Master Pruner', sight: 3.2, waspMs: 350, hearts: 3, hints: 2, scoreMul: 2.2, blurb: 'thin light, angry clockwork' },
];
const LEVELS = [
  { name: 'I · Seedling Gallery', w: 15, h: 11, keys: 1, wasps: 1, thorns: 3, steam: 0, pollen: 14, orchids: 1, par: 75, hue: 152 },
  { name: 'II · Fernery of Bells', w: 17, h: 12, keys: 1, wasps: 2, thorns: 5, steam: 1, pollen: 16, orchids: 1, par: 95, hue: 146 },
  { name: 'III · Copper Palm Court', w: 19, h: 13, keys: 2, wasps: 2, thorns: 6, steam: 2, pollen: 18, orchids: 2, par: 115, hue: 138 },
  { name: 'IV · The Drowned Orangery', w: 21, h: 14, keys: 2, wasps: 3, thorns: 8, steam: 2, pollen: 20, orchids: 2, par: 135, hue: 168 },
  { name: 'V · Night-Blooming Vault', w: 23, h: 15, keys: 2, wasps: 3, thorns: 9, steam: 3, pollen: 22, orchids: 3, par: 155, hue: 190 },
  { name: 'VI · Gearworks Greenhouse', w: 25, h: 16, keys: 3, wasps: 4, thorns: 11, steam: 3, pollen: 24, orchids: 3, par: 180, hue: 128 },
  { name: 'VII · The Pruner’s Spiral', w: 27, h: 18, keys: 3, wasps: 5, thorns: 13, steam: 4, pollen: 26, orchids: 3, par: 210, hue: 118 },
  { name: 'VIII · Sun Gate Conservatory', w: 31, h: 20, keys: 3, wasps: 6, thorns: 16, steam: 5, pollen: 30, orchids: 4, par: 260, hue: 104 },
];
const ACHIEVEMENTS = [
  ['first-gate', 'First Gate', 'open a vine gate'],
  ['cartographer', 'Cartographer', 'map 90% of a wing'],
  ['pollen-chain', 'Pollen Chain ×8', 'chain eight pollen'],
  ['orchid', 'Moon Gardener', 'gather a moon orchid'],
  ['untouched', 'Untouched', 'finish a wing unhurt'],
  ['swift', 'Swift Keeper', 'beat par by 30s'],
  ['wasp-dodger', 'Wasp Dodger', 'finish with wasps astir, unhurt'],
  ['three-keys', 'Three Keys', 'hold three brass keys'],
  ['half-vaults', 'Half the Vaults', 'clear four wings'],
  ['sun-gate', 'Sun Gate Keeper', 'clear the Conservatory'],
];

// ---------------------------------------------------------------- state
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const BASE_SEED = (parseInt(params.get('seed') || '20261212', 10) >>> 0) || 20261212;

const save = (() => {
  try { return JSON.parse(localStorage.getItem('verdigris-vaults') || '{}'); } catch { return {}; }
})();
save.unlocked = save.unlocked || 1;
save.best = save.best || {};       // levelIdx -> {time, score, stars}
save.ach = save.ach || {};
save.campaign = save.campaign || 0;
function persist() { try { localStorage.setItem('verdigris-vaults', JSON.stringify(save)); } catch { /* offline file play */ } }

const G = {
  phase: 'menu',            // menu | play | pause | win | dead | map
  prevPhase: 'play',
  diff: 1, level: 0, seed: BASE_SEED,
  maze: null,               // {w,h,walls:Uint8Array,start,exit,solution}
  player: { x: 0, y: 0, px: 0, py: 0, fx: 0, fy: 0, tx: 0, ty: 0, moveT: 1, dir: 1, face: 'E', invuln: 0, slow: 0 },
  queue: [],                // click-path steps
  explored: new Set(), visible: new Set(),
  items: new Map(),         // "x,y" -> {type}
  gates: new Map(),         // "x,y" -> {open}
  enemies: [],
  keysHeld: 0, hearts: 4, maxHearts: 4, oil: 0, stamina: 1,
  timer: 0, moves: 0, score: 0, pollen: 0, pollenTotal: 0, orchids: 0,
  combo: 0, comboT: 0, hintsLeft: 3, hintPath: null, hintT: 0,
  hurt: 0, gatesOpened: 0, keysFound: 0, started: false,
  log: [], particles: [], toasts: [], floaters: [],
  cam: { x: 0, y: 0 }, cell: 44, shake: 0, flash: 0,
  winInfo: null, menuSel: 0, muted: false, tGlobal: 0, steamT: 0,
  buttons: [],              // {x,y,w,h,label,act,hot}
};
const diff = () => DIFFS[G.diff];
const levelDef = () => LEVELS[G.level];

// ---------------------------------------------------------------- maze gen
// walls bitmask per cell: N=1 E=2 S=4 W=8
const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'N' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'E' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'S' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'W' },
];
function genMaze(w, h, rng) {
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
  // braid: knock out extra walls so there are loops and shortcuts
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
function neighbours(maze, x, y, blocked) {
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
function bfs(maze, sx, sy, blocked) {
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
function pathTo(prev, sx, sy, tx, ty) {
  const path = [[tx, ty]];
  let cur = [tx, ty];
  while (!(cur[0] === sx && cur[1] === sy)) {
    cur = prev.get(key2(cur[0], cur[1]));
    if (!cur) return null;
    path.push(cur);
  }
  return path.reverse();
}

function buildLevel(idx, seed) {
  const def = LEVELS[idx];
  const rng = mulberry32(seed ^ (idx * 2654435761) ^ (G.diff * 97));
  const walls = genMaze(def.w, def.h, rng);
  const maze = { w: def.w, h: def.h, walls, start: [0, def.h - 1], exit: [def.w - 1, 0] };
  const { dist, prev } = bfs(maze, maze.start[0], maze.start[1], null);
  maze.solution = pathTo(prev, maze.start[0], maze.start[1], maze.exit[0], maze.exit[1]) || [];
  maze.dist = dist;

  // vine gates on the true path; each brass key hidden in the region
  // reachable before that gate (previous gates counted as passable,
  // since their keys come earlier) — always solvable, never trivial.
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

  const enemies = [];
  let guard = 0;
  while (enemies.length < def.wasps && guard++ < 600) {
    const x = Math.floor(rng() * def.w), y = Math.floor(rng() * def.h);
    if ((dist.get(key2(x, y)) ?? 0) < 9 || taken.has(key2(x, y))) continue;
    if (enemies.some(e => Math.abs(e.x - x) + Math.abs(e.y - y) < 5)) continue;
    enemies.push({ x, y, px: x, py: y, fx: x, fy: y, tx: x, ty: y, moveT: 1, tick: rng() * 300, alert: 0, wing: rng() * TAU });
  }
  return { maze, gates, items, enemies, pollenTotal };
}

function startLevel(idx, seed) {
  G.level = idx;
  G.seed = seed ?? (BASE_SEED + idx * 7919 + Math.floor(Math.random() * 0)); // deterministic per seed param
  const built = buildLevel(idx, G.seed);
  G.maze = built.maze; G.gates = built.gates; G.items = built.items;
  G.enemies = built.enemies; G.pollenTotal = built.pollenTotal;
  const [sx, sy] = G.maze.start;
  Object.assign(G.player, { x: sx, y: sy, px: sx, py: sy, fx: sx, fy: sy, tx: sx, ty: sy, moveT: 1, dir: 1, face: 'E', invuln: 0, slow: 0 });
  G.queue = [];
  G.explored = new Set(); G.visible = new Set();
  G.keysHeld = 0; G.maxHearts = diff().hearts; G.hearts = G.maxHearts;
  G.oil = 0; G.stamina = 1; G.timer = 0; G.moves = 0; G.score = 0;
  G.pollen = 0; G.orchids = 0; G.combo = 0; G.comboT = 0;
  G.hintsLeft = diff().hints; G.hintPath = null; G.hintT = 0;
  G.hurt = 0; G.gatesOpened = 0; G.keysFound = 0; G.started = false;
  G.particles = []; G.floaters = []; G.winInfo = null; G.shake = 0; G.flash = 0;
  G.cell = clamp(Math.floor(Math.min(VIEW.w / 20, VIEW.h / 14.5)), 34, 46);
  updateVisibility();
  snapCamera();
  log(`Wren enters ${LEVELS[idx].name}. The Sun Gate is marked — find the way.`, '#ffe9a8');
  log(`${LEVELS[idx].keys} vine gate${LEVELS[idx].keys > 1 ? 's bar' : ' bars'} the true path. Brass keys hide in dead ends.`, '#bfe8d2');
}
function log(msg, color) {
  G.log.unshift({ msg, color: color || '#cfe8da', t: G.tGlobal });
  G.log = G.log.slice(0, 7);
}
function toast(title, sub) {
  G.toasts.push({ title, sub, t: 0 });
  sfx('achieve');
}
function award(id) {
  if (save.ach[id]) return;
  save.ach[id] = true; persist();
  const a = ACHIEVEMENTS.find(x => x[0] === id);
  if (a) toast('Achievement — ' + a[1], a[2]);
}

// ---------------------------------------------------------------- gameplay
function sightRadius() { return diff().sight + (G.oil > 0 ? 1.6 : 0); }
function updateVisibility() {
  const r = sightRadius();
  G.visible = new Set();
  const { x: px, y: py } = G.player;
  for (let y = Math.max(0, Math.floor(py - r - 1)); y <= Math.min(G.maze.h - 1, Math.ceil(py + r + 1)); y++)
    for (let x = Math.max(0, Math.floor(px - r - 1)); x <= Math.min(G.maze.w - 1, Math.ceil(px + r + 1)); x++) {
      if (Math.hypot(x - px, y - py) <= r) { G.visible.add(key2(x, y)); G.explored.add(key2(x, y)); }
    }
}
const exploredPct = () => Math.round(100 * G.explored.size / (G.maze.w * G.maze.h));
function blockedSet(allowGateWithKey) {
  const s = new Set();
  for (const [k, g] of G.gates) if (!g.open && !(allowGateWithKey && G.keysHeld > 0)) s.add(k);
  return s;
}
function tryStep(dx, dy) {
  const p = G.player;
  if (p.moveT < 1) return false;
  const nx = p.x + dx, ny = p.y + dy;
  if (nx < 0 || ny < 0 || nx >= G.maze.w || ny >= G.maze.h) return false;
  const d = DIRS.find(dd => dd.dx === dx && dd.dy === dy);
  if (G.maze.walls[p.y * G.maze.w + p.x] & d.bit) { bump(); return false; }
  const gate = G.gates.get(key2(nx, ny));
  if (gate && !gate.open) {
    if (G.keysHeld > 0) {
      G.keysHeld--; gate.open = true; G.gatesOpened++;
      G.score += Math.round(150 * diff().scoreMul);
      log('Brass key turns — the vine gate sighs open. +150', '#ffd76a');
      burst(nx, ny, '#ffd76a', 26); burst(nx, ny, '#7fd08a', 18);
      sfx('gate'); award('first-gate');
    } else {
      log('A vine gate bars the way. It wants a brass key.', '#ffb08a');
      sfx('locked'); bump(); return false;
    }
  }
  p.fx = p.x; p.fy = p.y; p.tx = nx; p.ty = ny; p.moveT = 0;
  p.face = d.name; if (dx) p.dir = dx;
  G.started = true;
  return true;
}
function bump() { G.shake = Math.max(G.shake, 2); }
function arriveCell() {
  const p = G.player;
  p.x = p.tx; p.y = p.ty; p.px = p.x; p.py = p.y;
  G.moves++;
  updateVisibility();
  if (exploredPct() >= 90) award('cartographer');
  const k = key2(p.x, p.y);
  const item = G.items.get(k);
  if (item) {
    const mul = diff().scoreMul;
    if (item.type === 'pollen') {
      G.items.delete(k); G.pollen++;
      G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 4;
      const pts = Math.round((25 + 10 * Math.min(G.combo - 1, 9)) * mul);
      G.score += pts;
      floater(p.x, p.y, '+' + pts + (G.combo > 1 ? '  chain ×' + G.combo : ''), '#ffe9a8');
      burst(p.x, p.y, '#ffd76a', 12); sfx('pollen', G.combo);
      if (G.combo >= 8) award('pollen-chain');
    } else if (item.type === 'orchid') {
      G.items.delete(k); G.orchids++;
      G.score += Math.round(300 * mul);
      floater(p.x, p.y, 'MOON ORCHID +300', '#e6b8ff');
      log('A moon orchid, cold and luminous. +300', '#e6b8ff');
      burst(p.x, p.y, '#c99aff', 30); sfx('orchid'); award('orchid');
    } else if (item.type === 'key') {
      G.items.delete(k); G.keysHeld++; G.keysFound++;
      G.score += Math.round(100 * mul);
      floater(p.x, p.y, 'BRASS KEY', '#ffd76a');
      log(`Brass key found (${G.keysHeld} in hand). Somewhere, a gate waits.`, '#ffd76a');
      burst(p.x, p.y, '#ffd76a', 18); sfx('key');
      if (G.keysHeld >= 3) award('three-keys');
    } else if (item.type === 'oil') {
      G.items.delete(k); G.oil = 25;
      floater(p.x, p.y, 'LANTERN OIL — sight widened', '#ffb86a');
      log('Lantern oil: your light reaches further for a while.', '#ffb86a');
      sfx('oil'); updateVisibility();
    } else if (item.type === 'gear') {
      G.items.delete(k); G.hintsLeft++;
      G.score += Math.round(75 * mul);
      floater(p.x, p.y, 'SPARE GEAR — +1 hint', '#bfe8ff');
      log('A spare gear for the compass. +1 hint trail.', '#bfe8ff');
      sfx('gear');
    } else if (item.type === 'thorn') {
      G.items.delete(k);
      hurt('Thorn trap! The hedge bites back.', p.x, p.y);
      p.slow = 1.6;
    } else if (item.type === 'steam') {
      // standing on a vent when it erupts hurts; checked in update
    }
  }
  if (p.x === G.maze.exit[0] && p.y === G.maze.exit[1]) winLevel();
}
function hurt(msg, x, y) {
  const p = G.player;
  if (p.invuln > 0 || G.phase !== 'play') return;
  G.hearts--; G.hurt++; G.combo = 0; G.comboT = 0;
  p.invuln = 1.4; G.shake = 7; G.flash = 0.35;
  log(msg + `  (${Math.max(G.hearts, 0)} hearts left)`, '#ff9a8a');
  burst(x ?? p.x, y ?? p.y, '#ff8a7a', 20); sfx('hurt');
  if (G.hearts <= 0) {
    G.phase = 'dead';
    log('The vaults fold shut around Wren…', '#ff9a8a');
    sfx('dead');
  }
}
function useHint() {
  if (G.phase !== 'play') return;
  if (G.hintsLeft <= 0) { log('No hint trails left. Find a spare gear.', '#ffb08a'); sfx('locked'); return; }
  let { prev } = bfs(G.maze, G.player.x, G.player.y, blockedSet(true));
  let path = pathTo(prev, G.player.x, G.player.y, G.maze.exit[0], G.maze.exit[1]);
  let needsKey = false;
  if (!path) { // every route is gated: chart it anyway, warn about the key
    ({ prev } = bfs(G.maze, G.player.x, G.player.y, null));
    path = pathTo(prev, G.player.x, G.player.y, G.maze.exit[0], G.maze.exit[1]);
    needsKey = true;
  }
  if (!path) { log('The compass spins in the fog.', '#ffb08a'); sfx('locked'); return; }
  G.hintsLeft--; G.hintPath = path; G.hintT = 4;
  G.score = Math.max(0, G.score - 50);
  log(needsKey
    ? `Hint trail lit (${path.length - 1} steps) — but a vine gate bars it. Find its brass key. −50`
    : `Golden hint trail lit (${path.length - 1} steps to the Sun Gate). −50`, '#ffe9a8');
  sfx('hint');
}
function clickPath(tx, ty) {
  if (G.phase !== 'play') return;
  if (!G.explored.has(key2(tx, ty))) { log('That tile is unmapped — walk closer first.', '#ffb08a'); return; }
  const blocked = blockedSet(true);
  const { prev } = bfs(G.maze, G.player.x, G.player.y, blocked);
  const path = pathTo(prev, G.player.x, G.player.y, tx, ty);
  if (!path || path.length < 2) { if (!path) log('No mapped route there yet.', '#ffb08a'); return; }
  G.queue = path.slice(1);
  log(`Path charted: ${G.queue.length} steps.`, '#bfe8d2');
  sfx('click');
}
function winLevel() {
  if (G.phase !== 'play') return;
  const def = levelDef(), mul = diff().scoreMul;
  const timeBonus = Math.max(0, Math.round((def.par - G.timer) * 4 * mul));
  const mapBonus = Math.round(exploredPct() * 2 * mul);
  const heartBonus = G.hearts * Math.round(50 * mul);
  G.score += 500 * mul + timeBonus + mapBonus + heartBonus;
  const ratio = G.timer / def.par;
  const rating = ratio <= 0.75 && G.hurt === 0 ? 'S' : ratio <= 1 ? 'A' : ratio <= 1.5 ? 'B' : 'C';
  const stars = rating === 'S' || rating === 'A' ? 3 : rating === 'B' ? 2 : 1;
  G.winInfo = { time: G.timer, moves: G.moves, score: Math.round(G.score), rating, stars, timeBonus, mapBonus, heartBonus, explored: exploredPct() };
  G.phase = 'win';
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, G.level + 2));
  const prevBest = save.best[G.level];
  if (!prevBest || G.score > prevBest.score) save.best[G.level] = { time: Math.round(G.timer), score: Math.round(G.score), stars };
  save.campaign += Math.round(G.score);
  persist();
  if (G.hurt === 0) { award('untouched'); if (G.enemies.length) award('wasp-dodger'); }
  if (def.par - G.timer >= 30) award('swift');
  if (G.level >= 3) award('half-vaults');
  if (G.level === LEVELS.length - 1) award('sun-gate');
  log(`The Sun Gate opens. ${def.name} cleared in ${fmtTime(G.timer)} — rating ${rating}.`, '#ffe9a8');
  for (let i = 0; i < 5; i++) burst(G.maze.exit[0], G.maze.exit[1], ['#ffd76a', '#7fd08a', '#ffb8d8', '#bfe8ff', '#ffe9a8'][i], 34);
  sfx('win');
}
function burst(cx, cy, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = 0.6 + Math.random() * 2.4;
    G.particles.push({ x: cx + 0.5, y: cy + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8, life: 0.7 + Math.random() * 0.7, t: 0, color, r: 2 + Math.random() * 3.4, grav: 2.2 });
  }
}
function floater(cx, cy, text, color) {
  G.floaters.push({ x: cx + 0.5, y: cy, text, color, t: 0 });
}

// ---------------------------------------------------------------- audio
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slide, delay) {
  if (G.muted) return;
  const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
  g.gain.setValueAtTime(vol || 0.12, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function sfx(name, arg) {
  if (SHOT) return;
  switch (name) {
    case 'step': tone(180 + Math.random() * 60, 0.05, 'triangle', 0.03); break;
    case 'pollen': tone(660 * Math.pow(1.059, Math.min(arg || 1, 12)), 0.16, 'sine', 0.1); tone(990 * Math.pow(1.059, Math.min(arg || 1, 12)), 0.2, 'sine', 0.05, null, 0.04); break;
    case 'key': tone(880, 0.12, 'triangle', 0.12); tone(1318, 0.22, 'triangle', 0.12, null, 0.09); break;
    case 'gate': tone(196, 0.4, 'sawtooth', 0.06, 392); tone(523, 0.35, 'triangle', 0.1, null, 0.15); break;
    case 'locked': tone(140, 0.14, 'square', 0.06, 110); break;
    case 'hurt': tone(320, 0.25, 'sawtooth', 0.12, 90); break;
    case 'orchid': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'sine', 0.09, null, i * 0.08)); break;
    case 'oil': tone(440, 0.2, 'sine', 0.09, 660); break;
    case 'gear': tone(740, 0.1, 'square', 0.05); tone(988, 0.16, 'square', 0.05, null, 0.07); break;
    case 'hint': [784, 988, 1174].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, null, i * 0.06)); break;
    case 'click': tone(520, 0.06, 'triangle', 0.05); break;
    case 'achieve': [659, 880].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, null, i * 0.1)); break;
    case 'dead': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.18)); break;
    case 'win': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.42, 'triangle', 0.11, null, i * 0.13)); break;
    case 'steam': tone(1200, 0.3, 'sawtooth', 0.025, 2400); break;
  }
}

// ---------------------------------------------------------------- update
const keysDown = new Set();
let steamCycle = 0;
function update(dt) {
  G.tGlobal += dt;
  for (const t of G.toasts) t.t += dt;
  G.toasts = G.toasts.filter(t => t.t < 4.2);
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const f of G.floaters) f.t += dt;
  G.floaters = G.floaters.filter(f => f.t < 1.6);
  G.shake = Math.max(0, G.shake - dt * 22);
  G.flash = Math.max(0, G.flash - dt);
  if (G.phase !== 'play') return;

  if (G.started) G.timer += dt;
  if (G.oil > 0) { G.oil -= dt; if (G.oil <= 0) updateVisibility(); }
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
  if (G.hintT > 0) { G.hintT -= dt; if (G.hintT <= 0) G.hintPath = null; }
  const p = G.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.slow = Math.max(0, p.slow - dt);
  const sprinting = (keysDown.has('shift')) && G.stamina > 0.02;
  G.stamina = clamp(G.stamina + (sprinting && p.moveT < 1 ? -dt * 0.45 : dt * 0.3), 0, 1);

  // player movement (grid steps, smoothly tweened)
  if (p.moveT < 1) {
    const speed = (sprinting ? 11 : 7.2) * (p.slow > 0 ? 0.55 : 1);
    p.moveT = Math.min(1, p.moveT + dt * speed);
    p.px = lerp(p.fx, p.tx, p.moveT); p.py = lerp(p.fy, p.ty, p.moveT);
    if (p.moveT >= 1) { arriveCell(); sfx('step'); }
  } else {
    let dx = 0, dy = 0;
    if (keysDown.has('arrowleft') || keysDown.has('a')) dx = -1;
    else if (keysDown.has('arrowright') || keysDown.has('d')) dx = 1;
    else if (keysDown.has('arrowup') || keysDown.has('w')) dy = -1;
    else if (keysDown.has('arrowdown') || keysDown.has('s')) dy = 1;
    if (dx || dy) { G.queue = []; tryStep(dx, dy); }
    else if (G.queue.length) {
      const [nx, ny] = G.queue[0];
      if (Math.abs(nx - p.x) + Math.abs(ny - p.y) !== 1) G.queue = [];
      else if (tryStep(nx - p.x, ny - p.y)) G.queue.shift();
      else G.queue = [];
    }
  }

  // steam vents erupt on a 4s cycle (1s warning hiss, 1s eruption)
  steamCycle = (steamCycle + dt) % 4;
  if (steamCycle > 3 && steamCycle - dt <= 3) {
    const here = G.items.get(key2(p.x, p.y));
    if (here && here.type === 'steam') hurt('Steam vent eruption! Scalded leaves everywhere.', p.x, p.y);
    let anyVisible = false;
    for (const [k, it] of G.items) if (it.type === 'steam' && G.visible.has(k)) anyVisible = true;
    if (anyVisible) sfx('steam');
  }

  // clockwork wasps: chase within scent range, otherwise patrol
  for (const e of G.enemies) {
    e.wing += dt * 40;
    if (e.moveT < 1) {
      e.moveT = Math.min(1, e.moveT + dt * 4.6);
      e.px = lerp(e.fx, e.tx, e.moveT); e.py = lerp(e.fy, e.ty, e.moveT);
      if (e.moveT >= 1) { e.x = e.tx; e.y = e.ty; e.px = e.x; e.py = e.y; }
      continue;
    }
    e.tick -= dt * 1000;
    if (e.tick > 0) continue;
    e.tick = diff().waspMs * (0.85 + Math.random() * 0.3);
    const blocked = blockedSet(false);
    const toPlayer = bfs(G.maze, e.x, e.y, blocked);
    const dP = toPlayer.dist.get(key2(p.x, p.y));
    e.alert = (dP !== undefined && dP <= 7) ? 1 : Math.max(0, e.alert - 0.2);
    let next = null;
    if (e.alert && dP > 0) {
      const path = pathTo(toPlayer.prev, e.x, e.y, p.x, p.y);
      if (path && path.length > 1) next = path[1];
    }
    if (!next) {
      const opts = neighbours(G.maze, e.x, e.y, blocked);
      if (opts.length) next = opts[Math.floor(Math.random() * opts.length)];
    }
    if (next) { e.fx = e.x; e.fy = e.y; e.tx = next[0]; e.ty = next[1]; e.moveT = 0; }
    if (e.x === p.x && e.y === p.y) hurt('A clockwork wasp stings Wren!', e.x, e.y);
  }
  // wasp contact while tweening through the player's tile
  for (const e of G.enemies) {
    if (Math.hypot(e.px - p.px, e.py - p.py) < 0.42) hurt('A clockwork wasp stings Wren!', p.x, p.y);
  }
  updateCamera(dt);
}
function camTarget() {
  const p = G.player;
  const vw = VIEW.w / G.cell, vh = VIEW.h / G.cell;
  return {
    x: G.maze.w <= vw ? (G.maze.w - vw) / 2 : clamp(p.px + 0.5 - vw / 2, 0, G.maze.w - vw),
    y: G.maze.h <= vh ? (G.maze.h - vh) / 2 : clamp(p.py + 0.5 - vh / 2, 0, G.maze.h - vh),
  };
}
function snapCamera() { const t = camTarget(); G.cam.x = t.x; G.cam.y = t.y; }
function updateCamera(dt) {
  const { x: tx, y: ty } = camTarget();
  const k = Math.min(1, dt * 7);
  G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
}

// ---------------------------------------------------------------- drawing
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let scaleF = 1, offX = 0, offY = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  scaleF = Math.min(canvas.width / W, canvas.height / H);
  offX = (canvas.width - W * scaleF) / 2;
  offY = (canvas.height - H * scaleF) / 2;
}
addEventListener('resize', resize); resize();

function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color, align, weight, font) {
  ctx.font = `${weight || 600} ${size}px ${font || 'Georgia, "Times New Roman", serif'}`;
  ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
const cellPx = (cx) => VIEW.x + (cx - G.cam.x) * G.cell;
const cellPy = (cy) => VIEW.y + (cy - G.cam.y) * G.cell;

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#123a2c'); g.addColorStop(0.55, '#0d2a20'); g.addColorStop(1, '#081a13');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // glasshouse roof arcs + god rays
  ctx.save();
  ctx.strokeStyle = 'rgba(150,220,190,0.10)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(W / 2, 900, 480 + i * 130, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  const ray = ctx.createLinearGradient(200, 0, 700, H);
  ray.addColorStop(0, 'rgba(255,233,168,0.10)'); ray.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.fillStyle = ray;
  ctx.beginPath(); ctx.moveTo(240, 0); ctx.lineTo(520, 0); ctx.lineTo(900, H); ctx.lineTo(430, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(760, 0); ctx.lineTo(900, 0); ctx.lineTo(1240, H); ctx.lineTo(1010, H); ctx.closePath(); ctx.fill();
  ctx.restore();
  // drifting motes / falling petals
  for (let i = 0; i < 46; i++) {
    const hx = hash2(i, 7, BASE_SEED), hy = hash2(i, 13, BASE_SEED);
    const x = (hx * W + Math.sin(G.tGlobal * 0.4 + i) * 18 + W) % W;
    const y = ((hy + G.tGlobal * 0.008 * (0.5 + hx)) % 1) * H;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(255,184,216,0.5)' : 'rgba(255,233,168,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y, 2.6, 1.6, G.tGlobal + i, 0, TAU); ctx.fill();
  }
}

function drawTopBar() {
  ctx.fillStyle = 'rgba(6,24,17,0.88)'; ctx.fillRect(0, 0, W, 54);
  ctx.fillStyle = '#c98a4b'; ctx.fillRect(0, 54, W, 2);
  // sun emblem
  const ex = 34, ey = 27;
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(G.tGlobal * 0.15);
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13); ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#f4c542'; ctx.beginPath(); ctx.arc(ex, ey, 11, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1d5c4d'; ctx.beginPath(); ctx.arc(ex, ey, 5, 0, TAU); ctx.fill();
  text('VERDIGRIS VAULTS', 62, 20, 21, '#ffe9a8', 'left', 700);
  text('the clockwork conservatory maze', 63, 40, 12.5, '#9fd8bc', 'left', 500, 'Verdana, sans-serif');
  const def = levelDef();
  text(def.name, 470, 20, 17, '#eafff2', 'left', 700);
  text(`${def.w}×${def.h} hedge vault · par ${fmtTime(def.par)} · ${diff().name}`, 470, 40, 12, '#9fd8bc', 'left', 500, 'Verdana, sans-serif');
  // big timed-and-counted readout, always on screen
  const bx = 880;
  ctx.fillStyle = 'rgba(255,233,168,0.12)'; rr(bx, 7, 382, 40, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(244,197,66,0.55)'; ctx.lineWidth = 1.4; rr(bx, 7, 382, 40, 9); ctx.stroke();
  text('⏱ ' + fmtTime(G.timer), bx + 18, 27, 23, G.timer > def.par ? '#ffb08a' : '#ffe9a8', 'left', 700, 'Verdana, sans-serif');
  text('👣 ' + G.moves + ' steps', bx + 140, 27, 17, '#eafff2', 'left', 700, 'Verdana, sans-serif');
  text('★ ' + Math.round(G.score).toLocaleString('en-US'), bx + 268, 27, 17, '#ffd76a', 'left', 700, 'Verdana, sans-serif');
}

function drawMaze() {
  const def = levelDef(), maze = G.maze, cs = G.cell;
  ctx.save();
  rr(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14); ctx.clip();
  ctx.fillStyle = '#0a1f16'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const shX = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  const shY = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  ctx.translate(shX, shY);
  const x0 = Math.max(0, Math.floor(G.cam.x) - 1), x1 = Math.min(maze.w - 1, Math.ceil(G.cam.x + VIEW.w / cs) + 1);
  const y0 = Math.max(0, Math.floor(G.cam.y) - 1), y1 = Math.min(maze.h - 1, Math.ceil(G.cam.y + VIEW.h / cs) + 1);
  const hue = def.hue;

  // floor tiles (only where mapped; unmapped stays deep shade)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = key2(x, y);
    const px = cellPx(x), py = cellPy(y);
    const checker = (x + y) % 2 === 0;
    ctx.fillStyle = checker ? `hsl(${hue - 18},36%,${G.visible.has(k) ? 31 : 22}%)` : `hsl(${hue - 24},32%,${G.visible.has(k) ? 27 : 18}%)`;
    ctx.fillRect(px, py, cs + 1, cs + 1);
    // stone flecks + tiny sprouts, deterministic per tile
    const h1 = hash2(x, y, G.seed);
    if (h1 > 0.55) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath(); ctx.ellipse(px + cs * (0.25 + h1 * 0.5), py + cs * (0.3 + h1 * 0.4), 4.5, 2.6, h1 * 3, 0, TAU); ctx.fill();
    }
    if (h1 < 0.3 && G.visible.has(k)) {
      ctx.strokeStyle = `hsl(${hue},55%,42%)`; ctx.lineWidth = 1.6;
      const gx = px + cs * (0.2 + h1), gy = py + cs * 0.82;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx - 3, gy - 7, gx - 5, gy - 10);
      ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + 3, gy - 8, gx + 6, gy - 11); ctx.stroke();
    }
  }
  // start tile marker
  {
    const [sx, sy] = maze.start;
    if (G.explored.has(key2(sx, sy))) {
      ctx.fillStyle = 'rgba(191,232,255,0.2)';
      ctx.beginPath(); ctx.arc(cellPx(sx) + cs / 2, cellPy(sy) + cs / 2, cs * 0.34, 0, TAU); ctx.fill();
      text('⌂', cellPx(sx) + cs / 2, cellPy(sy) + cs / 2 + 1, cs * 0.44, '#bfe8ff', 'center', 700, 'Verdana, sans-serif');
    }
  }
  // hint trail
  if (G.hintPath && G.hintT > 0) {
    for (let i = 1; i < G.hintPath.length; i++) {
      const [hx, hy] = G.hintPath[i];
      const pulse = 0.55 + 0.45 * Math.sin(G.tGlobal * 6 - i * 0.55);
      ctx.fillStyle = `rgba(255,215,106,${0.35 + 0.5 * pulse})`;
      ctx.beginPath(); ctx.arc(cellPx(hx) + cs / 2, cellPy(hy) + cs / 2, 4.6 + 2.2 * pulse, 0, TAU); ctx.fill();
    }
  }
  // items
  for (const [k, item] of G.items) {
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (!G.visible.has(k) && item.type !== 'key') continue;
    if (!G.explored.has(k)) continue;
    drawItem(item, cellPx(x) + cs / 2, cellPy(y) + cs / 2, cs, G.visible.has(k));
  }
  // gates
  for (const [k, gate] of G.gates) {
    const [x, y] = k.split(',').map(Number);
    if (!G.explored.has(k)) continue;
    drawGate(x, y, gate.open, cs);
  }
  // exit — the Sun Gate, always marked
  drawExit(cs);
  // hedge walls
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = cellPx(x), py = cellPy(y), bits = maze.walls[y * maze.w + x];
    const dim = G.visible.has(key2(x, y)) ? 1 : 0.62;
    ctx.lineCap = 'round';
    const seg = (ax, ay, bx2, by2) => {
      ctx.strokeStyle = `hsla(${hue},48%,${13 * dim + 4}%,1)`; ctx.lineWidth = cs * 0.34;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke();
      ctx.strokeStyle = `hsla(${hue},58%,${30 * dim + 6}%,1)`; ctx.lineWidth = cs * 0.22;
      ctx.beginPath(); ctx.moveTo(ax, ay - 2); ctx.lineTo(bx2, by2 - 2); ctx.stroke();
      ctx.strokeStyle = `hsla(${hue + 14},65%,${42 * dim + 8}%,0.9)`; ctx.lineWidth = cs * 0.1;
      ctx.beginPath(); ctx.moveTo(ax, ay - cs * 0.07); ctx.lineTo(bx2, by2 - cs * 0.07); ctx.stroke();
      // leafy hedge blobs along the segment
      for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4, lx = lerp(ax, bx2, t), ly = lerp(ay, by2, t) - cs * 0.06;
        const lh = hash2(Math.round(lx), Math.round(ly), G.seed ^ 31);
        ctx.fillStyle = `hsla(${hue + lh * 26 - 8},58%,${(34 + lh * 16) * dim + 5}%,0.95)`;
        ctx.beginPath(); ctx.ellipse(lx + (lh - 0.5) * 6, ly, cs * (0.13 + lh * 0.07), cs * 0.1, lh * 3, 0, TAU); ctx.fill();
      }
    };
    if (bits & 1) seg(px, py, px + cs, py);
    if (bits & 8) seg(px, py, px, py + cs);
    if (y === maze.h - 1 && (bits & 4)) seg(px, py + cs, px + cs, py + cs);
    if (x === maze.w - 1 && (bits & 2)) seg(px + cs, py, px + cs, py + cs);
    // blossoms on the hedge, deterministic
    const hb = hash2(x * 3, y * 5, G.seed ^ 99);
    if (hb > 0.72 && (bits & 1) && G.visible.has(key2(x, y))) {
      const bx2 = px + cs * (0.2 + hb * 0.6), by2 = py - 3;
      ctx.fillStyle = hb > 0.9 ? '#ffb8d8' : '#ffe9a8';
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5; ctx.beginPath(); ctx.arc(bx2 + Math.cos(a) * 3.4, by2 + Math.sin(a) * 3.4, 2.7, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#c98a4b'; ctx.beginPath(); ctx.arc(bx2, by2, 2.2, 0, TAU); ctx.fill();
    }
  }
  // copper posts at wall corners
  for (let y = y0; y <= y1 + 1; y++) for (let x = x0; x <= x1 + 1; x++) {
    const near = [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]].some(([cx, cy]) =>
      cx >= 0 && cy >= 0 && cx < maze.w && cy < maze.h && G.explored.has(key2(cx, cy)));
    if (!near) continue;
    const px = cellPx(x), py = cellPy(y);
    ctx.fillStyle = '#8a5a30'; ctx.beginPath(); ctx.arc(px, py, 4.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e0a55e'; ctx.beginPath(); ctx.arc(px - 1.2, py - 1.4, 2.4, 0, TAU); ctx.fill();
  }
  // fog of war: unmapped = deep shade with faint hedge silhouettes
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = key2(x, y), px = cellPx(x), py = cellPy(y);
    if (!G.explored.has(k)) {
      ctx.fillStyle = 'rgba(4,18,12,0.80)'; ctx.fillRect(px - 1, py - 1, cs + 2, cs + 2);
      const hf = hash2(x, y, G.seed ^ 7);
      if (hf > 0.6) {
        ctx.fillStyle = 'rgba(90,160,120,0.10)';
        ctx.beginPath(); ctx.ellipse(px + cs * hf, py + cs * (1 - hf * 0.7), cs * 0.3, cs * 0.16, hf * 3, 0, TAU); ctx.fill();
      }
    } else if (!G.visible.has(k)) {
      ctx.fillStyle = 'rgba(4,18,12,0.34)'; ctx.fillRect(px - 1, py - 1, cs + 2, cs + 2);
    }
  }
  // lantern glow around Wren
  {
    const p = G.player;
    const gx = cellPx(p.px) + cs / 2, gy = cellPy(p.py) + cs / 2;
    const r = cs * (sightRadius() * 0.92);
    const glow = ctx.createRadialGradient(gx, gy, cs * 0.4, gx, gy, r);
    glow.addColorStop(0, 'rgba(255,214,120,0.20)'); glow.addColorStop(0.7, 'rgba(255,214,120,0.06)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow; ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  }
  // enemies (only when seen)
  for (const e of G.enemies) {
    if (!G.visible.has(key2(Math.round(e.px), Math.round(e.py)))) continue;
    drawWasp(e, cs);
  }
  drawPlayer(cs);
  // particles + floaters
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(cellPx(p.x - 0.5) + cs / 2, cellPy(p.y - 0.5) + cs / 2, p.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    ctx.globalAlpha = clamp(1.4 - f.t, 0, 1);
    text(f.text, cellPx(f.x - 0.5) + cs / 2, cellPy(f.y) - f.t * 34, 15, f.color, 'center', 700, 'Verdana, sans-serif');
  }
  ctx.globalAlpha = 1;
  // Sun Gate beacon arrow at the viewport edge
  drawBeacon(cs);
  // objective ribbon
  ctx.fillStyle = 'rgba(6,24,17,0.88)'; rr(VIEW.x + 14, VIEW.y + VIEW.h - 44, 528, 32, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(201,138,75,0.65)'; ctx.lineWidth = 1.4; rr(VIEW.x + 14, VIEW.y + VIEW.h - 44, 528, 32, 9); ctx.stroke();
  text('◎ Objective: reach the SUN GATE · 🗝 keys open vine gates · map fills as you walk',
    VIEW.x + 28, VIEW.y + VIEW.h - 27, 12.5, '#ffe9a8', 'left', 600, 'Verdana, sans-serif');
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,90,70,${G.flash * 0.55})`; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h); }
  ctx.restore();
  ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 2.4; rr(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,233,168,0.35)'; ctx.lineWidth = 1; rr(VIEW.x + 4, VIEW.y + 4, VIEW.w - 8, VIEW.h - 8, 11); ctx.stroke();
}

function drawItem(item, cx, cy, cs, visible) {
  const t = G.tGlobal, bob = Math.sin(t * 3 + (item.phase || 0)) * 2.4;
  ctx.save(); ctx.translate(cx, cy + (item.type === 'thorn' || item.type === 'steam' ? 0 : bob));
  ctx.globalAlpha = visible ? 1 : 0.75;
  if (item.type === 'pollen') {
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, cs * 0.42);
    glow.addColorStop(0, 'rgba(255,215,106,0.75)'); glow.addColorStop(1, 'rgba(255,215,106,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, cs * 0.42, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(0, 0, cs * 0.16, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(-2, -2, cs * 0.07, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.8)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + t; ctx.beginPath(); ctx.moveTo(Math.cos(a) * cs * 0.2, Math.sin(a) * cs * 0.2); ctx.lineTo(Math.cos(a) * cs * 0.27, Math.sin(a) * cs * 0.27); ctx.stroke(); }
  } else if (item.type === 'orchid') {
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, cs * 0.55);
    glow.addColorStop(0, 'rgba(201,154,255,0.65)'); glow.addColorStop(1, 'rgba(201,154,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, cs * 0.55, 0, TAU); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 - Math.PI / 2;
      ctx.fillStyle = i % 2 ? '#c99aff' : '#e6b8ff';
      ctx.beginPath(); ctx.ellipse(Math.cos(a) * cs * 0.2, Math.sin(a) * cs * 0.2, cs * 0.19, cs * 0.1, a, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#fff3ff'; ctx.beginPath(); ctx.arc(0, 0, cs * 0.1, 0, TAU); ctx.fill();
  } else if (item.type === 'key') {
    ctx.rotate(-0.6 + Math.sin(t * 2.4) * 0.12);
    ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(-cs * 0.16, 0, cs * 0.15, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-cs * 0.03, 0); ctx.lineTo(cs * 0.3, 0); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(cs * 0.18, 0); ctx.lineTo(cs * 0.18, cs * 0.14);
    ctx.moveTo(cs * 0.3, 0); ctx.lineTo(cs * 0.3, cs * 0.18); ctx.stroke();
    ctx.fillStyle = 'rgba(255,233,168,0.9)';
    ctx.beginPath(); ctx.arc(cs * 0.05, -cs * 0.22, 2.2, 0, TAU); ctx.fill();
  } else if (item.type === 'oil') {
    ctx.fillStyle = '#8a5a30'; rr(-cs * 0.13, -cs * 0.2, cs * 0.26, cs * 0.4, 5); ctx.fill();
    ctx.fillStyle = '#ffb86a'; rr(-cs * 0.09, -cs * 0.08, cs * 0.18, cs * 0.24, 4); ctx.fill();
    ctx.fillStyle = '#5c3a1e'; ctx.fillRect(-cs * 0.06, -cs * 0.3, cs * 0.12, cs * 0.12);
    const fl = 1 + Math.sin(t * 9) * 0.18;
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.ellipse(0, -cs * 0.38, 3.4 * fl, 6 * fl, 0, 0, TAU); ctx.fill();
  } else if (item.type === 'gear') {
    ctx.rotate(t * 0.8);
    ctx.fillStyle = '#b8c8d4';
    for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * TAU / 8); ctx.fillRect(-3, -cs * 0.3, 6, cs * 0.16); ctx.restore(); }
    ctx.beginPath(); ctx.arc(0, 0, cs * 0.22, 0, TAU); ctx.fill();
    ctx.fillStyle = '#33505e'; ctx.beginPath(); ctx.arc(0, 0, cs * 0.1, 0, TAU); ctx.fill();
  } else if (item.type === 'thorn') {
    ctx.strokeStyle = '#5e2a3a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.5;
      ctx.beginPath(); ctx.moveTo(0, cs * 0.3);
      ctx.quadraticCurveTo(Math.cos(a) * cs * 0.14, cs * 0.05, Math.cos(a) * cs * 0.3, cs * 0.3 + Math.sin(a) * cs * 0.52);
      ctx.stroke();
      ctx.fillStyle = '#d45a7a';
      ctx.beginPath(); ctx.arc(Math.cos(a) * cs * 0.3, cs * 0.3 + Math.sin(a) * cs * 0.52, 2.6, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(212,90,122,0.85)';
    text('!', 0, -cs * 0.34, 13, '#ffb8c8', 'center', 700, 'Verdana, sans-serif');
  } else if (item.type === 'steam') {
    ctx.fillStyle = '#6a7a82'; ctx.beginPath(); ctx.ellipse(0, cs * 0.22, cs * 0.3, cs * 0.13, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#46545c'; ctx.beginPath(); ctx.ellipse(0, cs * 0.2, cs * 0.2, cs * 0.08, 0, 0, TAU); ctx.fill();
    const warn = steamCycle > 2, erupt = steamCycle > 3;
    const puffs = erupt ? 7 : warn ? 4 : 2;
    for (let i = 0; i < puffs; i++) {
      const ph = (t * (erupt ? 2.4 : 1) + i / puffs) % 1;
      ctx.fillStyle = `rgba(230,245,250,${(erupt ? 0.75 : 0.4) * (1 - ph)})`;
      ctx.beginPath(); ctx.arc(Math.sin(i * 7 + t * 3) * 5, cs * 0.16 - ph * cs * (erupt ? 0.95 : 0.5), 4 + ph * (erupt ? 13 : 8), 0, TAU); ctx.fill();
    }
    if (warn && !erupt) text('!', 0, -cs * 0.36, 13, '#ffd76a', 'center', 700, 'Verdana, sans-serif');
  }
  ctx.restore();
}

function drawGate(x, y, open, cs) {
  const px = cellPx(x), py = cellPy(y), cx = px + cs / 2, cy = py + cs / 2;
  ctx.save();
  if (open) {
    ctx.strokeStyle = 'rgba(127,208,138,0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px + 4, py + cs - 5); ctx.quadraticCurveTo(cx, py + cs + 3, px + cs - 4, py + cs - 5); ctx.stroke();
    ctx.restore(); return;
  }
  ctx.fillStyle = 'rgba(20,50,32,0.55)'; ctx.fillRect(px + 2, py + 2, cs - 4, cs - 4);
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const vx = px + cs * (0.18 + i * 0.21);
    ctx.strokeStyle = i % 2 ? '#2e7a4a' : '#3f9a5c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(vx, py + 3);
    ctx.bezierCurveTo(vx + 7, py + cs * 0.35, vx - 7, py + cs * 0.65, vx + 3, py + cs - 3);
    ctx.stroke();
    ctx.fillStyle = '#57b877';
    ctx.beginPath(); ctx.ellipse(vx + 6, py + cs * (0.3 + (i % 2) * 0.35), 6, 3.4, 0.7, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(px + 3, py + cs * 0.3); ctx.lineTo(px + cs - 3, py + cs * 0.3);
  ctx.moveTo(px + 3, py + cs * 0.72); ctx.lineTo(px + cs - 3, py + cs * 0.72); ctx.stroke();
  // brass lock
  ctx.fillStyle = '#f4c542'; rr(cx - 9, cy - 4, 18, 15, 3); ctx.fill();
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(cx, cy - 4, 7, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#5c3a1e'; ctx.beginPath(); ctx.arc(cx, cy + 3, 3, 0, TAU); ctx.fill();
  ctx.fillRect(cx - 1.4, cy + 3, 2.8, 5);
  ctx.restore();
}

function drawExit(cs) {
  const [ex, ey] = G.maze.exit;
  const cx = cellPx(ex) + cs / 2, cy = cellPy(ey) + cs / 2, t = G.tGlobal;
  const onScreen = cx > VIEW.x - cs && cx < VIEW.x + VIEW.w + cs && cy > VIEW.y - cs && cy < VIEW.y + VIEW.h + cs;
  if (!onScreen) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cs * 1.5);
  glow.addColorStop(0, `rgba(255,215,106,${0.5 + 0.25 * pulse})`); glow.addColorStop(1, 'rgba(255,215,106,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, cs * 1.5, 0, TAU); ctx.fill();
  // arch
  ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - cs * 0.36, cy + cs * 0.44); ctx.lineTo(cx - cs * 0.36, cy - cs * 0.1);
  ctx.arc(cx, cy - cs * 0.1, cs * 0.36, Math.PI, 0);
  ctx.lineTo(cx + cs * 0.36, cy + cs * 0.44); ctx.stroke();
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cx - cs * 0.28, cy + cs * 0.44); ctx.lineTo(cx - cs * 0.28, cy - cs * 0.08);
  ctx.arc(cx, cy - cs * 0.08, cs * 0.28, Math.PI, 0);
  ctx.lineTo(cx + cs * 0.28, cy + cs * 0.44); ctx.stroke();
  // sun disc + rays
  ctx.save(); ctx.translate(cx, cy - cs * 0.08); ctx.rotate(t * 0.4);
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * cs * 0.17, Math.sin(a) * cs * 0.17); ctx.lineTo(Math.cos(a) * cs * 0.24, Math.sin(a) * cs * 0.24); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(cx, cy - cs * 0.08, cs * 0.15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(cx, cy - cs * 0.08, cs * 0.08, 0, TAU); ctx.fill();
  // steps
  ctx.fillStyle = 'rgba(255,233,168,0.75)';
  ctx.fillRect(cx - cs * 0.3, cy + cs * 0.34, cs * 0.6, 4);
  ctx.fillRect(cx - cs * 0.38, cy + cs * 0.43, cs * 0.76, 4);
  text('SUN GATE', cx, Math.max(cy - cs * 0.62, VIEW.y + 15), 12.5, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
}

function drawBeacon(cs) {
  const [ex, ey] = G.maze.exit;
  const cx = cellPx(ex) + cs / 2, cy = cellPy(ey) + cs / 2;
  const inside = cx > VIEW.x + 40 && cx < VIEW.x + VIEW.w - 40 && cy > VIEW.y + 40 && cy < VIEW.y + VIEW.h - 40;
  if (inside) return;
  const p = G.player;
  const px = cellPx(p.px) + cs / 2, py = cellPy(p.py) + cs / 2;
  const ang = Math.atan2(cy - py, cx - px);
  const bx = clamp(px + Math.cos(ang) * 9999, VIEW.x + 70, VIEW.x + VIEW.w - 70);
  const by = clamp(py + Math.sin(ang) * 9999, VIEW.y + 40, VIEW.y + VIEW.h - 40);
  const pulse = 0.6 + 0.4 * Math.sin(G.tGlobal * 4);
  ctx.save(); ctx.translate(bx, by);
  ctx.fillStyle = 'rgba(30,40,16,0.88)'; rr(-62, -17, 124, 34, 17); ctx.fill();
  ctx.strokeStyle = `rgba(244,197,66,${pulse})`; ctx.lineWidth = 2; rr(-62, -17, 124, 34, 17); ctx.stroke();
  ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(-44, 0, 6.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + G.tGlobal; ctx.beginPath(); ctx.moveTo(-44 + Math.cos(a) * 8.5, Math.sin(a) * 8.5); ctx.lineTo(-44 + Math.cos(a) * 11.5, Math.sin(a) * 11.5); ctx.stroke(); }
  text('SUN GATE', -2, 1, 11.5, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  ctx.save(); ctx.translate(46, 0); ctx.rotate(ang);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-4, -7); ctx.lineTo(-4, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawPlayer(cs) {
  const p = G.player;
  const cx = cellPx(p.px) + cs / 2, cy = cellPy(p.py) + cs / 2;
  const walking = p.moveT < 1;
  const bob = walking ? Math.abs(Math.sin(G.tGlobal * 16)) * 3 : Math.sin(G.tGlobal * 2.4) * 1.2;
  ctx.save(); ctx.translate(cx, cy);
  if (p.invuln > 0 && Math.floor(G.tGlobal * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  // shadow + keeper ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, cs * 0.36, cs * 0.26, cs * 0.1, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.85)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, cs * 0.36, cs * 0.3 + Math.sin(G.tGlobal * 4) * 1.6, cs * 0.12, 0, 0, TAU); ctx.stroke();
  ctx.translate(0, -bob);
  ctx.scale(p.dir, 1);
  // cloak
  ctx.fillStyle = '#1f7a68';
  ctx.beginPath(); ctx.moveTo(-cs * 0.2, cs * 0.34); ctx.quadraticCurveTo(-cs * 0.26, -cs * 0.05, -cs * 0.1, -cs * 0.18);
  ctx.lineTo(cs * 0.14, -cs * 0.18); ctx.quadraticCurveTo(cs * 0.24, cs * 0.05, cs * 0.2, cs * 0.34);
  ctx.quadraticCurveTo(0, cs * 0.26, -cs * 0.2, cs * 0.34); ctx.fill();
  ctx.fillStyle = '#2a9a82';
  ctx.beginPath(); ctx.moveTo(-cs * 0.12, cs * 0.32); ctx.quadraticCurveTo(-cs * 0.14, 0, -cs * 0.04, -cs * 0.16);
  ctx.lineTo(cs * 0.08, -cs * 0.16); ctx.quadraticCurveTo(cs * 0.14, cs * 0.1, cs * 0.12, cs * 0.32);
  ctx.quadraticCurveTo(0, cs * 0.25, -cs * 0.12, cs * 0.32); ctx.fill();
  // sash + satchel
  ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-cs * 0.12, -cs * 0.1); ctx.lineTo(cs * 0.14, cs * 0.18); ctx.stroke();
  ctx.fillStyle = '#8a5a30'; rr(-cs * 0.26, cs * 0.1, cs * 0.17, cs * 0.16, 3); ctx.fill();
  // head + wide keeper hat with sprout
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(cs * 0.02, -cs * 0.26, cs * 0.15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.arc(cs * 0.09, -cs * 0.27, 2.1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9a84e';
  ctx.beginPath(); ctx.ellipse(cs * 0.01, -cs * 0.36, cs * 0.3, cs * 0.09, -0.06, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c98a4b';
  ctx.beginPath(); ctx.ellipse(cs * 0.01, -cs * 0.4, cs * 0.16, cs * 0.13, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#57b877'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(cs * 0.1, -cs * 0.5); ctx.quadraticCurveTo(cs * 0.16, -cs * 0.62, cs * 0.24, -cs * 0.63); ctx.stroke();
  ctx.fillStyle = '#7fd08a'; ctx.beginPath(); ctx.ellipse(cs * 0.26, -cs * 0.63, 5, 3, 0.6, 0, TAU); ctx.fill();
  // lantern in hand
  const lx = cs * 0.3, ly = cs * 0.08 + Math.sin(G.tGlobal * 5) * 1.6;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, cs * 0.55);
  glow.addColorStop(0, 'rgba(255,214,120,0.8)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, cs * 0.55, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cs * 0.14, -cs * 0.02); ctx.lineTo(lx, ly - cs * 0.14); ctx.stroke();
  ctx.fillStyle = '#5c3a1e'; rr(lx - 6, ly - cs * 0.14, 12, cs * 0.3, 3); ctx.fill();
  ctx.fillStyle = '#ffd76a'; rr(lx - 3.6, ly - cs * 0.1, 7.2, cs * 0.2, 2); ctx.fill();
  ctx.restore();
  // name tag
  text('WREN', cx, cy - cs * 0.78, 10.5, 'rgba(234,255,242,0.92)', 'center', 700, 'Verdana, sans-serif');
}

function drawWasp(e, cs) {
  const cx = cellPx(e.px) + cs / 2, cy = cellPy(e.py) + cs / 2 + Math.sin(G.tGlobal * 6 + e.wing) * 3;
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(0, cs * 0.34, cs * 0.22, cs * 0.08, 0, 0, TAU); ctx.fill();
  const flap = Math.sin(e.wing) * 0.7;
  ctx.fillStyle = 'rgba(220,240,255,0.65)';
  ctx.beginPath(); ctx.ellipse(-cs * 0.16, -cs * 0.24, cs * 0.24, cs * 0.09, -0.6 - flap * 0.4, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cs * 0.16, -cs * 0.24, cs * 0.24, cs * 0.09, 0.6 + flap * 0.4, 0, TAU); ctx.fill();
  // brass body with stripes + gear
  ctx.fillStyle = '#d9a84e';
  ctx.beginPath(); ctx.ellipse(0, 0, cs * 0.26, cs * 0.2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a2a1a';
  for (const off of [-0.13, 0.02, 0.16]) ctx.fillRect(cs * off - 3, -cs * 0.18, 6, cs * 0.36);
  ctx.save(); ctx.translate(-cs * 0.02, -cs * 0.2); ctx.rotate(G.tGlobal * 3 + e.wing * 0.1);
  ctx.fillStyle = '#b8c8d4';
  for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate(i * TAU / 6); ctx.fillRect(-2, -8, 4, 5); ctx.restore(); }
  ctx.beginPath(); ctx.arc(0, 0, 5.4, 0, TAU); ctx.fill();
  ctx.restore();
  // head, eyes, stinger
  ctx.fillStyle = '#5c3a1e'; ctx.beginPath(); ctx.arc(cs * 0.28, -cs * 0.04, cs * 0.13, 0, TAU); ctx.fill();
  ctx.fillStyle = e.alert ? '#ff5a4a' : '#ffd76a';
  ctx.beginPath(); ctx.arc(cs * 0.33, -cs * 0.08, 2.8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8e8e8';
  ctx.beginPath(); ctx.moveTo(-cs * 0.26, 0); ctx.lineTo(-cs * 0.44, cs * 0.05); ctx.lineTo(-cs * 0.25, cs * 0.1); ctx.closePath(); ctx.fill();
  if (e.alert) text('!', 0, -cs * 0.52, 16, '#ff8a7a', 'center', 700, 'Verdana, sans-serif');
  ctx.restore();
}

// ---------------------------------------------------------------- right rail
function drawMinimap(x, y, w, h) {
  const maze = G.maze;
  ctx.fillStyle = 'rgba(6,24,17,0.92)'; rr(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 1.8; rr(x, y, w, h, 10); ctx.stroke();
  text('CARTOGRAPHER’S MAP', x + 12, y + 16, 12.5, '#ffe9a8', 'left', 700, 'Verdana, sans-serif');
  text(exploredPct() + '% mapped', x + w - 12, y + 16, 12.5, '#9fd8bc', 'right', 700, 'Verdana, sans-serif');
  const mx = x + 12, my = y + 30, mw = w - 24, mh = h - 42;
  const cw = mw / maze.w, ch = mh / maze.h;
  const hue = levelDef().hue;
  for (let cy = 0; cy < maze.h; cy++) for (let cx = 0; cx < maze.w; cx++) {
    const k = key2(cx, cy);
    const px = mx + cx * cw, py = my + cy * ch;
    if (!G.explored.has(k)) { ctx.fillStyle = 'rgba(20,44,32,0.85)'; }
    else if (G.visible.has(k)) ctx.fillStyle = `hsl(${hue},52%,40%)`;
    else ctx.fillStyle = `hsl(${hue},42%,26%)`;
    ctx.fillRect(px, py, cw + 0.6, ch + 0.6);
    if (G.explored.has(k)) {
      const bits = maze.walls[cy * maze.w + cx];
      ctx.fillStyle = 'rgba(8,30,20,0.95)';
      if (bits & 1) ctx.fillRect(px, py, cw + 0.6, 1.8);
      if (bits & 8) ctx.fillRect(px, py, 1.8, ch + 0.6);
      if (cy === maze.h - 1 && (bits & 4)) ctx.fillRect(px, py + ch - 1.8, cw + 0.6, 1.8);
      if (cx === maze.w - 1 && (bits & 2)) ctx.fillRect(px + cw - 1.8, py, 1.8, ch + 0.6);
    }
  }
  // hint path on map
  if (G.hintPath && G.hintT > 0) {
    ctx.fillStyle = '#ffd76a';
    for (const [hx, hy] of G.hintPath) { ctx.beginPath(); ctx.arc(mx + (hx + 0.5) * cw, my + (hy + 0.5) * ch, 2.4, 0, TAU); ctx.fill(); }
  }
  // mapped keys / orchids / gates
  for (const [k, item] of G.items) {
    if (!G.explored.has(k)) continue;
    const [ix, iy] = k.split(',').map(Number);
    if (item.type === 'key') { ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 3.4, 0, TAU); ctx.fill(); }
    if (item.type === 'orchid') { ctx.fillStyle = '#e6b8ff'; ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 3, 0, TAU); ctx.fill(); }
  }
  for (const [k, gate] of G.gates) {
    if (!G.explored.has(k)) continue;
    const [gx, gy] = k.split(',').map(Number);
    ctx.fillStyle = gate.open ? 'rgba(127,208,138,0.7)' : '#ff9a5a';
    ctx.fillRect(mx + gx * cw + 1.5, my + gy * ch + 1.5, cw - 3, ch - 3);
  }
  // Sun Gate marker — the way out, always marked
  const [ex, ey] = maze.exit;
  const sx = mx + (ex + 0.5) * cw, sy = my + (ey + 0.5) * ch;
  const pulse = 0.6 + 0.4 * Math.sin(G.tGlobal * 4);
  ctx.strokeStyle = `rgba(255,215,106,${pulse})`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, 8 + pulse * 3, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(sx, sy, 5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1.8;
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + G.tGlobal * 0.6; ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * 6.5, sy + Math.sin(a) * 6.5); ctx.lineTo(sx + Math.cos(a) * 9.5, sy + Math.sin(a) * 9.5); ctx.stroke(); }
  text('SUN GATE', clamp(sx, mx + 34, mx + mw - 34), clamp(sy + 17, my + 10, my + mh - 8), 10, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  // start + player
  const [stx, sty] = maze.start;
  ctx.fillStyle = '#bfe8ff'; ctx.beginPath(); ctx.arc(mx + (stx + 0.5) * cw, my + (sty + 0.5) * ch, 3.4, 0, TAU); ctx.fill();
  const p = G.player;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx + (p.px + 0.5) * cw, my + (p.py + 0.5) * ch, 4.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1f7a68'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(mx + (p.px + 0.5) * cw, my + (p.py + 0.5) * ch, 4.6, 0, TAU); ctx.stroke();
  for (const e of G.enemies) {
    if (!G.visible.has(key2(Math.round(e.px), Math.round(e.py)))) continue;
    ctx.fillStyle = '#ff8a7a'; ctx.beginPath(); ctx.arc(mx + (e.px + 0.5) * cw, my + (e.py + 0.5) * ch, 3.2, 0, TAU); ctx.fill();
  }
}

function statBox(x, y, w, label, value, color) {
  ctx.fillStyle = 'rgba(10,36,26,0.9)'; rr(x, y, w, 46, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(201,138,75,0.45)'; ctx.lineWidth = 1.2; rr(x, y, w, 46, 8); ctx.stroke();
  text(label, x + w / 2, y + 12, 10, '#9fd8bc', 'center', 700, 'Verdana, sans-serif');
  text(value, x + w / 2, y + 31, 17, color || '#eafff2', 'center', 700, 'Verdana, sans-serif');
}
function button(x, y, w, h, label, act, hot) {
  ctx.fillStyle = hot ? 'rgba(244,197,66,0.9)' : 'rgba(16,54,38,0.95)';
  rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = hot ? '#ffe9a8' : 'rgba(201,138,75,0.7)'; ctx.lineWidth = 1.5; rr(x, y, w, h, 8); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 0.5, 13, hot ? '#2a1e08' : '#eafff2', 'center', 700, 'Verdana, sans-serif');
  G.buttons.push({ x, y, w, h, act });
}

function drawPanel() {
  const x = PANEL.x, y = PANEL.y, w = PANEL.w;
  drawMinimap(x, y, w, 252);
  const def = levelDef();
  let cy = y + 262;
  const bw = (w - 16) / 3;
  statBox(x, cy, bw, '⏱ TIME / PAR', fmtTime(G.timer) + ' / ' + fmtTime(def.par), G.timer > def.par ? '#ffb08a' : '#ffe9a8');
  statBox(x + bw + 8, cy, bw, '👣 STEPS', String(G.moves), '#eafff2');
  statBox(x + (bw + 8) * 2, cy, bw, '★ SCORE', Math.round(G.score).toLocaleString('en-US'), '#ffd76a');
  cy += 54;
  statBox(x, cy, bw, '🗝 KEYS', G.keysHeld + ' held', G.keysHeld ? '#ffd76a' : '#eafff2');
  statBox(x + bw + 8, cy, bw, '✿ POLLEN', G.pollen + ' / ' + G.pollenTotal, '#ffe9a8');
  statBox(x + (bw + 8) * 2, cy, bw, '🗺 MAPPED', exploredPct() + '%', '#9fd8bc');
  cy += 54;
  // hearts / oil / stamina / combo strip
  ctx.fillStyle = 'rgba(10,36,26,0.9)'; rr(x, cy, w, 44, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(201,138,75,0.45)'; rr(x, cy, w, 44, 8); ctx.stroke();
  let hx = x + 14;
  for (let i = 0; i < G.maxHearts; i++) {
    text(i < G.hearts ? '♥' : '♡', hx + i * 21, cy + 15, 18, i < G.hearts ? '#ff8a9a' : 'rgba(255,138,154,0.35)', 'center', 700, 'Verdana, sans-serif');
  }
  text(G.oil > 0 ? `🪔 oil ${Math.ceil(G.oil)}s` : '🪔 lantern', x + 14, cy + 34, 11, G.oil > 0 ? '#ffb86a' : '#9fd8bc', 'left', 600, 'Verdana, sans-serif');
  // stamina bar
  const sbx = x + 128, sbw = 96;
  text('sprint', sbx, cy + 11, 10, '#9fd8bc', 'left', 700, 'Verdana, sans-serif');
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(sbx, cy + 18, sbw, 8, 4); ctx.fill();
  ctx.fillStyle = '#7fd08a'; rr(sbx, cy + 18, sbw * G.stamina, 8, 4); ctx.fill();
  if (G.combo > 1) text('chain ×' + G.combo, sbx, cy + 36, 11.5, '#ffd76a', 'left', 700, 'Verdana, sans-serif');
  text(`💡 hints ${G.hintsLeft}`, x + w - 14, cy + 14, 13, '#ffe9a8', 'right', 700, 'Verdana, sans-serif');
  text(`orchids ${G.orchids} · gates ${G.gatesOpened}/${def.keys}`, x + w - 14, cy + 34, 11, '#cfe8da', 'right', 600, 'Verdana, sans-serif');
  cy += 52;
  // keeper's log
  ctx.fillStyle = 'rgba(6,24,17,0.88)'; rr(x, cy, w, 92, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(201,138,75,0.4)'; rr(x, cy, w, 92, 8); ctx.stroke();
  text('KEEPER’S LOG', x + 12, cy + 13, 10.5, '#c98a4b', 'left', 700, 'Verdana, sans-serif');
  G.log.slice(0, 4).forEach((entry, i) => {
    ctx.globalAlpha = 1 - i * 0.18;
    wrapText(entry.msg, x + 12, cy + 30 + i * 16.5, w - 24, 12, entry.color);
  });
  ctx.globalAlpha = 1;
  cy += 100;
  const bw2 = (w - 24) / 4;
  button(x, cy, bw2, 34, '💡 Hint (H)', 'hint');
  button(x + bw2 + 8, cy, bw2, 34, '🗺 Map (Tab)', 'map');
  button(x + (bw2 + 8) * 2, cy, bw2, 34, G.phase === 'pause' ? '▶ Resume' : '⏸ Pause', 'pause');
  button(x + (bw2 + 8) * 3, cy, bw2, 34, '☰ Wings', 'menu');
  cy += 42;
  text('WASD/arrows walk · Shift sprint · click mapped tile to pathfind', x + w / 2, cy + 6, 11, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
  text('R restart · P pause · M ' + (G.muted ? 'unmute' : 'mute') + ' · reach the marked Sun Gate', x + w / 2, cy + 22, 11, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
}
function wrapText(str, x, y, maxW, size, color) {
  ctx.font = `500 ${size}px Verdana, sans-serif`;
  let line = str;
  while (ctx.measureText(line).width > maxW && line.length > 4) line = line.slice(0, -2);
  if (line !== str) line = line.trimEnd() + '…';
  text(line, x, y, size, color, 'left', 500, 'Verdana, sans-serif');
}

// ---------------------------------------------------------------- overlays
function panelBox(x, y, w, h) {
  ctx.fillStyle = 'rgba(7,28,20,0.94)'; rr(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 2.4; rr(x, y, w, h, 16); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,233,168,0.4)'; ctx.lineWidth = 1; rr(x + 6, y + 6, w - 12, h - 12, 12); ctx.stroke();
}
function drawMenu() {
  // menu floats over the live maze + map + HUD (all still visible)
  const x = 52, y = 92, w = 560, h = 572;
  panelBox(x, y, w, h);
  text('VERDIGRIS VAULTS', x + w / 2, y + 44, 40, '#ffe9a8', 'center', 700);
  text('the clockwork conservatory maze', x + w / 2, y + 74, 16, '#9fd8bc', 'center', 500);
  wrapText('Eight hedge wings re-grow at dawn. Walk the fog, fill your cartographer’s map,', x + w / 2 - 248, y + 104, 496, 13.5, '#eafff2');
  ctx.textAlign = 'center';
  text('take brass keys to vine gates, and reach the marked Sun Gate — timed, and counted.', x + w / 2, y + 122, 13.5, '#eafff2', 'center', 500, 'Verdana, sans-serif');
  // difficulty
  text('DIFFICULTY', x + 36, y + 156, 12, '#c98a4b', 'left', 700, 'Verdana, sans-serif');
  DIFFS.forEach((d, i) => {
    button(x + 36 + i * 168, y + 170, 158, 40, d.name, 'diff:' + i, G.diff === i);
  });
  text(diff().blurb + ` · score ×${diff().scoreMul} · ${diff().hearts} hearts · ${diff().hints} hints`, x + w / 2, y + 228, 12.5, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
  // wing select
  text('WINGS OF THE CONSERVATORY', x + 36, y + 262, 12, '#c98a4b', 'left', 700, 'Verdana, sans-serif');
  LEVELS.forEach((lv, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const bx = x + 36 + col * 252, by = y + 276 + row * 52;
    const locked = i >= save.unlocked;
    const best = save.best[i];
    ctx.fillStyle = G.level === i ? 'rgba(244,197,66,0.92)' : locked ? 'rgba(20,40,30,0.9)' : 'rgba(16,54,38,0.95)';
    rr(bx, by, 242, 44, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(201,138,75,0.7)'; rr(bx, by, 242, 44, 9); ctx.stroke();
    const fg = G.level === i ? '#2a1e08' : locked ? '#6a8a7a' : '#eafff2';
    text((locked ? '🔒 ' : '') + lv.name, bx + 12, by + 15, 13.5, fg, 'left', 700, 'Verdana, sans-serif');
    text(locked ? 'clear the wing before' : `${lv.w}×${lv.h} · par ${fmtTime(lv.par)}${best ? ' · best ' + fmtTime(best.time) + ' ' + '★'.repeat(best.stars) : ''}`,
      bx + 12, by + 33, 11, G.level === i ? '#5c4416' : '#9fd8bc', 'left', 500, 'Verdana, sans-serif');
    if (!locked) G.buttons.push({ x: bx, y: by, w: 242, h: 44, act: 'level:' + i });
  });
  button(x + 36, y + h - 64, 300, 46, '▶  ENTER THE VAULTS', 'start', true);
  const achCount = Object.keys(save.ach).length;
  text(`achievements ${achCount}/${ACHIEVEMENTS.length}`, x + w - 36, y + h - 48, 13, '#ffe9a8', 'right', 700, 'Verdana, sans-serif');
  text(`campaign ★ ${save.campaign.toLocaleString('en-US')}`, x + w - 36, y + h - 28, 12, '#9fd8bc', 'right', 500, 'Verdana, sans-serif');
}
function drawWin() {
  const info = G.winInfo; if (!info) return;
  const x = 120, y = 118, w = 640, h = 470;
  panelBox(x, y, w, h);
  const t = G.tGlobal;
  ctx.save(); ctx.translate(x + w / 2, y + 66); ctx.rotate(t * 0.3);
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); ctx.lineTo(Math.cos(a) * 42, Math.sin(a) * 42); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(x + w / 2, y + 66, 27, 0, TAU); ctx.fill();
  text(info.rating, x + w / 2, y + 68, 34, '#5c4416', 'center', 700);
  text('THE SUN GATE OPENS', x + w / 2, y + 128, 32, '#ffe9a8', 'center', 700);
  text(levelDef().name + ' cleared · keeper’s rating ' + info.rating, x + w / 2, y + 156, 15, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
  text('★'.repeat(info.stars) + '☆'.repeat(3 - info.stars), x + w / 2, y + 188, 30, '#ffd76a', 'center', 700, 'Verdana, sans-serif');
  const rows = [
    ['⏱ time', fmtTime(info.time) + '  (par ' + fmtTime(levelDef().par) + ')', 'time bonus +' + info.timeBonus],
    ['👣 steps', String(info.moves), 'map bonus +' + info.mapBonus],
    ['✿ pollen', G.pollen + ' / ' + G.pollenTotal + ' · orchids ' + G.orchids, 'hearts bonus +' + info.heartBonus],
    ['🗺 mapped', info.explored + '% of the wing', G.hurt === 0 ? 'unhurt — pristine' : G.hurt + ' hurts taken'],
    ['🗝 gates', G.gatesOpened + ' opened · ' + G.keysFound + ' keys found', diff().name + ' · score ×' + diff().scoreMul],
  ];
  rows.forEach((r, i) => {
    const ry = y + 224 + i * 32;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,233,168,0.07)'; rr(x + 40, ry - 15, w - 80, 30, 7); ctx.fill(); }
    text(r[0], x + 58, ry, 14.5, '#9fd8bc', 'left', 700, 'Verdana, sans-serif');
    text(r[1], x + 210, ry, 14.5, '#eafff2', 'left', 600, 'Verdana, sans-serif');
    text(r[2], x + w - 58, ry, 13, '#ffd76a', 'right', 600, 'Verdana, sans-serif');
  });
  text('SCORE  ' + info.score.toLocaleString('en-US'), x + w / 2, y + h - 92, 25, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  const last = G.level >= LEVELS.length - 1;
  button(x + 60, y + h - 62, 240, 44, last ? '☰  ALL WINGS' : '▶  NEXT WING', last ? 'menu' : 'next', true);
  button(x + w - 300, y + h - 62, 240, 44, '↻  REPLAY WING', 'restart');
}
function drawDead() {
  const x = 170, y = 190, w = 540, h = 300;
  panelBox(x, y, w, h);
  text('THE VAULTS FOLD SHUT', x + w / 2, y + 58, 30, '#ffb8a8', 'center', 700);
  text('Wren is pruned back to the Seedling Gallery door.', x + w / 2, y + 94, 14.5, '#cfe8da', 'center', 500, 'Verdana, sans-serif');
  text(`⏱ ${fmtTime(G.timer)} · 👣 ${G.moves} steps · 🗺 ${exploredPct()}% mapped · ★ ${Math.round(G.score).toLocaleString('en-US')}`,
    x + w / 2, y + 136, 16, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  text('The maze re-grows differently every attempt. The map remembers nothing —', x + w / 2, y + 172, 13, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
  text('but neither do the wasps.', x + w / 2, y + 192, 13, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
  button(x + 50, y + h - 70, 200, 44, '↻  TRY AGAIN', 'restart', true);
  button(x + w - 250, y + h - 70, 200, 44, '☰  WINGS', 'menu');
}
function drawMapOverlay() {
  ctx.fillStyle = 'rgba(4,16,11,0.72)'; ctx.fillRect(0, 54, W, H - 54);
  drawMinimap(240, 96, 800, 520);
  text('Tab / Esc to return · the Sun Gate is marked, the route is yours to chart', W / 2, 648, 14, '#ffe9a8', 'center', 600, 'Verdana, sans-serif');
}
function drawToasts() {
  G.toasts.slice(-2).forEach((t, i) => {
    const x = VIEW.x + VIEW.w - 396, y = VIEW.y + VIEW.h - 112 + i * 58;
    const a = clamp(Math.min(t.t * 3, (4.2 - t.t) * 2), 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(30,40,16,0.94)'; rr(x, y, 380, 50, 10); ctx.fill();
    ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 1.8; rr(x, y, 380, 50, 10); ctx.stroke();
    text('🏆 ' + t.title, x + 190, y + 17, 14.5, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
    text(t.sub, x + 190, y + 36, 12, '#cfe8da', 'center', 500, 'Verdana, sans-serif');
    ctx.globalAlpha = 1;
  });
}
function drawPause() {
  ctx.fillStyle = 'rgba(4,16,11,0.55)'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const x = VIEW.x + VIEW.w / 2 - 170, y = 280;
  panelBox(x, y, 340, 170);
  text('⏸ PAUSED', x + 170, y + 42, 28, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  text(`⏱ ${fmtTime(G.timer)} · 👣 ${G.moves} steps · ★ ${Math.round(G.score)}`, x + 170, y + 76, 14, '#cfe8da', 'center', 600, 'Verdana, sans-serif');
  button(x + 40, y + 100, 260, 44, '▶  RESUME (P)', 'pause', true);
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#081a13'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scaleF, 0, 0, scaleF, offX, offY);
  G.buttons = [];
  drawBackground();
  drawMaze();
  drawPanel();
  drawTopBar();
  if (G.phase === 'menu') drawMenu();
  else if (G.phase === 'win') drawWin();
  else if (G.phase === 'dead') drawDead();
  else if (G.phase === 'pause') drawPause();
  else if (G.phase === 'map') drawMapOverlay();
  drawToasts();
}

// ---------------------------------------------------------------- input
function doAction(act) {
  audio();
  if (act === 'hint') useHint();
  else if (act === 'map') { if (G.phase === 'play') { G.prevPhase = 'play'; G.phase = 'map'; } else if (G.phase === 'map') G.phase = 'play'; }
  else if (act === 'pause') { if (G.phase === 'play') G.phase = 'pause'; else if (G.phase === 'pause') G.phase = 'play'; }
  else if (act === 'menu') { G.phase = 'menu'; }
  else if (act === 'start') { startLevel(G.level, BASE_SEED + G.level * 7919 + Math.floor(Math.random() * 100000)); G.phase = 'play'; sfx('hint'); }
  else if (act === 'restart') { startLevel(G.level, BASE_SEED + G.level * 7919 + Math.floor(Math.random() * 100000)); G.phase = 'play'; }
  else if (act === 'next') { const n = Math.min(LEVELS.length - 1, G.level + 1); startLevel(n, BASE_SEED + n * 7919 + Math.floor(Math.random() * 100000)); G.phase = 'play'; }
  else if (act.startsWith('diff:')) { G.diff = +act.slice(5); startLevel(G.level, G.seed); }
  else if (act.startsWith('level:')) { const n = +act.slice(6); startLevel(n, BASE_SEED + n * 7919); }
}
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault();
  keysDown.add(k === ' ' ? 'space' : k);
  if (e.repeat) return;
  audio();
  if (k === 'm') { G.muted = !G.muted; log(G.muted ? 'Sound muted.' : 'Sound on.', '#9fd8bc'); }
  else if (k === 'h') useHint();
  else if (k === 'tab') doAction('map');
  else if (k === 'p' || k === 'escape') {
    if (G.phase === 'map') G.phase = 'play';
    else doAction('pause');
  }
  else if (k === 'r' && (G.phase === 'play' || G.phase === 'dead' || G.phase === 'win' || G.phase === 'pause')) doAction('restart');
  else if (k === 'enter' || k === ' ') {
    if (G.phase === 'menu') doAction('start');
    else if (G.phase === 'win') doAction(G.level >= LEVELS.length - 1 ? 'menu' : 'next');
    else if (G.phase === 'dead') doAction('restart');
  }
  else if (k >= '1' && k <= '3' && G.phase === 'menu') doAction('diff:' + (+k - 1));
});
addEventListener('keyup', (e) => keysDown.delete(e.key.toLowerCase() === ' ' ? 'space' : e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => {
  audio();
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) * (canvas.width / rect.width) - offX) / scaleF;
  const my = ((e.clientY - rect.top) * (canvas.height / rect.height) - offY) / scaleF;
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) { doAction(b.act); return; }
  }
  if (G.phase === 'play' && mx >= VIEW.x && mx <= VIEW.x + VIEW.w && my >= VIEW.y && my <= VIEW.y + VIEW.h) {
    const tx = Math.floor(G.cam.x + (mx - VIEW.x) / G.cell);
    const ty = Math.floor(G.cam.y + (my - VIEW.y) / G.cell);
    if (tx >= 0 && ty >= 0 && tx < G.maze.w && ty < G.maze.h) clickPath(tx, ty);
  }
});

// ---------------------------------------------------------------- staged shots
// Deterministic scenes for screenshots: real gameplay states reached by
// walking the true path, collecting, opening gates — then frozen mid-run
// with maze, Sun Gate marker, filling map and timer/steps all on screen.
function walkSolution(frac, collect) {
  const sol = G.maze.solution;
  const upto = clamp(Math.floor(sol.length * frac), 1, sol.length - 1);
  G.phase = 'play';
  for (let i = 1; i <= upto; i++) {
    const [x, y] = sol[i];
    const gate = G.gates.get(key2(x, y));
    if (gate && !gate.open) { gate.open = true; G.gatesOpened++; }
    G.player.x = x; G.player.y = y; G.player.px = x; G.player.py = y;
    G.player.fx = x; G.player.fy = y; G.player.tx = x; G.player.ty = y; G.player.moveT = 1;
    G.moves++;
    updateVisibility();
    if (collect) {
      // sweep nearby pollen/orchids/keys as a real run would
      for (const [k, item] of [...G.items]) {
        const [ix, iy] = k.split(',').map(Number);
        if (Math.abs(ix - x) + Math.abs(iy - y) <= 2 && G.visible.has(k)) {
          if (item.type === 'pollen') { G.items.delete(k); G.pollen++; G.score += 40; }
          else if (item.type === 'key') { G.items.delete(k); G.keysHeld++; G.keysFound++; G.score += 100; }
          else if (item.type === 'orchid') { G.items.delete(k); G.orchids++; G.score += 300; }
        }
      }
    }
  }
  // also chart some side branches so the map reads as filled-by-walking
  const { dist } = bfs(G.maze, G.player.x, G.player.y, blockedSet(false));
  for (const [k, d] of dist) if (d <= 9) G.explored.add(k);
  updateVisibility();
  snapCamera();
}
function stageShot(name) {
  if (name === 'cover') {
    G.diff = 1; startLevel(2, BASE_SEED + 2 * 7919);
    walkSolution(0.42, true);
    G.timer = 68; G.moves = 87; G.score += 1240; G.combo = 5; G.comboT = 3;
    G.hearts = 4; G.hintsLeft = 3; G.oil = 18;
    log('Pollen chain ×5 — the vaults hum.', '#ffd76a');
    log('A clockwork wasp has your scent…', '#ffb08a');
    if (G.enemies[0]) { const e = G.enemies[0]; e.x = clamp(G.player.x + 3, 0, G.maze.w - 1); e.y = clamp(G.player.y - 1, 0, G.maze.h - 1); G.explored.add(key2(e.x, e.y)); G.visible.add(key2(e.x, e.y)); e.px = e.x; e.py = e.y; e.alert = 1; }
    burst(G.player.x, G.player.y, '#ffd76a', 16);
  } else if (name === 'gate') {
    G.diff = 1; startLevel(4, BASE_SEED + 4 * 7919);
    walkSolution(0.55, true);
    G.timer = 121; G.moves = 164; G.score += 2180; G.keysHeld = Math.max(G.keysHeld, 1);
    G.hearts = 3; G.hurt = 1; G.hintsLeft = 2;
    // light the golden hint trail to the Sun Gate
    const { prev } = bfs(G.maze, G.player.x, G.player.y, blockedSet(true));
    G.hintPath = pathTo(prev, G.player.x, G.player.y, G.maze.exit[0], G.maze.exit[1]);
    G.hintT = 99;
    log('Golden hint trail lit — Sun Gate that way. −50', '#ffe9a8');
    log('Brass key in hand. A vine gate waits ahead.', '#ffd76a');
    G.enemies.slice(0, 2).forEach((e, i) => {
      e.x = clamp(G.player.x + (i ? -3 : 3), 0, G.maze.w - 1); e.y = clamp(G.player.y + (i ? 2 : -2), 0, G.maze.h - 1);
      e.px = e.x; e.py = e.y; e.alert = 1; G.explored.add(key2(e.x, e.y)); G.visible.add(key2(e.x, e.y));
    });
    burst(G.player.x, G.player.y, '#7fd08a', 14);
  } else if (name === 'deep') {
    G.diff = 2; startLevel(7, BASE_SEED + 7 * 7919);
    walkSolution(0.58, true);
    G.timer = 214; G.moves = 296; G.score += 4120; G.combo = 8; G.comboT = 3;
    G.hearts = 2; G.hurt = 1; G.hintsLeft = 1; G.oil = 12;
    log('Pollen chain ×8! The conservatory applauds in leaves.', '#ffd76a');
    log('Steam vents hiss — mind the brass grates.', '#ffb08a');
    G.enemies.slice(0, 3).forEach((e, i) => {
      e.x = clamp(G.player.x + [3, -3, 2][i], 0, G.maze.w - 1); e.y = clamp(G.player.y + [-2, 1, 3][i], 0, G.maze.h - 1);
      e.px = e.x; e.py = e.y; e.alert = 1; G.explored.add(key2(e.x, e.y)); G.visible.add(key2(e.x, e.y));
    });
    toast('Achievement — Pollen Chain ×8', 'chain eight pollen');
    burst(G.player.x, G.player.y, '#c99aff', 22);
  } else if (name === 'win') {
    G.diff = 1; startLevel(5, BASE_SEED + 5 * 7919);
    walkSolution(0.9, true);
    // step onto the Sun Gate for real
    const [ex, ey] = G.maze.exit;
    G.player.x = ex; G.player.y = ey; G.player.px = ex; G.player.py = ey;
    G.player.tx = ex; G.player.ty = ey; G.player.moveT = 1;
    G.timer = 132; G.moves = 231; G.score += 3260; G.hearts = 4; G.hurt = 0;
    const { dist } = bfs(G.maze, ex, ey, null);
    for (const [k, d] of dist) if (d <= 16) G.explored.add(k);
    updateVisibility(); snapCamera();
    G.phase = 'play';
    winLevel();
    G.toasts = G.toasts.slice(-1);
  }
  G.started = true;
  window.__shotReady = true;
}

// ---------------------------------------------------------------- boot
startLevel(0, BASE_SEED);
G.phase = 'menu';
// menu backdrop: a partly-charted first wing behind the panel
walkSolution(0.3, true);
G.timer = 47; G.moves = 58; G.score = 640;
G.phase = 'menu';
if (SHOT) stageShot(SHOT);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__verdigris = { G, startLevel, doAction, useHint, clickPath, exploredPct, LEVELS, DIFFS };
document.getElementById('status').textContent =
  'Verdigris Vaults loaded. WASD or arrows to walk, Shift to sprint, click a mapped tile to pathfind, H for a hint trail, Tab for the full map. Reach the marked Sun Gate.';
