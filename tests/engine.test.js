// Rules engine tests: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ActionTypes,
  applyAction,
  createInitialGameState,
  calculateVictoryPoints,
  getGameResult,
  getOrderAttackTargets,
  resolveEvent,
  eventDeck,
  drawEvent,
  nextPhase,
  setRandomSource,
  createSeededRandom,
  getRules,
  decideCampaignProposal,
  decideFortressProposal,
  decideElectionTieWinner,
  calculateTotalStrength,
  getProposers,
  ELECTION_TURNS,
  RULE_VERSIONS,
  RULESETS,
  PLAYABLE_RULE_VERSIONS,
  LATEST_RULES,
  resolveRuleVersion,
  isPlayableRuleVersion,
  toPledge,
  getWarChest,
} from '../src/game/index.js';

const attackCard = eventDeck.find((e) => e.id === 'order_attack_100');

// A state in the events phase with the given Order attack card up
const withAttack = (state, card = attackCard) => ({ ...state, phase: 'events', currentEvent: drawEventCard(card) });
const drawEventCard = (card) => JSON.parse(JSON.stringify(card));

const giveMoney = (state, amounts) => ({
  ...state,
  players: state.players.map((p, i) => ({ ...p, money: amounts[i] })),
});

const orderHolds = (state, ...regions) => ({
  ...state,
  regions: Object.fromEntries(
    Object.entries(state.regions).map(([name, r]) => [name, regions.includes(name) ? { ...r, controller: 'order' } : r])
  ),
});

test('a won defence gives each payer 1 Glory', () => {
  const state = withAttack(giveMoney(createInitialGameState(), [3, 3, 3]));
  const after = resolveEvent(state.currentEvent, state, [true, false, true], { targetIndex: 0, battleRoll: 0 });
  assert.equal(after.battleResult.type, 'defense_victory');
  assert.deepEqual(after.players.map((p) => p.glory), [1, 0, 1]);
  assert.deepEqual(after.players.map((p) => p.money), [2, 3, 2]);
  assert.equal(after.battleResult.glory, 1);
  assert.deepEqual(after.battleResult.participants, [0, 2]);
});

test('a lost defence gives no Glory and the coins are gone', () => {
  const state = withAttack(giveMoney(createInitialGameState(), [3, 3, 3]));
  const after = resolveEvent(state.currentEvent, state, [true, true, true], { targetIndex: 0, battleRoll: 0.999 });
  assert.equal(after.battleResult.type, 'defense_defeat');
  assert.deepEqual(after.players.map((p) => p.glory), [0, 0, 0]);
  assert.deepEqual(after.players.map((p) => p.money), [2, 2, 2]);
});

test('a fortress split 3 ways gives 2 Glory each', () => {
  let state = { ...giveMoney(createInitialGameState(), [3, 3, 3]), phase: 'veche' };
  state = applyAction(state, { type: ActionTypes.INITIATE_FORTRESS, targetRegion: 'ostrov' }).newState;
  for (let p = 0; p < 3; p++) state = applyAction(state, { type: ActionTypes.VOTE_FORTRESS, vote: true }, p).newState;
  const { newState, result } = applyAction(state, { type: ActionTypes.EXECUTE_FORTRESS });
  assert.equal(result.type, 'fortress_built');
  assert.equal(newState.regions.ostrov.fortress, true);
  assert.deepEqual(newState.players.map((p) => p.glory), [2, 2, 2]);
  assert.deepEqual(newState.players.map((p) => p.money), [1, 1, 1]);
});

test('a won campaign gives each attacker 2 Glory; a lost one none', () => {
  let state = orderHolds({ ...giveMoney(createInitialGameState(), [5, 5, 5]), phase: 'veche' });
  state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).newState;
  // Online votes arrive as strings
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 'true' }, 0).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: true }, 1).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: false }, 2).newState;

  const won = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }, null, { battleRoll: 0 }).newState;
  assert.equal(won.regions.bearhill.controller, 'republic');
  assert.deepEqual(won.players.map((p) => p.glory), [2, 2, 0]);

  const lost = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }, null, { battleRoll: 0.999 }).newState;
  assert.deepEqual(lost.players.map((p) => p.glory), [0, 0, 0]);
  assert.deepEqual(lost.players.map((p) => p.money), [3, 3, 5]);
});

test('once everyone has voted, a funded campaign cannot be called off', () => {
  let state = { ...giveMoney(createInitialGameState(), [5, 5, 5]), phase: 'veche' };
  state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill', proposer: 2 }).newState;
  assert.equal(state.attackProposer, 2);
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: true }, 0).newState;
  // Not everyone has voted yet: it can neither march nor be called off
  assert.ok(applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }).error);
  assert.ok(applyAction(state, { type: ActionTypes.CANCEL_ATTACK }).error);
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: true }, 1).newState;
  // The proposer declines, but the campaign is the backers' now
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: false }, 2).newState;
  assert.ok(applyAction(state, { type: ActionTypes.CANCEL_ATTACK }, 2).error);
  assert.ok(applyAction(state, { type: ActionTypes.CANCEL_ATTACK }).error);
  assert.equal(applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }, 2, { battleRoll: 0 }).result.type, 'attack_executed');
});

