// Verdigris Vaults — v3 systems: the relic herbarium, Old Bramble's
// keeper quests, and glasshouse weather. Twelve named relics hide three
// to a wing; collecting one inks it into the persistent album (C key).
// Every wing the gardener Old Bramble waits somewhere in the hedges with
// a quest — gather sun-seeds, chart the wing, or find moon orchids —
// and pays score, a heart and banked seeds when Wren returns. Weather
// turns every 30 seconds and bends real rules: petal rain holds combo
// chains, sunbeams widen sight, mist thins it, pollen breeze refills
// sprint stamina. Moon portals (placed in maze.js) pair distant
// corridors: step in, step out at the twin ring.
'use strict';

export const RELICS = [
  { id: 'glass-rose', icon: '🌹', name: 'Glass Rose', note: 'petals of blown green glass' },
  { id: 'copper-acorn', icon: '🌰', name: 'Copper Acorn', note: 'warm as a held coin' },
  { id: 'star-fern', icon: '🌿', name: 'Star Fern', note: 'fronds that point north' },
  { id: 'moon-pearl', icon: '🔮', name: 'Moon Pearl', note: 'a cold, patient glow' },
  { id: 'sun-dial', icon: '☀️', name: 'Pocket Sundial', note: 'always almost noon' },
  { id: 'bellflower', icon: '🔔', name: 'Brass Bellflower', note: 'rings when wasps near' },
  { id: 'inkcap', icon: '🍄', name: 'Inkcap Toadstool', note: 'signs the keeper’s log' },
  { id: 'glasswing', icon: '🦋', name: 'Glasswing Moth', note: 'wings you can read through' },
  { id: 'night-lily', icon: '🌙', name: 'Night Lily', note: 'opens only in violet wings' },
  { id: 'amber-bee', icon: '🐝', name: 'Amber Bee', note: 'asleep since the first dawn' },
  { id: 'dew-drop', icon: '💧', name: 'Eternal Dewdrop', note: 'never quite falls' },
  { id: 'crown-orchid', icon: '👑', name: 'Crown Orchid', note: 'the Guardian’s lost crown' },
];

// Which three relics hide in a wing (rotates so the album fills over
// a campaign; duplicates across wings still pay score).
export function relicsForWing(idx) {
  return [RELICS[(idx * 2) % 12], RELICS[(idx * 2 + 5) % 12], RELICS[(idx * 2 + 9) % 12]];
}

export const WEATHERS = [
  { id: 'petals', icon: '🌸', name: 'Petal Rain', blurb: 'combo chains linger twice as long' },
  { id: 'sunbeam', icon: '☀️', name: 'Sunbeam', blurb: 'lantern sight widened' },
  { id: 'mist', icon: '☁️', name: 'Glass Mist', blurb: 'sight thins — trust the map' },
  { id: 'breeze', icon: '🍃', name: 'Pollen Breeze', blurb: 'sprint stamina refills fast' },
];

// Old Bramble's quest for a wing: rotates seed-gathering, charting and
// orchid-hunting so returning to the gardener is a real detour decision.
export function questFor(idx, pollenTotal, orchids) {
  const kind = idx % 3;
  if (kind === 0) {
    const target = Math.max(5, Math.ceil(pollenTotal * 0.45));
    return { kind: 'seeds', target, label: `Gather ${target} sun-seeds`, icon: '✿' };
  }
  if (kind === 1) return { kind: 'map', target: 70, label: 'Chart 70% of this wing', icon: '🗺' };
  const target = Math.min(2, Math.max(1, orchids));
  return { kind: 'orchids', target, label: `Find ${target} moon orchid${target > 1 ? 's' : ''}`, icon: '🌙' };
}

export const QUEST_REWARD = { score: 400, bankedSeeds: 5, hearts: 1 };
