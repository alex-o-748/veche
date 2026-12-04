// The war chest (rules with warChest): each faction puts what it chooses into a battle,
// a defence against the Order or a campaign of the Veche.
//
// An army costs armyCost coins (1 to defend, 2 to march out). A faction's coins send its
// own army first. What is left over calls up the armies of the factions that cannot pay for
// theirs (they have less than an army's cost), strongest first, then hires men: each coin
// adds rules.mercenaryStrength. A faction that could pay and chose not to keeps its army at
// home. No faction puts in more than armyCost + rules.warChestExtra, or more than it has.
// Every coin paid toward a battle that is won earns its payer Glory (rules with glory).
//
// A vote of true pays one army's cost and false pays nothing, so yes/no votes still work.

import { getRules } from './state.js';
import { calculateTotalStrength } from './combat.js';

// The most one faction may put into a battle whose army costs armyCost
export const warChestCap = (rules, armyCost) => armyCost + (rules.warChestExtra || 0);

// A vote as coins, from 0 to cap: true is one army's cost; false, null or nonsense is nothing
export const toPledge = (vote, armyCost, cap) => {
  if (vote === true || vote === 'true') return Math.min(armyCost, cap);
  const coins = typeof vote === 'number' || typeof vote === 'string' ? Math.floor(Number(vote)) : 0;
  return Number.isFinite(coins) ? Math.max(0, Math.min(cap, coins)) : 0;
};

// What the votes buy. Returns:
//   pledges        what each faction pays (capped, and no more than it has)
//   armies         the factions whose armies fight, in seat order
//   calledUp       those of them whose armies others paid for
//   mercenaries    the coins left over to hire men
//   extraStrength  the strength they add
export const getWarChest = (state, votes, armyCost) => {
  const rules = getRules(state);
  const cap = warChestCap(rules, armyCost);
  const coinStrength = rules.mercenaryStrength || 0;
  const pledges = [0, 1, 2].map((i) =>
    Math.min(toPledge(votes[i], armyCost, cap), Math.max(0, Math.floor(state.players[i].money)))
  );

  let purse = pledges.reduce((sum, coins) => sum + coins, 0);
  const armies = [];
  // Those who paid an army's cost send their own
  pledges.forEach((coins, i) => {
    if (coins >= armyCost) {
      armies.push(i);
      purse -= armyCost;
    }
  });
  // The rest call up the armies of those who cannot pay for theirs, strongest first, while
  // an army is worth more than the men the same coins would hire (a weakened army may not be)
  const armyStrength = (i) => calculateTotalStrength(state.players, [i], state.activeEffects, state.offices);
  const calledUp = [];
  const unpaid = [0, 1, 2]
    .filter((i) => !armies.includes(i) && state.players[i].money < armyCost)
    .sort((a, b) => armyStrength(b) - armyStrength(a) || a - b);
  for (const i of unpaid) {
    if (purse < armyCost) break;
    if (armyStrength(i) <= armyCost * coinStrength) continue;
    calledUp.push(i);
    purse -= armyCost;
  }
  armies.push(...calledUp);
  armies.sort((a, b) => a - b);

  return { pledges, armies, calledUp: calledUp.sort((a, b) => a - b), mercenaries: purse, extraStrength: purse * coinStrength, cap };
};

// Take what each faction pledged from its purse
export const payPledges = (players, pledges) =>
  players.map((player, i) => (pledges[i] > 0 ? { ...player, money: player.money - pledges[i] } : player));
