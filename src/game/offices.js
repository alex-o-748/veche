// Offices: the Voevoda (war) and the Posadnik (peace), elected by the Veche.
//
// Standard rules only. At the assembly of each election turn the Veche first elects a
// Voevoda, then a Posadnik. Each faction makes a sealed offer of coins; every church or
// monastery it owns adds to its offer for free. The highest offer wins and the winner
// pays what it offered. No faction holds both offices: the new Voevoda cannot stand for
// Posadnik. Ties are broken by the outgoing Posadnik; before there is one, by lots.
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

export const isElectionTurn = (state) => officesInPlay(state) && ELECTION_TURNS.includes(state.turn);

// The turn of the next election at or after `turn`, or null if there are none left
export const getNextElectionTurn = (turn) => ELECTION_TURNS.find((t) => t >= turn) ?? null;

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
// presiding: the outgoing Posadnik, who breaks ties (null at the first election).
// The Posadnik election is closed to the faction just made Voevoda.
export const startElection = (state, office, presiding = getOffices(state).posadnik) => {
  const voevoda = getOffices(state).voevoda;
  const eligible = office === 'posadnik' ? [0, 1, 2].filter((p) => p !== voevoda) : [0, 1, 2];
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

// Install the winner, collect its offer, and move to the next office (or close the election)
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
  const next = {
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
  return election.office === 'voevoda' ? startElection(next, 'posadnik', election.presiding) : next;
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
