// Verdigris Vaults — the keeper's upgrade bench. Sun-seeds gathered in
// a wing are banked when the Sun Gate opens; between wings Wren spends
// them on a brighter lantern, swifter boots, a keener compass and a
// stouter heart. Upgrades persist in the save and change real rules:
// sight radius, walk speed, hint trails and max hearts.
'use strict';

export const UPGRADES = [
  { id: 'lantern', icon: '🪔', name: 'Lantern', max: 3, baseCost: 12, blurb: '+sight radius' },
  { id: 'boots', icon: '🥾', name: 'Boots', max: 3, baseCost: 12, blurb: '+walk speed' },
  { id: 'compass', icon: '🧭', name: 'Compass', max: 3, baseCost: 10, blurb: '+1 hint trail' },
  { id: 'heart', icon: '♥', name: 'Heart', max: 2, baseCost: 18, blurb: '+1 max heart' },
];

export function upgradeLevel(save, id) {
  return (save.upgrades && save.upgrades[id]) || 0;
}

export function upgradeCost(save, def) {
  const lvl = upgradeLevel(save, def.id);
  return lvl >= def.max ? null : def.baseCost + lvl * 10;
}

// Spend banked sun-seeds on one bench upgrade. Returns a message for
// the keeper's log, or null when the bench refuses (maxed / too dear).
export function buyUpgrade(save, id) {
  const def = UPGRADES.find(u => u.id === id);
  if (!def) return null;
  const cost = upgradeCost(save, def);
  if (cost === null) return `${def.name} is already at its finest.`;
  if ((save.seeds || 0) < cost) return `The bench wants ${cost} sun-seeds for ${def.name}; you hold ${save.seeds || 0}.`;
  save.seeds -= cost;
  save.upgrades = save.upgrades || {};
  save.upgrades[id] = upgradeLevel(save, id) + 1;
  return `${def.icon} ${def.name} improved to level ${save.upgrades[id]} (${def.blurb}). −${cost} sun-seeds.`;
}

// Fold owned upgrades into a fresh run's numbers.
export function applyUpgradeEffects(G, save, diffDef) {
  G.sightBonus = upgradeLevel(save, 'lantern') * 0.55;
  G.speedMul = 1 + upgradeLevel(save, 'boots') * 0.14;
  G.hintsLeft = diffDef.hints + upgradeLevel(save, 'compass');
  G.maxHearts = diffDef.hearts + upgradeLevel(save, 'heart');
  G.hearts = G.maxHearts;
}

export function upgradeSummary(save) {
  return UPGRADES.map(d => `${d.icon} ${d.name} ${'●'.repeat(upgradeLevel(save, d.id))}${'○'.repeat(d.max - upgradeLevel(save, d.id))}`).join('   ');
}
