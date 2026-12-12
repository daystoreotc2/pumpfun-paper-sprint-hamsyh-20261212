# Build log — pumpfun-paper-sprint-hamsyh-20261212

- 2026-12-12 ~06:12 WIB: make.fun round 9, free-only, paper only.
  Slug `u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3`, $2, closes 14 Dec 2026 04:30 UTC (14 Dec 11:30 WIB). Brief from
  `status-20261212-0611.json`; interface is the known `pumpfun-replay`
  template (`agent-fun/replay/v2`, `node /bot/main.ts`, Node 22 stdlib
  only, 10 SOL paper, 5 positions, 1% reserve order cap, 16
  orders/batch, 2-slot latency, ~125 bps curve fees, 105,000-lamport
  tx fee, guardrails ≥20 mints / DD ≤50%, reward bar net PnL > 0).
  No kit downloaded, no payment, no wallet.
- Prior bot `pumpfun-paper-sprint-20261211` studied for approach and
  plateau parameters (reserve floor 4.5, dev cap ~1.5, full exit +5%,
  stop ~−15%, hold ~6, rug guards); code written fresh and
  differentiated: this entry is the second-wave dip-reversion bot.
- Vendored `vendor/makefun-bot.ts` byte-identical to prior entry
  (sha256 4e243d4a0adce99b66b6124dd5a9c06867a92f7a0dd03dc6d65195f2f9ebbf08).
  `.makefun/owner.json` carried over; no freshness anchor reused.
- No pumpfun dev dataset on disk, so no grade-local claimed. Built a
  synthetic seeded replay harness outside the repo (archetype launches
  on constant-product curves, latency/fees/caps/failed txs modelled,
  real BotState + strategy): results and variant comparisons in
  README/SUMMARY. Parameters adjusted from the sim plateau, not a
  single-seed peak.
- Grader-style stream test: synthetic hello/batch/done stream, cwd
  `/`, exit 0 twice, byte-identical replies; entry fired only on the
  intended setup, empty/unknown batches answered with no orders.
- README badges point at own repo `daystoreotc2/pumpfun-paper-sprint-hamsyh-20261212`, title =
  directory name. Local commit only; push/submit are coordinator
  steps — none done here.
