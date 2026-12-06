// Game state constants and initial state factory

export const PHASES = ['resources', 'construction', 'events', 'veche'];

export const PHASE_NAMES = {
  resources: 'Resources',
  construction: 'Construction',
  events: 'Events',
  veche: 'City Assembly',
};

export const PHASE_DESCRIPTIONS = {
  resources: 'Players receive income from controlled regions and improvements',
  construction: 'Players can build improvements, fortresses, and buy equipment',
  events: 'Draw and resolve an event card',
  veche: 'Assembly of citizens making collective decisions',
};

export const FACTIONS = ['Nobles', 'Merchants', 'Commoners'];

// Base strength by faction
export const FACTION_BASE_STRENGTH = {
  Nobles: 40,
  Merchants: 15,
  Commoners: 25,
};

// Building definitions
export const BUILDING_TYPES = {
  commoner_huts: { name: 'Huts', cost: 2, faction: 'Commoners', maxPerRegion: 1 },
  commoner_church: { name: 'Village Church', cost: 2, faction: 'Commoners', maxPerRegion: 1 },
  noble_manor: { name: 'Manor', cost: 2, faction: 'Nobles', maxPerRegion: 1 },
  noble_monastery: { name: 'Monastery', cost: 2, faction: 'Nobles', maxPerRegion: 1 },
  merchant_mansion: { name: 'Mansion', cost: 2, faction: 'Merchants', maxPerRegion: 7, pskovOnly: true },
  merchant_church: { name: 'Church', cost: 2, faction: 'Merchants', maxPerRegion: 7, pskovOnly: true },
};

// Religious building types (give more VP but no income)
export const RELIGIOUS_BUILDING_TYPES = new Set(['commoner_church', 'noble_monastery', 'merchant_church']);

export const BUILDING_NAMES = {
  commoner_huts: 'Huts',
  commoner_church: 'Village Church',
  noble_manor: 'Manor',
  noble_monastery: 'Monastery',
  merchant_mansion: 'Mansion',
  merchant_church: 'Merchant Church',
};

// Equipment costs
export const EQUIPMENT_COSTS = {
  weapons: 1,
  armor: 1,
};

// Expedition constants
export const EXPEDITION_COST = 1;
export const EXPEDITION_MAX_PER_GAME = 3;
export const EXPEDITION_PROFIT = 3;
export const EXPEDITION_WINDFALL = 6;

// Combat constants
export const FORTRESS_DEFENSE_BONUS = 10;
export const EQUIPMENT_STRENGTH_BONUS = 5;
export const ORDER_BASE_STRENGTH = 100;

// Order turn-based scaling: Order grows stronger over time
// Every ORDER_SCALING_INTERVAL turns, Order gains ORDER_TURN_SCALING strength
export const ORDER_TURN_SCALING = 5;
export const ORDER_SCALING_INTERVAL = 4;
export const DEFENSE_COST_TOTAL = 3;
export const ATTACK_COST_TOTAL = 6;
export const FORTRESS_COST_TOTAL = 6;

// What each faction pays to fund a defence or to join a Veche campaign
export const DEFENSE_COST_PER_PLAYER = 1;
export const ATTACK_COST_PER_PLAYER = 2;

// Glory: VP earned for every coin spent on a defence or campaign that wins,
// or on a fortress that gets built. Never halved for Merchants, never lost.
export let GLORY_PER_COIN = 1;

// Merchant buildings sit safe inside Pskov, so they are worth less VP.
// Building VP only: Glory and bonus points are never multiplied.
// Classic rules use ×0.5; with Glory, the siege and the offices, ×0.65 keeps Merchants near a 30% win rate.
export const MERCHANT_VP_MULTIPLIER = 0.5;
export const MERCHANT_VP_MULTIPLIER_STANDARD = 0.65;

// Balance experiments only (simulate.js --glory= / --merchant-vp=): override the tuning knobs
export let merchantVpOverride = null;
export const setTuning = ({ gloryPerCoin, merchantVpMultiplier } = {}) => {
  if (gloryPerCoin !== undefined) GLORY_PER_COIN = gloryPerCoin;
  if (merchantVpMultiplier !== undefined) merchantVpOverride = merchantVpMultiplier;
};

// Offices: the Veche elects a Voevoda (war) and a Posadnik (peace) at the assembly of these turns.
// The two are staggered, so no assembly holds both. Each term runs until that office's next
// election. Before an office is first filled, anyone may do what it alone does.
export const ELECTION_TURNS = {
  voevoda: [3, 8, 13, 18],
  posadnik: [6, 11, 16],
};
// VP for taking an office. Never multiplied for Merchants.
export const PRESTIGE_PER_TERM = 2;
// Every church or monastery adds this much to its owner's offer in an election
export const CHURCH_INFLUENCE = 1;
// The Voevoda leads the host: extra strength in every battle the Voevoda fights
export const VOEVODA_STRENGTH_BONUS = 5;

