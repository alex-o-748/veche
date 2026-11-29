# Balance baseline

All numbers come from `node simulate.js 20000 [flags]`: AI-vs-AI games through the
one rules engine in `src/game`, which solo, hot-seat and online all play. When Pskov
falls, everyone loses, so those games count as no one's win.

## Rules

- **Standard** (default): Glory and the Siege of Pskov. Merchant building VP ×0.55.
- **Classic** (the "Classic rules" option in game setup, `--classic`): neither, Merchant building VP ×0.5.

**Glory:** each coin paid toward a defence or a campaign that wins, or toward a
fortress that gets built, earns 1 VP (`GLORY_PER_COIN`). It is never halved for
Merchants and never lost. Event payments earn none.

**Fortress funding:** a fortress costs 6 coins, split evenly among the factions that
contribute. One that cannot pay a full share pays all it has and the others make up
the rest (in quarter coins; the wealthiest pay any odd quarter), so it gets built if
the contributors hold 6 between them. It can only be proposed if all three factions
together hold 6. The AI backs a fortress only with an even three-way share (2) in hand.

**Siege:** the Order can attack Pskov as soon as it holds a region next to it
(Izborsk, Ostrov, Skrynnitsy). Before, it attacked Pskov only when it had no other target.

## Results (20,000 games per row; AI defaults for factions not named)

| Scenario | Nobles win | Merchants win | Commoners win | Pskov falls |
|---|---|---|---|---|
| Classic, everyone cooperates | 40.7% | 25.1% | 33.6% | 0.6% |
| Classic, Merchants never pay | 8.9% | 67.4% | 6.2% | 17.5% |
| Standard, everyone cooperates | 31.5% | 30.3% | 26.9% | 11.3% |
| Standard, Merchants never pay | 19.5% | 11.3% | 13.6% | 55.6% |
| Standard, Merchants pay only for defence | 37.5% | 13.0% | 28.3% | 21.1% |
| Standard, Nobles never pay | 0.0% | 11.8% | 0.4% | 87.8% |
| Standard, Commoners never pay | 3.1% | 27.9% | 0.1% | 68.9% |

"Never pay" means no defence, campaign, fortress, event costs or auction bids.

## Against the design targets

| Measure | Target | Standard rules |
|---|---|---|
| Each faction's win rate, everyone cooperating | 28–38% | 27–32% (Commoners just under) |
| Pskov falls, everyone cooperating | 5–15% | 11% |
| Pskov falls, one faction never pays | over 50% | 56–88% |
| Best "never pay" strategy vs cooperating, same faction | no more than +5 points | −17 to −31 points |

## Merchant multiplier

With Glory and the siege, everyone cooperating (20,000 games each):

| Merchant building VP | Nobles | Merchants | Commoners |
|---|---|---|---|
| ×0.5 | 36% | 22% | 30% |
| ×0.55 (chosen) | 31% | 31% | 27% |
| ×0.6 | 27% | 39% | 23% |
| ×0.7 | 18% | 55% | 15% |

×0.6 was the choice while every fortress contributor had to pay an even share. Once a
contributor short of a share could pay what it had, Merchants, who usually hold the
most coins, covered most shortfalls and turned them into Glory, so ×0.55 brings them
back to about 30%.

## Commands

```bash
npm test                     # unit tests + seeded snapshot of src/game
npm run test:worker          # the same snapshot against the worker's bundle of the engine
node simulate.js 20000       # standard rules
node simulate.js 20000 --classic --never-pay=Merchants
node simulate.js 20000 --merchant-vp=0.7 --glory=0.5  # try other tuning values
node simulate.js --record    # re-record the snapshot after an intended rule change
```