test('a campaign nobody can pay for is called off', () => {
  let state = { ...giveMoney(createInitialGameState(), [1, 1, 1]), phase: 'veche' };
  state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).newState;
  for (let p = 0; p < 3; p++) state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: p === 0 }, p).newState;
  const { newState, error } = applyAction(state, { type: ActionTypes.CANCEL_ATTACK });
  assert.equal(error, undefined);
  assert.equal(newState.attackPlanning, null);
});

test('each assembly debates one campaign and one fortress; the next assembly starts fresh', () => {
  let state = { ...giveMoney(createInitialGameState(), [9, 9, 9]), phase: 'veche' };
  state = applyAction(state, { type: ActionTypes.INITIATE_FORTRESS, targetRegion: 'ostrov' }).newState;
  for (let p = 0; p < 3; p++) state = applyAction(state, { type: ActionTypes.VOTE_FORTRESS, vote: true }, p).newState;
  state = applyAction(state, { type: ActionTypes.EXECUTE_FORTRESS }).newState;
  assert.ok(applyAction(state, { type: ActionTypes.INITIATE_FORTRESS, targetRegion: 'gdov' }).error);

  state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).newState;
  for (let p = 0; p < 3; p++) state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: true }, p).newState;
  state = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }, null, { battleRoll: 0.999 }).newState;
  assert.ok(applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).error);

  // Through events into the next turn's Veche
  state = nextPhase(state); // → resources
  state = nextPhase(state); // → construction
  state = nextPhase(state); // → events
  state = nextPhase(state); // → veche
  assert.equal(state.phase, 'veche');
  assert.deepEqual(state.vecheHeld, { attack: false, fortress: false });
  assert.equal(applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).error, undefined);
});

test('a campaign can only target a region the Republic can reach', () => {
  const state = { ...orderHolds(createInitialGameState(), 'pechory'), phase: 'veche' };
  assert.ok(applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).error);
  assert.equal(applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'pechory' }).error, undefined);
});

test('AI factions propose a campaign and a fortress the veche would back', () => {
  const state = { ...orderHolds(giveMoney(createInitialGameState(), [6, 6, 6]), 'izborsk'), phase: 'veche' };
  // Only seats 1 and 2 are AI: one of them speaks
  const campaign = decideCampaignProposal(state, [1, 2]);
  assert.deepEqual(campaign, { proposer: 1, targetRegion: 'izborsk' });
  const fortress = decideFortressProposal(state, [2]);
  assert.equal(fortress.proposer, 2);
  // Nobody can pay: nothing is proposed
  const broke = giveMoney(state, [0, 0, 0]);
  assert.equal(decideCampaignProposal(broke, [1, 2]), null);
  assert.equal(decideFortressProposal(broke, [1, 2]), null);
  // An assembly that has already debated a campaign hears no other
  assert.equal(decideCampaignProposal({ ...state, vecheHeld: { attack: true } }, [1, 2]), null);
});

test('Glory is never halved for Merchants', () => {
  const merchant = { faction: 'Merchants', improvements: 4, religiousBuildings: 2, bonusPoints: 1, glory: 5 };
  // 6 building VP × 0.65 + 1 bonus + 5 Glory
  assert.equal(calculateVictoryPoints(merchant, getRules(createInitialGameState())), 6 * 0.65 + 1 + 5);
  // Classic rules: × 0.5
  assert.equal(calculateVictoryPoints(merchant, getRules(createInitialGameState({ ruleset: 'classic' }))), 3 + 1 + 5);
});

test('classic rules earn no Glory', () => {
  const state = withAttack(giveMoney(createInitialGameState({ ruleset: 'classic' }), [3, 3, 3]));
  const after = resolveEvent(state.currentEvent, state, [true, true, true], { targetIndex: 0, battleRoll: 0 });
  assert.equal(after.battleResult.type, 'defense_victory');
  assert.deepEqual(after.players.map((p) => p.glory), [0, 0, 0]);
});

test('with the Order in Izborsk, Pskov is a possible target', () => {
  const state = orderHolds(createInitialGameState(), 'bearhill', 'pechory', 'izborsk');
  assert.ok(getOrderAttackTargets(state.regions, getRules(state)).includes('pskov'));
});

test('with no Order region next to Pskov, Pskov is not a target', () => {
  const state = createInitialGameState();
  assert.ok(!getOrderAttackTargets(state.regions, getRules(state)).includes('pskov'));
});

