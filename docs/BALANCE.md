# Balance baseline

All numbers come from `node simulate.js 6000 [flags]`: AI-vs-AI games through the
one rules engine in `src/game`, which solo, hot-seat and online all play. When Pskov
falls, everyone loses, so those games count as no one's win.

## Rules

- **Standard** (default): Glory, the Siege of Pskov, the offices and stone churches. Merchant building VP ×0.65.
- **Classic** (the "Classic rules" option in game setup, `--classic`): none of these, Merchant building VP ×0.5.

**Glory:** each coin paid toward a defence or a campaign that wins, or toward a
fortress that gets built, earns 1 VP (`GLORY_PER_COIN`). It is never halved for
Merchants and never lost. Event payments earn none.

**Siege:** the Order can attack Pskov as soon as it holds a region next to it
(Izborsk, Ostrov, Skrynnitsy). Before, it attacked Pskov only when it had no other target.

**Offices** (`src/game/offices.js`): the elections are staggered. The Veche elects a
Voevoda at the assembly of turns 3, 8, 13 and 18, and a Posadnik at turns 6, 11 and 16.
Each faction makes a sealed offer of coins; each church or monastery it owns adds 1 for
free. The highest offer wins and only the winner pays. No faction holds both offices: the
holder of the other office cannot stand. The sitting Posadnik breaks ties (before there is
one, lots are drawn). Each term earns 2 VP of prestige, never multiplied.

- **Voevoda:** alone calls campaigns; +5 strength in every battle it fights.
- **Posadnik:** alone calls fortresses; its vote decides when an event vote is split
  three ways; breaks tied elections.
- Before an office is first filled, anyone may do what it alone does.

**Stone churches:** fire and uprisings spare churches and monasteries (losing the
region to the Order still destroys them).

## Results (6,000 games per row; AI defaults for factions not named)

| Scenario | Nobles win | Merchants win | Commoners win | Pskov falls |
|---|---|---|---|---|
| Standard, everyone cooperates | 29.8% | 28.3% | 31.5% | 10.4% |
| Standard, Merchants never pay | 10.8% | 17.2% | 11.3% | 60.8% |
| Standard, Merchants pay only for defence | 30.6% | 18.3% | 30.8% | 20.3% |
| Standard, Nobles never pay | 0.0% | 11.9% | 0.6% | 87.5% |
| Standard, Commoners never pay | 3.0% | 26.9% | 0.1% | 70.0% |
| Classic, everyone cooperates | 40.8% | 23.5% | 35.0% | 0.7% |
| Classic, Merchants never pay | 8.3% | 68.8% | 6.6% | 16.3% |

"Never pay" means no defence, campaign, fortress, event costs, auction bids or election offers.

### Elections

| One faction instead of the AI's offers... | Nobles | Merchants | Commoners | Pskov falls |
|---|---|---|---|---|
| never offers anything (Nobles) | 18.3% | 30.0% | 41.3% | 10.3% |
| never offers anything (Merchants) | 29.6% | 29.4% | 31.4% | 9.7% |
| never offers anything (Commoners) | 38.6% | 29.5% | 21.4% | 10.5% |
| offers every coin (Nobles) | 25.5% | 33.6% | 29.7% | 11.2% |
| offers every coin (Merchants) | 34.4% | 15.7% | 39.2% | 10.7% |
| offers every coin (Commoners) | 29.4% | 32.6% | 26.6% | 11.5% |

Standing aside costs Nobles and Commoners about 10 points; Merchants, whose churches
in Pskov carry their offers, lose nothing. Offering every coin never pays.

## Against the design targets

| Measure | Target | Standard rules |
|---|---|---|
| Each faction's win rate, everyone cooperating | 28–38% | 28–32% |
| Pskov falls, everyone cooperating | 5–15% | 10% |
| Pskov falls, one faction never pays | over 50% | 61–88% |
| Best "never pay" strategy vs cooperating, same faction | no more than +5 points | −11 to −30 points |
| Best election strategy vs the AI's, same faction | no more than +5 points | +1 (Merchants never offering) |

## Merchant multiplier

With Glory, the siege and the offices, everyone cooperating (6,000 games each):

| Merchant building VP | Nobles | Merchants | Commoners |
|---|---|---|---|
| ×0.6 | 32% | 22% | 36% |
| ×0.65 (chosen) | 30% | 28% | 31% |
| ×0.7 | 26% | 34% | — |
| ×0.75 | 23% | 42% | — |

## Commands

```bash
npm test                     # unit tests + seeded snapshot of src/game
npm run test:worker          # the same snapshot against the worker's bundle of the engine
node simulate.js 6000        # standard rules
node simulate.js 6000 --classic --never-pay=Merchants
node simulate.js 6000 --never-bid=Nobles     # one faction never makes an election offer
node simulate.js 6000 --all-in=Merchants     # one faction offers every coin in every election
node simulate.js 6000 --merchant-vp=0.7 --glory=0.5   # try other tuning values
node simulate.js --record    # re-record the snapshot after an intended rule change
```