// ---- Rule versions ----
//
// A game is played under one version of the rules, chosen when it starts. A published
// version never changes: changing the rules means adding a new version, so saved games
// keep the rules they started with and players can go back to a version they preferred.
// The tests hold published versions still: their rules are compared with a frozen copy,
// and the snapshot check (node simulate.js --check) replays seeded games of every version.
// docs/BALANCE.md ("Rule versions") has the steps for adding one.
//
// Each version lists the rules that differ between versions; the engine reads them through
// getRules(state). A rule a version does not list is off, so adding a rule leaves the older
// versions as they were. Constants no version changes stay constants: when a new version
// needs one changed, move it into the versions first.
//
// Oldest first. A draft is a version still being worked on: the simulator and the tests can
// play it, but players are not offered it and it is never the default. Names and
// descriptions for the menu: rules.versions.<id> in the translations.
export const RULE_VERSIONS = [
  {
    id: 'classic',
    // The game before Glory, the siege and the offices
    rules: { glory: false, siege: false, offices: false, stoneChurches: false, merchantVpMultiplier: MERCHANT_VP_MULTIPLIER },
  },
  {
    id: 'standard',
    released: '2026-12-01',
    // Glory, the Siege of Pskov, the Voevoda and the Posadnik, stone churches; one coin per defender
    rules: { glory: true, siege: true, offices: true, stoneChurches: true, merchantVpMultiplier: MERCHANT_VP_MULTIPLIER_STANDARD },
  },
  {
    id: 'warchest',
    draft: true,
    // The standard rules with a war chest for every battle (src/game/warchest.js): each faction
    // puts in what it chooses, up to warChestExtra coins more than its own army costs. Spare
    // coins call up the armies of those who gave too little, then hire men, mercenaryStrength
    // each. Every coin paid toward a battle that is won earns its payer Glory.
    rules: {
      glory: true,
      siege: true,
      offices: true,
      stoneChurches: true,
      merchantVpMultiplier: MERCHANT_VP_MULTIPLIER_STANDARD,
      warChest: true,
      warChestExtra: 2,
      mercenaryStrength: 5,
    },
  },
  {
    id: 'wartax',
    draft: true,
    // The war chest, with the Veche's level binding everyone: the tax is the middle of the
    // three votes, so a faction is held to the level it voted for and may go above it for
    // more Glory. A faction with nothing pays it from its income (its money goes below zero).
    rules: {
      glory: true,
      siege: true,
      offices: true,
      stoneChurches: true,
      merchantVpMultiplier: MERCHANT_VP_MULTIPLIER_STANDARD,
      warChest: true,
      warChestExtra: 2,
      mercenaryStrength: 5,
      warTax: true,
    },
  },
  {
    id: 'warcredit',
    draft: true,
    // The war chest, with every army called up to defend the city whatever its faction voted
    // and billed to it; a faction that cannot pay owes armyCredit more. Campaigns stay
    // voluntary: marching out is the Veche's choice, defending the city is not.
    rules: {
      glory: true,
      siege: true,
      offices: true,
      stoneChurches: true,
      merchantVpMultiplier: MERCHANT_VP_MULTIPLIER_STANDARD,
      warChest: true,
      warChestExtra: 2,
      mercenaryStrength: 5,
      armyCredit: 0.5,
    },
  },
];

// Each version's rules, by id
export const RULESETS = Object.fromEntries(RULE_VERSIONS.map((version) => [version.id, version.rules]));

// The versions players can choose, newest first; new games use the first
export const PLAYABLE_RULE_VERSIONS = RULE_VERSIONS.filter((version) => !version.draft).reverse();
export const LATEST_RULES = PLAYABLE_RULE_VERSIONS[0].id;

// A version the engine knows (drafts included), or the latest when it does not know the id
export const resolveRuleVersion = (id) => (RULE_VERSIONS.some((version) => version.id === id) ? id : LATEST_RULES);

// May players start a game under this version? (known and not a draft)
export const isPlayableRuleVersion = (id) => PLAYABLE_RULE_VERSIONS.some((version) => version.id === id);

// The rules a game is played with: its version's, then anything the save itself records.
// Saves from before versions were published have no version and play "standard", the rules
// of that time, never the latest; a rule they predate comes from their version.
export const getRules = (state) => ({
  ...(RULESETS[state?.ruleset] || RULESETS.standard),
  ...(state?.rules || {}),
});

