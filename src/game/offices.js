// Offices: the Voevoda (war) and the Posadnik (peace), elected by the Veche.
//
// Standard rules only. The two offices are elected at different assemblies (ELECTION_TURNS).
// Each faction makes a sealed offer of coins; every church or monastery it owns adds to its
// offer for free. The highest offer wins and the winner pays what it offered. No faction
// holds both offices: the holder of the other office cannot stand. Ties are broken by the
// outgoing Posadnik; before there is one, by lots.
//
// Taking an office earns prestige (VP). The Voevoda alone calls campaigns and leads the
// host (+strength in battles it fights); the Posadnik alone calls fortresses and decides
// split votes and tied elections.

import {
  ELECTION_TURNS,
  PRESTIGE_PER_TERM,
  CHURCH_INFLUENCE,
  VOEVODA_STRENGTH_BONUS,
  getRules,
} from './state.js';
import { randomInt } from './random.js';

export const OFFICES = ['voevoda', 'posadnik'];
const NO_OFFICES = { posadnik: null, voevoda: null };

// Who holds what (old saves have no offices)
export const getOffices = (state) => ({ ...NO_OFFICES, ...(state?.offices || {}) });

export const officesInPlay = (state) => Boolean(getRules(state).offices);

// The office this turn's assembly elects, or null
export const getElectionOffice = (state) =>
  (officesInPlay(state) && OFFICES.find((office) => ELECTION_TURNS[office].includes(state.turn))) || null;

export const isElectionTurn = (state) => getElectionOffice(state) !== null;

// The next election at or after `turn`: { office, turn }, or null if there are none left
export const getNextElection = (turn) =>
  OFFICES.flatMap((office) => ELECTION_TURNS[office].map((t) => ({ office, turn: t })))
    .filter((e) => e.turn >= turn)
    .sort((a, b) => a.turn - b.turn)[0] ?? null;

// The other office (no faction holds both)
export const otherOffice = (office) => (office === 'voevoda' ? 'posadnik' : 'voevoda');

// The office a faction holds, or null
export const getOfficeOf = (state, playerIndex) => {
  const offices = getOffices(state);
  return OFFICES.find((office) => offices[office] === playerIndex) || null;
};

// Free addition to a faction's offer: its churches and monasteries
export const getInfluence = (player) => CHURCH_INFLUENCE * (player?.religiousBuildings || 0);

// Strength the Voevoda adds to a battle it fights in
export const getVoevodaBonus = (offices, playerIndices) =>
  offices && offices.voevoda !== null && offices.voevoda !== undefined && playerIndices.includes(offices.voevoda)
    ? VOEVODA_STRENGTH_BONUS
    : 0;

// Which factions may put a campaign ('attack') or a fortress ('fortress') to the Veche:
// the Voevoda / the Posadnik once elected, anyone before.
export const getProposers = (state, kind) => {
  if (!officesInPlay(state)) return [0, 1, 2];
  const holder = getOffices(state)[kind === 'attack' ? 'voevoda' : 'posadnik'];
  return holder === null ? [0, 1, 2] : [holder];
};

// The Posadnik's casting vote on an event: its choice when no option has a majority
export const getCastingVote = (state, votes) => {
  if (!officesInPlay(state)) return null;
  const posadnik = getOffices(state).posadnik;
  return posadnik === null ? null : votes[posadnik] ?? null;
};

// ---- Elections ----

// Open the election for one office.
// presiding: the sitting Posadnik, who breaks ties (null before the first is elected).
// The election is closed to the faction holding the other office.
export const startElection = (state, office, presiding = getOffices(state).posadnik) => {
  const barred = getOffices(state)[otherOffice(office)];
  const eligible = [0, 1, 2].filter((p) => p !== barred);
  return {
    ...state,
    election: { office, eligible, bids: [null, null, null], presiding, tied: null },
  };
};

// Each eligible faction's offer: coins offered plus church influence
export const getElectionOffers = (state) => {
  const { election } = state;
  if (!election) return [];
  return [0, 1, 2].map((p) =>
    election.eligible.includes(p) && election.bids[p] !== null ? election.bids[p] + getInfluence(state.players[p]) : null
  );
};

// Everyone who may stand has made an offer
export const allOffersIn = (election) => Boolean(election) && election.eligible.every((p) => election.bids[p] !== null);

// Install the winner, collect its offer, and close the election
const declareWinner = (state, winner, decidedBy) => {
  const { election } = state;
  const paid = election.bids[winner];
  const offers = getElectionOffers(state);
  const result = {
    office: election.office,
    winner,
    paid,
    bids: election.bids, // coins each faction offered (null: could not stand)
    offers, // coins plus church influence
    tied: election.tied || null,
    decidedBy, // null: highest offer; 'posadnik': the Posadnik broke a tie; 'lots': lots were drawn
  };
  return {
    ...state,
    offices: { ...getOffices(state), [election.office]: winner },
    players: state.players.map((player, i) =>
      i === winner
        ? { ...player, money: player.money - paid, prestige: (player.prestige || 0) + PRESTIGE_PER_TERM }
        : player
    ),
    electionResults: [...(state.electionResults || []), result],
    election: null,
  };
};

// Once all offers are in: the highest wins; a tie waits for the Posadnik, or lots are drawn
export const resolveElection = (state) => {
  const { election } = state;
  if (!allOffersIn(election) || election.tied) return state;
  const offers = getElectionOffers(state);
  const best = Math.max(...election.eligible.map((p) => offers[p]));
  const tied = election.eligible.filter((p) => offers[p] === best);
  if (tied.length === 1) return declareWinner(state, tied[0], null);
  if (election.presiding !== null) return { ...state, election: { ...election, tied } };
  return declareWinner({ ...state, election: { ...election, tied } }, tied[randomInt(tied.length)], 'lots');
};

// A faction makes its sealed offer
export const placeElectionBid = (state, playerIndex, bid) => {
  const bids = [...state.election.bids];
  bids[playerIndex] = bid;
  return resolveElection({ ...state, election: { ...state.election, bids } });
};

// The Posadnik chooses among the tied factions
export const decideElectionTie = (state, winner) => declareWinner(state, winner, 'posadnik');