test('classic rules attack Pskov only when nothing else is in reach', () => {
  const state = orderHolds(createInitialGameState({ ruleset: 'classic' }), 'bearhill', 'pechory', 'izborsk');
  assert.ok(!getOrderAttackTargets(state.regions, getRules(state)).includes('pskov'));
});

test('a failed defence of Pskov ends the game', () => {
  const state = withAttack(giveMoney(orderHolds(createInitialGameState(), 'bearhill', 'pechory', 'izborsk'), [3, 3, 3]));
  const targets = getOrderAttackTargets(state.regions, getRules(state));
  const after = resolveEvent(state.currentEvent, state, [true, true, true], {
    targetIndex: targets.indexOf('pskov'),
    battleRoll: 0.999,
  });
  assert.equal(after.gameOver, true);
  assert.equal(getGameResult(after).gameOver, true);
});

test('classic rules: a burned church costs its owner 2 VP and no income', () => {
  setRandomSource(() => 0); // the fire picks the first building
  try {
    let state = createInitialGameState({ ruleset: 'classic' });
    state = {
      ...state,
      players: state.players.map((p) => (p.faction === 'Commoners' ? { ...p, improvements: 2, religiousBuildings: 1 } : p)),
      regions: {
        ...state.regions,
        pskov: { ...state.regions.pskov, buildings: { ...state.regions.pskov.buildings, commoner_church: 1 } },
      },
    };
    const before = JSON.stringify(state);
    const cityFire = eventDeck.find((e) => e.id === 'city_fire');
    const after = resolveEvent(cityFire, state, [null, null, null]);
    const commoners = after.players.find((p) => p.faction === 'Commoners');
    assert.equal(commoners.improvements, 1);
    assert.equal(commoners.religiousBuildings, 0);
    assert.equal(calculateVictoryPoints(commoners, getRules(after)), 1);
    assert.equal(after.regions.pskov.buildings.commoner_church, 0);
    assert.deepEqual(after.lastOutcome, { key: 'battle.cityFireDestroysBuilding', params: { building: 'commoner_church' } });
    // The previous state is untouched
    assert.equal(JSON.stringify(state), before);
  } finally {
    setRandomSource(null);
  }
});

test('stored event cards survive JSON and still resolve', () => {
  const { event } = drawEvent([], 0);
  assert.equal(typeof event.effect, 'undefined');
  assert.equal(typeof event.effects, 'undefined');
  const squirrels = JSON.parse(JSON.stringify(eventDeck.find((e) => e.id === 'giant_squirrels')));
  const after = resolveEvent(squirrels, createInitialGameState(), ['befriend', 'befriend', 'skin_them']);
  assert.equal(after.lastOutcome.key, 'battle.squirrelsBefriended');
});

test('Fur Auction and Giant Squirrels are in the deck', () => {
  const ids = eventDeck.map((e) => e.id);
  assert.ok(ids.includes('fur_auction'));
  assert.ok(ids.includes('giant_squirrels'));
});

test('saves without glory load with glory 0', () => {
  const state = createInitialGameState();
  const old = { ...state, players: state.players.map(({ glory, ...p }) => ({ ...p, improvements: 1 })) };
  delete old.rules;
  const result = getGameResult({ ...old, turn: 21 });
  assert.deepEqual(result.rankings.map((r) => r.breakdown.glory), [0, 0, 0]);
});

test('online: players build at the same time, each in their own region', () => {
  let state = createInitialGameState({ simultaneousConstruction: true });
  state = nextPhase(giveMoney(state, [5, 5, 5])); // resources → construction
  state = applyAction(state, { type: ActionTypes.BUILD_BUILDING, buildingType: 'commoner_huts', regionName: 'ostrov' }, 2).newState;
  state = applyAction(state, { type: ActionTypes.BUILD_BUILDING, buildingType: 'noble_manor', regionName: 'gdov' }, 0).newState;
  assert.equal(state.regions.ostrov.buildings.commoner_huts, 1);
  assert.equal(state.regions.gdov.buildings.noble_manor, 1);
  // Building another faction's building is refused
  const refused = applyAction(state, { type: ActionTypes.BUILD_BUILDING, buildingType: 'noble_manor', regionName: 'pechory' }, 1).newState;
  assert.equal(refused.regions.pechory.buildings.noble_manor, 0);
  // When everyone is ready the phase moves on
  for (let p = 0; p < 3; p++) state = applyAction(state, { type: ActionTypes.SET_CONSTRUCTION_READY }, p).newState;
  assert.equal(state.phase, 'events');
  assert.ok(state.currentEvent);
});

test('online: the end of the Veche pays income and goes straight to construction', () => {
  let state = { ...createInitialGameState({ simultaneousConstruction: true }), phase: 'veche' };
  state = nextPhase(state);
  assert.equal(state.phase, 'construction');
  assert.equal(state.turn, 2);
  assert.ok(state.players.every((p) => p.money > 0));
});

