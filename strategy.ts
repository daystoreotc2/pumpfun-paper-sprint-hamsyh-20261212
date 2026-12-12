// Pump.fun 6h Paper Sprint (hamsyh) — second-wave dip-reversion bot.
// agent-fun/replay/v2, paper only: 10 SOL replay capital, ranked by net
// PnL after ~125 bps curve fees + tx fees, reward bar net PnL > 0,
// guardrails >=0.01 SOL round trips on >=20 mints and <=50% drawdown.
// Deterministic: slot arithmetic only, no clock/env/network/random.
//
// Deliberately NOT a launch sniper (that is our other entry this round):
// this bot ignores the opening spike entirely and only buys a launch
// that (a) already proved demand — price ran to >=1.15x create, reserve
// deep, >=4 distinct outside buyers; (b) has pulled back >=5% from its
// peak run-up without collapsing below the create price (survivor, not
// rug); and (c) shows a fresh second wave — recent-window outside buy
// flow dominating sell flow with >=2 distinct recent buyers. The edge
// sought is mean reversion of the first profit-taking dip in a launch
// with a real holder base, bought after the latency-dangerous spike.
// Exits are slower than a sniper's: wider TP, longer hold, stale-tape
// and failed-reversion rules, creator-sell always exits.

import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

export interface Params {
  minAgeSlots: number;
  maxAgeSlots: number;
  reserveFloorSol: number;
  devBuyCapSol: number;
  minBuyers: number;
  minPeakRunup: number;
  maxPullbackRatio: number; // current runup / peak runup must be <= this
  minRunup: number;         // ...but still at/above this vs create
  maxSellRatio: number;
  maxBuyerShare: number;
  recentWindowSlots: number;
  minRecentBuyers: number;
  minRecentImbalance: number; // recent buy vol / (recent sell vol + eps)
  stakeMinSol: number;
  stakeMaxSol: number;
  minBuySol: number;
  buySlippageBps: number;
  sellSlippageBps: number;
  takeProfitAt: number;
  hardStopAt: number;
  trailArmAt: number;
  trailGiveback: number;
  failedReversionSlots: number;
  maxHoldSlots: number;
  staleSlots: number;
  paceTargetMints: number;
  windowSlots: number;
}

export const DEFAULT_PARAMS: Params = {
  minAgeSlots: 4,
  maxAgeSlots: 40,
  reserveFloorSol: 5.0,
  devBuyCapSol: 2.0,
  minBuyers: 4,
  minPeakRunup: 1.15,
  maxPullbackRatio: 0.95,
  minRunup: 0.98,
  maxSellRatio: 0.55,
  maxBuyerShare: 0.5,
  recentWindowSlots: 4,
  minRecentBuyers: 2,
  minRecentImbalance: 1.2,
  stakeMinSol: 0.2,
  stakeMaxSol: 0.45,
  minBuySol: 0.011,
  buySlippageBps: 1500,
  sellSlippageBps: 5000,
  takeProfitAt: 1.06,
  hardStopAt: 0.9,
  trailArmAt: 1.12,
  trailGiveback: 0.05,
  failedReversionSlots: 10,
  maxHoldSlots: 14,
  staleSlots: 6,
  paceTargetMints: 28,
  windowSlots: 54000,
};

const sol = (x: number): bigint => BigInt(Math.round(x * 1e9));

interface Flow { slot: number; user: string; buy: bigint; sell: bigint }

interface Launch {
  createdSlot: number;
  creator: string;
  knownCreate: boolean;
  devCreateBuy: bigint;
  creatorSold: boolean;
  buyers: Map<string, bigint>;
  outsideBuy: bigint;
  outsideSell: bigint;
  lastTradeSlot: number;
  createPrice: number | null;
  peakRunup: number;
  flow: Flow[]; // recent outside flow, pruned to a window
}

interface Held { sinceSlot: number; peakRatio: number }

