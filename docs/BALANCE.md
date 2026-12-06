# Balance baseline

All numbers come from `node simulate.js 6000 [flags]`: AI-vs-AI games through the
one rules engine in `src/game`, which solo, hot-seat and online all play. When Pskov
falls, everyone loses, so those games count as no one's win.

## Rules

Two published versions of the rules (see [Rule versions](#rule-versions) below):

- **Standard** (`standard`, "1 December 2026" in the menu's Rules list; the latest, and the default):
  Glory, the Siege of Pskov, the offices and stone churches. Merchant building VP ×0.65.
- **Classic** (`classic`, `--rules=classic` or `--classic`): none of these, Merchant building VP ×0.5.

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

## Drafts in progress

Three draft versions replace the flat "1 coin per defender" with a war chest: each faction
puts in what it chooses, a coin fields its own army, spare coins hire men at 5 strength each,
and every coin put into a battle that is won earns its payer 1 Glory. They differ only in how
much a faction is *obliged* to put in, which turns out to be the whole ballgame:

| Draft | The obligation |
|---|---|
| `warchest` | None. Each faction gives what it likes. |
| `wartax` | The Veche's level, the middle of the three votes, binds everyone; a faction may go above it. |
| `warcredit` | Every army is called up to defend the city and billed to its faction whatever it voted; a faction that cannot pay owes ½ coin more. Marching out on campaign stays voluntary. |

**The test that matters: does keeping no coin back pay?** One faction spends every coin on
buildings, keeping nothing for a defence (`--forgetful=`); the figure is its win rate against
the same faction playing normally, over 6,000 games.

| Keeping no reserve | standard | warchest | wartax | warcredit |
|---|---|---|---|---|
| Nobles | +0.7 | +13.1 | +10.3 | **−0.9** |
| Merchants | +9.6 | +20.0 | +11.2 | **+3.8** |
| Commoners | +4.5 | +15.9 | +7.6 | **−2.0** |
| Pskov falls (Nobles forget) | 38.3% | 27.1% | 9.9% | **12.0%** |

A free dial on a shared effort is worth a lot: under `warchest` a faction gains 13–20 points
by letting the others pay, because its defection drags the odds down until a coin of Glory is
worth less than a coin of building, and the loyal factions keep paying anyway. `wartax` binds
everyone to the level but its debt is interest-free, so spending first and paying later is
still free money. `warcredit` is the one that lands: the cost of forgetting falls on the
faction that forgot, and the game no longer collapses when one player is careless
(Pskov falls 12% instead of 38%).

The credit penalty is the dial (`armyCredit`, `--set=armyCredit=`): at 0 forgetting still pays
(+13), at 1 it is punished hard (−10), at ½ it costs about a point — thrift matters without
the rote "always keep exactly 1 coin".

Still open under `warcredit`: Merchants who only build gain +20 points, because their
buildings sit inside Pskov and survive the regions falling. That is a pre-existing Merchant
problem (+11 under the standard rules), not something the war chest introduced.

```bash
node simulate.js 6000 --rules=warcredit --forgetful=Nobles
node simulate.js 6000 --rules=warcredit --set=armyCredit=1 --builder=Merchants
```

## Rule versions

A game is played under one version of the rules, chosen when it starts: the Rules list in
the main menu sets it for solo and hot-seat games and for online rooms you create (the
lobby shows a room's version to everyone who joins). A restarted game keeps its version.
The versions live in `RULE_VERSIONS` in `src/game/state.js`; each lists the rules that
differ between versions, and the engine reads them through `getRules(state)`.

**A published version never changes.** Changing the rules means adding a version, so
players can go back to the rules they had, and saved games and online rooms keep theirs.
Three checks hold published versions still:

- `npm test` compares each published version's rules with a frozen copy
  (`PUBLISHED_RULES` in `tests/engine.test.js`);
- `node simulate.js --check` (part of `npm test`) replays seeded AI games of every version
  and compares them, turn by turn, with `scripts/snapshot.json`;
- `node simulate.js --record` records games only for drafts and for versions that have
  none yet. It refuses to rewrite a published version's games and says why.

To change the rules:

1. Add a version to the end of `RULE_VERSIONS` with `draft: true`. A draft can be played by
   the simulator (`--rules=<id>`) and the tests, but it is not in the menu, it is never
   the default, and online rooms refuse it.
2. Give the new rule a flag in the draft's `rules`. A rule a version does not list is off,
   so the published versions are unaffected. Gate the new code, AI included, on
   `getRules(state)`. If the new version changes a constant, move the constant into every
   version's `rules` first.
3. `node simulate.js --record` records the draft's games; record again as the draft changes.
4. To publish: remove `draft: true` and add a `released` date. Add
   `rules.versions.<id>.name` and `.desc` to both translations. Add the rules to
   `PUBLISHED_RULES` in the tests, then run `node simulate.js --record`, which freezes its games.

If a change that is not a rule change alters the seeded games all the same, such as a fix to
the AI, check that it is meant for every version, then re-record with
`node simulate.js --record --force`.

## Commands

```bash
npm test                     # unit tests + every version's seeded games against the snapshot
npm run test:worker          # the same snapshot against the worker's bundle of the engine
node simulate.js 6000        # the latest rules
node simulate.js 6000 --rules=classic --never-pay=Merchants   # another version (--classic for short)
node simulate.js 6000 --never-bid=Nobles     # one faction never makes an election offer
node simulate.js 6000 --all-in=Merchants     # one faction offers every coin in every election
node simulate.js 6000 --merchant-vp=0.7 --glory=0.5   # try other tuning values
node simulate.js 6000 --warrior=Nobles        # one faction puts all it may into every battle
node simulate.js 6000 --builder=Merchants    # one faction builds with every coin, pays for little
node simulate.js 6000 --forgetful=Commoners  # one faction keeps no coin back for a defence
node simulate.js 6000 --rules=warcredit --set=armyCredit=1   # override a rule for one run
node simulate.js 6000 --json                 # the results as one line of JSON
node simulate.js --record    # record the games of drafts and new versions
node simulate.js --record --force   # re-record every version (a change that is not a rule change)
```