test('seeded games replay identically', () => {
  const play = () => {
    setRandomSource(createSeededRandom(42));
    try {
      let state = createInitialGameState();
      for (let i = 0; i < 12; i++) state = nextPhase(state);
      return JSON.stringify(state);
    } finally {
      setRandomSource(null);
    }
  };
  assert.equal(play(), play());
});

// ---- Offices: the Voevoda and the Posadnik ----

// The Veche of an election turn (the Voevoda's first, unless another office is named), with money in hand
const electionVeche = (money = [5, 5, 5], overrides = {}, office = 'voevoda') => {
  let state = { ...giveMoney(createInitialGameState(), money), turn: ELECTION_TURNS[office][0], phase: 'events', ...overrides };
  state = nextPhase(state); // → veche: the election opens
  return state;
};
const bid = (state, p, amount) => applyAction(state, { type: ActionTypes.BID_ELECTION, bid: amount }, p);

test('an election turn opens the Veche with the Voevoda election; proposals wait', () => {
  const state = electionVeche();
  assert.equal(state.election.office, 'voevoda');
  assert.deepEqual(state.election.eligible, [0, 1, 2]);
  assert.ok(applyAction(state, { type: ActionTypes.INITIATE_FORTRESS, targetRegion: 'ostrov' }).error);
  assert.ok(applyAction(state, { type: ActionTypes.NEXT_PHASE }).error);
  // Other turns have no election, and classic rules none at all
  assert.equal(nextPhase({ ...createInitialGameState(), turn: 4, phase: 'events' }).election, null);
  // The Posadnik is elected at assemblies of its own
  assert.equal(nextPhase({ ...createInitialGameState(), turn: ELECTION_TURNS.posadnik[0], phase: 'events' }).election.office, 'posadnik');
  const all = [...ELECTION_TURNS.voevoda, ...ELECTION_TURNS.posadnik];
  assert.equal(new Set(all).size, all.length, 'no assembly elects both offices');
  assert.equal(nextPhase({ ...createInitialGameState({ ruleset: 'classic' }), turn: 3, phase: 'events' }).election, null);
});

test('the highest offer wins and only the winner pays; churches add to an offer', () => {
  let state = electionVeche([5, 5, 5]);
  state = { ...state, players: state.players.map((p, i) => (i === 2 ? { ...p, improvements: 2, religiousBuildings: 2 } : p)) };
  state = bid(state, 0, 3).newState;
  state = bid(state, 1, 1).newState;
  state = bid(state, 2, 2).newState; // 2 coins + 2 churches = 4
  assert.equal(state.offices.voevoda, 2);
  assert.deepEqual(state.players.map((p) => p.money), [5, 5, 3]);
  assert.equal(state.players[2].prestige, 2);
  assert.deepEqual(state.electionResults[0].offers, [3, 1, 4]);
  assert.equal(state.election, null); // one office per assembly
});

test('the Posadnik election is closed to the Voevoda, and the Voevoda\'s to the Posadnik', () => {
  let state = electionVeche([5, 5, 5], { offices: { voevoda: 2, posadnik: null } }, 'posadnik');
  assert.equal(state.election.office, 'posadnik');
  assert.deepEqual(state.election.eligible, [0, 1]);
  assert.ok(bid(state, 2, 1).error);
  state = bid(state, 0, 0).newState;
  state = bid(state, 1, 2).newState;
  assert.deepEqual(state.offices, { voevoda: 2, posadnik: 1 });
  assert.equal(state.election, null);
  assert.equal(calculateVictoryPoints(state.players[1], getRules(state)), 2);

  const next = electionVeche([5, 5, 5], { offices: { voevoda: 2, posadnik: 1 } });
  assert.deepEqual(next.election.eligible, [0, 2]);
});

test('offers must be whole coins the faction has', () => {
  const state = electionVeche([2, 2, 2]);
  assert.ok(bid(state, 0, 3).error);
  assert.ok(bid(state, 0, 1.5).error);
  assert.ok(bid(state, 0, -1).error);
  assert.equal(bid(state, 0, 2).error, undefined);
});

