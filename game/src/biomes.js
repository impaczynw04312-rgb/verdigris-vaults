// Verdigris Vaults — wing biomes. Every pair of wings re-skins the
// conservatory: spring greens, copper autumn, drowned teal, night
// violet, and the gold of the Sun Gate Conservatory itself. A biome
// only changes palette and mood; the maze rules stay the keeper's.
'use strict';

export const BIOMES = [
  { name: 'Verdant Spring', hedgeHue: 138, floorHue: 84, accent: '#ffd76a', glow: 'rgba(255,214,120,' },
  { name: 'Copper Autumn', hedgeHue: 96, floorHue: 38, accent: '#ffb86a', glow: 'rgba(255,184,106,' },
  { name: 'Drowned Teal', hedgeHue: 178, floorHue: 168, accent: '#7fe8d8', glow: 'rgba(127,232,216,' },
  { name: 'Night Violet', hedgeHue: 252, floorHue: 268, accent: '#e6b8ff', glow: 'rgba(201,154,255,' },
  { name: 'Sun Gold', hedgeHue: 104, floorHue: 48, accent: '#ffe9a8', glow: 'rgba(255,233,168,' },
];

// Wings I–II spring, III–IV autumn, V–VI teal, VII violet, VIII gold.
export function biomeForWing(levelIdx) {
  if (levelIdx >= 7) return BIOMES[4];
  if (levelIdx >= 6) return BIOMES[3];
  if (levelIdx >= 4) return BIOMES[2];
  if (levelIdx >= 2) return BIOMES[1];
  return BIOMES[0];
}