// Merchant building VP multiplier under a set of rules
export const getMerchantVpMultiplier = (rules = RULESETS.standard) =>
  merchantVpOverride ?? rules.merchantVpMultiplier ?? MERCHANT_VP_MULTIPLIER;

// Create empty buildings object for a region
export const createRegionBuildings = (isPskov = false) => {
  const buildings = {
    commoner_huts: 0,
    commoner_church: 0,
    noble_manor: 0,
    noble_monastery: 0,
  };

  if (isPskov) {
    buildings.merchant_mansion = 0;
    buildings.merchant_church = 0;
  }

  return buildings;
};

// Create initial regions state
export const createInitialRegions = () => ({
  pskov: {
    controller: 'republic',
    fortress: true,
    buildings: createRegionBuildings(true),
  },
  ostrov: {
    controller: 'republic',
    fortress: false,
    buildings: createRegionBuildings(false),
  },
  izborsk: {
    controller: 'republic',
    fortress: false,
    buildings: createRegionBuildings(false),
  },
  skrynnitsy: {
    controller: 'republic',
    fortress: false,
    buildings: createRegionBuildings(false),
  },
  gdov: {
    controller: 'republic',
    fortress: false,
    buildings: createRegionBuildings(false),
  },
  pechory: {
    controller: 'republic',
    fortress: false,
    buildings: createRegionBuildings(false),
  },
  bearhill: {
    controller: 'order',
    fortress: false,
    buildings: createRegionBuildings(false),
  },
});

// Create initial player state
const createPlayer = (faction) => ({
  faction,
  money: 0,
  weapons: 0,
  armor: 0,
  improvements: 0,
  bonusPoints: 0,
  glory: 0,
  prestige: 0,
  expeditions: 0,
  religiousBuildings: 0,
});

export const createInitialPlayers = () => FACTIONS.map(createPlayer);

// Create initial construction actions
export const createInitialConstructionActions = () => [
  { improvement: false, equipment: false, expedition: false },
  { improvement: false, equipment: false, expedition: false },
  { improvement: false, equipment: false, expedition: false },
];

// What an assembly has already debated, and who put each proposal to it
// (a faction index, or null when it is not known: hot-seat play on one screen).
// One campaign and one fortress per assembly; reset when a new Veche opens.
export const createVecheState = () => ({
  vecheHeld: { attack: false, fortress: false },
  attackProposer: null,
  fortressProposer: null,
  electionResults: [], // the elections this assembly held, for the screen
});

// Create complete initial game state
// options.ruleset: the id of a rule version (RULE_VERSIONS); the latest when missing or unknown
// options.simultaneousConstruction: every player builds at once (online games)
export const createInitialGameState = (options = {}) => ({
  // Rules this game is played with: the version, and a copy of its rules kept with the save
  ruleset: resolveRuleVersion(options.ruleset),
  rules: { ...RULESETS[resolveRuleVersion(options.ruleset)] },
  simultaneousConstruction: Boolean(options.simultaneousConstruction),

  // Turn tracking
  turn: 1,
  phase: 'resources',
  gameOver: false,
  gameEnded: false,

  // Construction phase state
  currentPlayer: 0,
  selectedRegion: 'pskov',
  constructionActions: createInitialConstructionActions(),
  constructionReady: [false, false, false],

  // Event phase state
  currentEvent: null,
  eventVotes: [null, null, null],
  eventResolved: false,
  lastEventResult: null, // English text of the last outcome (logs, simulator)
  lastOutcome: null, // the same outcome as { key, params, then? } for the UI to translate
  eventImageRevealed: false,
  shuffledEventOrder: [],
  eventDrawIndex: 0,

  // Expedition result (shown during construction)
  lastExpeditionResult: null,

  // Active effects
  activeEffects: [],

  // Battle state
  battleState: null,
  battleResult: null,
  militaryAction: null,
  militaryParticipants: [],
  targetRegion: null,
  orderStrength: 0,

  // Attack planning
  attackPlanning: null,
  attackTarget: null,
  attackVotes: [null, null, null],

  // Fortress planning
  fortressPlanning: null,
  fortressTarget: null,
  fortressVotes: [null, null, null],

  // Each assembly debates at most one campaign and one fortress (see createVecheState)
  ...createVecheState(),

  // Offices (standard rules): who holds them, and the election under way, if any
  offices: { posadnik: null, voevoda: null },
  election: null,

  // Core game data
  regions: createInitialRegions(),
  players: createInitialPlayers(),
});

// Format region name for display
export const formatRegionName = (regionName) => {
  if (regionName === 'bearhill') return "Bear's Head";
  return regionName.charAt(0).toUpperCase() + regionName.slice(1);
};