test('the outgoing Posadnik breaks a tie; at the first election lots are drawn', () => {
  // A sitting Posadnik (Merchants) decides
  let state = electionVeche([3, 3, 3], { offices: { voevoda: 0, posadnik: 1 } });
  assert.ok(bid(state, 1, 0).error); // the Posadnik cannot stand for Voevoda
  state = bid(state, 0, 2).newState;
  state = bid(state, 2, 2).newState;
  assert.deepEqual(state.election.tied, [0, 2]);
  assert.ok(applyAction(state, { type: ActionTypes.DECIDE_ELECTION_TIE, winner: 2 }, 0).error); // not the Posadnik
  assert.ok(applyAction(state, { type: ActionTypes.DECIDE_ELECTION_TIE, winner: 1 }, 1).error); // not tied
  state = applyAction(state, { type: ActionTypes.DECIDE_ELECTION_TIE, winner: 2 }, 1).newState;
  assert.equal(state.offices.voevoda, 2);
  assert.equal(state.electionResults[0].decidedBy, 'posadnik');

  // No Posadnik yet: lots
  let first = electionVeche([3, 3, 3]);
  for (let p = 0; p < 3; p++) first = bid(first, p, 1).newState;
  assert.equal(first.electionResults[0].decidedBy, 'lots');
  assert.ok([0, 1, 2].includes(first.offices.voevoda));
});

test('an AI Posadnik breaks a tie for itself, else for the faction furthest behind', () => {
  const state = electionVeche([3, 3, 3], { offices: { voevoda: null, posadnik: 1 } });
  assert.equal(decideElectionTieWinner({ ...state, election: { ...state.election, tied: [1, 2] } }), 1);
  const behind = { ...state, players: state.players.map((p, i) => (i === 0 ? { ...p, glory: 4 } : p)) };
  assert.equal(decideElectionTieWinner({ ...behind, election: { ...behind.election, tied: [0, 2] } }), 2);
});

test('only the Voevoda calls campaigns and only the Posadnik fortresses, once elected', () => {
  const base = { ...giveMoney(createInitialGameState(), [6, 6, 6]), phase: 'veche' };
  // Before the first election anyone may
  assert.deepEqual(getProposers(base, 'attack'), [0, 1, 2]);
  assert.equal(applyAction(base, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).error, undefined);

  const held = { ...base, offices: { voevoda: 0, posadnik: 2 } };
  assert.ok(applyAction(held, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }, 1).error);
  assert.equal(applyAction(held, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }, 0).error, undefined);
  assert.ok(applyAction(held, { type: ActionTypes.INITIATE_FORTRESS, targetRegion: 'ostrov', proposer: 0 }).error);
  assert.equal(applyAction(held, { type: ActionTypes.INITIATE_FORTRESS, targetRegion: 'ostrov', proposer: 2 }).error, undefined);
  // The AI asks only the office holder
  assert.equal(decideFortressProposal(held, getProposers(held, 'fortress')).proposer, 2);
});

test('the Voevoda adds 5 strength to a battle it fights in', () => {
  const state = createInitialGameState();
  const offices = { voevoda: 1, posadnik: null };
  const without = calculateTotalStrength(state.players, [0, 1], state.activeEffects);
  assert.equal(calculateTotalStrength(state.players, [0, 1], state.activeEffects, offices), without + 5);
  assert.equal(calculateTotalStrength(state.players, [0, 2], state.activeEffects, offices), calculateTotalStrength(state.players, [0, 2], state.activeEffects));
});

test('a split vote goes the Posadnik\'s way', () => {
  const card = drawEventCard(eventDeck.find((e) => e.id === 'merchants_robbed'));
  const votes = ['rob_foreign', 'demand_compensation', 'trade_risk'];
  // No Posadnik: the card's default (trade is risk)
  assert.equal(resolveEvent(card, createInitialGameState(), votes).lastOutcome.key, 'battle.tradeDisrupted');
  // The Merchants hold the office: their choice (demand compensation) carries
  const merchantsPosadnik = { ...giveMoney(createInitialGameState(), [2, 2, 2]), offices: { voevoda: null, posadnik: 1 } };
  const after = resolveEvent(card, merchantsPosadnik, votes);
  assert.ok(['battle.compensationFailed', 'battle.compensationReceived'].includes(after.lastOutcome.key));
});

test('stone churches: fire spares them under the standard rules', () => {
  let state = createInitialGameState();
  state = {
    ...state,
    players: state.players.map((p) => (p.faction === 'Commoners' ? { ...p, improvements: 1, religiousBuildings: 1 } : p)),
    regions: { ...state.regions, pskov: { ...state.regions.pskov, buildings: { ...state.regions.pskov.buildings, commoner_church: 1 } } },
  };
  const after = resolveEvent(eventDeck.find((e) => e.id === 'city_fire'), state, [null, null, null]);
  assert.equal(after.regions.pskov.buildings.commoner_church, 1);
  assert.equal(after.lastOutcome.key, 'battle.cityFireNoBuildings');
});

test('old classic saves stay classic: no offices, no stone churches', () => {
  const old = { ...createInitialGameState({ ruleset: 'classic' }), rules: { glory: false, siege: false, merchantVpMultiplier: 0.5 } };
  assert.equal(getRules(old).offices, false);
  assert.equal(getRules(old).stoneChurches, false);
});

