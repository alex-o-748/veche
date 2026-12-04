// Headless game loop shared by the balance simulator and the snapshot check.
//
// playGame(engine, options) plays one all-AI game through a rules engine module
// (src/game, or the worker's bundle of it) and returns the final state.
//
// options.ruleset   a rules version id (RULE_VERSIONS in src/game/state.js), drafts included; the latest when missing
// options.rules     overrides of the version's rules, for tuning (e.g. { warChestExtra: 3 })
// options.policies  { [faction]: 'default' | 'never_pay' | 'defence_only' | 'never_bid' | 'all_in' | 'warrior' | 'builder' | 'forgetful' }
//   never_pay     pays for nothing shared: no defence, campaign, fortress, event costs or bids
//   defence_only  funds defences against the Order, nothing else shared
//   never_bid     plays as the AI does but never offers anything for an office
//   all_in        plays as the AI does but offers every coin it has for every office
//   warrior       builds as the AI does, but puts all it may into every defence and every
//                 campaign it can join (with a war chest, up to the cap)
//   builder       builds with every coin (keeps none back, buys no arms); joins no campaign and
//                 pays for a defence only when Pskov itself may be struck
//   forgetful     plays as the AI does but keeps no coin back when it builds, so an attack
//                 often finds it with nothing to pay
// options.onTurn    called with the state at the end of every turn
// options.onBattle  called with the state after every defence (or region given up) and campaign

const FACTIONS = ['Nobles', 'Merchants', 'Commoners'];

// Voting options a stingy faction picks: the ones that cost nothing
const freeOption = (event) =>
  (event.options.find((o) => !o.costText && !o.requiresMinMoney) || event.options[event.options.length - 1]).id;

// All a faction may put into a battle whose army costs armyCost (war chest), or whether it can pay
const allIn = (engine, state, p, armyCost) => {
  const money = Math.floor(state.players[p].money);
  if (!engine.getRules(state).warChest) return money >= armyCost;
  const most = Math.min(engine.warChestCap(engine.getRules(state), armyCost), money);
  return most >= armyCost ? most : 0;
};

const decideVote = (engine, state, p, event, policy) => {
  if (event.type === 'order_attack' && policy === 'warrior') {
    return allIn(engine, state, p, event.minCostPerPlayer || engine.DEFENSE_COST_PER_PLAYER);
  }
  if (event.type === 'order_attack' && policy === 'builder') {
    return engine.isPskovThreatened(state.regions, engine.getRules(state)) && engine.decideEventVote(state, p, event);
  }
  if (!['never_pay', 'defence_only'].includes(policy)) return engine.decideEventVote(state, p, event);
  if (event.type === 'order_attack') return policy === 'defence_only' ? engine.decideEventVote(state, p, event) : false;
  if (event.type === 'voting') return freeOption(event);
  if (event.type === 'auction') return '0';
  if (event.type === 'participation') return false;
  return engine.decideEventVote(state, p, event);
};

