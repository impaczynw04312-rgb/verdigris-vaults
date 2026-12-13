// Verdigris Vaults — the clockwork conservatory maze (v4).
// An original, complete maze game for the desktop browser: plain static
// files, no library, no network request, synthesized WebAudio only.
// Split by job: util.js (seeded RNG), maze.js (procedural generation,
// gates/keys, BFS scent), biomes.js (five wing palettes), upgrades.js
// (the sun-seed bench), audio.js (synth cues); this file is gameplay,
// rendering, HUD, menus and input.
//
// You are Wren, apprentice keeper of a clockwork glasshouse whose hedge
// corridors re-grow every dawn. Eight wings across five biomes — spring,
// copper autumn, drowned teal, night violet, sun gold — each a fresh
// procedural maze shown whole but veiled: uncharted hedges loom dim,
// and your cartographer's map fills in bright as you walk. A brass
// compass and edge beacon always mark the Sun Gate (the way out), never
// the route. Vine gates bar the true path and brass keys hide in dead
// ends reachable before each gate. Sun-seeds chain for combo score and
// bank between wings to buy lantern/boots/compass/heart upgrades;
// moon orchids, lantern oil and spare gears reward detours. Clockwork
// wasps patrol and chase by scent, the Brass Guardian hunts from wing
// V, thorn traps bite, steam vents erupt on a timer. Every run is timed
// against par and every step counted, ending in an S/A/B/C rating,
// stars and the upgrade bench. Campaign wing-select with saved stars,
// a daily-seed wing, three difficulties, seventeen achievements,
// click-to-pathfind, golden hint trails, full-map overlay, pause/help.
// v3: moon-portal pairs join distant corridors (step in, step out at
// the twin ring), Old Bramble the gardener waits mid-wing with a quest
// (gather seeds / chart the wing / find orchids) and pays score, a
// heart and banked seeds, twelve named relics hide three to a wing
// for the persistent herbarium album (C), and glasshouse weather turns
// every 30s — petal rain holds combos, sunbeams widen sight, mist
// thins it, pollen breeze refills stamina.
// v4: Pippa the Pruner-Bot, a clockwork rival gardener, races Wren
// through every wing along the true path — she prunes through vine
// gates, waits at sunbeam gates and rubber-bands against your progress;
// beat her to the Sun Gate for a race bonus. Sunbeam gates are timed
// walls of light across the true path with brass sun-switches that hold
// them open. The Conservatory Atlas (G) maps all eight wings as glass
// domes on a keeper's path with stars, records and unlock progression.
// WASD/arrows + Shift sprint + mouse · C herbarium album · G atlas.
'use strict';

import { TAU, clamp, lerp, hash2, fmtTime, key2 } from './util.js';
import { DIRS, neighbours, bfs, pathTo, buildLevel } from './maze.js';
import { biomeForWing } from './biomes.js';
import { UPGRADES, upgradeLevel, upgradeCost, buyUpgrade, applyUpgradeEffects, } from './upgrades.js';
import { createSfx } from './audio.js';
import { RELICS, WEATHERS, questFor, QUEST_REWARD } from './systems.js';
import { sunbeamOpen, sunbeamFlipIn, createRival, updateRival, rivalProgress, RACE_BONUS, ATLAS_NODES } from './race.js';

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
  ['portal', 'Moon Walker', 'step through a moon portal'],
  ['quest', 'Bramble’s Friend', 'finish a gardener quest'],
  ['relic', 'Relic Hunter', 'ink a relic into the album'],
  ['album-full', 'Herbarium Complete', 'collect all twelve relics'],
  ['rival', 'Out-Pruned Pippa', 'beat the rival gardener to the Sun Gate'],
  ['sunswitch', 'Sunbeam Tamer', 'hold a sunbeam gate open with its switch'],
  ['atlas', 'Atlas Keeper', 'clear all eight wings of the conservatory'],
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
save.seeds = save.seeds || 0;      // banked sun-seeds for the upgrade bench
save.upgrades = save.upgrades || {};
save.album = save.album || {};   // relic id -> true (herbarium)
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
  sightBonus: 0, speedMul: 1, daily: false,
  relicsFound: 0, portalCd: 0, quest: null, dialog: null,
  weatherIdx: 0, weatherT: 0,
  rival: null, sunbeams: new Map(), distToExit: new Map(), switchesPressed: 0, raceLead: 0,
  buttons: [],              // {x,y,w,h,label,act,hot}
};
const diff = () => DIFFS[G.diff];
const levelDef = () => LEVELS[G.level];