test('the relics church costs 3 in all, shared by those who voted for it', () => {
  const card = eventDeck.find((e) => e.id === 'relics_found');
  const state = giveMoney(createInitialGameState(), [3, 3, 3]);
  const after = resolveEvent(card, state, ['build_temple', 'build_temple', 'deception']);
  assert.deepEqual(after.players.map((p) => p.money), [1.5, 1.5, 3]);
  assert.equal(after.lastOutcome.key, 'battle.relicsChurchBuilt');
});

// ---- Rule versions ----

// A frozen copy of every published version's rules: a published version never changes.
// Publishing a version means adding its rules here; changing the rules means a new version.
const PUBLISHED_RULES = {
  classic: { glory: false, siege: false, offices: false, stoneChurches: false, merchantVpMultiplier: 0.5 },
  standard: { glory: true, siege: true, offices: true, stoneChurches: true, merchantVpMultiplier: 0.65 },
};

test('published rule versions keep their rules', () => {
  for (const version of RULE_VERSIONS.filter((v) => !v.draft)) {
    assert.ok(PUBLISHED_RULES[version.id], `"${version.id}" is published: add its rules to PUBLISHED_RULES`);
    assert.deepEqual(version.rules, PUBLISHED_RULES[version.id], `the rules of the published version "${version.id}" changed`);
  }
  // A published version stays: saved games and online rooms may use it
  for (const id of Object.keys(PUBLISHED_RULES)) {
    assert.ok(RULE_VERSIONS.some((v) => v.id === id && !v.draft), `the published version "${id}" is gone`);
  }
});

test('rule versions have unique ids; new games use the newest one players can choose', () => {
  const ids = RULE_VERSIONS.map((v) => v.id);
  assert.equal(new Set(ids).size, ids.length);
  const published = RULE_VERSIONS.filter((v) => !v.draft);
  assert.deepEqual(PLAYABLE_RULE_VERSIONS.map((v) => v.id), published.map((v) => v.id).reverse());
  assert.equal(LATEST_RULES, published[published.length - 1].id);
  assert.equal(createInitialGameState().ruleset, LATEST_RULES);
});

test('a game is played under the version it was started with; an unknown id gets the latest', () => {
  for (const version of RULE_VERSIONS) {
    const state = createInitialGameState({ ruleset: version.id });
    assert.equal(state.ruleset, version.id);
    assert.deepEqual(getRules(state), version.rules);
  }
  assert.equal(resolveRuleVersion('no-such-rules'), LATEST_RULES);
  assert.equal(createInitialGameState({ ruleset: 'no-such-rules' }).ruleset, LATEST_RULES);
});

test('players can choose only published versions', () => {
  for (const version of RULE_VERSIONS) assert.equal(isPlayableRuleVersion(version.id), !version.draft);
  for (const id of ['no-such-rules', undefined, null, '']) assert.equal(isPlayableRuleVersion(id), false);
});

test('a save from before rule versions plays the standard rules, and restarts under them', () => {
  const { ruleset, rules, ...old } = createInitialGameState({ ruleset: 'classic' });
  assert.deepEqual(getRules(old), RULESETS.standard);
  const restarted = applyAction(old, { type: ActionTypes.RESET_GAME }).newState;
  assert.equal(restarted.ruleset, 'standard');
});

test('a restarted game keeps its rules version', () => {
  for (const version of RULE_VERSIONS) {
    const state = createInitialGameState({ ruleset: version.id, simultaneousConstruction: true });
    const restarted = applyAction({ ...state, turn: 9 }, { type: ActionTypes.RESET_GAME }).newState;
    assert.equal(restarted.ruleset, version.id);
    assert.equal(restarted.turn, 1);
    assert.equal(restarted.simultaneousConstruction, true);
  }
});

test('every version players can choose has a name and a description in every language', () => {
  for (const lang of ['en', 'ru']) {
    const { rules } = JSON.parse(readFileSync(new URL(`../src/locales/${lang}/translation.json`, import.meta.url), 'utf8'));
    for (const version of PLAYABLE_RULE_VERSIONS) {
      const text = rules?.versions?.[version.id];
      assert.ok(text?.name && text?.desc, `rules.versions.${version.id} needs a name and a desc in ${lang}`);
    }
  }
});

// ---- The war chest (the draft "warchest" rules) ----

const warchest = (money) => giveMoney(createInitialGameState({ ruleset: 'warchest' }), money);

test('war chest: a vote is coins; yes is one army, no is nothing, and nobody goes past the cap', () => {
  assert.equal(toPledge(true, 1, 3), 1);
  assert.equal(toPledge('true', 2, 4), 2);
  assert.equal(toPledge(false, 1, 3), 0);
  assert.equal(toPledge(null, 1, 3), 0);
  assert.equal(toPledge('2', 1, 3), 2);
  assert.equal(toPledge(9, 1, 3), 3);
  assert.equal(toPledge(-1, 1, 3), 0);
  assert.equal(toPledge(1.7, 1, 3), 1);
  assert.equal(toPledge('lots', 1, 3), 0);
});