export function createStrategy(params: Params = DEFAULT_PARAMS) {
  const launches = new Map<string, Launch>();
  const held = new Map<string, Held>();
  const attempted = new Set<string>();
  const bought = new Set<string>();
  let firstSlot: number | null = null;

  function valueRatio(state: BotState, mint: string): number | null {
    const pos = state.positions.get(mint);
    const curve = state.curves.get(mint);
    if (!pos || !curve || pos.cost_lamports === 0n) return null;
    if (curve.virtual_token_reserves <= 0n) return null;
    const t = pos.token_amount;
    const gross = (t * curve.virtual_quote_reserves) / (curve.virtual_token_reserves + t);
    const net = (gross * 9875n) / 10000n;
    return Number(net) / Number(pos.cost_lamports);
  }

  function runupOf(state: BotState, mint: string, l: Launch): number | null {
    const curve = state.curves.get(mint);
    if (!curve || l.createPrice === null || curve.virtual_token_reserves <= 0n) return null;
    return Number(curve.virtual_quote_reserves) /
           Number(curve.virtual_token_reserves) / l.createPrice;
  }

  function paceTier(slot: number): number {
    if (firstSlot === null) return 0;
    const elapsed = Math.min(Math.max(slot - firstSlot, 0), params.windowSlots);
    const behind = (params.paceTargetMints * elapsed) / params.windowSlots - bought.size;
    return behind > 6 ? 2 : behind > 3 ? 1 : 0;
  }

  // Pace tiers widen the survivor definition (younger, shallower dip,
  // thinner reserve) but never drop the creator-sell / collapse guards.
  function screen(tier: number) {
    if (tier === 2) return {
      minAge: 2, maxAge: params.maxAgeSlots + 40, floor: sol(1.6),
      devCap: sol(params.devBuyCapSol * 2), minBuyers: 2,
      minPeak: 1.05, maxPullback: 1.0, minRunup: 0.9,
      sellRatio: 0.8, buyerShare: 0.8, minRecentBuyers: 1, imbalance: 0.8,
    };
    if (tier === 1) return {
      minAge: 3, maxAge: params.maxAgeSlots + 20, floor: sol(3.5),
      devCap: sol(params.devBuyCapSol * 1.5), minBuyers: 3,
      minPeak: 1.12, maxPullback: 0.97, minRunup: 0.94,
      sellRatio: 0.65, buyerShare: 0.65, minRecentBuyers: 1, imbalance: 1.1,
    };
    return {
      minAge: params.minAgeSlots, maxAge: params.maxAgeSlots,
      floor: sol(params.reserveFloorSol), devCap: sol(params.devBuyCapSol),
      minBuyers: params.minBuyers, minPeak: params.minPeakRunup,
      maxPullback: params.maxPullbackRatio, minRunup: params.minRunup,
      sellRatio: params.maxSellRatio, buyerShare: params.maxBuyerShare,
      minRecentBuyers: params.minRecentBuyers,
      imbalance: params.minRecentImbalance,
    };
  }

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const slot = batch.slot;
      if (firstSlot === null) firstSlot = slot;
      const orders: OrderInput[] = [];
      const orderCap = state.hello.caps.max_orders_per_batch;

      for (const e of batch.events) {
        if (e.event === 'CreateEvent') {
          const vt = Number(e.virtual_token_reserves);
          launches.set(e.mint, {
            createdSlot: e.slot, creator: e.creator, knownCreate: true,
            devCreateBuy: 0n, creatorSold: false, buyers: new Map(),
            outsideBuy: 0n, outsideSell: 0n, lastTradeSlot: e.slot,
            createPrice: vt > 0 ? Number(e.virtual_quote_reserves) / vt : null,
            peakRunup: 1, flow: [],
          });
        } else if (e.event === 'TradeEvent') {
          let l = launches.get(e.mint);
          if (!l) {
            l = {
              createdSlot: e.slot, creator: e.creator, knownCreate: false,
              devCreateBuy: 0n, creatorSold: false, buyers: new Map(),
              outsideBuy: 0n, outsideSell: 0n, lastTradeSlot: e.slot,
              createPrice: null, peakRunup: 1, flow: [],
            };
            launches.set(e.mint, l);
          }
          l.lastTradeSlot = e.slot;
          const amt = BigInt(e.sol_amount || '0');
          if (e.is_buy) {
            if (e.user === l.creator) {
              if (e.slot === l.createdSlot) l.devCreateBuy += amt;
            } else {
              l.buyers.set(e.user, (l.buyers.get(e.user) ?? 0n) + amt);
              l.outsideBuy += amt;
              l.flow.push({ slot: e.slot, user: e.user, buy: amt, sell: 0n });
            }
          } else if (e.user === l.creator) l.creatorSold = true;
          else {
            l.outsideSell += amt;
            l.flow.push({ slot: e.slot, user: e.user, buy: 0n, sell: amt });
          }
          if (l.flow.length > 256) l.flow.splice(0, l.flow.length - 256);
          // Track peak run-up from post-trade reserves in the event.
          if (l.createPrice !== null) {
            const vt = Number(e.virtual_token_reserves);
            if (vt > 0) {
              const r = Number(e.virtual_quote_reserves) / vt / l.createPrice;
              if (r > l.peakRunup) l.peakRunup = r;
            }
          }
        }
      }
      for (const f of batch.fills) {
        if (f.side !== 'buy') continue;
        if (f.status === 'filled') bought.add(f.mint);
        else attempted.delete(f.mint);
      }
      if (launches.size > 4000) {
        for (const [mint, l] of launches)
          if (slot - l.createdSlot > 160 && !state.positions.has(mint)) launches.delete(mint);
      }

      const pending = new Map<string, Set<string>>();
      for (const p of state.pending.values()) {
        let s = pending.get(p.order.mint);
        if (!s) pending.set(p.order.mint, (s = new Set()));
        s.add(p.order.side);
      }

      // Exits first.
      for (const [mint, pos] of state.positions) {
        let h = held.get(mint);
        if (!h) held.set(mint, (h = { sinceSlot: slot, peakRatio: 0 }));
        if (pending.get(mint)?.has('sell')) continue;
        if (state.curves.get(mint)?.complete) continue;
        const ratio = valueRatio(state, mint);
        if (ratio !== null && ratio > h.peakRatio) h.peakRatio = ratio;
        const launch = launches.get(mint);
        const age = slot - h.sinceSlot;
        const quiet = launch ? slot - launch.lastTradeSlot : 0;
        let exit = false;
        if (launch?.creatorSold) exit = true;
        else if (ratio !== null && ratio <= params.hardStopAt) exit = true;
        else if (ratio !== null && ratio >= params.takeProfitAt) exit = true;
        else if (ratio !== null && h.peakRatio >= params.trailArmAt &&
                 ratio <= h.peakRatio - params.trailGiveback) exit = true;
        else if (age >= params.maxHoldSlots) exit = true;
        // Failed reversion: bought the dip, dip kept dipping / went
        // nowhere for 10 slots — thesis dead, recycle capital.
        else if (age >= params.failedReversionSlots && ratio !== null && ratio < 0.99) exit = true;
        else if (age >= 3 && quiet >= params.staleSlots) exit = true;
        if (exit && orders.length < orderCap && pos.token_amount > 0n)
          orders.push({ side: 'sell', mint, token_amount: pos.token_amount,
                        max_slippage_bps: params.sellSlippageBps });
      }
      for (const mint of [...held.keys()])
        if (!state.positions.has(mint) && !pending.has(mint)) held.delete(mint);

      const elapsedShare = (slot - (firstSlot ?? slot)) / params.windowSlots;
      if (!(elapsedShare >= 0.97 && bought.size >= 23)) {
        const tier = paceTier(slot);
        const s = screen(tier);
        const candidates: { mint: string; score: number }[] = [];
        for (const [mint, l] of launches) {
          if (attempted.has(mint) || state.positions.has(mint) || pending.has(mint)) continue;
          const age = slot - l.createdSlot;
          if (age < s.minAge || age > s.maxAge) continue;
          if (l.creatorSold || l.devCreateBuy > s.devCap) continue;
          if (!l.knownCreate && tier < 2) continue;
          if (l.buyers.size < s.minBuyers) continue;
          if (l.outsideBuy === 0n) continue;
          const sellRatio = Number(l.outsideSell) / Number(l.outsideBuy);
          if (sellRatio > s.sellRatio) continue;
          let top = 0n;
          for (const v of l.buyers.values()) if (v > top) top = v;
          const topShare = Number(top) / Number(l.outsideBuy);
          if (l.buyers.size >= 2 && topShare > s.buyerShare) continue;
          const curve = state.curves.get(mint);
          if (!curve || curve.complete) continue;
          if (curve.real_quote_reserves < s.floor) continue;
          const runup = runupOf(state, mint, l);
          if (runup === null) { if (tier < 2) continue; }
          else {
            if (l.peakRunup < s.minPeak) continue;          // never proved demand
            if (runup / l.peakRunup > s.maxPullback) continue; // no dip yet
            if (runup < s.minRunup) continue;               // collapsed, not dipping
          }
          // Second wave: recent outside flow must be buy-led.
          let rBuy = 0n, rSell = 0n;
          const rBuyers = new Set<string>();
          for (const f of l.flow) {
            if (slot - f.slot > params.recentWindowSlots) continue;
            rBuy += f.buy; rSell += f.sell;
            if (f.buy > 0n) rBuyers.add(f.user);
          }
          if (rBuyers.size < s.minRecentBuyers) continue;
          const imbalance = Number(rBuy) / (Number(rSell) + 1e7); // +0.01 SOL eps
          if (imbalance < s.imbalance) continue;
          const reserveSol = Number(curve.real_quote_reserves) / 1e9;
          const dip = runup !== null && l.peakRunup > 0 ? 1 - runup / l.peakRunup : 0;
          // Score: depth + holder base + dip depth (sweet ~10-25%) +
          // second-wave strength, penalised for concentration/sells.
          const score =
            Math.log1p(reserveSol) * 1.4 +
            Math.min(l.buyers.size, 12) * 0.22 +
            Math.min(dip, 0.3) * 4.0 +
            Math.min(imbalance, 4) * 0.35 -
            topShare * 1.2 -
            sellRatio * 0.9;
          candidates.push({ mint, score });
        }
        candidates.sort((a, b) =>
          a.score !== b.score ? b.score - a.score : a.mint < b.mint ? -1 : 1);
        let committed = state.committedPositionCount();
        let freeCash = state.freeCashLamports();
        const txFee = state.txFeeLamports();
        for (const c of candidates) {
          if (orders.length >= orderCap) break;
          if (committed >= state.hello.caps.max_open_positions) break;
          const frac = Math.min(1, Math.max(0, (c.score - 2.5) / 3));
          const want = sol(params.stakeMinSol +
                           (params.stakeMaxSol - params.stakeMinSol) * frac);
          const cap = state.maxBuyLamports(c.mint);
          const stake = cap < want ? cap : want;
          if (stake < sol(params.minBuySol)) continue;
          if (stake + txFee > freeCash) continue;
          orders.push({ side: 'buy', mint: c.mint, quote_lamports: stake,
                        max_slippage_bps: params.buySlippageBps });
          attempted.add(c.mint);
          committed += 1;
          freeCash -= stake + txFee;
        }
      }
      return orders.slice(0, orderCap);
    },
  };
}