export function playGame(engine, options = {}) {
  const { ActionTypes, applyAction, nextPhase } = engine;
  const policies = FACTIONS.map((f) => options.policies?.[f] || 'default');
  // Factions that join shared spending (the bidding policies still do)
  const pays = (p) => !['never_pay', 'defence_only'].includes(policies[p]);
  const bidFor = (s, p) => {
    if (policies[p] === 'never_pay' || policies[p] === 'never_bid') return 0;
    if (policies[p] === 'all_in') return Math.floor(s.players[p].money);
    return engine.decideElectionBid(s, p);
  };
  // A campaign: what each faction puts in (or whether it joins)
  const campaignVote = (s, p) => {
    if (!pays(p) || policies[p] === 'builder') return false;
    if (policies[p] === 'warrior') return allIn(engine, s, p, engine.ATTACK_COST_PER_PLAYER);
    return engine.decideAttackVote(s, p);
  };
  // How each style builds: a builder keeps nothing back and buys no arms; a forgetful faction
  // keeps nothing back
  const constructionStyle = (s, p) => {
    if (policies[p] === 'builder') return { reserve: 0, equipment: false };
    if (policies[p] === 'forgetful') return { reserve: 0 };
    return undefined;
  };
  let state = engine.createInitialGameState({ ruleset: options.ruleset });
  if (options.rules) state = { ...state, rules: { ...state.rules, ...options.rules } };

  while (state.turn <= engine.MAX_TURNS && !state.gameOver) {
    // --- RESOURCES phase: just advance past it (nextPhase pays income) ---
    state = nextPhase(state);

    // --- CONSTRUCTION phase ---
    for (let p = 0; p < 3; p++) {
      const decision = engine.decideConstruction(state, p, constructionStyle(state, p));
      if (decision.regionName) {
        state = applyAction(state, { type: ActionTypes.SELECT_REGION, regionName: decision.regionName }).newState;
      }
      if (decision.buildingType) {
        state = applyAction(state, { type: ActionTypes.BUILD_BUILDING, buildingType: decision.buildingType }).newState;
      }
      if (decision.equipmentType) {
        state = applyAction(state, { type: ActionTypes.BUY_EQUIPMENT, item: decision.equipmentType }).newState;
      }
      if (decision.sendExpedition) {
        state = applyAction(state, { type: ActionTypes.SEND_EXPEDITION }).newState;
      }
      state = applyAction(state, { type: ActionTypes.NEXT_PLAYER }).newState;
    }

    state = nextPhase(state); // construction → events

    // --- EVENTS phase (a card can trigger a follow-up: the Order's retaliation) ---
    let eventLoops = 0;
    while (state.currentEvent && !state.eventResolved && eventLoops < 5) {
      eventLoops++;
      const event = state.currentEvent;
      for (let p = 0; p < 3; p++) {
        const vote = decideVote(engine, state, p, event, policies[p]);
        state = applyAction(state, { type: ActionTypes.VOTE_EVENT, vote }, p).newState;
      }
      state = applyAction(state, { type: ActionTypes.RESOLVE_EVENT }).newState;
      if (options.onBattle && event.type === 'order_attack' && state.battleResult) options.onBattle(state);
      if (state.gameOver) break;
    }
    if (state.gameOver) break;

    state = nextPhase(state); // events → veche

    // --- VECHE phase: on election turns, a Voevoda then a Posadnik ---
    let electionSteps = 0;
    while (state.election && electionSteps++ < 10) {
      const { election } = state;
      if (election.tied) {
        const winner = engine.decideElectionTieWinner(state);
        state = applyAction(state, { type: ActionTypes.DECIDE_ELECTION_TIE, winner }, election.presiding).newState;
      } else {
        const p = election.eligible.find((i) => election.bids[i] === null);
        state = applyAction(state, { type: ActionTypes.BID_ELECTION, bid: bidFor(state, p) }, p).newState;
      }
    }

    // --- then a campaign and a fortress, proposed as the AI proposes them in play
    // (by the Voevoda and the Posadnik once there are ones) ---
    const campaign = engine.decideCampaignProposal(state, engine.getProposers(state, 'attack'), campaignVote);
    if (campaign) {
      state = applyAction(state, { type: ActionTypes.INITIATE_ATTACK, targetRegion: campaign.targetRegion, proposer: campaign.proposer }).newState;
      const votes = [0, 1, 2].map((p) => campaignVote(state, p));
      for (let p = 0; p < 3; p++) {
        state = applyAction(state, { type: ActionTypes.VOTE_ATTACK, vote: votes[p] }, p).newState;
      }
      state = applyAction(state, { type: ActionTypes.EXECUTE_ATTACK }).newState;
      if (options.onBattle && state.battleResult) options.onBattle(state);
    }

    const fortress = engine.decideFortressProposal(state, engine.getProposers(state, 'fortress'), (s, p) => pays(p) && engine.decideFortressVote(s, p));
    if (fortress) {
      const votes = [0, 1, 2].map((p) => pays(p) && engine.decideFortressVote(state, p));
      state = applyAction(state, { type: ActionTypes.INITIATE_FORTRESS, targetRegion: fortress.targetRegion, proposer: fortress.proposer }).newState;
      for (let p = 0; p < 3; p++) {
        state = applyAction(state, { type: ActionTypes.VOTE_FORTRESS, vote: votes[p] }, p).newState;
      }
      state = applyAction(state, { type: ActionTypes.EXECUTE_FORTRESS }).newState;
    }

    if (options.onTurn) options.onTurn(state);
    state = nextPhase(state); // veche → resources (turn increments)
  }

  if (options.onTurn && state.gameOver) options.onTurn(state);
  return state;
}

// A compact, stable record of a state for snapshots (no effect ids, rounded money)
export const summarize = (state) => ({
  turn: state.turn,
  gameOver: Boolean(state.gameOver),
  players: state.players.map((p) => ({
    faction: p.faction,
    money: Math.round(p.money * 1000) / 1000,
    improvements: p.improvements,
    religiousBuildings: p.religiousBuildings,
    weapons: p.weapons,
    armor: p.armor,
    expeditions: p.expeditions,
    bonusPoints: Math.round((p.bonusPoints || 0) * 1000) / 1000,
    glory: p.glory || 0,
    prestige: p.prestige || 0,
  })),
  regions: Object.fromEntries(
    Object.entries(state.regions).map(([name, r]) => [
      name,
      `${r.controller}${r.fortress ? '+fort' : ''} ${Object.values(r.buildings).join('')}`,
    ])
  ),
  effects: state.activeEffects.map((e) => `${e.type}:${e.target}:${e.value}:${e.turnsRemaining}`),
  offices: state.offices ? `V${state.offices.voevoda ?? '-'} P${state.offices.posadnik ?? '-'}` : null,
});

// Play one seeded game and return its turn-by-turn summary
export function seededGameRecord(engine, seed, options = {}) {
  engine.setRandomSource(engine.createSeededRandom(seed));
  const turns = [];
  try {
    const final = playGame(engine, { ...options, onTurn: (s) => turns.push(summarize(s)) });
    const result = engine.getGameResult(final.turn > engine.MAX_TURNS || final.gameOver ? final : { ...final, turn: engine.MAX_TURNS + 1 });
    return {
      seed,
      ruleset: options.ruleset || 'standard',
      turns,
      result: result && { winner: result.winner.faction, scores: result.rankings.map((r) => [r.faction, r.victoryPoints]) },
    };
  } finally {
    engine.setRandomSource(null);
  }
}