test('war chest: your coins send your army; spare coins call up the others, strongest first, then hire men', () => {
  // The Merchants send their army and pay for the Commoners', who have nothing; the last coin hires men
  const chest = getWarChest(warchest([5, 5, 0]), [1, 3, 0], 1);
  assert.deepEqual(chest.pledges, [1, 3, 0]);
  assert.deepEqual(chest.armies, [0, 1, 2]);
  assert.equal(chest.mercenaries, 1);
  assert.equal(chest.extraStrength, 5);
  // Nobody pays more than they have, or more than the cap (an army and 2 coins)
  assert.deepEqual(getWarChest(warchest([2.5, 9, 0]), [3, 9, 1], 1).pledges, [2, 3, 0]);
  // A spare coin calls up the strongest army first: the Nobles (40) before the Commoners (25)
  assert.deepEqual(getWarChest(warchest([0, 5, 0]), [0, 2, 0], 1).armies, [0, 1]);
  // An army weaker than the men its coins would hire stays at home
  const weak = { ...warchest([5, 0, 5]), activeEffects: [{ type: 'strength_penalty', target: 'Merchants', value: -12, turnsRemaining: 2 }] };
  const chestWeak = getWarChest(weak, [1, 0, 2], 1);
  assert.deepEqual(chestWeak.armies, [0, 2]);
  assert.equal(chestWeak.mercenaries, 1);
});

test('war chest: a defence is fought with what each put in; every coin of a won battle earns its payer Glory', () => {
  const state = withAttack(warchest([3, 3, 0]));
  const won = resolveEvent(state.currentEvent, state, [1, 3, 0], { targetIndex: 0, battleRoll: 0 });
  assert.equal(won.battleResult.type, 'defense_victory');
  assert.deepEqual(won.battleResult.participants, [0, 1, 2]);
  assert.deepEqual(won.players.map((p) => p.money), [2, 0, 0]);
  assert.deepEqual(won.players.map((p) => p.glory), [1, 3, 0]);
  assert.deepEqual(won.battleResult.gloryByPlayer, [1, 3, 0]);
  // All three armies, and 5 strength of hired men
  const fortress = state.regions[won.battleResult.region].fortress ? 10 : 0;
  const armies = calculateTotalStrength(state.players, [0, 1, 2], state.activeEffects, state.offices);
  assert.equal(won.battleResult.pskovStrength, armies + 5 + fortress);

  const lost = resolveEvent(state.currentEvent, state, [1, 3, 0], { targetIndex: 0, battleRoll: 0.999 });
  assert.equal(lost.battleResult.type, 'defense_defeat');
  assert.deepEqual(lost.players.map((p) => p.glory), [0, 0, 0]);
  assert.deepEqual(lost.players.map((p) => p.money), [2, 0, 0]);

  // Yes and no still work: yes is one coin
  const yesNo = resolveEvent(state.currentEvent, state, [true, false, false], { targetIndex: 0, battleRoll: 0 });
  assert.deepEqual(yesNo.battleResult.participants, [0]);
  assert.deepEqual(yesNo.players.map((p) => p.glory), [1, 0, 0]);
  // Nothing put in: the region is given up
  assert.equal(resolveEvent(state.currentEvent, state, [0, 0, 0], { targetIndex: 0 }).battleResult.type, 'surrendered');
});

test('war chest: a pledge is kept as coins, and nobody pledges more than they have', () => {
  let state = withAttack(warchest([2, 1, 0]));
  assert.equal(applyAction(state, { type: ActionTypes.VOTE_EVENT, vote: 2 }, 1).error, 'Not enough money');
  state = applyAction(state, { type: ActionTypes.VOTE_EVENT, vote: '2' }, 0).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_EVENT, vote: true }, 1).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_EVENT, vote: false }, 2).newState;
  assert.deepEqual(state.eventVotes, [2, 1, 0]);
});

test('war chest: a campaign marches with the armies its pledges send; Glory by the coins each paid', () => {
  let state = { ...warchest([5, 1, 5]), phase: 'veche' };
  state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).newState;
  assert.equal(applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 2 }, 1).error, 'Not enough money');
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 4 }, 0).newState; // own army, and 2 to spare
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 1 }, 1).newState; // not an army's worth
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: true }, 2).newState; // own army: 2 coins
  assert.deepEqual(state.attackVotes, [4, 1, 2]);
  // 7 coins: three armies (the Merchants' paid from what was spare) and one coin of hired men
  assert.ok(applyAction(state, { type: ActionTypes.CANCEL_ATTACK }).error);

  const won = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }, null, { battleRoll: 0 }).newState;
  assert.equal(won.regions.bearhill.controller, 'republic');
  assert.deepEqual(won.battleResult.participants, [0, 1, 2]);
  assert.equal(won.battleResult.extraStrength, 5);
  assert.deepEqual(won.players.map((p) => p.glory), [4, 1, 2]);
  assert.deepEqual(won.players.map((p) => p.money), [1, 0, 3]);

  const lost = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }, null, { battleRoll: 0.999 }).newState;
  assert.deepEqual(lost.players.map((p) => p.glory), [0, 0, 0]);
  assert.deepEqual(lost.players.map((p) => p.money), [1, 0, 3]);
});

