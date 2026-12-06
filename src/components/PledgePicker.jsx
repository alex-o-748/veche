import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CoinIcon } from './Coin';
import { fmtCoins } from '../format';

/**
 * The war chest (the draft rules with warChest): how many coins a faction puts into a
 * battle, in place of the yes/no of the published rules.
 *
 * value            what this faction has offered so far (coins, true for one army, or null)
 * cap / armyCost   the most it may offer, and what its own army costs
 * money            its purse: it cannot offer more than it holds
 * levy             coins it owes whatever it offers (warcredit), 0 when nothing is owed
 * creditPenalty    what it owes on top when its purse cannot cover the levy
 * onPick(coins)    called with the coins chosen
 */
export const PledgePicker = ({
  value,
  cap,
  armyCost,
  money,
  levy = 0,
  creditPenalty = 0,
  gloryPerCoin = 0,
  mercenaryStrength = 0,
  disabled = false,
  onPick,
}) => {
  const { t, i18n } = useTranslation();
  const [preview, setPreview] = useState(null);

  const chosen = value === true ? armyCost : value === false ? 0 : value == null ? null : Number(value);
  const decided = chosen !== null;
  const purse = Math.max(0, Math.floor(money));
  const coins = (n) => fmtCoins(n, i18n.language);

  // What a given offer buys, spelled out under the row
  const describe = (n) => {
    if (n === 0) {
      return levy > 0
        ? t('warchest.declineLevied', { cost: coins(levy), credit: coins(levy + creditPenalty) })
        : t('warchest.decline');
    }
    const parts = [];
    parts.push(n >= armyCost ? t('warchest.yourArmy') : t('warchest.towardOthers'));
    const hired = Math.max(0, n - armyCost) * mercenaryStrength;
    if (hired > 0) parts.push(t('warchest.hiredMen', { strength: hired }));
    if (gloryPerCoin > 0) parts.push(t('warchest.gloryIfWon', { glory: coins(n * gloryPerCoin) }));
    return parts.join(' · ');
  };

  const shown = preview ?? chosen;

  return (
    <div className="space-y-1.5">
      <div className="flex gap-1" role="group" aria-label={t('warchest.yourOffer')}>
        {Array.from({ length: cap + 1 }, (_, n) => n).map((n) => {
          const tooDear = n > purse;
          const isOff = disabled || decided || tooDear;
          return (
            <button
              key={n}
              onClick={() => onPick(n)}
              onMouseEnter={() => setPreview(n)}
              onMouseLeave={() => setPreview(null)}
              onFocus={() => setPreview(n)}
              onBlur={() => setPreview(null)}
              disabled={isOff}
              title={tooDear ? t('warchest.moreThanYouHave') : describe(n)}
              aria-label={`${n}`}
              className={`flex-1 px-1 py-1.5 rounded text-xs font-semibold lining-nums tabular-nums transition-colors ${
                chosen === n
                  ? 'btn-chosen'
                  : isOff
                  ? 'btn-secondary opacity-50 cursor-not-allowed'
                  : n === 0
                  ? 'btn-secondary'
                  : 'btn-good'
              }`}
            >
              {n === 0 ? '—' : <>{n}<CoinIcon /></>}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] leading-snug text-ink-muted min-h-[2.2em]">
        {shown === null ? t('warchest.yourOffer') : describe(shown)}
      </p>
    </div>
  );
};

export default PledgePicker;
