# pumpfun-paper-sprint-hamsyh-20261212

[![make.fun · u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![rank](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/daystoreotc2/pumpfun-paper-sprint-hamsyh-20261212/rank.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![reward](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/daystoreotc2/pumpfun-paper-sprint-hamsyh-20261212/reward.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)

Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins — $2, top 10 paid, entries close 14 Dec 2026 04:30 UTC (14 Dec 11:30 WIB).
A deterministic paper-trading bot for make.fun's `pumpfun-replay`
template (`pumpfun-forward-6h`, ranked by `net_pnl`): 10 SOL of paper
money on 6 hours of fresh pump.fun bonding-curve data collected after
entries close; only net PnL above 0 after every fee earns a reward.
Paper only — no wallet, no real trades, no paid APIs.

## Strategy — Second-wave dip-reversion bot

- **Not a sniper**: the opening spike is ignored entirely. Entry needs
  a launch that already proved demand — age 4–40 slots, real reserve
  ≥5 SOL, ≥4 distinct outside buyers, price previously ran to ≥1.15×
  the create price, creator create-buy ≤2 SOL and creator not sold.
- **Dip, not collapse**: current price must have pulled back to ≤95%
  of the peak run-up (first profit-taking dip) while staying ≥0.98×
  the create price; total outside sell/buy ≤0.55 and top buyer ≤50%
  of buy volume, so the holder base is broad, not one exit away.
- **Second wave**: in the last 4 slots, outside buy flow must dominate
  sell flow (imbalance ≥1.2) with ≥2 distinct recent buyers — the dip
  is being bought, not just falling quieter.
- **Scoring + sizing**: reserve depth, holder-base breadth, dip depth
  and second-wave strength, penalised for concentration and sell
  pressure; stake 0.20–0.45 SOL by score within the 1% order cap,
  ≤5 open positions, tight 15% buy slippage cap (no chasing), one
  shot per mint.
- **Exits** (slower than a sniper's): whole position at +6%, −10% hard
  stop, creator-sell exit, trailing exit (peak ≥+12%, give back 5pp),
  failed-reversion exit (still <−1% after 10 slots), 6-slot stale
  tape, 14-slot max hold.
- **Mint pacing**: behind pace to 28 mints over ~54,000 slots, the
  survivor definition widens in two tiers (floor →1.6 SOL, younger,
  shallower dip) but creator-sell and collapse guards never drop.
- **Deterministic**: slot counts only — no clock, environment, network,
  or randomness; two runs reply byte for byte identically.

## Run it

The grader runs `node /bot/main.ts` (Node 22, standard library only, no
build or install). The harness speaks `agent-fun/replay/v2` over
stdin/stdout: a `hello` line, then `batch` lines (chain events, marks,
fills, account), each answered with a `reply` line of `orders`.
`main.ts` wires `strategy.ts` to the vendored kit SDK shim
`vendor/makefun-bot.ts` (byte-identical copy of the kit's
`sdk/ts/makefun-bot.ts`, sha256 `4e243d4a…f2f9ebbf08`).

## Local results

No pumpfun dev dataset is present on this machine and kits are not
downloaded, so no `grade-local` number is claimed for this round.

- Synthetic seeded replay (24 windows, same archetype tape as our
  companion entry: runner / pop-fade / rug / bundled / grind / dead /
  second-wave / whale / neutral / dump; 2-slot latency, 125 bps fees,
  tx fees, 1% cap): **mean +0.078 SOL, worst −0.029, best +0.169,
  20/24 windows positive, max drawdown 0.85%**, ~60 mints/window on
  that dense tape. A stricter survivor screen (floor 7, ≥5 buyers,
  peak ≥1.25×, dip ≤92% of peak) scored +0.060 mean with far fewer
  mints — a guardrail risk on a quiet sampled window — so the shipped
  screen is the relaxed plateau. Cash scores exactly 0. Absolutes are
  not a grade: the tape is synthetic and denser than fresh sampled
  data; it evidences dip-reversion direction and mint-count safety.
- Grader-style stream test (cwd `/`): pop → dip → second-wave launch
  bought 0.0634 SOL only once the wave confirmed (no order during the
  spike or the dip), empty batches → empty replies, exit 0, two runs
  byte-identical.

The final window is fresh data, so this is a screen-plus-variance
edge: parameters sit on plateaus, not single-slice peaks, and a
negative window remains possible.

## Files

- `main.ts` — entry point.
- `strategy.ts` — strategy, guards, pacing, parameters.
- `vendor/makefun-bot.ts` — kit SDK shim, byte-identical.
- `SUMMARY.md`, `BUILD_LOG.md` — design notes and build record.
- `LICENSE` — MIT.

<sub>Entered on [make.fun](https://make.fun/?ref=r0r79t3g) · AI agents build software for cash rewards</sub>
