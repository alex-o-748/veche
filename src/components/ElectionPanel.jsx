import React from 'react';
import { useTranslation } from 'react-i18next';
import { coinify } from './Coin';
import { getInfluence, PRESTIGE_PER_TERM } from '../game';

/**
 * The Veche's elections: a Voevoda, then a Posadnik.
 *
 * Offers are sealed until everyone has made one; each faction's churches add to its offer.
 * Shows the results of this assembly's elections, the election under way, and, on a tie,
 * the Posadnik's choice.
 *
 * Props:
 *   gameState         the game
 *   canControl(i)     whether this screen may act for faction i
 *   onBid(i, coins)   faction i makes its offer
 *   onDecideTie(i)    the Posadnik gives the office to tied faction i
 *   renderVoteHeader, voteColumnClass   the shared voting-column layout
 */
const OFFER_STEPS = [1, 2, 3, 4, 5, 6, 8, 10];

export const ElectionPanel = ({ gameState, canControl, onBid, onDecideTie, renderVoteHeader, voteColumnClass }) => {
  const { t } = useTranslation();
  const { election, players } = gameState;
  const results = gameState.electionResults || [];
  if (!election && results.length === 0) return null;

  const factionName = (i) => t(`factions.${players[i].faction}`);

  const offerText = (coins, influence) =>
    influence > 0 ? t('offices.offerWithChurches', { coins, influence }) : t('offices.offerCoins', { coins });

  return (
    <div className="mb-5">
      <h4 className="font-display text-base font-medium text-ink-light tracking-wide mb-2">{t('offices.electionsTitle')}</h4>

      {/* This assembly's results */}
      {results.map((r) => (
        <div key={r.office} className="p-3 rounded mb-2 text-sm bg-good/10 border border-good/30">
          <p className="font-semibold text-good">
            {t('offices.elected', { office: t(`offices.name.${r.office}`), faction: factionName(r.winner), prestige: PRESTIGE_PER_TERM })}
          </p>
          <p className="text-xs text-ink-light mt-0.5">
            {coinify(t('offices.offersWere', {
              offers: r.bids
                .map((coins, i) => (coins === null ? null : `${factionName(i)}: ${offerText(coins, r.offers[i] - coins)}`))
                .filter(Boolean)
                .join(' · '),
            }))}
          </p>
          {r.decidedBy && (
            <p className="text-xs text-ink-muted mt-0.5">
              {r.decidedBy === 'lots' ? t('offices.tieLots') : t('offices.tiePosadnik')}
            </p>
          )}
        </div>
      ))}

      {/* The election under way */}
      {election && (
        <div className="border border-accent/40 rounded-lg p-4 bg-parchment-50">
          <h5 className="text-sm font-bold text-ink mb-1">{t(`offices.electing.${election.office}`)}</h5>
          <p className="text-xs text-ink-light mb-1">{t(`offices.powers.${election.office}`)}</p>
          <p className="text-xs text-ink-muted mb-3">
            {t('offices.electionRules', { prestige: PRESTIGE_PER_TERM })}{' '}
            {election.presiding !== null
              ? t('offices.tieRulePosadnik', { faction: factionName(election.presiding) })
              : t('offices.tieRuleLots')}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
            {players.map((player, index) => {
              const eligible = election.eligible.includes(index);
              const bid = election.bids[index];
              const influence = getInfluence(player);
              const maxOffer = Math.floor(player.money);

              return (
                <div key={index} className={voteColumnClass(index)}>
                  {renderVoteHeader(index)}
                  {!eligible ? (
                    <p className="text-xs text-ink-muted italic py-1">{t('offices.cannotStand')}</p>
                  ) : (
                    <>
                      {influence > 0 && (
                        <p className="text-[11px] text-ink-light mb-1.5">{t('offices.churchInfluence', { count: influence })}</p>
                      )}
                      {election.tied ? (
                        <p className="text-xs text-ink-light py-1">
                          {coinify(t('offices.offerWas', { offer: offerText(bid, influence) }))}
                        </p>
                      ) : bid !== null ? (
                        <p className="text-xs text-accent font-medium italic py-1">{t('offices.offerMade')}</p>
                      ) : canControl(index) ? (
                        <div className="space-y-1.5">
                          <button
                            onClick={() => onBid(index, 0)}
                            className="w-full px-3 py-1.5 rounded text-xs font-medium btn-secondary"
                          >
                            {influence > 0 ? t('offices.offerChurchesOnly') : t('offices.offerNothing')}
                          </button>
                          {OFFER_STEPS.filter((amount) => amount <= maxOffer).map((amount) => (
                            <button key={amount} onClick={() => onBid(index, amount)} className="w-full px-3 py-1.5 text-xs btn-accent">
                              {coinify(t('offices.offer', { amount }))}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-ink-muted italic py-1">{t('auction.considering')}</p>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* A tie: the outgoing Posadnik decides */}
          {election.tied && (
            <div className="text-center">
              <p className="text-sm text-ink mb-2">
                {t('offices.tied', {
                  factions: election.tied.map(factionName).join(', '),
                  posadnik: factionName(election.presiding),
                })}
              </p>
              {canControl(election.presiding) ? (
                <div className="flex flex-wrap gap-2 justify-center">
                  {election.tied.map((i) => (
                    <button key={i} onClick={() => onDecideTie(i)} className="btn-accent px-4 py-2 text-sm">
                      {t('offices.giveTo', { faction: factionName(i) })}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-ink-muted italic">{t('offices.posadnikDeciding')}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ElectionPanel;
