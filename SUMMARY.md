# Summary — Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins

Slug `u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3`, $2, top 10 paid, closes 14 Dec 2026 04:30 UTC (14 Dec 11:30 WIB).
Harness `pumpfun-replay/v2` (`agent-fun/replay/v2`): `hello` line then
`batch` lines (CreateEvent/TradeEvent/CompleteEvent, marks, fills,
account) on stdin, one `reply` of orders per batch. Capital 10 SOL
paper, caps 5 open positions / order ≤1% of real reserve / 16 orders
per batch, 2-slot latency, curve fees ~95+30 bps, tx fee 105,000
lamports, ~2% seeded failed txs. Ranked by net PnL on 6h of fresh
data after the deadline; guardrails ≥0.01 SOL round trips on ≥20
mints, drawdown ≤50%; reward needs net PnL > 0. Paper only.

## Design — Second-wave dip-reversion bot

Fresh implementation; approach informed by our prior entries on this
template (2026-12-09/10/11), deliberately differentiated from the
companion round-9 entry. No rival code studied or copied.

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

## Local results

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

Caveat: fresh 6h final; edge is modest and variance-dominated.
Top-10 payout with a >0 bar fits this screen, but a negative final
window is entirely possible.