function startLevel(idx, seed) {
  G.level = idx;
  G.seed = seed ?? (BASE_SEED + idx * 7919 + Math.floor(Math.random() * 0)); // deterministic per seed param
  const built = buildLevel(LEVELS[idx], idx, G.seed, G.diff);
  G.maze = built.maze; G.gates = built.gates; G.items = built.items;
  G.enemies = built.enemies; G.pollenTotal = built.pollenTotal;
  G.sunbeams = built.sunbeams || new Map();
  G.distToExit = bfs(G.maze, G.maze.exit[0], G.maze.exit[1], null).dist;
  G.rival = createRival(G.maze.solution, LEVELS[idx].par, G.diff);
  G.switchesPressed = 0; G.raceLead = 0;
  const [sx, sy] = G.maze.start;
  Object.assign(G.player, { x: sx, y: sy, px: sx, py: sy, fx: sx, fy: sy, tx: sx, ty: sy, moveT: 1, dir: 1, face: 'E', invuln: 0, slow: 0 });
  G.queue = [];
  G.explored = new Set(); G.visible = new Set();
  G.keysHeld = 0;
  applyUpgradeEffects(G, save, diff()); // lantern/boots/compass/heart bench
  G.oil = 0; G.stamina = 1; G.timer = 0; G.moves = 0; G.score = 0;
  G.pollen = 0; G.orchids = 0; G.combo = 0; G.comboT = 0;
  G.hintPath = null; G.hintT = 0;
  G.hurt = 0; G.gatesOpened = 0; G.keysFound = 0; G.started = false;
  G.relicsFound = 0; G.portalCd = 0; G.dialog = null;
  G.quest = { ...questFor(idx, G.pollenTotal, LEVELS[idx].orchids), accepted: false, rewarded: false };
  G.weatherIdx = idx % WEATHERS.length; G.weatherT = 0;
  G.particles = []; G.floaters = []; G.winInfo = null; G.shake = 0; G.flash = 0;
  // The whole wing fits the viewport: the maze reads at a glance,
  // the Sun Gate is always in frame, fog veils only the uncharted.
  G.cell = Math.floor(Math.min(VIEW.w / LEVELS[idx].w, VIEW.h / LEVELS[idx].h));
  updateVisibility();
  snapCamera();
  log(`Wren enters ${LEVELS[idx].name} (${biomeForWing(idx).name}). The Sun Gate is marked.`, '#ffe9a8');
  if (G.enemies.some(e => e.kind === 'guardian')) log('The Brass Guardian hunts this wing — its scent is long.', '#ff9a8a');
  log(`${LEVELS[idx].keys} vine gate${LEVELS[idx].keys > 1 ? 's bar' : ' bars'} the true path. Brass keys hide in dead ends.`, '#bfe8d2');
  log(`🌱 Old Bramble waits in the hedges — quest: ${G.quest.label.toLowerCase()}.`, '#b8e8a8');
  log(`${weather().icon} ${weather().name}: ${weather().blurb}. Moon portals join distant corridors.`, '#bfe8ff');
  log(`⚙ Pippa the Pruner-Bot races you to the Sun Gate — beat her for ★${RACE_BONUS}. Sunbeam gates cycle; brass switches hold them open.`, '#ffb8e8');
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
const weather = () => WEATHERS[G.weatherIdx];
function sightRadius() {
  const w = weather().id;
  return Math.max(2.4, diff().sight + G.sightBonus + (G.oil > 0 ? 1.6 : 0)
    + (w === 'sunbeam' ? 0.9 : w === 'mist' ? -0.8 : 0));
}
function questProgress() {
  if (!G.quest) return 0;
  if (G.quest.kind === 'seeds') return Math.min(G.pollen, G.quest.target);
  if (G.quest.kind === 'map') return Math.min(exploredPct(), G.quest.target);
  return Math.min(G.orchids, G.quest.target);
}
const questDone = () => !!G.quest && questProgress() >= G.quest.target;
function talkToNpc() {
  const q = G.quest;
  if (!q) return;
  if (!q.accepted) {
    q.accepted = true;
    G.dialog = { title: '🌱 OLD BRAMBLE, GARDENER', t: 8,
      body: `“Wren! Mind the wasps. ${q.label} for me, then come back —`,
      sub: `reward: ★${QUEST_REWARD.score} · ♥ +1 · ✿ +${QUEST_REWARD.bankedSeeds} banked seeds. Portals? Step in, mind the dizzy.”` };
    log(`Quest accepted: ${q.label}. Return to Old Bramble when done.`, '#b8e8a8');
    sfx('talk');
  } else if (questDone() && !q.rewarded) {
    q.rewarded = true;
    const pts = Math.round(QUEST_REWARD.score * diff().scoreMul);
    G.score += pts;
    G.hearts = Math.min(G.maxHearts, G.hearts + QUEST_REWARD.hearts);
    save.seeds += QUEST_REWARD.bankedSeeds; persist();
    G.dialog = { title: '🌱 OLD BRAMBLE, GARDENER', t: 8,
      body: `“Splendid keeping! ${q.label} — done and dusted.`,
      sub: `★ +${pts} · ♥ restored · ✿ +${QUEST_REWARD.bankedSeeds} seeds banked. The vaults approve.”` };
    log(`Quest complete: ${q.label}. +${pts}, heart restored, seeds banked.`, '#b8e8a8');
    floater(G.player.x, G.player.y, 'QUEST ★ +' + pts, '#b8e8a8');
    burst(G.player.x, G.player.y, '#7fd08a', 30);
    sfx('quest'); award('quest');
  } else if (q.rewarded) {
    G.dialog = { title: '🌱 OLD BRAMBLE, GARDENER', t: 6,
      body: '“Sun Gate’s that way, keeper. Mind the Guardian’s crown.”',
      sub: 'Quest complete — the herbarium album (C) remembers your relics.' };
    sfx('talk');
  } else {
    G.dialog = { title: '🌱 OLD BRAMBLE, GARDENER', t: 7,
      body: `“${q.label} — you’re at ${questProgress()}/${q.target}. Keep going, Wren.”`,
      sub: `Reward on return: ★${QUEST_REWARD.score} · ♥ +1 · ✿ +${QUEST_REWARD.bankedSeeds} banked seeds.` };
    sfx('talk');
  }
}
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
  // closed sunbeam gates are walls of light — to Wren, wasps and paths
  for (const [k, beam] of G.sunbeams) if (!sunbeamOpen(beam, G.timer)) s.add(k);
  return s;
}
// Race progress 0..1 for Wren: BFS distance to the Sun Gate, normalised
// by the door-to-gate distance. Pippa's is her place along the solution.
function playerProgress() {
  const total = G.distToExit.get(key2(G.maze.start[0], G.maze.start[1])) || 1;
  const left = G.distToExit.get(key2(G.player.x, G.player.y));
  return left === undefined ? 0 : clamp(1 - left / total, 0, 1);
}
const pippaProgress = () => G.rival ? rivalProgress(G.rival, G.maze.solution) : 0;
function tryStep(dx, dy) {
  const p = G.player;
  if (p.moveT < 1) return false;
  const nx = p.x + dx, ny = p.y + dy;
  if (nx < 0 || ny < 0 || nx >= G.maze.w || ny >= G.maze.h) return false;
  const d = DIRS.find(dd => dd.dx === dx && dd.dy === dy);
  if (G.maze.walls[p.y * G.maze.w + p.x] & d.bit) { bump(); return false; }
  const beam = G.sunbeams.get(key2(nx, ny));
  if (beam && !sunbeamOpen(beam, G.timer)) {
    log(`A sunbeam gate bars the way — it turns in ${Math.ceil(sunbeamFlipIn(beam, G.timer))}s, or find its brass sun-switch.`, '#ffe9a8');
    sfx('beam'); bump(); return false;
  }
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
    } else if (item.type === 'relic') {
      G.items.delete(k); G.relicsFound++;
      const relic = RELICS.find(r => r.id === item.relic) || RELICS[0];
      const fresh = !save.album[relic.id];
      save.album[relic.id] = true; persist();
      const pts = Math.round(250 * mul);
      G.score += pts;
      floater(p.x, p.y, `${relic.icon} ${relic.name.toUpperCase()} +${pts}`, '#ffb8d8');
      log(`Relic found: ${relic.icon} ${relic.name} — ${relic.note}. Album ${Object.keys(save.album).length}/${RELICS.length}. +${pts}`, '#ffb8d8');
      burst(p.x, p.y, '#ffb8d8', 30); burst(p.x, p.y, '#ffd76a', 16);
      sfx('relic'); award('relic');
      if (fresh && Object.keys(save.album).length >= RELICS.length) award('album-full');
    } else if (item.type === 'portal') {
      if (G.portalCd <= 0 && item.twin) {
        const [tx2, ty2] = item.twin.split(',').map(Number);
        burst(p.x, p.y, item.pair ? '#c99aff' : '#7fe8d8', 34);
        p.x = tx2; p.y = ty2; p.px = tx2; p.py = ty2;
        p.fx = tx2; p.fy = ty2; p.tx = tx2; p.ty = ty2; p.moveT = 1;
        G.queue = []; G.portalCd = 2.5;
        G.score += Math.round(25 * mul);
        floater(tx2, ty2, 'MOON PORTAL', '#bfe8ff');
        log('Moon portal! The hedges fold — Wren steps out at the twin ring.', '#bfe8ff');
        burst(tx2, ty2, item.pair ? '#c99aff' : '#7fe8d8', 34);
        sfx('portal'); award('portal');
        updateVisibility();
      }
    } else if (item.type === 'npc') {
      talkToNpc();
    } else if (item.type === 'sunswitch') {
      const beam = G.sunbeams.get(item.link);
      if (beam) {
        const wasOpen = sunbeamOpen(beam, G.timer);
        beam.holdUntil = G.timer + 12;
        G.switchesPressed++;
        const pts = Math.round(75 * mul);
        G.score += pts;
        floater(p.x, p.y, `SUN-SWITCH — gate held open +${pts}`, '#ffe9a8');
        log(wasOpen ? 'Brass sun-switch pressed: the sunbeam gate holds open 12s.' : 'Brass sun-switch pressed: the sunbeam gate flares open for 12s!', '#ffe9a8');
        burst(p.x, p.y, '#ffd76a', 24);
        sfx('switch'); award('sunswitch');
      }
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
  const hintBlocked = blockedSet(true);
  for (const [k, it] of G.items) if (it.type === 'portal') hintBlocked.add(k); // hint routes walk, not teleport
  let { prev } = bfs(G.maze, G.player.x, G.player.y, hintBlocked);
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
  // click-paths walk the hedges; only step into a portal when it is the target
  for (const [k, it] of G.items) if (it.type === 'portal' && k !== key2(tx, ty)) blocked.add(k);
  const { prev } = bfs(G.maze, G.player.x, G.player.y, blocked);
  let path = pathTo(prev, G.player.x, G.player.y, tx, ty);
  if (!path) {
    // a closed sunbeam gate may be the only bar: chart up to the light
    // and wait there — it turns within seconds, or its switch holds it
    const noBeams = new Set([...blocked].filter(k => !G.sunbeams.has(k)));
    const retry = bfs(G.maze, G.player.x, G.player.y, noBeams);
    const full = pathTo(retry.prev, G.player.x, G.player.y, tx, ty);
    if (full) {
      const cut = full.findIndex(([x, y]) => { const b = G.sunbeams.get(key2(x, y)); return b && !sunbeamOpen(b, G.timer); });
      path = cut > 1 ? full.slice(0, cut) : null;
      if (path) log('☀ A sunbeam gate bars that route — path charted to the light. It turns soon; the brass switch holds it open.', '#ffe9a8');
    }
  }
  if (!path || path.length < 2) { if (!path) log('No mapped route there yet.', '#ffb08a'); return; }
  G.queue = path.slice(1);
  if (!G.log[0] || !G.log[0].msg.startsWith('☀')) log(`Path charted: ${G.queue.length} steps.`, '#bfe8d2');
  sfx('click');
}
function winLevel() {
  if (G.phase !== 'play') return;
  const def = levelDef(), mul = diff().scoreMul;
  const timeBonus = Math.max(0, Math.round((def.par - G.timer) * 4 * mul));
  const mapBonus = Math.round(exploredPct() * 2 * mul);
  const heartBonus = G.hearts * Math.round(50 * mul);
  const raceWon = !!(G.rival && !G.rival.finished);
  const raceBonus = raceWon ? Math.round(RACE_BONUS * mul) : 0;
  const raceMargin = G.rival && G.rival.finished
    ? Math.round(G.timer - G.rival.finishTime)
    : Math.round((1 - pippaProgress()) * def.par);
  G.score += 500 * mul + timeBonus + mapBonus + heartBonus + raceBonus;
  const ratio = G.timer / def.par;
  const rating = ratio <= 0.75 && G.hurt === 0 ? 'S' : ratio <= 1 ? 'A' : ratio <= 1.5 ? 'B' : 'C';
  const stars = rating === 'S' || rating === 'A' ? 3 : rating === 'B' ? 2 : 1;
  save.seeds += G.pollen; // sun-seeds bank for the upgrade bench
  G.winInfo = { time: G.timer, moves: G.moves, score: Math.round(G.score), rating, stars, timeBonus, mapBonus, heartBonus, raceBonus, raceWon, raceMargin, explored: exploredPct(), seedsBanked: G.pollen };
  G.phase = 'win';
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, G.level + 2));
  const prevBest = save.best[G.level];
  if (!prevBest || G.score > prevBest.score) save.best[G.level] = { time: Math.round(G.timer), score: Math.round(G.score), stars };
  save.campaign += Math.round(G.score);
  persist();
  if (G.hurt === 0) { award('untouched'); if (G.enemies.length) award('wasp-dodger'); }
  if (def.par - G.timer >= 30) award('swift');
  if (G.level >= 3) award('half-vaults');
  if (G.level === LEVELS.length - 1) { award('sun-gate'); award('atlas'); }
  if (raceWon) { award('rival'); sfx('racewin'); }
  log(`The Sun Gate opens. ${def.name} cleared in ${fmtTime(G.timer)} — rating ${rating}.`, '#ffe9a8');
  log(raceWon ? `⚙ You out-pruned Pippa (she was ${Math.round(pippaProgress() * 100)}% there) — race bonus +${raceBonus}!`
    : `⚙ Pippa beat you to the gate by ${raceMargin}s. The hedges remember.`, '#ffb8e8');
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
const { sfx, unlockAudio: audio } = createSfx(() => G.muted || !!SHOT);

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
  if (G.dialog) { G.dialog.t -= dt; if (G.dialog.t <= 0) G.dialog = null; }
  G.portalCd = Math.max(0, G.portalCd - dt);
  G.shake = Math.max(0, G.shake - dt * 22);
  G.flash = Math.max(0, G.flash - dt);
  if (G.phase !== 'play') return;

  if (G.started) G.timer += dt;
  if (G.oil > 0) { G.oil -= dt; if (G.oil <= 0) updateVisibility(); }
  if (G.comboT > 0) { G.comboT -= dt * (weather().id === 'petals' ? 0.5 : 1); if (G.comboT <= 0) G.combo = 0; }
  G.weatherT += dt;
  if (G.weatherT >= 30) {
    G.weatherT = 0;
    G.weatherIdx = (G.weatherIdx + 1) % WEATHERS.length;
    log(`${weather().icon} Weather turns: ${weather().name} — ${weather().blurb}.`, '#bfe8ff');
    sfx('weather'); updateVisibility();
  }
  if (G.hintT > 0) { G.hintT -= dt; if (G.hintT <= 0) G.hintPath = null; }
  const p = G.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.slow = Math.max(0, p.slow - dt);
  const sprinting = (keysDown.has('shift')) && G.stamina > 0.02;
  G.stamina = clamp(G.stamina + (sprinting && p.moveT < 1 ? -dt * 0.45 : dt * (weather().id === 'breeze' ? 0.65 : 0.3)), 0, 1);

  // player movement (grid steps, smoothly tweened)
  if (p.moveT < 1) {
    const speed = (sprinting ? 11 : 7.2) * G.speedMul * (p.slow > 0 ? 0.55 : 1);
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

  // Pippa the Pruner-Bot races the true path once Wren has started
  if (G.started && G.rival && !G.rival.finished) {
    updateRival(G.rival, G.maze.solution, dt, G.timer, playerProgress(), {
      gateAt: (k) => G.gates.get(k),
      sunbeamClosedAt: (k) => { const b = G.sunbeams.get(k); return !!b && !sunbeamOpen(b, G.timer); },
      onPrune: () => log('⚙ Pippa pauses to prune through a vine gate — your chance!', '#ffb8e8'),
      onFinish: () => { log('⚙ Pippa reached the Sun Gate first! Finish for the margin ledger.', '#ff9ad8'); sfx('rival'); },
    });
    const lead = playerProgress() - pippaProgress();
    if (lead > 0.04 && G.raceLead <= 0.04) log('⚙ You pull ahead of Pippa!', '#b8e8a8');
    if (lead < -0.04 && G.raceLead >= -0.04) log('⚙ Pippa pulls ahead — sprint, keeper!', '#ffb8e8');
    G.raceLead = lead;
  }

  // clockwork wasps: chase within scent range, otherwise patrol
  for (const e of G.enemies) {
    e.wing += dt * 40;
    if (e.moveT < 1) {
      e.moveT = Math.min(1, e.moveT + dt * (e.kind === 'guardian' ? 5.8 : 4.6));
      e.px = lerp(e.fx, e.tx, e.moveT); e.py = lerp(e.fy, e.ty, e.moveT);
      if (e.moveT >= 1) { e.x = e.tx; e.y = e.ty; e.px = e.x; e.py = e.y; }
      continue;
    }
    e.tick -= dt * 1000;
    if (e.tick > 0) continue;
    e.tick = diff().waspMs * (e.kind === 'guardian' ? 0.6 : 1) * (0.85 + Math.random() * 0.3);
    const blocked = blockedSet(false);
    const toPlayer = bfs(G.maze, e.x, e.y, blocked);
    const dP = toPlayer.dist.get(key2(p.x, p.y));
    e.alert = (dP !== undefined && dP <= (e.kind === 'guardian' ? 11 : 7)) ? 1 : Math.max(0, e.alert - 0.2);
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
    if (e.x === p.x && e.y === p.y) hurt(e.kind === 'guardian' ? 'The Brass Guardian strikes Wren!' : 'A clockwork wasp stings Wren!', e.x, e.y);
  }
  // wasp contact while tweening through the player's tile
  for (const e of G.enemies) {
    if (Math.hypot(e.px - p.px, e.py - p.py) < 0.42) hurt(e.kind === 'guardian' ? 'The Brass Guardian strikes Wren!' : 'A clockwork wasp stings Wren!', p.x, p.y);
  }
  updateCamera(dt);
}
function camTarget() {
  // Whole-wing framing: centre the maze in the viewport (cam goes
  // negative when the wing is smaller than the view at this cell size).
  const vw = VIEW.w / G.cell, vh = VIEW.h / G.cell;
  return { x: (G.maze.w - vw) / 2, y: (G.maze.h - vh) / 2 };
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
  g.addColorStop(0, '#1d5c44'); g.addColorStop(0.55, '#14402f'); g.addColorStop(1, '#0c2a1e');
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
  text(`${def.w}×${def.h} · ${biomeForWing(G.level).name} biome · par ${fmtTime(def.par)} · ${diff().name}${G.daily ? ' · ☀ DAILY SEED' : ''}`, 470, 40, 12, '#bfe8d2', 'left', 600, 'Verdana, sans-serif');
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
  ctx.fillStyle = '#123528'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const shX = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  const shY = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  ctx.translate(shX, shY);
  const x0 = Math.max(0, Math.floor(G.cam.x) - 1), x1 = Math.min(maze.w - 1, Math.ceil(G.cam.x + VIEW.w / cs) + 1);
  const y0 = Math.max(0, Math.floor(G.cam.y) - 1), y1 = Math.min(maze.h - 1, Math.ceil(G.cam.y + VIEW.h / cs) + 1);
  const biome = biomeForWing(G.level);
  const hue = biome.hedgeHue;

  // floor tiles (only where mapped; unmapped stays deep shade)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = key2(x, y);
    const px = cellPx(x), py = cellPy(y);
    const checker = (x + y) % 2 === 0;
    const fh = biome.floorHue;
    ctx.fillStyle = G.visible.has(k)
      ? (checker ? `hsl(${fh},62%,74%)` : `hsl(${fh},55%,66%)`)
      : G.explored.has(k)
        ? (checker ? `hsl(${fh},48%,58%)` : `hsl(${fh},42%,51%)`)
        : (checker ? `hsl(${fh},38%,50%)` : `hsl(${fh},32%,44%)`);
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
  // items (portals, relics and Old Bramble draw after the hedges, below)
  for (const [k, item] of G.items) {
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (['portal', 'relic', 'npc', 'sunswitch'].includes(item.type)) continue;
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
    const dim = G.visible.has(key2(x, y)) ? 1 : G.explored.has(key2(x, y)) ? 0.92 : 0.78;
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
      ctx.fillStyle = 'rgba(16,42,52,0.18)'; ctx.fillRect(px - 1, py - 1, cs + 2, cs + 2);
      const hf = hash2(x, y, G.seed ^ 7);
      if (hf > 0.6) {
        ctx.fillStyle = 'rgba(90,160,120,0.10)';
        ctx.beginPath(); ctx.ellipse(px + cs * hf, py + cs * (1 - hf * 0.7), cs * 0.3, cs * 0.16, hf * 3, 0, TAU); ctx.fill();
      }
    } else if (!G.visible.has(k)) {
      ctx.fillStyle = 'rgba(16,42,52,0.07)'; ctx.fillRect(px - 1, py - 1, cs + 2, cs + 2);
    }
  }
  // v3 landmarks over the hedges: moon portals, relics, Old Bramble
  for (const [k, item] of G.items) {
    if (!['portal', 'relic', 'npc', 'sunswitch'].includes(item.type)) continue;
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (!G.explored.has(k)) continue;
    if (item.type === 'npc' && !G.visible.has(k)) continue;
    drawItem(item, cellPx(x) + cs / 2, cellPy(y) + cs / 2, cs, G.visible.has(k));
  }
  // sunbeam gates over the hedges: walls of light must read at a glance
  for (const [k, beam] of G.sunbeams) {
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (G.explored.has(k)) drawSunbeam(x, y, beam, cs);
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
  drawRival(cs);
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
  drawWeather();
  // Sun Gate beacon arrow at the viewport edge
  drawBeacon(cs);
  drawDialog();
  // objective ribbon
  ctx.fillStyle = 'rgba(6,24,17,0.9)'; rr(VIEW.x + 14, VIEW.y + VIEW.h - 44, 772, 32, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(201,138,75,0.65)'; ctx.lineWidth = 1.4; rr(VIEW.x + 14, VIEW.y + VIEW.h - 44, 772, 32, 9); ctx.stroke();
  const qTxt = !G.quest ? '' : G.quest.rewarded ? ' · 🌱 quest done'
    : ` · 🌱 quest ${questProgress()}/${G.quest.target}${questDone() ? ' — return to Bramble!' : ''}`;
  const raceTxt = G.rival && G.rival.finished ? ' · ⚙ Pippa finished — chase the margin!'
    : ` · ⚙ race: you ${Math.round(playerProgress() * 100)}% vs Pippa ${Math.round(pippaProgress() * 100)}%`;
  text(`◎ Reach the SUN GATE${raceTxt}${qTxt} · ${weather().icon} ${weather().name}`,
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
    ctx.fillStyle = '#ffbe2e'; ctx.beginPath(); ctx.arc(0, 0, cs * 0.21, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#a86e00'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, cs * 0.21, 0, TAU); ctx.stroke();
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
  } else if (item.type === 'portal') {
    const col = item.pair ? '#c99aff' : '#4fe8d8';
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, cs * 0.72);
    glow.addColorStop(0, item.pair ? 'rgba(201,154,255,0.75)' : 'rgba(79,232,216,0.75)');
    glow.addColorStop(1, 'rgba(79,232,216,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, cs * 0.72, 0, TAU); ctx.fill();
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = col; ctx.lineWidth = 3.4 - ring * 0.7;
      ctx.globalAlpha = (visible ? 1 : 0.8) * (1 - ring * 0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0, cs * (0.4 - ring * 0.09), cs * (0.46 - ring * 0.09), 0,
        t * (1.6 + ring * 0.7) + ring, t * (1.6 + ring * 0.7) + ring + Math.PI * 1.55);
      ctx.stroke();
    }
    ctx.globalAlpha = visible ? 1 : 0.85;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, cs * 0.09, 0, TAU); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = t * 2.6 + i * TAU / 5;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(Math.cos(a) * cs * 0.34, Math.sin(a) * cs * 0.4, 2.6, 0, TAU); ctx.fill();
    }
    text(item.pair ? 'PORTAL B' : 'PORTAL A', 0, -cs * 0.62, 10.5, col, 'center', 700, 'Verdana, sans-serif');
  } else if (item.type === 'relic') {
    const relic = RELICS.find(r => r.id === item.relic) || RELICS[0];
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, cs * 0.6);
    glow.addColorStop(0, 'rgba(255,184,216,0.7)'); glow.addColorStop(1, 'rgba(255,184,216,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, cs * 0.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,184,216,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, cs * 0.3, cs * 0.3, cs * 0.11, 0, 0, TAU); ctx.stroke();
    text(relic.icon, 0, -cs * 0.04, cs * 0.58, '#ffffff', 'center', 400, 'Verdana, sans-serif');
    for (let i = 0; i < 4; i++) {
      const a = t * 3 + i * Math.PI / 2;
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(Math.cos(a) * cs * 0.36, Math.sin(a) * cs * 0.3, 2.2, 0, TAU); ctx.fill();
    }
    if (visible) text('RELIC', 0, -cs * 0.52, 9.5, '#ffb8d8', 'center', 700, 'Verdana, sans-serif');
  } else if (item.type === 'npc') {
    // Old Bramble: stooped gardener, white beard, watering can, quest mark
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(0, cs * 0.36, cs * 0.26, cs * 0.1, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(184,232,168,0.9)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(0, cs * 0.36, cs * 0.3, cs * 0.12, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#6a4a8a';
    ctx.beginPath(); ctx.moveTo(-cs * 0.2, cs * 0.34); ctx.quadraticCurveTo(-cs * 0.24, -cs * 0.08, -cs * 0.06, -cs * 0.2);
    ctx.lineTo(cs * 0.16, -cs * 0.2); ctx.quadraticCurveTo(cs * 0.24, cs * 0.08, cs * 0.2, cs * 0.34);
    ctx.quadraticCurveTo(0, cs * 0.26, -cs * 0.2, cs * 0.34); ctx.fill();
    ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(cs * 0.03, -cs * 0.3, cs * 0.14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4f0e6'; // beard
    ctx.beginPath(); ctx.moveTo(-cs * 0.08, -cs * 0.26); ctx.quadraticCurveTo(cs * 0.03, cs * 0.06, cs * 0.14, -cs * 0.26);
    ctx.quadraticCurveTo(cs * 0.03, -cs * 0.16, -cs * 0.08, -cs * 0.26); ctx.fill();
    ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.arc(cs * 0.08, -cs * 0.32, 1.9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a6a3a'; // floppy hat
    ctx.beginPath(); ctx.ellipse(cs * 0.02, -cs * 0.42, cs * 0.3, cs * 0.09, 0.1, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cs * 0.02, -cs * 0.46, cs * 0.15, cs * 0.12, 0, Math.PI, 0); ctx.fill();
    // watering can
    ctx.fillStyle = '#4fa8a0'; rr(cs * 0.2, cs * 0.08, cs * 0.2, cs * 0.18, 3); ctx.fill();
    ctx.strokeStyle = '#4fa8a0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cs * 0.4, cs * 0.14); ctx.lineTo(cs * 0.52, cs * 0.04); ctx.stroke();
    ctx.fillStyle = '#bfe8ff';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(cs * 0.54, cs * (0.1 + ((t * 2 + i / 3) % 1) * 0.22), 1.8, 0, TAU); ctx.fill(); }
    const mark = !G.quest || G.quest.rewarded ? '✓' : questDone() ? '?' : G.quest.accepted ? '…' : '!';
    ctx.fillStyle = mark === '!' || mark === '?' ? '#ffd76a' : 'rgba(184,232,168,0.95)';
    ctx.beginPath(); ctx.arc(cs * 0.3, -cs * 0.58 + Math.sin(t * 3.4) * 2, 10, 0, TAU); ctx.fill();
    text(mark, cs * 0.3, -cs * 0.57 + Math.sin(t * 3.4) * 2, 13, '#2a1e08', 'center', 700, 'Verdana, sans-serif');
    text('OLD BRAMBLE', 0, -cs * 0.8, 10, 'rgba(216,255,200,0.95)', 'center', 700, 'Verdana, sans-serif');
  } else if (item.type === 'sunswitch') {
    // brass sun dial plate: step on it to hold its sunbeam gate open
    const beam = G.sunbeams.get(item.link);
    const held = beam && G.timer < beam.holdUntil;
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, cs * 0.55);
    glow.addColorStop(0, held ? 'rgba(255,215,106,0.85)' : 'rgba(255,215,106,0.45)');
    glow.addColorStop(1, 'rgba(255,215,106,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, cs * 0.55, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a30'; ctx.beginPath(); ctx.arc(0, cs * 0.08, cs * 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = held ? '#ffd76a' : '#c98a4b'; ctx.beginPath(); ctx.arc(0, cs * 0.08, cs * 0.24, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(0, cs * 0.08); ctx.rotate(t * (held ? 2.2 : 0.5));
    ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 2.6;
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * cs * 0.1, Math.sin(a) * cs * 0.1); ctx.lineTo(Math.cos(a) * cs * 0.19, Math.sin(a) * cs * 0.19); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(0, cs * 0.08, cs * 0.08, 0, TAU); ctx.fill();
    if (visible) text(held ? 'HELD OPEN' : 'SUN-SWITCH', 0, -cs * 0.42, 9.5, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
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

function drawWeather() {
  const w = weather().id, t = G.tGlobal;
  ctx.save();
  if (w === 'petals') {
    for (let i = 0; i < 70; i++) {
      const hx = hash2(i, 21, BASE_SEED), hy = hash2(i, 33, BASE_SEED);
      const x = VIEW.x + ((hx + t * 0.014 * (0.5 + hx)) % 1) * VIEW.w + Math.sin(t * 1.6 + i * 2.1) * 16;
      const y = VIEW.y + ((hy + t * 0.03 * (0.6 + hy)) % 1) * VIEW.h;
      ctx.fillStyle = i % 3 ? 'rgba(255,184,216,0.75)' : 'rgba(255,233,168,0.8)';
      ctx.beginPath(); ctx.ellipse(x, y, 4.6, 2.7, t * 1.8 + i, 0, TAU); ctx.fill();
    }
  } else if (w === 'sunbeam') {
    for (let i = 0; i < 4; i++) {
      const bx = VIEW.x + 90 + i * 230 + Math.sin(t * 0.5 + i) * 24;
      const grad = ctx.createLinearGradient(bx, VIEW.y, bx + 210, VIEW.y + VIEW.h);
      grad.addColorStop(0, 'rgba(255,233,168,0.20)'); grad.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(bx, VIEW.y); ctx.lineTo(bx + 86, VIEW.y);
      ctx.lineTo(bx + 300, VIEW.y + VIEW.h); ctx.lineTo(bx + 180, VIEW.y + VIEW.h);
      ctx.closePath(); ctx.fill();
    }
  } else if (w === 'mist') {
    for (let i = 0; i < 26; i++) {
      const hx = hash2(i, 41, BASE_SEED), hy = hash2(i, 53, BASE_SEED);
      const x = VIEW.x + ((hx + t * 0.008) % 1.15 - 0.07) * VIEW.w;
      const y = VIEW.y + hy * VIEW.h;
      const grad = ctx.createRadialGradient(x, y, 4, x, y, 95);
      grad.addColorStop(0, 'rgba(235,248,250,0.20)'); grad.addColorStop(1, 'rgba(235,248,250,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.ellipse(x, y, 110, 42, 0, 0, TAU); ctx.fill();
    }
  } else { // pollen breeze: streaks + drifting gold motes
    ctx.strokeStyle = 'rgba(216,255,200,0.4)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 30; i++) {
      const hx = hash2(i, 61, BASE_SEED), hy = hash2(i, 71, BASE_SEED);
      const x = VIEW.x + ((hx + t * 0.09 * (0.7 + hx)) % 1) * VIEW.w;
      const y = VIEW.y + hy * VIEW.h + Math.sin(t * 2 + i) * 8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 26, y - 7, x + 54, y + 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,215,106,0.8)';
      ctx.beginPath(); ctx.arc(x + 58, y + 2, 2.4, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}
function drawDialog() {
  if (!G.dialog) return;
  const x = VIEW.x + 14, y = VIEW.y + VIEW.h - 140, w = 600, h = 86;
  ctx.fillStyle = 'rgba(10,36,24,0.95)'; rr(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = '#7fd08a'; ctx.lineWidth = 2; rr(x, y, w, h, 12); ctx.stroke();
  // Bramble portrait
  ctx.fillStyle = '#1d5c44'; ctx.beginPath(); ctx.arc(x + 44, y + h / 2, 32, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + 44, y + h / 2, 32, 0, TAU); ctx.stroke();
  text('🧙', x + 44, y + h / 2 + 2, 38, '#ffffff', 'center', 400, 'Verdana, sans-serif');
  text(G.dialog.title, x + 92, y + 20, 13.5, '#b8e8a8', 'left', 700, 'Verdana, sans-serif');
  text(G.dialog.body, x + 92, y + 44, 13.5, '#eafff2', 'left', 600, 'Verdana, sans-serif');
  text(G.dialog.sub, x + 92, y + 66, 12, '#ffe9a8', 'left', 500, 'Verdana, sans-serif');
}
// A sunbeam gate: a wall of timed light. Closed = solid gold rays with
// countdown pips; open = a faint shimmer you can walk through; the last
// second before it shuts flashes as a warning.
function drawSunbeam(x, y, beam, cs) {
  const px = cellPx(x), py = cellPy(y), cx = px + cs / 2, cy = py + cs / 2, t = G.tGlobal;
  const open = sunbeamOpen(beam, G.timer);
  const flip = sunbeamFlipIn(beam, G.timer);
  const warn = open && flip < 1 && G.timer >= beam.holdUntil;
  ctx.save();
  // brass posts either side
  for (const sx of [px + 3, px + cs - 3]) {
    ctx.fillStyle = '#8a5a30'; rr(sx - 3, py + 2, 6, cs - 4, 3); ctx.fill();
    ctx.fillStyle = '#f4c542'; ctx.beginPath(); ctx.arc(sx, py + 5, 4, 0, TAU); ctx.fill();
  }
  if (open) {
    ctx.fillStyle = warn && Math.floor(t * 8) % 2 ? 'rgba(255,160,80,0.34)' : 'rgba(255,233,168,0.16)';
    ctx.fillRect(px + 5, py + 3, cs - 10, cs - 6);
    ctx.strokeStyle = 'rgba(255,215,106,0.5)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(cx, py + 4); ctx.lineTo(cx, py + cs - 4); ctx.stroke();
    ctx.setLineDash([]);
  } else {
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cs * 0.85);
    glow.addColorStop(0, 'rgba(255,215,106,0.55)'); glow.addColorStop(1, 'rgba(255,215,106,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, cs * 0.85, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,60,0.42)'; ctx.fillRect(px + 5, py + 3, cs - 10, cs - 6);
    for (let i = 0; i < 6; i++) {
      const rx = px + cs * (0.16 + i * 0.135);
      ctx.strokeStyle = i % 2 ? '#ffd76a' : '#fff3c4'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(rx, py + 4 + Math.sin(t * 9 + i * 2) * 2);
      ctx.lineTo(rx + Math.sin(t * 7 + i) * 3, py + cs - 4); ctx.stroke();
    }
    // sun disc at the heart of the light wall
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(cx, cy, cs * 0.16, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(cx, cy, cs * 0.09, 0, TAU); ctx.fill();
  }
  // countdown pips: seconds until the light turns
  const pips = Math.ceil(flip);
  for (let i = 0; i < Math.min(pips, 6); i++) {
    ctx.fillStyle = open ? 'rgba(127,208,138,0.95)' : '#ffd76a';
    ctx.beginPath(); ctx.arc(cx - 15 + i * 6, py - 4, 2.2, 0, TAU); ctx.fill();
  }
  text(open ? (G.timer < beam.holdUntil ? 'SUNBEAM HELD' : 'SUNBEAM OPEN') : 'SUNBEAM GATE',
    cx, py + cs + 9, 9.5, open ? '#b8e8a8' : '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  ctx.restore();
}

// Pippa the Pruner-Bot: magenta clockwork gardener with shears and a
// wind-up key, racing the true path. Drawn when her tile is charted;
// the cartographer's map always tracks her.
function drawRival(cs) {
  const r = G.rival;
  if (!r || r.finished) return;
  if (!G.explored.has(key2(Math.round(r.px), Math.round(r.py)))) return;
  const cx = cellPx(r.px) + cs / 2, cy = cellPy(r.py) + cs / 2;
  const bob = Math.abs(Math.sin(r.bob * 10)) * 2.6;
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, cs * 0.36, cs * 0.26, cs * 0.1, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,122,200,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, cs * 0.36, cs * 0.31 + Math.sin(G.tGlobal * 5) * 1.6, cs * 0.12, 0, 0, TAU); ctx.stroke();
  ctx.translate(0, -bob);
  // magenta cloak + brass trim
  ctx.fillStyle = '#a83a78';
  ctx.beginPath(); ctx.moveTo(-cs * 0.2, cs * 0.34); ctx.quadraticCurveTo(-cs * 0.27, -cs * 0.05, -cs * 0.1, -cs * 0.18);
  ctx.lineTo(cs * 0.14, -cs * 0.18); ctx.quadraticCurveTo(cs * 0.25, cs * 0.05, cs * 0.2, cs * 0.34);
  ctx.quadraticCurveTo(0, cs * 0.26, -cs * 0.2, cs * 0.34); ctx.fill();
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-cs * 0.14, cs * 0.3); ctx.quadraticCurveTo(0, cs * 0.22, cs * 0.14, cs * 0.3); ctx.stroke();
  // clockwork head: brass dome, gear eye, wind-up key spinning
  ctx.fillStyle = '#e8b8d8'; ctx.beginPath(); ctx.arc(cs * 0.02, -cs * 0.26, cs * 0.15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9a84e';
  ctx.beginPath(); ctx.ellipse(cs * 0.01, -cs * 0.37, cs * 0.17, cs * 0.13, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#7a2a58'; ctx.beginPath(); ctx.arc(cs * 0.09, -cs * 0.27, 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff7ac8'; ctx.beginPath(); ctx.arc(cs * 0.09, -cs * 0.27, 1.2, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(-cs * 0.2, -cs * 0.34); ctx.rotate(r.bob * 6);
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-cs * 0.14, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(-cs * 0.19, -cs * 0.06, cs * 0.06, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(-cs * 0.19, cs * 0.06, cs * 0.06, 0, TAU); ctx.stroke();
  ctx.restore();
  // shears, snipping as she runs
  const snip = Math.sin(r.bob * 14) * 0.35;
  ctx.strokeStyle = '#d8e4ea'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cs * 0.18, cs * 0.06); ctx.lineTo(cs * 0.42, cs * 0.06 - Math.sin(snip) * cs * 0.16); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cs * 0.18, cs * 0.14); ctx.lineTo(cs * 0.42, cs * 0.14 + Math.sin(snip) * cs * 0.16); ctx.stroke();
  ctx.fillStyle = '#f4c542'; ctx.beginPath(); ctx.arc(cs * 0.2, cs * 0.1, 3, 0, TAU); ctx.fill();
  if (r.wait > 0) text('✂ pruning…', 0, -cs * 0.62, 10, '#ffb8e8', 'center', 700, 'Verdana, sans-serif');
  ctx.restore();
  text('⚙ PIPPA', cx, cy - cs * 0.8, 10.5, 'rgba(255,184,232,0.95)', 'center', 700, 'Verdana, sans-serif');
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
  text('SUN GATE', clamp(cx, VIEW.x + 44, VIEW.x + VIEW.w - 44), cy - cs * 0.62 < VIEW.y + 14 ? cy + cs * 0.72 : cy - cs * 0.62, 12.5, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
}

function drawBeacon(cs) {
  const [ex, ey] = G.maze.exit;
  const cx = cellPx(ex) + cs / 2, cy = cellPy(ey) + cs / 2;
  const inside = cx > VIEW.x && cx < VIEW.x + VIEW.w && cy > VIEW.y && cy < VIEW.y + VIEW.h;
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
  const guardian = e.kind === 'guardian';
  const cx = cellPx(e.px) + cs / 2, cy = cellPy(e.py) + cs / 2 + Math.sin(G.tGlobal * 6 + e.wing) * 3;
  ctx.save(); ctx.translate(cx, cy);
  if (guardian) {
    ctx.scale(1.55, 1.55);
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, cs * 0.8);
    halo.addColorStop(0, 'rgba(255,90,74,0.4)'); halo.addColorStop(1, 'rgba(255,90,74,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, cs * 0.8, 0, TAU); ctx.fill();
  }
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
  if (guardian) { // brass crown
    ctx.fillStyle = '#f4c542';
    ctx.beginPath();
    ctx.moveTo(-cs * 0.2, -cs * 0.34); ctx.lineTo(-cs * 0.2, -cs * 0.52); ctx.lineTo(-cs * 0.07, -cs * 0.4);
    ctx.lineTo(0, -cs * 0.56); ctx.lineTo(cs * 0.07, -cs * 0.4); ctx.lineTo(cs * 0.2, -cs * 0.52);
    ctx.lineTo(cs * 0.2, -cs * 0.34); ctx.closePath(); ctx.fill();
  }
  if (e.alert) text('!', 0, -cs * 0.52, 16, '#ff8a7a', 'center', 700, 'Verdana, sans-serif');
  ctx.restore();
  if (guardian) text('⚜ GUARDIAN', cx, cy - cs * 1.02, 11, '#ffb8a8', 'center', 700, 'Verdana, sans-serif');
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
  const hue = biomeForWing(G.level).hedgeHue;
  for (let cy = 0; cy < maze.h; cy++) for (let cx = 0; cx < maze.w; cx++) {
    const k = key2(cx, cy);
    const px = mx + cx * cw, py = my + cy * ch;
    if (!G.explored.has(k)) { ctx.fillStyle = `hsl(${hue},24%,30%)`; }
    else if (G.visible.has(k)) ctx.fillStyle = `hsl(${biomeForWing(G.level).floorHue},70%,68%)`;
    else ctx.fillStyle = `hsl(${biomeForWing(G.level).floorHue},52%,50%)`;
    ctx.fillRect(px, py, cw + 0.6, ch + 0.6);
    if (true) {
      const bits = maze.walls[cy * maze.w + cx];
      ctx.fillStyle = G.explored.has(k) ? `hsl(${hue},55%,22%)` : 'rgba(10,34,24,0.55)';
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
    if (item.type === 'portal') {
      ctx.strokeStyle = item.pair ? '#c99aff' : '#4fe8d8'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 5, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 1.8, 0, TAU); ctx.fill();
    }
    if (item.type === 'relic') { ctx.fillStyle = '#ffb8d8'; ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 3.4, 0, TAU); ctx.fill(); }
    if (item.type === 'npc') {
      ctx.fillStyle = '#7fd08a'; ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 5, 0, TAU); ctx.fill();
      text('!', mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch + 0.5, 9, '#0c2a1e', 'center', 700, 'Verdana, sans-serif');
    }
  }
  for (const [k, item] of G.items) {
    if (item.type !== 'sunswitch' || !G.explored.has(k)) continue;
    const [ix, iy] = k.split(',').map(Number);
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 3.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(mx + (ix + 0.5) * cw, my + (iy + 0.5) * ch, 4.6, 0, TAU); ctx.stroke();
  }
  for (const [k, beam] of G.sunbeams) {
    if (!G.explored.has(k)) continue;
    const [ix, iy] = k.split(',').map(Number);
    ctx.fillStyle = sunbeamOpen(beam, G.timer) ? 'rgba(255,233,168,0.55)' : '#ffb02e';
    ctx.fillRect(mx + ix * cw + 1, my + iy * ch + 1, cw - 2, ch - 2);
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
  text('SUN GATE', clamp(sx, mx + 42, mx + mw - 42), clamp(sy + 17, my + 10, my + mh - 8), 10, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  // start + player
  const [stx, sty] = maze.start;
  ctx.fillStyle = '#bfe8ff'; ctx.beginPath(); ctx.arc(mx + (stx + 0.5) * cw, my + (sty + 0.5) * ch, 3.4, 0, TAU); ctx.fill();
  const p = G.player;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx + (p.px + 0.5) * cw, my + (p.py + 0.5) * ch, 4.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1f7a68'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(mx + (p.px + 0.5) * cw, my + (p.py + 0.5) * ch, 4.6, 0, TAU); ctx.stroke();
  if (G.rival && !G.rival.finished) { // Pippa tracker: the race is always on the map
    const rx = mx + (G.rival.px + 0.5) * cw, ry = my + (G.rival.py + 0.5) * ch;
    ctx.fillStyle = '#ff7ac8';
    ctx.beginPath(); ctx.moveTo(rx, ry - 6); ctx.lineTo(rx + 5, ry); ctx.lineTo(rx, ry + 6); ctx.lineTo(rx - 5, ry); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  for (const e of G.enemies) {
    if (!G.visible.has(key2(Math.round(e.px), Math.round(e.py)))) continue;
    const guardian = e.kind === 'guardian';
    ctx.fillStyle = guardian ? '#ff5a4a' : '#ff8a7a';
    ctx.beginPath(); ctx.arc(mx + (e.px + 0.5) * cw, my + (e.py + 0.5) * ch, guardian ? 5 : 3.2, 0, TAU); ctx.fill();
    if (guardian) { ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(mx + (e.px + 0.5) * cw, my + (e.py + 0.5) * ch, 7.5, 0, TAU); ctx.stroke(); }
  }
}

function statBox(x, y, w, label, value, color) {
  ctx.fillStyle = 'rgba(10,36,26,0.9)'; rr(x, y, w, 46, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(201,138,75,0.45)'; ctx.lineWidth = 1.2; rr(x, y, w, 46, 8); ctx.stroke();
  text(label, x + w / 2, y + 12, 10, '#9fd8bc', 'center', 700, 'Verdana, sans-serif');
  text(value, x + w / 2, y + 31, value.length > 13 ? 14 : 17, color || '#eafff2', 'center', 700, 'Verdana, sans-serif');
}
function button(x, y, w, h, label, act, hot, fontSize) {
  ctx.fillStyle = hot ? 'rgba(244,197,66,0.9)' : 'rgba(16,54,38,0.95)';
  rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = hot ? '#ffe9a8' : 'rgba(201,138,75,0.7)'; ctx.lineWidth = 1.5; rr(x, y, w, h, 8); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 0.5, fontSize || 13, hot ? '#2a1e08' : '#eafff2', 'center', 700, 'Verdana, sans-serif');
  G.buttons.push({ x, y, w, h, act });
}

function drawPanel() {
  const x = PANEL.x, y = PANEL.y, w = PANEL.w;
  drawMinimap(x, y, w, 212);
  const def = levelDef();
  let cy = y + 220;
  const bw = (w - 16) / 3;
  statBox(x, cy, bw, '⏱ TIME / PAR', fmtTime(G.timer) + ' / ' + fmtTime(def.par), G.timer > def.par ? '#ffb08a' : '#ffe9a8');
  statBox(x + bw + 8, cy, bw, '👣 STEPS', String(G.moves), '#eafff2');
  statBox(x + (bw + 8) * 2, cy, bw, '★ SCORE', Math.round(G.score).toLocaleString('en-US'), '#ffd76a');
  cy += 54;
  statBox(x, cy, bw, '🗝 KEYS', G.keysHeld + ' held', G.keysHeld ? '#ffd76a' : '#eafff2');
  statBox(x + bw + 8, cy, bw, '✿ SUN-SEEDS', G.pollen + '/' + G.pollenTotal + ' · bank ' + save.seeds, '#ffe9a8');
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
  // quest + weather + album strip (v3 systems, always on screen)
  ctx.fillStyle = 'rgba(10,36,26,0.92)'; rr(x, cy, w, 78, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(127,208,138,0.55)'; rr(x, cy, w, 78, 8); ctx.stroke();
  const qLine = !G.quest ? '🌱 no quest'
    : G.quest.rewarded ? '🌱 Quest complete — Bramble approves ✓'
    : `🌱 Quest: ${G.quest.label} — ${questProgress()}/${G.quest.target}${questDone() ? ' · return to Bramble!' : G.quest.accepted ? '' : ' · find Old Bramble !'}`;
  text(qLine, x + 12, cy + 13, 12, '#b8e8a8', 'left', 700, 'Verdana, sans-serif');
  text(`${weather().icon} ${weather().name} — ${weather().blurb}`, x + 12, cy + 31, 11, '#bfe8ff', 'left', 600, 'Verdana, sans-serif');
  text(`📖 ${Object.keys(save.album).length}/${RELICS.length}`, x + w - 12, cy + 31, 12, '#ffb8d8', 'right', 700, 'Verdana, sans-serif');
  // v4 race bar: Wren vs Pippa to the Sun Gate, always on screen
  const youP = playerProgress(), pipP = pippaProgress();
  text(G.rival && G.rival.finished ? '⚙ RACE — Pippa finished first!' : `⚙ RACE TO THE SUN GATE — beat Pippa for ★${RACE_BONUS}`,
    x + 12, cy + 47, 11.5, '#ffb8e8', 'left', 700, 'Verdana, sans-serif');
  const rbX = x + 12, rbW = w - 24, rbY = cy + 56;
  ctx.fillStyle = 'rgba(255,255,255,0.13)'; rr(rbX, rbY, rbW, 9, 4); ctx.fill();
  ctx.fillStyle = '#7fd08a'; rr(rbX, rbY, rbW * youP, 9, 4); ctx.fill();
  ctx.fillStyle = '#ff7ac8'; ctx.beginPath(); ctx.arc(rbX + rbW * pipP, rbY + 4.5, 6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(rbX + rbW * pipP, rbY + 4.5, 6, 0, TAU); ctx.stroke();
  text('☀', rbX + rbW - 2, rbY + 4.5, 13, '#ffd76a', 'right', 700, 'Verdana, sans-serif');
  text(`you ${Math.round(youP * 100)}% · Pippa ${Math.round(pipP * 100)}%${G.rival && G.rival.wait > 0 ? ' (pruning…)' : ''}`,
    x + 12, cy + 72, 10.5, '#cfe8da', 'left', 600, 'Verdana, sans-serif');
  const beams = [...G.sunbeams.values()];
  if (beams.length) text(beams.map(b => sunbeamOpen(b, G.timer) ? '☀ open' : `☀ shut ${Math.ceil(sunbeamFlipIn(b, G.timer))}s`).join(' · '),
    x + w - 12, cy + 72, 10.5, '#ffe9a8', 'right', 600, 'Verdana, sans-serif');
  cy += 86;
  // keeper's log
  ctx.fillStyle = 'rgba(6,24,17,0.88)'; rr(x, cy, w, 62, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(201,138,75,0.4)'; rr(x, cy, w, 62, 8); ctx.stroke();
  text('KEEPER’S LOG', x + 12, cy + 13, 10.5, '#c98a4b', 'left', 700, 'Verdana, sans-serif');
  G.log.slice(0, 3).forEach((entry, i) => {
    ctx.globalAlpha = 1 - i * 0.18;
    wrapText(entry.msg, x + 12, cy + 30 + i * 16.5, w - 24, 12, entry.color);
  });
  ctx.globalAlpha = 1;
  cy += 70;
  const bw2 = (w - 32) / 5;
  button(x, cy, bw2, 34, '💡 Hint', 'hint', false, 12);
  button(x + bw2 + 8, cy, bw2, 34, '🗺 Map', 'map', false, 12);
  button(x + (bw2 + 8) * 2, cy, bw2, 34, '📖 Album', 'album', G.phase === 'album', 12);
  button(x + (bw2 + 8) * 3, cy, bw2, 34, G.phase === 'pause' ? '▶ Resume' : '⏸ Pause', 'pause', false, 12);
  button(x + (bw2 + 8) * 4, cy, bw2, 34, '🗺 Atlas', 'atlas', G.phase === 'atlas', 12);
  cy += 42;
  text('WASD walk · Shift sprint · click tile to pathfind · C album · G atlas', x + w / 2, cy + 6, 11, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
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
  const x = 52, y = 84, w = 560, h = 596;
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
    const bx = x + 36 + col * 252, by = y + 272 + row * 48;
    const locked = i >= save.unlocked;
    const best = save.best[i];
    ctx.fillStyle = G.level === i ? 'rgba(244,197,66,0.92)' : locked ? 'rgba(20,40,30,0.9)' : 'rgba(16,54,38,0.95)';
    rr(bx, by, 242, 42, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(201,138,75,0.7)'; rr(bx, by, 242, 42, 9); ctx.stroke();
    const fg = G.level === i ? '#2a1e08' : locked ? '#6a8a7a' : '#eafff2';
    text((locked ? '🔒 ' : '') + lv.name, bx + 12, by + 15, 13.5, fg, 'left', 700, 'Verdana, sans-serif');
    text(locked ? 'clear the wing before' : `${lv.w}×${lv.h} · par ${fmtTime(lv.par)}${best ? ' · best ' + fmtTime(best.time) + ' ' + '★'.repeat(best.stars) : ''}`,
      bx + 12, by + 33, 11, G.level === i ? '#5c4416' : '#9fd8bc', 'left', 500, 'Verdana, sans-serif');
    if (!locked) G.buttons.push({ x: bx, y: by, w: 242, h: 42, act: 'level:' + i });
  });
  // herbarium album strip: twelve relics, collected bright, missing dim
  const achCount2 = Object.keys(save.ach).length;
  text(`📖 HERBARIUM — ${Object.keys(save.album).length}/${RELICS.length} relics inked (C) · 🏆 ${achCount2}/${ACHIEVEMENTS.length} · campaign ★ ${save.campaign.toLocaleString('en-US')}`, x + 36, y + h - 122, 12, '#ffb8d8', 'left', 700, 'Verdana, sans-serif');
  RELICS.forEach((r, i) => {
    const ax = x + 52 + i * 40, ay = y + h - 94;
    ctx.globalAlpha = save.album[r.id] ? 1 : 0.28;
    ctx.fillStyle = save.album[r.id] ? 'rgba(255,184,216,0.18)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath(); ctx.arc(ax, ay, 17, 0, TAU); ctx.fill();
    text(save.album[r.id] ? r.icon : '❔', ax, ay + 1, 19, '#ffffff', 'center', 400, 'Verdana, sans-serif');
    ctx.globalAlpha = 1;
  });
  G.buttons.push({ x: x + 30, y: y + h - 130, w: w - 60, h: 52, act: 'album' });
  text('🛠 ' + UPGRADES.map(u => `${u.icon}${'●'.repeat(upgradeLevel(save, u.id))}${'○'.repeat(u.max - upgradeLevel(save, u.id))}`).join('  ') + `   ✿ bank ${save.seeds} sun-seeds`, x + w / 2, y + h - 66, 12.5, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  button(x + 36, y + h - 54, 196, 44, '▶  ENTER WING', 'start', true);
  button(x + 240, y + h - 54, 132, 44, '🗺  ATLAS (G)', 'atlas');
  button(x + 380, y + h - 54, 144, 44, '☀  DAILY SEED', 'daily');
}
// The Conservatory Atlas: all eight wings as glass domes on a winding
// keeper's path — biome, stars, best time/score and unlock progression
// at a glance. Click a dome to choose that wing; Enter to walk it.
function drawAtlas() {
  const x = 40, y = 78, w = 844, h = 606;
  panelBox(x, y, w, h);
  text('🗺  THE CONSERVATORY ATLAS', x + w / 2, y + 38, 34, '#ffe9a8', 'center', 700);
  const totalStars = LEVELS.reduce((n, _, i) => n + (save.best[i] ? save.best[i].stars : 0), 0);
  text(`eight hedge wings · five biomes · ★ ${totalStars}/24 stars · campaign ★ ${save.campaign.toLocaleString('en-US')} · 📖 herbarium ${Object.keys(save.album).length}/${RELICS.length} · 🏆 ${Object.keys(save.ach).length}/${ACHIEVEMENTS.length} achievements`,
    x + w / 2, y + 68, 13, '#9fd8bc', 'center', 600, 'Verdana, sans-serif');
  const nodeXY = ATLAS_NODES.map(n => [x + 96 + n.x * (w - 192), y + 92 + n.y * 320]);
  // the keeper's path winding dome to dome
  ctx.save();
  ctx.strokeStyle = 'rgba(127,208,138,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([2, 11]);
  ctx.beginPath();
  nodeXY.forEach(([nx, ny], i) => { if (i === 0) ctx.moveTo(nx, ny); else ctx.quadraticCurveTo((nodeXY[i - 1][0] + nx) / 2, (nodeXY[i - 1][1] + ny) / 2 + (i % 2 ? 26 : -26), nx, ny); });
  ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  LEVELS.forEach((lv, i) => {
    const [cx, cy] = nodeXY[i];
    const locked = i >= save.unlocked;
    const best = save.best[i];
    const biome = biomeForWing(i);
    const sel = G.level === i;
    const R = 50;
    ctx.save();
    if (locked) ctx.globalAlpha = 0.55;
    // glass dome
    const dome = ctx.createLinearGradient(cx, cy - R, cx, cy + R * 0.5);
    dome.addColorStop(0, `hsla(${biome.hedgeHue},65%,62%,0.95)`);
    dome.addColorStop(1, `hsla(${biome.hedgeHue},55%,30%,0.95)`);
    ctx.fillStyle = dome;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 0); ctx.lineTo(cx + R, cy + 16); ctx.lineTo(cx - R, cy + 16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd76a' : 'rgba(201,138,75,0.9)'; ctx.lineWidth = sel ? 4 : 2.2;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 0); ctx.lineTo(cx + R, cy + 16); ctx.lineTo(cx - R, cy + 16); ctx.closePath(); ctx.stroke();
    // dome ribs + finial sun
    ctx.strokeStyle = 'rgba(234,255,242,0.45)'; ctx.lineWidth = 1.8;
    for (const f of [-0.62, -0.3, 0, 0.3, 0.62]) {
      ctx.beginPath(); ctx.moveTo(cx + f * R * 1.55, cy + 16);
      ctx.quadraticCurveTo(cx + f * R * 0.9, cy - R * 0.72, cx, cy - R + 4); ctx.stroke();
    }
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(cx, cy - R - 7, 6, 0, TAU); ctx.fill();
    // hedge silhouette inside + wing numeral
    ctx.fillStyle = `hsla(${biome.hedgeHue},60%,20%,0.85)`;
    for (let b = 0; b < 5; b++) {
      const bh = hash2(i, b, 17);
      ctx.beginPath(); ctx.ellipse(cx - 34 + b * 17, cy + 8 - bh * 14, 13, 9 + bh * 8, 0, 0, TAU); ctx.fill();
    }
    text(lv.name.split(' · ')[0], cx, cy - 16, 21, '#ffffff', 'center', 700, 'Verdana, sans-serif');
    if (locked) text('🔒', cx, cy + 2, 20, '#ffffff', 'center', 400, 'Verdana, sans-serif');
    else if (best) text('★'.repeat(best.stars) + '☆'.repeat(3 - best.stars), cx, cy + 3, 15, '#ffd76a', 'center', 700, 'Verdana, sans-serif');
    ctx.restore();
    // name + record under the dome
    text(lv.name.split(' · ')[1], cx, cy + 34, 13.5, sel ? '#ffe9a8' : '#eafff2', 'center', 700, 'Verdana, sans-serif');
    text(locked ? 'clear the wing before' : `${biome.name} · ${lv.w}×${lv.h} · par ${fmtTime(lv.par)}`,
      cx, cy + 52, 10.5, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
    text(locked ? '' : best ? `best ${fmtTime(best.time)} · ★ ${best.score.toLocaleString('en-US')}` : 'not yet cleared',
      cx, cy + 67, 10.5, best ? '#ffd76a' : '#8aa89a', 'center', 600, 'Verdana, sans-serif');
    if (!locked) G.buttons.push({ x: cx - 78, y: cy - 66, w: 156, h: 140, act: 'atlaslevel:' + i });
  });
  // controls row: difficulty, daily seed, enter, back
  const cy2 = y + h - 104;
  text('DIFFICULTY', x + 36, cy2 - 12, 11, '#c98a4b', 'left', 700, 'Verdana, sans-serif');
  DIFFS.forEach((d, i) => button(x + 36 + i * 162, cy2, 152, 38, d.name, 'diff:' + i, G.diff === i, 12.5));
  text(`${diff().blurb} · score ×${diff().scoreMul}`,
    x + 36, cy2 + 54, 12, '#9fd8bc', 'left', 500, 'Verdana, sans-serif');
  text('⚙ Pippa races every wing · ☀ sunbeam gates cycle — switches hold them open',
    x + 36, cy2 + 74, 12, '#ffb8e8', 'left', 500, 'Verdana, sans-serif');
  text('🛠 ' + UPGRADES.map(u => `${u.icon}${'●'.repeat(upgradeLevel(save, u.id))}${'○'.repeat(u.max - upgradeLevel(save, u.id))}`).join('  ') + `   ✿ bank ${save.seeds} sun-seeds`,
    x + w - 36, cy2 - 12, 12.5, '#ffe9a8', 'right', 700, 'Verdana, sans-serif');
  button(x + w - 36 - 300, cy2, 176, 38, '▶ ENTER ' + LEVELS[G.level].name.split(' · ')[0], 'start', true, 13);
  button(x + w - 36 - 112, cy2, 112, 38, '☰ MENU', 'menu', false, 12.5);
  button(x + w - 36 - 300, cy2 + 46, 176, 34, '☀ DAILY SEED', 'daily', false, 12.5);
  button(x + w - 36 - 112, cy2 + 46, 112, 34, '📖 ALBUM', 'album', false, 12.5);
}
function drawWin() {
  const info = G.winInfo; if (!info) return;
  const x = 120, y = 84, w = 640, h = 556;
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
    ['📖 relics', G.relicsFound + ' found · album ' + Object.keys(save.album).length + '/' + RELICS.length,
      G.quest && G.quest.rewarded ? '🌱 Bramble quest ✓' : '🌱 quest ' + questProgress() + '/' + (G.quest ? G.quest.target : 0)],
    ['⚙ race', info.raceWon ? `beat Pippa — she was ${Math.round(pippaProgress() * 100)}% there` : `Pippa won by ${info.raceMargin}s`,
      info.raceWon ? 'race bonus +' + info.raceBonus : '☀ switches held ' + G.switchesPressed + '×'],
  ];
  rows.forEach((r, i) => {
    const ry = y + 212 + i * 27;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,233,168,0.07)'; rr(x + 40, ry - 15, w - 80, 30, 7); ctx.fill(); }
    text(r[0], x + 58, ry, 14.5, '#9fd8bc', 'left', 700, 'Verdana, sans-serif');
    text(r[1], x + 210, ry, 14.5, '#eafff2', 'left', 600, 'Verdana, sans-serif');
    text(r[2], x + w - 58, ry, 13, '#ffd76a', 'right', 600, 'Verdana, sans-serif');
  });
  text('SCORE  ' + info.score.toLocaleString('en-US') + `   ·   ✿ +${info.seedsBanked} sun-seeds banked (bank ${save.seeds})`, x + w / 2, y + 408, 20, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  // the keeper's upgrade bench: spend banked sun-seeds between wings
  text('🛠  UPGRADE BENCH — spend sun-seeds, keep them forever', x + w / 2, y + 428, 13.5, '#c98a4b', 'center', 700, 'Verdana, sans-serif');
  UPGRADES.forEach((u, i) => {
    const bx = x + 40 + i * 144, by = y + 438, bw2 = 136, bh = 54;
    const lvl = upgradeLevel(save, u.id), cost = upgradeCost(save, u);
    const afford = cost !== null && save.seeds >= cost;
    ctx.fillStyle = afford ? 'rgba(244,197,66,0.16)' : 'rgba(16,54,38,0.9)';
    rr(bx, by, bw2, bh, 9); ctx.fill();
    ctx.strokeStyle = afford ? '#f4c542' : 'rgba(201,138,75,0.55)'; ctx.lineWidth = 1.6; rr(bx, by, bw2, bh, 9); ctx.stroke();
    text(`${u.icon} ${u.name}`, bx + bw2 / 2, by + 15, 13.5, '#eafff2', 'center', 700, 'Verdana, sans-serif');
    text('●'.repeat(lvl) + '○'.repeat(u.max - lvl) + '  ' + u.blurb, bx + bw2 / 2, by + 34, 10.5, '#9fd8bc', 'center', 600, 'Verdana, sans-serif');
    text(cost === null ? 'FINEST' : `✿ ${cost} sun-seeds`, bx + bw2 / 2, by + 46, 11.5, afford ? '#ffd76a' : '#8aa89a', 'center', 700, 'Verdana, sans-serif');
    G.buttons.push({ x: bx, y: by, w: bw2, h: bh, act: 'buy:' + u.id });
  });
  const last = G.level >= LEVELS.length - 1;
  button(x + 60, y + h - 62, 240, 44, last ? '☰  ALL WINGS' : '▶  NEXT WING', last ? 'menu' : 'next', true);
  button(x + w - 300, y + h - 62, 240, 44, '↻  REPLAY WING', 'restart');
}
function drawAlbum() {
  ctx.fillStyle = 'rgba(4,16,11,0.68)'; ctx.fillRect(0, 54, W, H - 54);
  const x = 210, y = 92, w = 700, h = 536;
  panelBox(x, y, w, h);
  const got = Object.keys(save.album).length;
  text('📖 THE KEEPER’S HERBARIUM', x + w / 2, y + 42, 30, '#ffb8d8', 'center', 700);
  text(`twelve relics hide three to a wing · ${got}/${RELICS.length} inked · each worth ★250`, x + w / 2, y + 72, 13.5, '#cfe8da', 'center', 500, 'Verdana, sans-serif');
  RELICS.forEach((r, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const bx = x + 36 + col * 162, by = y + 96 + row * 128, bw = 150, bh = 116;
    const has = !!save.album[r.id];
    ctx.fillStyle = has ? 'rgba(255,184,216,0.14)' : 'rgba(16,40,30,0.9)';
    rr(bx, by, bw, bh, 11); ctx.fill();
    ctx.strokeStyle = has ? '#ffb8d8' : 'rgba(201,138,75,0.4)'; ctx.lineWidth = has ? 2 : 1.2;
    rr(bx, by, bw, bh, 11); ctx.stroke();
    ctx.globalAlpha = has ? 1 : 0.3;
    text(has ? r.icon : '❔', bx + bw / 2, by + 40, 42, '#ffffff', 'center', 400, 'Verdana, sans-serif');
    ctx.globalAlpha = 1;
    text(has ? r.name : '· · · unknown · · ·', bx + bw / 2, by + 76, 13, has ? '#ffe9f4' : '#6a8a7a', 'center', 700, 'Verdana, sans-serif');
    text(has ? r.note : 'still hiding in the hedges', bx + bw / 2, by + 96, 10.5, '#9fd8bc', 'center', 500, 'Verdana, sans-serif');
  });
  button(x + w / 2 - 130, y + h - 54, 260, 42, '📖  CLOSE ALBUM (C)', 'album', true);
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
  const x = VIEW.x + VIEW.w / 2 - 270, y = 146;
  panelBox(x, y, 540, 442);
  text('⏸ PAUSED — KEEPER’S HANDBOOK', x + 270, y + 38, 23, '#ffe9a8', 'center', 700, 'Verdana, sans-serif');
  text(`⏱ ${fmtTime(G.timer)} · 👣 ${G.moves} steps · ★ ${Math.round(G.score)} · 🗺 ${exploredPct()}% mapped`, x + 270, y + 68, 14, '#cfe8da', 'center', 600, 'Verdana, sans-serif');
  const help = [
    'WASD / arrows — walk the hedges · Shift — sprint',
    'Mouse — click a charted tile and Wren pathfinds there',
    '🗝 brass keys open vine gates on the true path',
    '✿ sun-seeds chain for combo score, then bank for upgrades',
    '💡 H — golden hint trail · Tab — full cartographer’s map',
    '🐝 wasps chase by scent; the ⚜ Guardian hunts from wing V',
    '☀ Daily Seed — one shared wing a day, same for every keeper',
    '🌀 moon portals join distant corridors — step in, step out',
    '🌱 Old Bramble gives a quest each wing; return for the reward',
    '📖 twelve relics hide three to a wing — C opens the herbarium',
    '🌸 weather turns every 30s and bends sight, combo, stamina',
    '⚙ Pippa the Pruner-Bot races you — beat her for a race bonus',
    '☀ sunbeam gates cycle shut; brass sun-switches hold them open',
    '🗺 G — Conservatory Atlas · R restart · P pause · M mute',
  ];
  help.forEach((line, i) => text(line, x + 270, y + 98 + i * 23, 13.5, i % 2 ? '#cfe8da' : '#eafff2', 'center', 500, 'Verdana, sans-serif'));
  button(x + 140, y + 376, 260, 44, '▶  RESUME (P)', 'pause', true);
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
  else if (G.phase === 'album') drawAlbum();
  else if (G.phase === 'atlas') drawAtlas();
  drawToasts();
}

// ---------------------------------------------------------------- input
function doAction(act) {
  audio();
  if (act === 'hint') useHint();
  else if (act === 'map') { if (G.phase === 'play') { G.prevPhase = 'play'; G.phase = 'map'; } else if (G.phase === 'map') G.phase = 'play'; }
  else if (act === 'pause') { if (G.phase === 'play') G.phase = 'pause'; else if (G.phase === 'pause') G.phase = 'play'; }
  else if (act === 'album') {
    if (G.phase === 'album') G.phase = G.prevPhase || 'play';
    else { G.prevPhase = G.phase; G.phase = 'album'; }
    sfx('click');
  }
  else if (act === 'menu') { G.phase = 'menu'; }
  else if (act === 'atlas') {
    if (G.phase === 'atlas') G.phase = G.prevPhase === 'atlas' ? 'menu' : (G.prevPhase || 'menu');
    else { G.prevPhase = G.phase; G.phase = 'atlas'; }
    sfx('click');
  }
  else if (act.startsWith('atlaslevel:')) { const n = +act.slice(11); G.daily = false; startLevel(n, BASE_SEED + n * 7919); G.phase = 'atlas'; sfx('click'); }
  else if (act === 'start') { G.daily = false; startLevel(G.level, BASE_SEED + G.level * 7919 + Math.floor(Math.random() * 100000)); G.phase = 'play'; sfx('hint'); }
  else if (act === 'daily') {
    const now = new Date();
    const daySeed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
    G.daily = true;
    startLevel(daySeed % LEVELS.length, daySeed * 2654435761 >>> 0);
    G.phase = 'play';
    log('☀ Daily Seed wing — the same hedges for every keeper today.', '#ffe9a8');
    sfx('hint');
  }
  else if (act.startsWith('buy:')) {
    const msg = buyUpgrade(save, act.slice(4));
    if (msg) { persist(); log(msg, '#ffd76a'); sfx('buy'); }
  }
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
  else if (k === 'c') doAction('album');
  else if (k === 'g') doAction('atlas'); // G for the garden atlas (A is WASD-left)
  else if (k === 'tab') doAction('map');
  else if (k === 'p' || k === 'escape') {
    if (G.phase === 'map' || G.phase === 'album' || G.phase === 'atlas') G.phase = G.phase === 'map' ? 'play' : (G.prevPhase && G.prevPhase !== 'atlas' ? G.prevPhase : 'menu');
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
          else if (item.type === 'relic') { G.items.delete(k); G.relicsFound++; save.album[item.relic] = true; G.score += 250; }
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
function stageSave() {
  save.unlocked = 8;
  save.seeds = 47;
  save.upgrades = { lantern: 2, boots: 1, compass: 2, heart: 1 };
  save.best = { 0: { time: 58, score: 2100, stars: 3 }, 1: { time: 81, score: 2600, stars: 3 },
    2: { time: 104, score: 3200, stars: 2 }, 3: { time: 128, score: 3900, stars: 3 },
    4: { time: 149, score: 4400, stars: 2 }, 5: { time: 172, score: 5100, stars: 3 } };
  save.ach = { 'first-gate': true, orchid: true, 'pollen-chain': true, cartographer: true, swift: true, portal: true, quest: true, relic: true, rival: true, sunswitch: true };
  save.album = {};
  RELICS.slice(0, 8).forEach(r => { save.album[r.id] = true; });
  save.campaign = 18450;
}
function lightHintTrail() {
  const { prev } = bfs(G.maze, G.player.x, G.player.y, blockedSet(true));
  G.hintPath = pathTo(prev, G.player.x, G.player.y, G.maze.exit[0], G.maze.exit[1]);
  G.hintT = 99;
}
function placeHunter(e, dx, dy) {
  if (!e) return;
  e.x = clamp(G.player.x + dx, 0, G.maze.w - 1);
  e.y = clamp(G.player.y + dy, 0, G.maze.h - 1);
  e.px = e.x; e.py = e.y; e.fx = e.x; e.fy = e.y; e.tx = e.x; e.ty = e.y;
  e.alert = 1;
  G.explored.add(key2(e.x, e.y)); G.visible.add(key2(e.x, e.y));
}
function placeItemNear(type, dx, dy, pred) {
  const entry = [...G.items.entries()].find(([, i]) => i.type === type && (!pred || pred(i)));
  if (!entry) return null;
  const [oldK, item] = entry;
  const nx = clamp(G.player.x + dx, 0, G.maze.w - 1), ny = clamp(G.player.y + dy, 0, G.maze.h - 1);
  const nk = key2(nx, ny);
  if (nk === key2(G.player.x, G.player.y) || G.gates.has(nk)) return null;
  G.items.delete(oldK);
  G.items.set(nk, item);
  if (item.type === 'portal' && item.twin) {
    const twin = G.items.get(item.twin);
    if (twin) twin.twin = nk;
  }
  G.explored.add(nk); G.visible.add(nk);
  return item;
}
function placeRivalAt(frac) {
  if (!G.rival) return;
  const sol = G.maze.solution;
  G.rival.idx = clamp(Math.floor(sol.length * frac), 0, sol.length - 2);
  const [rx, ry] = sol[G.rival.idx];
  G.rival.x = rx; G.rival.y = ry; G.rival.px = rx; G.rival.py = ry;
  G.rival.wait = 0; G.rival.finished = false;
  G.explored.add(key2(rx, ry)); G.visible.add(key2(rx, ry));
}
function stageSunbeam(dx, dy, closed, sdx, sdy) {
  // move one sunbeam gate beside Wren (closed and glowing for the shot)
  // and its brass sun-switch within reach, links kept honest
  const entry = [...G.sunbeams.entries()][0];
  if (!entry) return;
  const [oldK, beam] = entry;
  const nx = clamp(G.player.x + dx, 0, G.maze.w - 1), ny = clamp(G.player.y + dy, 0, G.maze.h - 1);
  const nk = key2(nx, ny);
  if (nk === key2(G.player.x, G.player.y) || G.gates.has(nk)) return;
  G.sunbeams.delete(oldK);
  beam.holdUntil = 0;
  beam.offset = closed ? ((7 - (G.timer % 10)) + 10) % 10 : ((2 - (G.timer % 10)) + 10) % 10;
  G.sunbeams.set(nk, beam);
  G.items.delete(nk);
  G.explored.add(nk); G.visible.add(nk);
  const sw = placeItemNear('sunswitch', sdx ?? -dx, sdy ?? dy + 1);
  if (sw) sw.link = nk;
}
function stageShot(name) {
  stageSave();
  if (name === 'cover') {
    // Copper Autumn, mid-run: whole maze, Sun Gate in frame, hint trail,
    // key in hand, wasp astir, map half filled, timer + steps running.
    G.diff = 1; startLevel(2, BASE_SEED + 2 * 7919);
    walkSolution(0.5, true);
    lightHintTrail();
    G.timer = 68; G.moves = 87; G.score += 1240; G.combo = 5; G.comboT = 3;
    G.hearts = G.maxHearts; G.keysHeld = Math.max(G.keysHeld, 1); G.oil = 18;
    placeHunter(G.enemies[0], 3, -3);
    // v3 systems in frame: moon portal, Old Bramble mid-quest, a relic,
    // petal-rain weather, dialogue banner, quest tracker in the rail.
    G.weatherIdx = 0; // petal rain
    placeItemNear('portal', 2, -2);
    placeItemNear('npc', -2, -1);
    placeItemNear('relic', 3, 1);
    G.quest.accepted = true;
    if (G.quest.kind === 'seeds') G.pollen = Math.max(G.pollen, Math.ceil(G.quest.target * 0.7));
    if (G.quest.kind === 'orchids') G.orchids = Math.max(G.orchids, G.quest.target - 1);
    G.dialog = { title: '🌱 OLD BRAMBLE, GARDENER', t: 99,
      body: `“Wren! ${G.quest.label} for me, then come back —`,
      sub: `reward: ★${QUEST_REWARD.score} · ♥ +1 · ✿ +${QUEST_REWARD.bankedSeeds} banked seeds. Portals? Step in, mind the dizzy.”` };
    log('🌱 Quest: ' + G.quest.label + ` — ${questProgress()}/${G.quest.target}.`, '#b8e8a8');
    log('🌸 Petal Rain: combo chains linger twice as long.', '#bfe8ff');
    placeRivalAt(0.56);
    stageSunbeam(4, 0, true, -4, -2);
    log('⚙ Pippa is just ahead — beat her to the Sun Gate for ★600!', '#ffb8e8');
    log('☀ A sunbeam gate cycles shut ahead — its brass switch holds it open.', '#ffe9a8');
    log('Golden hint trail lit — Sun Gate that way.', '#ffe9a8');
    burst(G.player.x, G.player.y, '#ffd76a', 16);
    floater(G.player.x, G.player.y, 'chain ×5', '#ffe9a8');
  } else if (name === 'guardian') {
    // Night Violet: the Brass Guardian on Wren's scent, wasps flanking.
    G.diff = 1; startLevel(6, BASE_SEED + 6 * 7919);
    walkSolution(0.62, true);
    lightHintTrail();
    G.timer = 154; G.moves = 203; G.score += 3610; G.combo = 8; G.comboT = 3;
    G.hearts = G.maxHearts - 1; G.hurt = 1; G.keysHeld = Math.max(G.keysHeld, 1);
    placeHunter(G.enemies.find(e => e.kind === 'guardian'), 2, 2);
    placeHunter(G.enemies.find(e => e.kind === 'wasp'), -2, 3);
    G.weatherIdx = 2; // glass mist over the violet wing
    placeItemNear('portal', -3, 2);
    placeItemNear('relic', 4, 2);
    G.quest.accepted = true;
    placeRivalAt(0.68);
    stageSunbeam(3, 3, true, -4, 1);
    log('⚙ Pippa races ahead through the mist — the race bar never lies.', '#ffb8e8');
    log('☁️ Glass Mist: sight thins — trust the cartographer’s map.', '#bfe8ff');
    log('⚜ The Brass Guardian has your scent — run!', '#ff9a8a');
    log('Sun-seed chain ×8! The conservatory applauds in leaves.', '#ffd76a');
    toast('Achievement — Pollen Chain ×8', 'chain eight sun-seeds');
    burst(G.player.x, G.player.y, '#c99aff', 22);
  } else if (name === 'win') {
    // Sun Gold wing cleared: S/A rating ledger + the upgrade bench.
    G.diff = 1; startLevel(7, BASE_SEED + 7 * 7919);
    walkSolution(0.9, true);
    const [ex, ey] = G.maze.exit;
    G.player.x = ex; G.player.y = ey; G.player.px = ex; G.player.py = ey;
    G.player.tx = ex; G.player.ty = ey; G.player.moveT = 1;
    G.timer = 198; G.moves = 264; G.score += 5210; G.hearts = G.maxHearts; G.hurt = 0;
    G.quest.accepted = true; G.quest.rewarded = true; G.relicsFound = Math.max(G.relicsFound, 2);
    const { dist } = bfs(G.maze, ex, ey, null);
    for (const [k, d] of dist) if (d <= 18) G.explored.add(k);
    updateVisibility(); snapCamera();
    placeRivalAt(0.84);
    G.phase = 'play';
    winLevel();
    G.toasts = [];
  } else if (name === 'campaign') {
    // Wing-select over a live Drowned Teal run: stars, bench, daily seed.
    G.diff = 1; G.level = 4; startLevel(4, BASE_SEED + 4 * 7919);
    walkSolution(0.42, true);
    G.timer = 96; G.moves = 131; G.score = 2480; G.keysHeld = 1;
    G.weatherIdx = 1; // sunbeam
    G.quest.accepted = true;
    placeItemNear('portal', 3, -2);
    placeRivalAt(0.47);
    G.phase = 'atlas'; G.prevPhase = 'menu';
  }
  G.started = true;
  window.__shotReady = true;
}

// ---------------------------------------------------------------- boot
startLevel(0, BASE_SEED);
G.phase = 'menu';
// menu backdrop: a partly-charted first wing behind the panel
walkSolution(0.38, true);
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

window.__verdigris = { G, save, startLevel, doAction, useHint, clickPath, exploredPct, LEVELS, DIFFS, UPGRADES, RELICS, WEATHERS, questProgress, questDone, talkToNpc, weather, playerProgress, pippaProgress };
document.getElementById('status').textContent =
  'Verdigris Vaults loaded. WASD or arrows to walk, Shift to sprint, click a mapped tile to pathfind, H for a hint trail, Tab for the full map, C for the herbarium album, G for the Conservatory Atlas. Race Pippa the Pruner-Bot, hold sunbeam gates open with brass switches, step through moon portals, take Old Bramble’s quest, and reach the marked Sun Gate.';
