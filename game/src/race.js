// Verdigris Vaults — v4 systems: the rival race and the sunbeam gates.
//
// Pippa the Pruner-Bot, a clockwork gardener, races Wren through every
// wing along the true path. She pauses to prune through vine gates and
// waits at closed sunbeam gates, and her pace rubber-bands against
// Wren's progress so the race stays honest to the last corridor: beat
// her to the Sun Gate for a race bonus, lose and the margin is ledgered.
//
// Sunbeam gates are walls of timed light across the true path. Each
// cycles open and shut on a ten-second clock (the last second warns);
// a brass sun-switch on the near side, stepped on, holds its gate open
// for twelve seconds. The cycle alone always reopens, so a wing can
// never soft-lock — the switch is for racers and the impatient.
'use strict';

import { clamp, key2 } from './util.js';

export const SUNBEAM_PERIOD = 10;   // seconds per open/shut cycle
export const SUNBEAM_OPEN = 5.5;    // seconds open within the cycle
export const SUN_SWITCH_HOLD = 12;  // seconds a pressed switch holds it open
export const RACE_BONUS = 600;      // score for beating Pippa (before difficulty)

// Is a sunbeam gate passable at run-time t? `gate` is {offset, holdUntil}.
export function sunbeamOpen(gate, t) {
  if (t < gate.holdUntil) return true;
  return ((t + gate.offset) % SUNBEAM_PERIOD) < SUNBEAM_OPEN;
}
// Seconds until the gate next changes state (for countdown pips / logs).
export function sunbeamFlipIn(gate, t) {
  if (t < gate.holdUntil) return gate.holdUntil - t;
  const phase = (t + gate.offset) % SUNBEAM_PERIOD;
  return phase < SUNBEAM_OPEN ? SUNBEAM_OPEN - phase : SUNBEAM_PERIOD - phase;
}

// Pippa's starting state for a wing. Her base pace is tuned to finish a
// little inside par on Gardener, gentler on Seedling, fiercer on Master
// Pruner; gate-pruning pauses and rubber-banding do the rest.
export function createRival(solution, par, diffIdx) {
  const paceMul = [1.18, 1.0, 0.88][diffIdx] ?? 1; // >1 = slower (more seconds)
  return {
    idx: 0,                       // float position along the solution path
    x: solution[0][0], y: solution[0][1], px: solution[0][0], py: solution[0][1],
    wait: 0,                      // seconds paused (pruning a gate / sunbeam)
    pruned: new Set(),            // gate cells already pruned through
    finished: false, finishTime: null,
    baseSpeed: solution.length / Math.max(20, par * 0.94 * paceMul), // cells/sec
    bob: 0,
  };
}

export const rivalProgress = (rival, solution) =>
  clamp(rival.idx / Math.max(1, solution.length - 1), 0, 1);

// Advance Pippa one tick. `ctx` supplies the live rules she obeys:
// gateAt(key) -> vine gate or undefined, sunbeamAt(key) -> closed?
// She never teleports, never crosses a wall: she walks the solution.
export function updateRival(rival, solution, dt, timer, playerProgress, ctx) {
  rival.bob += dt;
  if (rival.finished) return;
  if (rival.wait > 0) { rival.wait -= dt; return; }
  const gap = rivalProgress(rival, solution) - playerProgress;
  // Rubber-band: ahead of Wren she dawdles to admire the hedges, behind
  // she hurries — but never outside 0.72x..1.35x of her honest pace.
  const band = clamp(1 - gap * 0.85, 0.72, 1.35);
  let next = rival.idx + rival.baseSpeed * band * dt;
  const curCell = Math.floor(rival.idx);
  const nextCell = Math.min(solution.length - 1, Math.floor(next));
  // Entering a new cell: obey vine gates (prune pause) and sunbeams (wait).
  if (nextCell > curCell) {
    const [nx, ny] = solution[nextCell];
    const k = key2(nx, ny);
    if (ctx.gateAt(k) && !rival.pruned.has(k)) {
      rival.pruned.add(k);
      rival.idx = curCell + 0.98;
      rival.wait = 3.5;
      ctx.onPrune(nx, ny);
      placeRival(rival, solution);
      return;
    }
    if (ctx.sunbeamClosedAt(k)) {
      rival.idx = curCell + 0.98;
      rival.wait = 0.4; // re-check shortly; the light will turn
      placeRival(rival, solution);
      return;
    }
  }
  rival.idx = Math.min(next, solution.length - 1);
  placeRival(rival, solution);
  if (rival.idx >= solution.length - 1) {
    rival.finished = true;
    rival.finishTime = timer;
    ctx.onFinish();
  }
}

function placeRival(rival, solution) {
  const i = Math.min(solution.length - 2, Math.floor(rival.idx));
  const f = clamp(rival.idx - i, 0, 1);
  const [ax, ay] = solution[i], [bx, by] = solution[i + 1];
  rival.px = ax + (bx - ax) * f;
  rival.py = ay + (by - ay) * f;
  rival.x = Math.round(rival.px);
  rival.y = Math.round(rival.py);
}

// Conservatory Atlas node layout: the eight wings as glass domes on a
// winding keeper's path (snake order), in unit space for the atlas panel.
export const ATLAS_NODES = [
  { x: 0.10, y: 0.26 }, { x: 0.34, y: 0.16 }, { x: 0.58, y: 0.26 }, { x: 0.82, y: 0.16 },
  { x: 0.82, y: 0.78 }, { x: 0.58, y: 0.68 }, { x: 0.34, y: 0.78 }, { x: 0.10, y: 0.68 },
];