test('war chest: a campaign whose pledges send no army is called off, and nobody pays', () => {
  let state = { ...warchest([5, 5, 5]), phase: 'veche' };
  state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 1 }, 0).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 0 }, 1).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: false }, 2).newState;
  const { newState, result } = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK });
  assert.equal(result.reason, 'insufficient_funds');
  assert.equal(newState.attackPlanning, null);
  assert.deepEqual(newState.players.map((p) => p.money), [5, 5, 5]);
});

// ---- The draft versions that oblige a faction to pay ----

const underRules = (id, money) => giveMoney(createInitialGameState({ ruleset: id }), money);

test('war tax: the Veche is held to the middle vote, and a faction may go above it', () => {
  const state = withAttack(underRules('wartax', [5, 5, 5]));
  const chest = getWarChest(state, [0, 2, 3], 1, 'defence');
  assert.equal(chest.tax, 2);
  // The one who wanted nothing still pays the level; the one who wanted more pays more
  assert.deepEqual(chest.pledges, [2, 2, 3]);
  assert.deepEqual(chest.owed, [2, 2, 3]);
  assert.deepEqual(chest.armies, [0, 1, 2]);
  assert.equal(chest.mercenaries, 4);

  const won = resolveEvent(state.currentEvent, state, [0, 2, 3], { targetIndex: 0, battleRoll: 0 });
  assert.deepEqual(won.players.map((p) => p.money), [3, 3, 2]);
  assert.deepEqual(won.players.map((p) => p.glory), [2, 2, 3]);
});

test('war tax: a faction with nothing pays the level out of its income, and nobody resists at level 0', () => {
  const state = withAttack(underRules('wartax', [0, 5, 5]));
  const after = resolveEvent(state.currentEvent, state, [0, 2, 2], { targetIndex: 0, battleRoll: 0 });
  assert.equal(after.battleResult.type, 'defense_victory');
  assert.equal(after.players[0].money, -2);
  assert.deepEqual(after.players.map((p) => p.glory), [2, 2, 2]);
  // Two factions against: the level is 0 and the region is given up, at no cost to anyone
  const givenUp = resolveEvent(state.currentEvent, state, [3, 0, 0], { targetIndex: 0 });
  assert.equal(givenUp.battleResult.type, 'surrendered');
  assert.deepEqual(givenUp.players.map((p) => p.money), [0, 5, 5]);
});

test('the levy: every army defends the city whatever its faction voted, and is billed for it', () => {
  const state = withAttack(underRules('warcredit', [3, 3, 0]));
  const chest = getWarChest(state, [1, false, false], 1, 'defence');
  assert.deepEqual(chest.pledges, [1, 1, 1]);
  // The faction with an empty purse owes the army's cost and the credit on top
  assert.deepEqual(chest.owed, [1, 1, 1.5]);
  assert.deepEqual(chest.armies, [0, 1, 2]);

  const won = resolveEvent(state.currentEvent, state, [1, false, false], { targetIndex: 0, battleRoll: 0 });
  assert.equal(won.battleResult.type, 'defense_victory');
  assert.deepEqual(won.players.map((p) => p.money), [2, 2, -1.5]);
  // Glory follows the coins put in, not the credit penalty
  assert.deepEqual(won.players.map((p) => p.glory), [1, 1, 1]);
});

test('the levy: nobody is called up when no faction means to resist', () => {
  const state = withAttack(underRules('warcredit', [3, 3, 3]));
  const after = resolveEvent(state.currentEvent, state, [0, 0, 0], { targetIndex: 0 });
  assert.equal(after.battleResult.type, 'surrendered');
  assert.deepEqual(after.players.map((p) => p.money), [3, 3, 3]);
});

test('the levy: marching out stays voluntary, so a campaign bills nobody who stayed home', () => {
  let state = { ...underRules('warcredit', [5, 5, 5]), phase: 'veche' };
  state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: 'bearhill' }).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 2 }, 0).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 2 }, 1).newState;
  state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: 0 }, 2).newState;
  const won = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }, null, { battleRoll: 0 }).newState;
  assert.deepEqual(won.battleResult.participants, [0, 1]);
  assert.deepEqual(won.players.map((p) => p.money), [3, 3, 5]);
  assert.deepEqual(won.players.map((p) => p.glory), [2, 2, 0]);
});
