// Clean-launch sniper for make.fun's pumpfun-replay template (pumpfun-forward-6h,
// ranked by net PnL, 10 SOL paper capital). Paper money only; no real funds.
//
// Strategy: trade rarely and small. Enter only very fresh launches where the
// creator put in a modest buy, has not sold, and a handful of other wallets
// are already buying (early demand without a crowd). Cut losers fast, take
// profit into strength, trail runners, and never hold a position long.
// Deterministic: no clock, no randomness, no network, no dependencies.

import { runBot, LAMPORTS_PER_SOL } from './vendor/makefun-bot.ts';

const SOL = Number(LAMPORTS_PER_SOL);
const SIZE = 0.08 * SOL; // lamports per entry
const MAX_OPEN = 4;
const ENTRY_WINDOW_SLOTS = 6; // only in the first ~4 seconds of a coin's life
const CREATOR_MIN = 0.3 * SOL;
const CREATOR_MAX = 1.5 * SOL;
const MIN_OTHER_BUYERS = 5;
const MAX_OTHER_BUYERS = 8;
const STOP_RATIO = 0.88; // estimated value / cost
const TAKE_RATIO = 1.3;
const TRAIL_DROP = 0.82; // exit if value falls to 82% of its peak (once in profit)
const MAX_HOLD_SLOTS = 240; // ~3 minutes

interface Coin {
  createdSlot: number;
  creator: string;
  creatorBuy: number;
  creatorSold: boolean;
  buyers: Set<string>;
  sells: number;
  entered: boolean;
}

interface Held {
  entrySlot: number;
  peakRatio: number;
  selling: boolean;
}

const coins = new Map<string, Coin>();
const held = new Map<string, Held>();

function estValueLamports(state: any, mint: string): number | null {
  const pos = state.positions.get(mint);
  const curve = state.curves.get(mint);
  if (!pos || !curve || curve.virtual_token_reserves === 0n) return null;
  // Spot estimate from virtual reserves; selling moves the curve against us,
  // so apply a haircut that grows with our share of the virtual token reserve.
  const share = Number(pos.token_amount) / Number(curve.virtual_token_reserves);
  const spot = (Number(pos.token_amount) * Number(curve.virtual_quote_reserves)) /
    Number(curve.virtual_token_reserves);
  return spot * Math.max(0.5, 1 - share);
}

await runBot({
  onBatch(state: any, batch: any) {
    const orders: any[] = [];
    const slot: number = batch.slot;

    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        coins.set(e.mint, {
          createdSlot: e.slot,
          creator: e.creator,
          creatorBuy: 0,
          creatorSold: false,
          buyers: new Set(),
          sells: 0,
          entered: false,
        });
      } else if (e.event === 'TradeEvent') {
        let c = coins.get(e.mint);
        if (!c) {
          c = {
            createdSlot: e.slot, creator: e.creator, creatorBuy: 0,
            creatorSold: false, buyers: new Set(), sells: 0, entered: false,
          };
          coins.set(e.mint, c);
        }
        const amt = Number(e.quote_amount ?? e.sol_amount ?? 0);
        if (e.is_buy) {
          if (e.user === c.creator) c.creatorBuy += amt;
          else c.buyers.add(e.user);
        } else {
          c.sells += 1;
          if (e.user === c.creator) c.creatorSold = true;
        }
      }
    }

    // Exits first.
    for (const [mint, pos] of state.positions) {
      let h = held.get(mint);
      if (!h) {
        h = { entrySlot: slot, peakRatio: 1, selling: false };
        held.set(mint, h);
      }
      if (h.selling) continue;
      const value = estValueLamports(state, mint);
      const cost = Number(pos.cost_lamports);
      if (value === null || cost <= 0) continue;
      const ratio = value / cost;
      if (ratio > h.peakRatio) h.peakRatio = ratio;
      const aged = slot - h.entrySlot > MAX_HOLD_SLOTS;
      const stop = ratio <= STOP_RATIO;
      const take = ratio >= TAKE_RATIO;
      const trail = h.peakRatio >= 1.25 && ratio <= h.peakRatio * TRAIL_DROP;
      if (aged || stop || take || trail) {
        orders.push({
          side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 1500,
        });
        h.selling = true;
      }
    }
    for (const mint of [...held.keys()]) {
      if (!state.positions.has(mint)) held.delete(mint);
    }

    // Entries.
    let open = state.committedPositionCount();
    const free = Number(state.freeCashLamports());
    if (open < MAX_OPEN && free > SIZE * 2) {
      const candidates: { mint: string; score: number }[] = [];
      for (const [mint, c] of coins) {
        if (c.entered || held.has(mint)) continue;
        const age = slot - c.createdSlot;
        if (age < 0 || age > ENTRY_WINDOW_SLOTS) continue;
        if (c.creatorSold || c.sells > 0) continue;
        if (c.creatorBuy < CREATOR_MIN || c.creatorBuy > CREATOR_MAX) continue;
        if (c.buyers.size < MIN_OTHER_BUYERS || c.buyers.size > MAX_OTHER_BUYERS) continue;
        const curve = state.curves.get(mint);
        if (!curve || curve.complete) continue;
        const realQuote = Number(curve.real_quote_reserves);
        if (realQuote < 1.5 * SOL || realQuote > 12 * SOL) continue;
        const cap = Number(state.maxBuyLamports(mint));
        if (cap < 0.01 * SOL) continue;
        candidates.push({ mint, score: c.buyers.size - age });
      }
      candidates.sort((a, b) => b.score - a.score);
      for (const { mint } of candidates) {
        if (open >= MAX_OPEN) break;
        const cap = Number(state.maxBuyLamports(mint));
        const size = Math.floor(Math.min(SIZE, cap * 0.95));
        if (size < 0.01 * SOL) continue;
        orders.push({
          side: 'buy', mint, quote_lamports: BigInt(size), max_slippage_bps: 1200,
        });
        const c = coins.get(mint);
        if (c) c.entered = true;
        held.set(mint, { entrySlot: slot, peakRatio: 1, selling: false });
        open += 1;
      }
    }

    return orders.slice(0, state.hello.caps.max_orders_per_batch);
  },
});
