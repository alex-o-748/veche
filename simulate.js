#!/usr/bin/env node
// Faction Balance Simulator
// Runs N headless games with all AI players through the rules engine (src/game)
// and reports win rates & stats.
//
// Usage:
//   node simulate.js                         # 1000 games under the latest rules
//   node simulate.js 3000                    # 3000 games
//   node simulate.js 3000 --rules=classic    # another rules version (RULE_VERSIONS), drafts included
//   node simulate.js 3000 --classic          # short for --rules=classic
//   node simulate.js 3000 --never-pay=Merchants      # one faction pays for nothing shared
//   node simulate.js 3000 --defence-only=Merchants   # one faction funds only defences
//   node simulate.js 3000 --never-bid=Nobles         # one faction never bids for an office
//   node simulate.js 3000 --all-in=Merchants         # one faction bids every coin for every office
//   node simulate.js 3000 --warrior=Nobles           # one faction puts all it may into every battle
//   node simulate.js 3000 --builder=Merchants        # one faction builds with every coin, pays for little
//   node simulate.js 3000 --forgetful=Commoners      # one faction keeps no coin back for a defence
//                                                    # (a style takes several factions: --builder=Nobles,Commoners)
//   node simulate.js 3000 --rules=warchest --set=warChestExtra=1,mercenaryStrength=10  # override rules
//   node simulate.js 3000 --json                     # the results as one line of JSON
//   node simulate.js 3000 --merchant-vp=0.6          # try another Merchant VP multiplier
//   node simulate.js 3000 --glory=0.5                # try another Glory per coin
//   node simulate.js --check                 # replay every version's seeded games, compare to the snapshot
//   node simulate.js --record                # record the games of drafts and new versions (published ones stay)
//   node simulate.js --record --force        # re-record every version (a change that is not a rule change)
//   node simulate.js --check --engine=path/to/bundle.mjs  # check another build of the engine

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { playGame, seededGameRecord } from './scripts/simulation.js';

const args = process.argv.slice(2);
const flag = (name) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return null;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const enginePath = flag('engine') ? path.resolve(flag('engine')) : path.join(here, 'src/game/index.js');
const engineModule = await import(pathToFileURL(enginePath).href);
// A worker bundle exposes the engine as `engine`; src/game exports it directly
const engine = { ...(engineModule.engine || engineModule) };

// ---------------------------------------------------------------------------
// Snapshot check: seeded games of every rules version must replay exactly as recorded
// ---------------------------------------------------------------------------
//
// A published version never changes (see RULE_VERSIONS in src/game/state.js), so once its
// games are recorded they are frozen: --record writes only the games of drafts and of
// versions that have none yet, and refuses to rewrite a published version's. If no rule
// changed but the games did all the same (an AI fix, say), --record --force rewrites them.
// The file marks the games recorded for a draft; they lose the mark, and are frozen, at the
// first --record after the version is published.

const SNAPSHOT_FILE = path.join(here, 'scripts/snapshot.json');
// The seeds each version replays (and any others the file has for it);
// a version not listed here replays DEFAULT_SNAPSHOT_SEEDS
const SNAPSHOT_SEEDS = { classic: [3] };
const DEFAULT_SNAPSHOT_SEEDS = [1, 2];

// Older engine builds have no version list, only the rule sets
const ruleVersions = engine.RULE_VERSIONS || Object.keys(engine.RULESETS).map((id) => ({ id }));
const findVersion = (id) => ruleVersions.find((version) => version.id === id);

