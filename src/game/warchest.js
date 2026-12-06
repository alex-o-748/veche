// The war chest: what each faction puts into a battle, a defence against the Order or a
// campaign of the Veche. Three draft versions of the rules use it, differing only in how
// much a faction is obliged to put in (see RULE_VERSIONS in state.js):
//
//   warChest    each faction gives what it chooses, and nothing more
//   warTax      the Veche's level binds everyone: the median of the three votes, so a
//               faction is held to the level it voted for and may go above it
//   armyCredit  the city calls up every army to defend it and bills its faction, whether
//               it voted or not; a faction that cannot pay owes that much more
//
// An army costs armyCost coins (1 to defend, 2 to march out). A faction's coins send its
// own army first. What is left over calls up the armies of the factions that cannot pay for
// theirs, strongest first, then hires men: each coin adds rules.mercenaryStrength. A faction
// that could pay and chose not to keeps its army at home. No faction puts in more than
// armyCost + rules.warChestExtra. Every coin put in toward a battle that is won earns its
// payer Glory (rules with glory); the credit penalty buys no Glory.
//
// Where a version obliges a faction to pay, it pays even with an empty purse: its money goes
// below zero and its income makes it up. Plain warChest never does this — there a faction
// puts in only what it has.
//
// A vote of true gives one army's cost and false nothing, so yes/no votes still work.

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

// The level the Veche settles on under warTax: the middle of the three votes, so two
// factions wanted at least this much and two wanted at most this much.
export const getWarTaxLevel = (votes, armyCost, cap) =>
  [...votes.map((vote) => toPledge(vote, armyCost, cap))].sort((a, b) => a - b)[1];

// What the votes buy. kind is 'defence' or 'campaign' (only a defence calls up the levy).
// Returns:
//   pledges        the coins each faction puts in, which is what earns it Glory
//   owed           what actually leaves its purse (pledges, plus any credit penalty)
//   armies         the factions whose armies fight, in seat order
//   calledUp       those of them whose armies others paid for
//   mercenaries    the coins left over to hire men
//   extraStrength  the strength those men add
//   tax            the level the Veche bound everyone to (warTax), else 0
export const getWarChest = (state, votes, armyCost, kind = 'defence') => {
  const rules = getRules(state);
  const cap = warChestCap(rules, armyCost);
  const coinStrength = rules.mercenaryStrength || 0;
  const purseOf = (i) => Math.max(0, Math.floor(state.players[i].money));
  const wanted = [0, 1, 2].map((i) => toPledge(votes[i], armyCost, cap));

  // The Veche's level, and the army the city calls up whatever its faction voted. Neither
  // applies when nobody means to resist at all: then the region is simply given up.
  const tax = rules.warTax ? getWarTaxLevel(votes, armyCost, cap) : 0;
  const resisting = tax > 0 || wanted.some((coins) => coins >= armyCost);
  const levy = rules.armyCredit != null && kind === 'defence' && resisting ? armyCost : 0;

  // What each faction is in for: what it offered, but never less than it is obliged to give.
  // Only an obligation can be met on credit; what a faction gives freely, it gives from hand.
  const obliged = Math.max(tax, levy) > 0;
  const pledges = [0, 1, 2].map((i) =>
    obliged ? Math.max(Math.min(wanted[i], purseOf(i)), tax, levy) : Math.min(wanted[i], purseOf(i))
  );
  // A faction that could not cover what it owed pays the credit penalty on top
  const owed = pledges.map((coins, i) => (coins > purseOf(i) ? coins + (rules.armyCredit || 0) : coins));

  let purse = pledges.reduce((sum, coins) => sum + coins, 0);
  const armies = [];
  // Those who gave an army's cost send their own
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

  return {
    pledges,
    owed,
    armies,
    calledUp: calledUp.sort((a, b) => a - b),
    mercenaries: purse,
    extraStrength: purse * coinStrength,
    cap,
    tax,
  };
};

// Take what each faction owes from its purse (an obliged faction may go below zero)
export const payPledges = (players, owed) =>
  players.map((player, i) => (owed[i] > 0 ? { ...player, money: player.money - owed[i] } : player));