if (flag('check') || flag('record')) {
  const recording = Boolean(flag('record'));
  const force = recording && Boolean(flag('force'));
  const relFile = path.relative(process.cwd(), SNAPSHOT_FILE);
  const key = (game) => `${game.ruleset}:${game.seed}`;
  const label = (game) => `${game.ruleset}, seed ${game.seed}`;
  // What a replay must reproduce (the draft mark is the file's own)
  const same = (a, b) =>
    JSON.stringify([a.seed, a.ruleset, a.turns, a.result]) === JSON.stringify([b.seed, b.ruleset, b.turns, b.result]);

  let recorded = [];
  try {
    recorded = JSON.parse(readFileSync(SNAPSHOT_FILE, 'utf8'));
  } catch (e) {
    if (!recording) {
      console.error(`Cannot read ${relFile} (${e.message}). Record the games with \`node simulate.js --record\`.`);
      process.exit(1);
    }
  }
  const recordedByKey = new Map(recorded.map((r) => [key(r), r]));

  // Every version's games, newest version first
  const games = [...ruleVersions].reverse().flatMap((version) => {
    const seeds = new Set(SNAPSHOT_SEEDS[version.id] || DEFAULT_SNAPSHOT_SEEDS);
    recorded.filter((r) => r.ruleset === version.id).forEach((r) => seeds.add(r.seed));
    return [...seeds].sort((a, b) => a - b).map((seed) => ({ seed, ruleset: version.id, draft: Boolean(version.draft) }));
  });

  const out = [];
  // Why the check fails, or why recording refused (a list of games each)
  const failed = { published: [], draft: [], missing: [], unfrozen: [], removed: [] };

  for (const game of games) {
    const record = seededGameRecord(engine, game.seed, { ruleset: game.ruleset });
    const want = recordedByKey.get(key(game));
    const frozen = Boolean(want && !want.draft);
    // A draft's games stay marked until the version is published (or --force rewrites them)
    const marked = game.draft && (!frozen || force) ? { ...record, draft: true } : record;

    if (!want) {
      out.push(marked);
      if (!recording) failed.missing.push(game);
      console.log(`${recording ? 'new  ' : 'FAIL '} ${label(game)}: no recorded game${recording ? '; recorded' : ''}`);
      continue;
    }

    if (same(record, want)) {
      if (want.draft && !game.draft) {
        // The version was published since its games were recorded: recording freezes them
        out.push(record);
        if (!recording) failed.unfrozen.push(game);
        console.log(`${recording ? 'ok   ' : 'FAIL '} ${label(game)}: published, ${recording ? 'now frozen' : 'but recorded as a draft'}`);
      } else {
        out.push(force ? marked : want);
        console.log(`ok    ${label(game)}: ${record.result.winner} wins after ${record.turns.length} turns`);
      }
      continue;
    }

    const turn = record.turns.findIndex((t, n) => JSON.stringify(t) !== JSON.stringify(want.turns?.[n]));
    const where = turn >= 0 ? ` at turn ${turn + 1}` : ' in the result';
    if (recording && (!frozen || force)) {
      out.push(marked);
      console.log(`new   ${label(game)}: re-recorded (it differed${where})`);
      continue;
    }
    out.push(want);
    (frozen ? failed.published : failed.draft).push(game);
    console.log(`FAIL  ${label(game)}: differs from the snapshot${where}${frozen ? ', and this version is published' : ''}`);
    if (turn >= 0) {
      console.log('  expected:', JSON.stringify(want.turns?.[turn]));
      console.log('  actual:  ', JSON.stringify(record.turns[turn]));
    }
  }

  // Games of versions the engine no longer has: a draft may go, a published version may not
  for (const want of recorded) {
    if (findVersion(want.ruleset)) continue;
    if (want.draft) {
      if (!recording) out.push(want);
      console.log(`${recording ? 'gone ' : 'note '} ${label(want)}: the draft is no longer in RULE_VERSIONS${recording ? '' : ' (--record drops its games)'}`);
      continue;
    }
    if (force) {
      console.log(`gone  ${label(want)}: dropped`);
      continue;
    }
    out.push(want);
    failed.removed.push(want);
    console.log(`FAIL  ${label(want)}: the published version "${want.ruleset}" is no longer in RULE_VERSIONS`);
  }

  if (recording) {
    const changed = JSON.stringify(out) !== JSON.stringify(recorded);
    if (changed) writeFileSync(SNAPSHOT_FILE, JSON.stringify(out, null, 1) + '\n');
    console.log(`\n${changed ? 'Updated' : 'No change to'} ${relFile}.`);
  }

  const messages = [];
  if (failed.published.length) {
    messages.push(
      'A published version of the rules plays differently. Players can still choose it and saved games use it, so it\n' +
        'must not change: make the change a new version in RULE_VERSIONS (src/game/state.js), a draft until it is\n' +
        'ready, and gate the code on its rules (getRules(state)). If no rule changed and the games changed all the same\n' +
        '(an AI fix, say), re-record every version with `node simulate.js --record --force`.'
    );
  }
  if (failed.removed.length) {
    messages.push(
      'A published version was removed from RULE_VERSIONS. Saved games and online rooms may still use it, so keep it.\n' +
        'If it really must go, drop its games with `node simulate.js --record --force`.'
    );
  }
  if (failed.draft.length || failed.missing.length || failed.unfrozen.length) {
    messages.push(
      'A draft version plays differently, a version has no recorded games yet, or a version was published since its\n' +
        'games were recorded. If that is intended, run `node simulate.js --record`.'
    );
  }
  if (messages.length) {
    console.log('\n' + messages.join('\n\n'));
    process.exit(1);
  }
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Balance run
// ---------------------------------------------------------------------------

const NUM_GAMES = parseInt(args.find((a) => /^\d+$/.test(a)), 10) || 1000;
// The rules version to play: --rules=<id> (drafts too), --classic for short; the latest by default
const ruleset = flag('classic') ? 'classic' : typeof flag('rules') === 'string' ? flag('rules') : engine.LATEST_RULES || 'standard';
if (!findVersion(ruleset)) {
  console.error(`Unknown rules version "${ruleset}". Versions: ${ruleVersions.map((v) => v.id + (v.draft ? ' (draft)' : '')).join(', ')}`);
  process.exit(1);
}

// Styles of play: --warrior=Nobles, or several factions at once: --builder=Merchants,Commoners
const FACTION_NAMES = ['Nobles', 'Merchants', 'Commoners'];
const policies = {};
for (const [name, policy] of [
  ['never-pay', 'never_pay'],
  ['defence-only', 'defence_only'],
  ['never-bid', 'never_bid'],
  ['all-in', 'all_in'],
  ['warrior', 'warrior'],
  ['builder', 'builder'],
  ['forgetful', 'forgetful'],
]) {
  if (typeof flag(name) !== 'string') continue;
  for (const faction of flag(name).split(',')) {
    if (!FACTION_NAMES.includes(faction)) {
      console.error(`--${name}: no faction "${faction}" (${FACTION_NAMES.join(', ')})`);
      process.exit(1);
    }
    policies[faction] = policy;
  }
}

// Rule overrides for this run, on top of the version's: --set=warChestExtra=3,mercenaryStrength=4
const ruleOverrides = {};
if (typeof flag('set') === 'string') {
  for (const pair of flag('set').split(',')) {
    const [key, value] = pair.split('=');
    ruleOverrides[key] = value === 'true' ? true : value === 'false' ? false : Number(value);
    if (Number.isNaN(ruleOverrides[key])) {
      console.error(`--set: "${pair}" is not key=number or key=true/false`);
      process.exit(1);
    }
  }
}

// Tuning knobs: the engine reads these constants through live ES module bindings,
// so overriding them needs the engine's own setters. They are plain exports, so we
// patch them through a small hook in state.js when present.
if (flag('merchant-vp') || flag('glory')) {
  if (!engine.setTuning) {
    console.error('This engine build has no setTuning(): tuning flags are not supported.');
    process.exit(1);
  }
  engine.setTuning({
    ...(flag('merchant-vp') ? { merchantVpMultiplier: parseFloat(flag('merchant-vp')) } : {}),
    ...(flag('glory') ? { gloryPerCoin: parseFloat(flag('glory')) } : {}),
  });
}

const stats = Object.fromEntries(
  FACTION_NAMES.map((f) => [f, { wins: 0, totalVP: 0, totalBuildingVP: 0, totalMoney: 0, totalGlory: 0, totalPrestige: 0 }])
);
const battles = {
  defences: 0, held: 0, givenUp: 0, defenceCoins: 0, defenceArmies: 0,
  campaigns: 0, won: 0, campaignCoins: 0,
};
const coinsPut = (battle, armyCost) =>
  battle.pledges ? battle.pledges.reduce((sum, coins) => sum + coins, 0) : battle.participants.length * armyCost;
const onBattle = (state) => {
  const battle = state.battleResult;
  if (battle.type === 'surrendered' || battle.type === 'game_over') battles.givenUp++;
  else if (battle.type.startsWith('defense_')) {
    battles.defences++;
    if (battle.type === 'defense_victory') battles.held++;
    battles.defenceCoins += coinsPut(battle, engine.DEFENSE_COST_PER_PLAYER);
    battles.defenceArmies += battle.participants.length;
  } else if (battle.type.startsWith('attack_')) {
    battles.campaigns++;
    if (battle.type === 'attack_victory') battles.won++;
    battles.campaignCoins += coinsPut(battle, engine.ATTACK_COST_PER_PLAYER);
  }
};

let pskovFell = 0;
const startTime = Date.now();

for (let i = 0; i < NUM_GAMES; i++) {
  let state = playGame(engine, { ruleset, policies, rules: ruleOverrides, onBattle });
  if (!state.gameOver && state.turn <= engine.MAX_TURNS) state = { ...state, turn: engine.MAX_TURNS + 1 };
  const result = engine.getGameResult(state);

  for (const ranking of result.rankings) {
    const s = stats[ranking.faction];
    s.totalVP += ranking.victoryPoints;
    s.totalBuildingVP += ranking.breakdown.buildingVP;
    s.totalMoney += ranking.money;
    s.totalGlory += ranking.breakdown.glory;
    s.totalPrestige += ranking.breakdown.prestige;
  }

  // When Pskov falls, everyone loses
  if (result.gameOver) pskovFell++;
  else stats[result.winner.faction].wins++;
}

const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
const pct = (n, of = NUM_GAMES) => (of ? ((n / of) * 100).toFixed(1) : '0.0') + '%';
const perGame = (n) => (n / NUM_GAMES).toFixed(2);
const per = (n, of) => (of ? (n / of).toFixed(2) : '–');

const setup = [
  `rules: ${ruleset}${findVersion(ruleset).draft ? ' (draft)' : ''}`,
  ...Object.entries(ruleOverrides).map(([key, value]) => `${key}=${value}`),
  ...Object.entries(policies).map(([f, p]) => `${f}: ${p.replace('_', ' ')}`),
  flag('merchant-vp') && `merchant VP ×${flag('merchant-vp')}`,
  flag('glory') && `glory ${flag('glory')}/coin`,
].filter(Boolean).join(', ');

if (flag('json')) {
  console.log(JSON.stringify({
    games: NUM_GAMES,
    setup,
    pskovFell: pskovFell / NUM_GAMES,
    factions: Object.fromEntries(Object.entries(stats).map(([f, s]) => [f, {
      win: s.wins / NUM_GAMES,
      vp: s.totalVP / NUM_GAMES,
      buildingVP: s.totalBuildingVP / NUM_GAMES,
      glory: s.totalGlory / NUM_GAMES,
      prestige: s.totalPrestige / NUM_GAMES,
      money: s.totalMoney / NUM_GAMES,
    }])),
    battles: {
      defencesPerGame: battles.defences / NUM_GAMES,
      held: battles.defences ? battles.held / battles.defences : 0,
      givenUpPerGame: battles.givenUp / NUM_GAMES,
      coinsPerDefence: battles.defences ? battles.defenceCoins / battles.defences : 0,
      armiesPerDefence: battles.defences ? battles.defenceArmies / battles.defences : 0,
      campaignsPerGame: battles.campaigns / NUM_GAMES,
      won: battles.campaigns ? battles.won / battles.campaigns : 0,
      coinsPerCampaign: battles.campaigns ? battles.campaignCoins / battles.campaigns : 0,
    },
  }));
  process.exit(0);
}

console.log(`\nFaction Balance Simulation (${NUM_GAMES} games, ${setup}, ${elapsed}s)`);
console.log('='.repeat(84));
console.log(
  'Faction'.padEnd(14) + 'Wins'.padStart(6) + 'Win%'.padStart(8) + 'Avg VP'.padStart(9) + 'Bldg VP'.padStart(10) +
    'Avg Glory'.padStart(11) + 'Prestige'.padStart(10) + 'Avg Money'.padStart(11)
);
console.log('-'.repeat(84));
for (const faction of Object.keys(stats)) {
  const s = stats[faction];
  console.log(
    faction.padEnd(14) +
      String(s.wins).padStart(6) +
      pct(s.wins).padStart(8) +
      (s.totalVP / NUM_GAMES).toFixed(1).padStart(9) +
      (s.totalBuildingVP / NUM_GAMES).toFixed(1).padStart(10) +
      (s.totalGlory / NUM_GAMES).toFixed(1).padStart(11) +
      (s.totalPrestige / NUM_GAMES).toFixed(1).padStart(10) +
      (s.totalMoney / NUM_GAMES).toFixed(1).padStart(11)
  );
}
console.log('-'.repeat(84));
console.log(`Pskov fell: ${pskovFell}/${NUM_GAMES} (${pct(pskovFell)}) — everyone loses`);
console.log(
  `Defences: ${perGame(battles.defences)} a game, ${pct(battles.held, battles.defences)} held, ` +
    `${per(battles.defenceArmies, battles.defences)} armies and ${per(battles.defenceCoins, battles.defences)} coins each; ` +
    `regions given up: ${perGame(battles.givenUp)} a game`
);
console.log(
  `Campaigns: ${perGame(battles.campaigns)} a game, ${pct(battles.won, battles.campaigns)} won, ` +
    `${per(battles.campaignCoins, battles.campaigns)} coins each`
);
